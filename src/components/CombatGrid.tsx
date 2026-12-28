import { useRef, useState } from 'react'
import { parseStats, weaponDamageType } from '../domain/attacks'
import { attackBonus, fmtMod, modifier } from '../domain/characters'
import { isDefeated } from '../domain/combat'
import { GRID_H, GRID_W, SQUARE_FT, areaSquares, moveCost, movementLeft, speedOf, terrainAt, type Pos } from '../domain/grid'
import type { Combatant, Id, Terrain } from '../domain/types'
import { useStore } from '../store'
import type { AimRequest } from './CombatActions'
import { attackTargets, markUsed, type AttackSpec } from './combatRolls'

const CELL = 30

/** Two-letter token label: initials, plus the trailing number of "Goblin 2". */
const tokenLabel = (name: string) => {
  const num = /\s(\d+)$/.exec(name)?.[1]
  const letters = name
    .replace(/\s\d+$/, '')
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, num ? 1 : 2)
  return (letters + (num ?? '')).toUpperCase()
}

/** The first melee attack a creature has, used for opportunity attacks. */
function meleeAttack(c: Combatant): AttackSpec | null {
  const pc = c.pcId ? useStore.getState().party.find((p) => p.id === c.pcId) : undefined
  if (pc) {
    const w = pc.weapons.find((x) => x.ability === 'str') ?? pc.weapons[0]
    if (!w) return null
    const mod = modifier(pc.abilities[w.ability])
    return { name: w.name, bonus: attackBonus(pc, w), damage: `${w.damage}${mod ? fmtMod(mod) : ''}`, type: weaponDamageType(w.name) }
  }
  const attacks = parseStats(c.stats).attacks
  return attacks.find((x) => !/bow|sling|javelin|crossbow|rock|spikes/i.test(x.name)) ?? attacks[0] ?? null
}

type Tool = 'move' | 'wall' | 'difficult' | 'erase'

interface Pending {
  moverId: Id
  attackerIds: Id[]
}

const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y

/** The squares and tokens, shared by the DM's grid and the player screen. */
export function GridBoard({
  list,
  terrain,
  selectedId,
  turnId,
  highlight,
  reach,
  onPointerDownToken,
  onPointerDown,
  onPointerUp,
  onPointerMove,
  onPointerLeave,
}: {
  list: Combatant[]
  terrain?: Terrain
  selectedId?: Id | null
  turnId: Id | null
  highlight?: Pos[]
  reach?: (p: Pos) => boolean
  onPointerDownToken?: (c: Combatant) => void
  onPointerDown?: (p: Pos) => void
  onPointerUp?: (p: Pos) => void
  onPointerMove?: (p: Pos) => void
  onPointerLeave?: () => void
}) {
  const marked = new Set((highlight ?? []).map((p) => `${p.x},${p.y}`))
  const cellAt = (e: React.PointerEvent<SVGSVGElement>): Pos => {
    const box = e.currentTarget.getBoundingClientRect()
    const scale = box.width / (GRID_W * CELL)
    return {
      x: Math.min(GRID_W - 1, Math.max(0, Math.floor((e.clientX - box.left) / scale / CELL))),
      y: Math.min(GRID_H - 1, Math.max(0, Math.floor((e.clientY - box.top) / scale / CELL))),
    }
  }
  return (
    <svg
      viewBox={`0 0 ${GRID_W * CELL} ${GRID_H * CELL}`}
      role="application"
      aria-label="Grid squares"
      onPointerDown={onPointerDown && ((e) => onPointerDown(cellAt(e)))}
      onPointerUp={onPointerUp && ((e) => onPointerUp(cellAt(e)))}
      onPointerMove={onPointerMove && ((e) => onPointerMove(cellAt(e)))}
      onPointerLeave={onPointerLeave}
    >
      {Array.from({ length: GRID_W * GRID_H }, (_, i) => {
        const p = { x: i % GRID_W, y: Math.floor(i / GRID_W) }
        const t = terrainAt(terrain, p)
        const cls = ['sq', t, reach?.(p) && !t ? 'reach' : '', marked.has(`${p.x},${p.y}`) ? 'area' : ''].filter(Boolean).join(' ')
        return <rect key={i} className={cls} x={p.x * CELL} y={p.y * CELL} width={CELL} height={CELL} />
      })}
      {list
        .filter((c) => c.pos)
        .map((c) => (
          <g
            key={c.id}
            className={`token ${c.kind} ${c.id === selectedId ? 'selected' : ''} ${c.id === turnId ? 'current' : ''} ${isDefeated(c) || c.hp <= 0 ? 'down' : ''} ${c.hidden ? 'hidden' : ''}`}
            transform={`translate(${c.pos!.x * CELL + CELL / 2} ${c.pos!.y * CELL + CELL / 2})`}
            onPointerDown={
              onPointerDownToken &&
              ((e) => {
                e.stopPropagation()
                onPointerDownToken(c)
              })
            }
          >
            <title>{c.name}</title>
            <circle r={CELL / 2 - 2} />
            <text dy="0.35em">{tokenLabel(c.name)}</text>
          </g>
        ))}
    </svg>
  )
}

