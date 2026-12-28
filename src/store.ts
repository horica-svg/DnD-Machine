import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  applyDamage,
  applyHeal,
  applyTempHp,
  concentrationDc,
  emptyCombat,
  endCombat,
  makeCombatant,
  mapCombatant,
  newId,
  nextTurn,
  removeCombatant,
  rollRecharges,
  startCombat,
} from './domain/combat'
import { roll, rollDie } from './domain/dice'
import { fitRect, normalizeBuilding } from './domain/map'
import { moveCost, movementLeft, opportunityAttackers, placeAll, speedOf } from './domain/grid'
import { parseStats } from './domain/attacks'
import { DEFAULT_ABILITIES, fmtMod, normalizePc } from './domain/characters'
import {
  describeCheck,
  normalizeScene,
  rollGroupCheck,
  type CheckResult,
} from './domain/story'
import type {
  Building,
  Scene,
  CombatState,
  Combatant,
  Encounter,
  Id,
  LogEntry,
  LootItem,
  MapItem,
  Npc,
  PlayerCharacter,
  RollEntry,
  Timer,
} from './domain/types'

/** Everything that is saved to disk and included in an export. */
export interface SessionData {
  title: string
  premise: string
  combat: CombatState
  party: PlayerCharacter[]
  encounters: Encounter[]
  npcs: Npc[]
  loot: LootItem[]
  notes: string
  log: LogEntry[]
  timers: Timer[]
  scenes: Scene[]
  /** '' when no scene is selected. */
  activeSceneId: Id
  /** Buildings on the town map, each with its interior. */
  buildings: Building[]
}

/** An adventure that is saved but not open. */
export interface SavedAdventure {
  id: Id
  savedAt: number
  data: SessionData
}

export interface AdventureSetup {
  title: string
  premise: string
  players: number
  level: number
  firstScene: string
}

interface Actions {
  /** Adds a building to the town map and returns its id. */
  addBuilding: (rect: Pick<MapItem, 'x' | 'y' | 'w' | 'h'>) => Id
  updateBuilding: (id: Id, patch: Partial<Building>) => void
  removeBuilding: (id: Id) => void
  addScene: () => void
  updateScene: (id: Id, patch: Partial<Scene>) => void
  removeScene: (id: Id) => void
  /** Moves a scene one place up (-1) or down (+1) in the running order. */
  moveScene: (id: Id, dir: -1 | 1) => void
  setActiveScene: (id: Id) => void
  /** Rolls a scene's check for every party member and logs the results. */
  rollSceneCheck: (sceneId: Id, checkId: Id) => CheckResult[]

  addCombatant: (input: Partial<Combatant> & { name: string }, count?: number) => void
  updateCombatant: (id: Id, patch: Partial<Combatant>) => void
  removeCombatant: (id: Id) => void
  /**
   * Moves a creature on the battle grid. During combat the feet are counted against its speed;
   * returns an error when it lacks the movement, otherwise who may make opportunity attacks.
   */
  moveCombatant: (id: Id, to: { x: number; y: number }) => { error?: string; attackers: Combatant[] }
  placeAll: () => void
  /** Paints grid squares as walls or difficult terrain; null clears them. */
  paintTerrain: (squares: { x: number; y: number }[], kind: 'wall' | 'difficult' | null) => void
  /** Adds XP to every character in the party. */
  awardXp: (each: number) => void
  damage: (id: Id, amount: number) => void
  heal: (id: Id, amount: number) => void
  giveTempHp: (id: Id, amount: number) => void
  addCondition: (id: Id, name: string, rounds: number | null) => void
  removeCondition: (id: Id, conditionId: Id) => void
  startCombat: () => void
  endCombat: () => void
  nextTurn: () => void
  undo: () => void
  clearCombat: () => void
  addPartyToCombat: () => void
  rollMonsterInitiative: () => void
  loadEncounter: (id: Id) => void

