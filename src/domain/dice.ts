export type Rng = () => number

export interface RollResult {
  expr: string
  total: number
  /** Human-readable breakdown, e.g. "[5, (2)] + 3". Dropped dice are in parentheses. */
  detail: string
}

export function rollDie(sides: number, rng: Rng = Math.random): number {
  return Math.floor(rng() * sides) + 1
}

const TERM = /([+-]?)(?:(\d*)d(\d+)(?:k([hl])(\d+))?|(\d+))/g

/**
 * Rolls a dice expression such as "d20", "2d6+3", "4d6kh3" or "2d20kl1-1".
 * Throws an Error with a readable message when the expression is invalid.
 */
export function roll(input: string, rng: Rng = Math.random): RollResult {
  const expr = input.replace(/\s+/g, '').toLowerCase()
  if (!expr) throw new Error('Enter a dice expression, e.g. 2d6+3')

  let consumed = ''
  let total = 0
  const parts: string[] = []

  for (const m of expr.matchAll(TERM)) {
    const [whole, signStr, countStr, sidesStr, keepMode, keepStr, constStr] = m
    consumed += whole
    const sign = signStr === '-' ? -1 : 1
    let value: number
    let text: string

    if (constStr !== undefined) {
      value = Number(constStr)
      text = constStr
    } else {
      const count = countStr ? Number(countStr) : 1
      const sides = Number(sidesStr)
      if (count < 1 || count > 100) throw new Error('Roll between 1 and 100 dice at a time')
      if (sides < 1 || sides > 1000) throw new Error('Dice need between 1 and 1000 sides')
      const rolls = Array.from({ length: count }, () => rollDie(sides, rng))
      const kept = new Set(rolls.keys())
      if (keepMode) {
        const keep = Number(keepStr)
        if (keep < 1 || keep > count) throw new Error(`Cannot keep ${keep} of ${count} dice`)
        const order = [...rolls.keys()].sort((a, b) =>
          keepMode === 'h' ? rolls[b] - rolls[a] : rolls[a] - rolls[b],
        )
        for (const i of order.slice(keep)) kept.delete(i)
      }
      value = rolls.reduce((sum, r, i) => (kept.has(i) ? sum + r : sum), 0)
      text = `[${rolls.map((r, i) => (kept.has(i) ? String(r) : `(${r})`)).join(', ')}]`
    }

    total += sign * value
    parts.push(parts.length === 0 ? (sign < 0 ? `-${text}` : text) : `${sign < 0 ? '-' : '+'} ${text}`)
  }

  if (consumed !== expr || parts.length === 0) {
    throw new Error(`Can't read "${input.trim()}". Try something like 2d6+3`)
  }
  return { expr, total, detail: parts.join(' ') }
}