/** Battle grid of 5-ft squares. Click or drag a token to move it; paint walls and difficult terrain; aim area spells. */
export function CombatGrid({
  list,
  selectedId,
  turnId,
  onSelect,
  aim,
  onAimed,
  area,
}: {
  list: Combatant[]
  selectedId: Id | null
  turnId: Id | null
  onSelect: (id: Id) => void
  aim: AimRequest | null
  onAimed: (squares: Pos[] | null) => void
  area: Pos[] | null
}) {
  const act = useStore.getState()
  const active = useStore((s) => s.combat.active)
  const terrain = useStore((s) => s.combat.terrain)
  const [tool, setTool] = useState<Tool>('move')
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [hover, setHover] = useState<Pos | null>(null)
  const drag = useRef<Id | null>(null)
  const painting = useRef(false)
  const selected = list.find((c) => c.id === selectedId)
  const unplaced = list.filter((c) => !c.pos)
  // Feet the selected creature can still move: its turn's movement in combat, its speed outside it.
  const left = selected ? (active ? movementLeft(selected) : speedOf(selected)) : 0
  const caster = aim && list.find((c) => c.id === aim.casterId)
  const preview = aim && caster?.pos && hover ? areaSquares(aim.shape, aim.size, caster.pos, hover) : null

  const moveTo = (id: Id, to: Pos) => {
    const r = act.moveCombatant(id, to)
    setError(r.error ?? '')
    setPending(r.attackers.length ? { moverId: id, attackerIds: r.attackers.map((a) => a.id) } : null)
  }
  const paint = (p: Pos) => {
    if (tool === 'move') return
    const want = tool === 'erase' ? null : tool
    if ((terrainAt(terrain, p) ?? null) !== want) act.paintTerrain([p], want)
  }

  const mover = pending && list.find((c) => c.id === pending.moverId)
  const hint = aim
    ? `Aiming ${aim.label} (${aim.size}-ft. ${aim.shape}): click the grid to place it.`
    : tool !== 'move'
      ? `Click or drag over squares to ${tool === 'erase' ? 'clear them' : `paint ${tool === 'wall' ? 'walls (they block movement)' : 'difficult terrain (10 ft a square)'}`}.`
      : selected
        ? selected.pos
          ? `${selected.name}: ${active ? `${left} ft of movement left. ` : `moves up to ${left} ft at a time. `}Click a square or drag the token to move.`
          : `Click a square to place ${selected.name}.`
        : 'Select a creature to move it.'

  return (
    <section className="battle-grid" aria-label="Battle grid">
      <div className="grid-head">
        <span className="muted">
          {hint} 1 square = {SQUARE_FT} ft.
        </span>
        <span className="spacer" />
        {aim ? (
          <button className="btn" onClick={() => onAimed(null)}>
            Cancel aim
          </button>
        ) : (
          <span className="seg" role="group" aria-label="Grid tool">
            {(['move', 'wall', 'difficult', 'erase'] as Tool[]).map((t) => (
              <button key={t} className={`chip toggle ${tool === t ? 'on' : ''}`} aria-pressed={tool === t} onClick={() => setTool(t)}>
                {t === 'move' ? 'Move' : t === 'wall' ? 'Wall' : t === 'difficult' ? 'Difficult' : 'Erase'}
              </button>
            ))}
          </span>
        )}
        {unplaced.length > 0 && (
          <button className="btn" onClick={act.placeAll}>
            Place {unplaced.length === list.length ? 'everyone' : `${unplaced.length} more`}
          </button>
        )}
      </div>
      <GridBoard
        list={list}
        terrain={terrain}
        selectedId={selectedId}
        turnId={turnId}
        highlight={preview ?? area ?? undefined}
        reach={
          tool === 'move' && !aim && selected?.pos
            ? (p) => {
                const m = moveCost(selected.pos!, p, terrain)
                return !m.blocked && m.feet <= left
              }
            : undefined
        }
        onPointerDownToken={(c) => {
          if (aim || tool !== 'move') return
          drag.current = c.id
          onSelect(c.id)
        }}
        onPointerDown={(p) => {
          if (aim || tool === 'move') return
          painting.current = true
          paint(p)
        }}
        onPointerMove={(p) => {
          if (aim) setHover((h) => (h && same(h, p) ? h : p))
          else if (painting.current) paint(p)
        }}
        onPointerLeave={() => {
          setHover(null)
          painting.current = false
        }}
        onPointerUp={(to) => {
          if (aim) {
            if (caster?.pos) onAimed(areaSquares(aim.shape, aim.size, caster.pos, to))
            return
          }
          if (tool !== 'move') {
            painting.current = false
            return
          }
          const id = drag.current
          drag.current = null
          if (id) {
            const c = list.find((x) => x.id === id)
            if (c?.pos && !same(c.pos, to)) moveTo(id, to)
            return
          }
          if (selected && !list.some((c) => c.pos && same(c.pos, to))) moveTo(selected.id, to)
        }}
      />
      {error && (
        <p className="grid-msg bad" role="alert">
          {error}
        </p>
      )}
      {pending && mover && (
        <div className="grid-msg warn" role="alert">
          <span>Opportunity attack: {mover.name} left the reach of</span>
          {pending.attackerIds.map((id) => {
            const a = list.find((c) => c.id === id)
            if (!a) return null
            const atk = meleeAttack(a)
            const reactionUsed = !!a.used?.reaction
            return (
              <button
                key={id}
                className="btn"
                disabled={!atk || reactionUsed}
                title={reactionUsed ? `${a.name} already used its reaction this round` : 'Uses its reaction'}
                onClick={() => {
                  attackTargets(a, [mover.id], atk!, 'normal')
                  markUsed(a.id, 'reaction')
                  setPending((p) => {
                    const rest = p ? p.attackerIds.filter((x) => x !== id) : []
                    return p && rest.length ? { ...p, attackerIds: rest } : null
                  })
                }}
              >
                {a.name}
                {reactionUsed ? ' (reaction used)' : atk ? `: roll ${atk.name} ${fmtMod(atk.bonus)}` : ' (no attack listed)'}
              </button>
            )
          })}
          <button className="btn" onClick={() => setPending(null)}>
            Skip
          </button>
        </div>
      )}
    </section>
  )
}