  addPc: () => void
  updatePc: (id: Id, patch: Partial<PlayerCharacter>) => void
  removePc: (id: Id) => void
  longRest: () => void

  addEncounter: () => void
  updateEncounter: (id: Id, patch: Partial<Encounter>) => void
  removeEncounter: (id: Id) => void

  addNpc: () => void
  updateNpc: (id: Id, patch: Partial<Npc>) => void
  removeNpc: (id: Id) => void
  addLoot: () => void
  updateLoot: (id: Id, patch: Partial<LootItem>) => void
  removeLoot: (id: Id) => void
  setNotes: (notes: string) => void
  setPremise: (premise: string) => void

  addLog: (text: string, kind?: LogEntry['kind']) => void
  clearLog: () => void

  addTimer: (label: string, seconds: number) => void
  toggleTimer: (id: Id) => void
  resetTimer: (id: Id) => void
  finishTimer: (id: Id) => void
  removeTimer: (id: Id) => void

  /** Rolls and records the result. Returns an error message when the expression is invalid. */
  rollDice: (expr: string) => string | null
  clearRolls: () => void

  exportData: () => string
  /** Saves the open adventure and starts a fresh one. */
  newAdventure: (setup: AdventureSetup) => void
  /** Saves the open adventure and opens a saved one. */
  openAdventure: (id: Id) => void
  deleteAdventure: (id: Id) => void
  /** Opens a session file, saving the open adventure first. Returns an error message when the file is not usable. */
  importData: (json: string) => string | null
}

export type AppState = SessionData & { saved: SavedAdventure[]; undoStack: CombatState[]; rolls: RollEntry[] } & Actions

const emptySession: SessionData = {
  title: '',
  premise: '',
  combat: emptyCombat,
  party: [],
  encounters: [],
  npcs: [],
  loot: [],
  notes: '',
  log: [],
  timers: [],
  scenes: [],
  activeSceneId: '',
  buildings: [],
}

const SESSION_KEYS = Object.keys(emptySession) as (keyof SessionData)[]

const pick = (s: SessionData): SessionData =>
  Object.fromEntries(SESSION_KEYS.map((k) => [k, s[k]])) as unknown as SessionData

export const hasContent = (s: SessionData) =>
  [s.title, s.premise, s.notes].some((text) => text.trim() !== '') ||
  [s.scenes, s.party, s.encounters, s.npcs, s.loot, s.buildings, s.combat.combatants].some((list) => list.length > 0)

/** The saved list with the open adventure added, unless it is blank. */
const shelve = (s: AppState): SavedAdventure[] =>
  hasContent(s) ? [{ id: newId(), savedAt: Date.now(), data: pick(s) }, ...s.saved] : s.saved

/** Turns stored or imported data into a complete session, dropping anything of the wrong type. */
function toSession(data: Partial<SessionData>): SessionData {
  const next = { ...emptySession }
  for (const k of SESSION_KEYS) {
    const value = data[k]
    if (value !== undefined && typeof value === typeof emptySession[k]) {
      ;(next as Record<string, unknown>)[k] = value
    }
  }
  if (!Array.isArray(next.combat?.combatants)) next.combat = emptyCombat
  if (Array.isArray(next.party)) next.party = next.party.map(normalizePc)
  if (Array.isArray(next.scenes)) next.scenes = next.scenes.map(normalizeScene)
  next.buildings = Array.isArray(next.buildings) ? next.buildings.map(normalizeBuilding) : []
  return next
}

const blankPc = (level = 1): PlayerCharacter => ({
  id: newId(),
  name: '',
  player: '',
  className: '',
  level,
  ac: 10,
  hp: 10,
  maxHp: 10,
  tempHp: 0,
  initBonus: 0,
  abilities: { ...DEFAULT_ABILITIES },
  saveProfs: [],
  skillProfs: [],
  expertSkills: [],
  inspiration: false,
  exhaustion: 0,
  xp: 0,
  weapons: [],
  hitDiceUsed: 0,
  slots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })),
  spells: [],
  notes: '',
})

