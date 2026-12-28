/** Encounter difficulty (5e 2014 encounter-building rules) and XP for defeated monsters. */

/** XP thresholds per character level: easy, medium, hard, deadly. Index 0 = level 1. */
const THRESHOLDS: [number, number, number, number][] = [
  [25, 50, 75, 100],
  [50, 100, 150, 200],
  [75, 150, 225, 400],
  [125, 250, 375, 500],
  [250, 500, 750, 1100],
  [300, 600, 900, 1400],
  [350, 750, 1100, 1700],
  [450, 900, 1400, 2100],
  [550, 1100, 1600, 2400],
  [600, 1200, 1900, 2800],
  [800, 1600, 2400, 3600],
  [1000, 2000, 3000, 4500],
  [1100, 2200, 3400, 5100],
  [1250, 2500, 3800, 5700],
  [1400, 2800, 4300, 6400],
  [1600, 3200, 4800, 7200],
  [2000, 3900, 5900, 8800],
  [2100, 4200, 6300, 9500],
  [2400, 4900, 7300, 10900],
  [2800, 5700, 8500, 12700],
]

const MULTIPLIERS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5]

/** Multiplier step for the number of monsters: 1, 2, 3-6, 7-10, 11-14, 15+. */
const step = (count: number) => (count <= 1 ? 1 : count === 2 ? 2 : count <= 6 ? 3 : count <= 10 ? 4 : count <= 14 ? 5 : 6)

export type Difficulty = 'trivial' | 'easy' | 'medium' | 'hard' | 'deadly'

export interface EncounterRating {
  /** Total XP of the monsters (what the party earns). */
  xp: number
  /** XP after the group-size multiplier, compared with the thresholds. */
  adjusted: number
  multiplier: number
  difficulty: Difficulty
  thresholds: [number, number, number, number]
}

/**
 * Rates an encounter for a party. Small parties (under 3) use the next multiplier up,
 * large ones (6 or more) the next one down.
 */
export function rateEncounter(monsterXp: number[], partyLevels: number[]): EncounterRating | null {
  if (partyLevels.length === 0 || monsterXp.length === 0) return null
  const xp = monsterXp.reduce((a, b) => a + b, 0)
  const shift = partyLevels.length < 3 ? 1 : partyLevels.length >= 6 ? -1 : 0
  const multiplier = MULTIPLIERS[step(monsterXp.length) + shift]
  const adjusted = Math.round(xp * multiplier)
  const thresholds = partyLevels.reduce<[number, number, number, number]>(
    (sum, lvl) => {
      const t = THRESHOLDS[Math.min(20, Math.max(1, lvl)) - 1]
      return [sum[0] + t[0], sum[1] + t[1], sum[2] + t[2], sum[3] + t[3]]
    },
    [0, 0, 0, 0],
  )
  const difficulty: Difficulty =
    adjusted >= thresholds[3] ? 'deadly' : adjusted >= thresholds[2] ? 'hard' : adjusted >= thresholds[1] ? 'medium' : adjusted >= thresholds[0] ? 'easy' : 'trivial'
  return { xp, adjusted, multiplier, difficulty, thresholds }
}

/** XP from a stats line such as "CR 1/4 (50 XP)", or 0. */
export const statsXp = (stats?: string) => Number(/\(([\d,]+) XP\)/.exec(stats ?? '')?.[1].replace(/,/g, '') ?? 0)

/** XP each character gets: the total split evenly, rounded down. */
export const xpShare = (total: number, partySize: number) => (partySize > 0 ? Math.floor(total / partySize) : 0)