const patchById = <T extends { id: Id }>(list: T[], id: Id, patch: Partial<T>): T[] =>
  list.map((x) => (x.id === id ? { ...x, ...patch } : x))

const logEntry = (text: string, kind: LogEntry['kind'] = 'info'): LogEntry => ({
  id: newId(),
  time: Date.now(),
  text,
  kind,
})

const withLog = (log: LogEntry[], ...entries: LogEntry[]) => [...entries.reverse(), ...log].slice(0, 300)

/** Hit points changed in combat flow back to the party sheet. */
function syncPartyFromCombat(party: PlayerCharacter[], combat: CombatState): PlayerCharacter[] {
  let changed = false
  const next = party.map((pc) => {
    const c = combat.combatants.find((x) => x.pcId === pc.id)
    if (!c || (c.hp === pc.hp && c.tempHp === pc.tempHp)) return pc
    changed = true
    return { ...pc, hp: c.hp, tempHp: c.tempHp }
  })
  return changed ? next : party
}

const pcToCombatant = (pc: PlayerCharacter) => ({
  name: pc.name || 'Unnamed hero',
  ac: pc.ac,
  hp: pc.hp,
  maxHp: pc.maxHp,
  tempHp: pc.tempHp,
  initBonus: pc.initBonus,
})

/** Loads the autosave, giving anything saved by an older version the fields it lacks. */
export function mergeSaved(persisted: unknown, current: AppState): AppState {
  const p = (persisted ?? {}) as Partial<AppState>
  return {
    ...current,
    ...p,
    party: Array.isArray(p.party) ? p.party.map(normalizePc) : current.party,
    buildings: Array.isArray(p.buildings) ? p.buildings.map(normalizeBuilding) : current.buildings,
  }
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => {
      /** Applies a combat change, records it for undo and mirrors PC hit points to the party. */
      const mutate = (fn: (c: CombatState) => CombatState, ...entries: LogEntry[]) =>
        set((s) => {
          const combat = fn(s.combat)
          if (combat === s.combat) return s
          return {
            combat,
            party: syncPartyFromCombat(s.party, combat),
            undoStack: [...s.undoStack, s.combat].slice(-100),
            log: entries.length ? withLog(s.log, ...entries) : s.log,
          }
        })

      const find = (id: Id) => get().combat.combatants.find((c) => c.id === id)

      return {
        ...emptySession,
        saved: [],
        undoStack: [],
        rolls: [],

        addBuilding: (rect) => {
          const item = normalizeBuilding(rect)
          set((s) => ({ buildings: [...s.buildings, item] }))
          return item.id
        },
        updateBuilding: (id, patch) =>
          set((s) => ({ buildings: s.buildings.map((b) => (b.id === id ? fitRect({ ...b, ...patch }) : b)) })),
        removeBuilding: (id) => set((s) => ({ buildings: s.buildings.filter((b) => b.id !== id) })),

        addCombatant: (input, count = 1) =>
          mutate((s) => ({
            ...s,
            combatants: [
              ...s.combatants,
              ...Array.from({ length: Math.max(1, count) }, (_, i) =>
                makeCombatant({ ...input, name: count > 1 ? `${input.name} ${i + 1}` : input.name }),
              ),
            ],
          })),

        updateCombatant: (id, patch) => mutate((s) => mapCombatant(s, id, (c) => ({ ...c, ...patch }))),

        removeCombatant: (id) => mutate((s) => removeCombatant(s, id)),

        moveCombatant: (id, to) => {
          const { combat } = get()
          const c = combat.combatants.find((x) => x.id === id)
          if (!c) return { attackers: [] }
          if (combat.combatants.some((x) => x.id !== id && x.pos?.x === to.x && x.pos?.y === to.y && x.hp > 0))
            return { error: 'That square is taken', attackers: [] }
          const place = () => mutate((s) => mapCombatant(s, id, (x) => ({ ...x, pos: to })))
          // A token's first placement goes anywhere; after that it moves at its speed.
          if (!c.pos) {
            place()
            return { attackers: [] }
          }
          const { feet, blocked } = moveCost(c.pos, to, combat.terrain)
          if (feet === 0) return { attackers: [] }
          if (blocked) return { error: 'A wall is in the way: move around it in steps', attackers: [] }
          if (!combat.active) {
            // Out of combat nothing is tallied, but one move is still at most the creature's speed.
            if (feet > speedOf(c)) return { error: `${c.name} needs ${feet} ft but moves ${speedOf(c)} ft at a time`, attackers: [] }
            place()
            return { attackers: [] }
          }
          if (feet > movementLeft(c))
            return { error: `${c.name} needs ${feet} ft but has ${movementLeft(c)} ft left${c.dashed ? '' : ' (Dash doubles it)'}`, attackers: [] }
          const attackers = opportunityAttackers(c, c.pos, to, combat.combatants)
          const moved = (c.moved ?? 0) + feet
          mutate(
            (s) => mapCombatant(s, id, (x) => ({ ...x, pos: to, moved })),
            logEntry(`${c.name} moves ${feet} ft (${moved} of ${speedOf(c) * (c.dashed ? 2 : 1)} ft)`),
            ...attackers.map((a) => logEntry(`${a.name} may make an opportunity attack on ${c.name}`, 'alert')),
          )
          return { attackers }
        },

        placeAll: () => mutate((s) => ({ ...s, combatants: placeAll(s.combatants) })),

        paintTerrain: (squares, kind) =>
          mutate((s) => {
            const terrain = { ...s.terrain }
            for (const p of squares) {
              if (kind) terrain[`${p.x},${p.y}`] = kind
              else delete terrain[`${p.x},${p.y}`]
            }
            return { ...s, terrain }
          }),

        awardXp: (each) => {
          if (!(each > 0)) return
          for (const pc of get().party) get().updatePc(pc.id, { xp: pc.xp + each })
          get().addLog(`The party earns ${each} XP each`, 'alert')
        },

        damage: (id, amount) => {
          const before = find(id)
          if (!before || !(amount > 0)) return
          const after = applyDamage(before, amount)
          let text = `${before.name} takes ${amount} damage (${after.hp}/${after.maxHp})`
          if (after.hp === 0 && before.hp > 0) text += before.kind === 'pc' ? ' — DOWN' : ' — defeated'
          const entries = [logEntry(text, after.hp === 0 && before.hp > 0 ? 'alert' : 'info')]
          if (before.concentrating) {
            entries.push(
              logEntry(
                after.hp === 0
                  ? `${before.name} loses concentration`
                  : `${before.name}: concentration save, DC ${concentrationDc(amount)}`,
                'alert',
              ),
            )
          }
          mutate((s) => mapCombatant(s, id, () => after), ...entries)
        },

        heal: (id, amount) => {
          const before = find(id)
          if (!before || !(amount > 0)) return
          const after = applyHeal(before, amount)
          mutate(
            (s) => mapCombatant(s, id, () => after),
            logEntry(`${before.name} heals ${after.hp - before.hp} (${after.hp}/${after.maxHp})`),
          )
        },

        giveTempHp: (id, amount) => mutate((s) => mapCombatant(s, id, (c) => applyTempHp(c, amount))),

        addCondition: (id, name, rounds) => {
          const trimmed = name.trim()
          if (!trimmed) return
          mutate((s) =>
            mapCombatant(s, id, (c) => ({
              ...c,
              conditions: [
                ...c.conditions,
                { id: newId(), name: trimmed, roundsLeft: rounds && rounds > 0 ? rounds : null },
              ],
            })),
          )
        },

        removeCondition: (id, conditionId) =>
          mutate((s) =>
            mapCombatant(s, id, (c) => ({
              ...c,
              conditions: c.conditions.filter((k) => k.id !== conditionId),
            })),
          ),

        startCombat: () => mutate(startCombat, logEntry('Combat begins — round 1', 'alert')),

        endCombat: () => {
          if (get().combat.active) mutate(endCombat, logEntry('Combat ends', 'alert'))
        },

        nextTurn: () => {
          const before = get().combat
          const after = nextTurn(before)
          if (after === before) return
          const entries: LogEntry[] = []
          const prev = before.combatants.find((c) => c.id === before.turnId)
          const prevAfter = after.combatants.find((c) => c.id === before.turnId)
          for (const k of prev?.conditions ?? []) {
            if (!prevAfter?.conditions.some((x) => x.id === k.id)) {
              entries.push(logEntry(`${prev!.name} is no longer ${k.name}`, 'alert'))
            }
          }
          if (after.round !== before.round) {
            entries.push(logEntry(`Round ${after.round}`, 'alert'))
            for (const c of after.combatants)
              if (c.hp > 0 && parseStats(c.stats).lair) entries.push(logEntry(`${c.name}: lair action on initiative 20`, 'alert'))
          }
          // Recharge abilities roll a d6 at the start of the creature's turn.
          let final = after
          const next = after.combatants.find((c) => c.id === after.turnId)
          if (next) {
            const r = rollRecharges(next)
            for (const x of r.rolls) entries.push(logEntry(`${next.name}: ${x.name} recharge roll ${x.roll}${x.back ? ', ready again' : ', still spent'}`, x.back ? 'alert' : 'info'))
            if (r.rolls.length) final = mapCombatant(after, next.id, () => r.c)
          }
          mutate(() => final, ...entries)
        },

        undo: () =>
          set((s) => {
            const combat = s.undoStack.at(-1)
            if (!combat) return s
            return {
              combat,
              party: syncPartyFromCombat(s.party, combat),
              undoStack: s.undoStack.slice(0, -1),
              log: withLog(s.log, logEntry('Undid last combat change')),
            }
          }),

        clearCombat: () => mutate(() => emptyCombat),

        addPartyToCombat: () =>
          mutate((s) => {
            const missing = get().party.filter((pc) => !s.combatants.some((c) => c.pcId === pc.id))
            if (missing.length === 0) return s
            return {
              ...s,
              combatants: [
                ...s.combatants,
                ...missing.map((pc) => makeCombatant({ ...pcToCombatant(pc), kind: 'pc', pcId: pc.id })),
              ],
            }
          }),

        rollMonsterInitiative: () =>
          mutate((s) => ({
            ...s,
            combatants: s.combatants.map((c) =>
              c.kind === 'pc' ? c : { ...c, initiative: rollDie(20) + c.initBonus },
            ),
          })),

        loadEncounter: (id) => {
          const enc = get().encounters.find((e) => e.id === id)
          if (!enc) return
          // One initiative roll per monster group, as most tables play it.
          const added = enc.monsters.flatMap((m) => {
            const initiative = rollDie(20) + m.initBonus
            const count = Math.max(1, m.count)
            return Array.from({ length: count }, (_, i) =>
              makeCombatant({
                name: count > 1 ? `${m.name || 'Monster'} ${i + 1}` : m.name || 'Monster',
                maxHp: m.maxHp,
                ac: m.ac,
                initBonus: m.initBonus,
                initiative,
                stats: m.stats,
              }),
            )
          })
          if (added.length === 0) return
          mutate(
            (s) => ({ ...s, combatants: [...s.combatants, ...added] }),
            logEntry(`Encounter "${enc.name}" added to combat`),
          )
        },

        addPc: () => set((s) => ({ party: [...s.party, blankPc()] })),

        updatePc: (id, patch) =>
          set((s) => {
            const party = patchById(s.party, id, patch)
            const pc = party.find((p) => p.id === id)
            if (!pc || !s.combat.combatants.some((c) => c.pcId === id)) return { party }
            return {
              party,
              combat: {
                ...s.combat,
                combatants: s.combat.combatants.map((c) =>
                  c.pcId === id ? { ...c, ...pcToCombatant(pc) } : c,
                ),
              },
            }
          }),

        removePc: (id) => set((s) => ({ party: s.party.filter((p) => p.id !== id) })),

        longRest: () => {
          for (const pc of get().party) {
            get().updatePc(pc.id, {
              hp: pc.maxHp,
              tempHp: 0,
              slots: pc.slots.map((sl) => ({ ...sl, used: 0 })),
              // Recover half the hit dice (at least one), as in the 5e rules.
              hitDiceUsed: Math.max(0, pc.hitDiceUsed - Math.max(1, Math.floor(pc.level / 2))),
              exhaustion: Math.max(0, pc.exhaustion - 1),
            })
          }
          get().addLog('The party takes a long rest', 'alert')
        },

        addEncounter: () =>
          set((s) => ({
            encounters: [
              ...s.encounters,
              { id: newId(), name: `Encounter ${s.encounters.length + 1}`, notes: '', monsters: [] },
            ],
          })),
        updateEncounter: (id, patch) => set((s) => ({ encounters: patchById(s.encounters, id, patch) })),
        removeEncounter: (id) => set((s) => ({ encounters: s.encounters.filter((e) => e.id !== id) })),

        addNpc: () => set((s) => ({ npcs: [...s.npcs, { id: newId(), name: '', role: '', notes: '' }] })),
        updateNpc: (id, patch) => set((s) => ({ npcs: patchById(s.npcs, id, patch) })),
        removeNpc: (id) => set((s) => ({ npcs: s.npcs.filter((n) => n.id !== id) })),

        addLoot: () => set((s) => ({ loot: [...s.loot, { id: newId(), name: '', qty: 1, holder: '' }] })),
        updateLoot: (id, patch) => set((s) => ({ loot: patchById(s.loot, id, patch) })),
        removeLoot: (id) => set((s) => ({ loot: s.loot.filter((l) => l.id !== id) })),

        setNotes: (notes) => set({ notes }),
        setPremise: (premise) => set({ premise }),

        addScene: () =>
          set((s) => {
            const scene = normalizeScene({ title: `Scene ${s.scenes.length + 1}` })
            return { scenes: [...s.scenes, scene], activeSceneId: scene.id }
          }),
        updateScene: (id, patch) => set((s) => ({ scenes: patchById(s.scenes, id, patch) })),
        removeScene: (id) =>
          set((s) => {
            const i = s.scenes.findIndex((x) => x.id === id)
            const scenes = s.scenes.filter((x) => x.id !== id)
            const next = scenes[Math.min(i, scenes.length - 1)]?.id ?? ''
            return { scenes, activeSceneId: s.activeSceneId === id ? next : s.activeSceneId }
          }),
        moveScene: (id, dir) =>
          set((s) => {
            const i = s.scenes.findIndex((x) => x.id === id)
            const j = i + dir
            if (i < 0 || j < 0 || j >= s.scenes.length) return s
            const scenes = [...s.scenes]
            ;[scenes[i], scenes[j]] = [scenes[j], scenes[i]]
            return { scenes }
          }),
        setActiveScene: (id) => set({ activeSceneId: id }),

        rollSceneCheck: (sceneId, checkId) => {
          const s = get()
          const scene = s.scenes.find((x) => x.id === sceneId)
          const check = scene?.checks.find((c) => c.id === checkId)
          if (!scene || !check) return []
          const results = rollGroupCheck(s.party, check)
          if (results.length === 0) return results
          const passed = results.filter((r) => r.pass).length
          set((st) => ({
            log: withLog(
              st.log,
              logEntry(`${scene.title}: ${check.label || 'Check'} (${describeCheck(check)}), ${passed} of ${results.length} succeed`, 'alert'),
              ...results.map((r) =>
                logEntry(`${r.name}: ${r.total} (${r.die} ${fmtMod(r.bonus).replace(/^([+-])/, '$1 ')}) ${r.pass ? 'succeeds' : 'fails'}`),
              ),
            ),
          }))
          return results
        },

        addLog: (text, kind = 'note') => {
          if (text.trim()) set((s) => ({ log: withLog(s.log, logEntry(text.trim(), kind)) }))
        },
        clearLog: () => set({ log: [] }),

        addTimer: (label, seconds) => {
          if (!(seconds > 0)) return
          set((s) => ({
            timers: [
              ...s.timers,
              {
                id: newId(),
                label: label.trim() || 'Timer',
                durationSec: seconds,
                remainingSec: seconds,
                endsAt: Date.now() + seconds * 1000,
                done: false,
              },
            ],
          }))
        },
        toggleTimer: (id) =>
          set((s) => ({
            timers: s.timers.map((t) => {
              if (t.id !== id || t.done) return t
              return t.endsAt === null
                ? { ...t, endsAt: Date.now() + t.remainingSec * 1000 }
                : { ...t, endsAt: null, remainingSec: Math.max(0, (t.endsAt - Date.now()) / 1000) }
            }),
          })),
        resetTimer: (id) =>
          set((s) => ({
            timers: s.timers.map((t) =>
              t.id === id ? { ...t, endsAt: null, remainingSec: t.durationSec, done: false } : t,
            ),
          })),
        finishTimer: (id) => {
          const t = get().timers.find((x) => x.id === id)
          if (!t || t.done) return
          set((s) => ({
            timers: patchById(s.timers, id, { endsAt: null, remainingSec: 0, done: true }),
            log: withLog(s.log, logEntry(`Timer "${t.label}" finished`, 'alert')),
          }))
        },
        removeTimer: (id) => set((s) => ({ timers: s.timers.filter((t) => t.id !== id) })),

        rollDice: (expr) => {
          try {
            const result = roll(expr)
            set((s) => ({
              rolls: [{ ...result, id: newId(), time: Date.now() }, ...s.rolls].slice(0, 40),
            }))
            return null
          } catch (e) {
            return (e as Error).message
          }
        },
        clearRolls: () => set({ rolls: [] }),

        newAdventure: ({ title, premise, players, level, firstScene }) =>
          set((s) => {
            const scene = normalizeScene({ title: firstScene.trim() || 'Opening scene' })
            return {
              ...emptySession,
              title: title.trim() || 'Untitled adventure',
              premise,
              party: Array.from({ length: players }, () => blankPc(level)),
              scenes: [scene],
              activeSceneId: scene.id,
              saved: shelve(s),
              undoStack: [],
              rolls: [],
            }
          }),
        openAdventure: (id) =>
          set((s) => {
            const found = s.saved.find((x) => x.id === id)
            if (!found) return s
            return { ...toSession(found.data), saved: shelve(s).filter((x) => x.id !== id), undoStack: [], rolls: [] }
          }),
        deleteAdventure: (id) => set((s) => ({ saved: s.saved.filter((x) => x.id !== id) })),

        exportData: () => JSON.stringify({ app: 'dndmachine', version: 1, ...pick(get()) }, null, 2),

        importData: (json) => {
          let data: Partial<SessionData> & { app?: string }
          try {
            data = JSON.parse(json)
          } catch {
            return 'That file is not valid JSON.'
          }
          if (!data || data.app !== 'dndmachine') return 'That file is not a DnD Machine session.'
          set((s) => ({ ...toSession(data), saved: shelve(s), undoStack: [], rolls: [] }))
          return null
        },
      }
    },
    {
      name: 'dndmachine-session',
      version: 1,
      // shortcut: every saved adventure lives in localStorage (about 5 MB); move to files if maps outgrow it.
      partialize: (s) => ({ ...pick(s), saved: s.saved }),
      merge: (persisted, current) => mergeSaved(persisted, current),
    },
  ),
)
