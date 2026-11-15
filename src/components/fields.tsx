import { useState } from 'react'

interface NumProps {
  value: number
  onCommit: (value: number) => void
  label: string
  min?: number
  max?: number
  className?: string
}

/** Number input that only commits on blur or Enter, so half-typed values never reach the store. */
export function NumField({ value, onCommit, label, min, max, className }: NumProps) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    let n = Math.round(Number(draft))
    setDraft(null)
    if (draft.trim() === '' || Number.isNaN(n)) return
    if (min !== undefined) n = Math.max(min, n)
    if (max !== undefined) n = Math.min(max, n)
    if (n !== value) onCommit(n)
  }

  return (
    <input
      type="number"
      className={`num ${className ?? ''}`}
      aria-label={label}
      title={label}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setDraft(null)
      }}
    />
  )
}

interface TextProps {
  value: string
  onCommit: (value: string) => void
  label: string
  placeholder?: string
  className?: string
}

/** Text input that commits on blur or Enter. */
export function TextField({ value, onCommit, label, placeholder, className }: TextProps) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    setDraft(null)
    if (draft !== value) onCommit(draft)
  }

  return (
    <input
      type="text"
      className={className}
      aria-label={label}
      title={label}
      placeholder={placeholder}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setDraft(null)
      }}
    />
  )
}

/** A row of clickable pips, e.g. spell slots or death saves. `filled` of `total` are lit. */
export function Pips({
  total,
  filled,
  onChange,
  label,
  tone = 'accent',
}: {
  total: number
  filled: number
  onChange: (filled: number) => void
  label: string
  tone?: 'accent' | 'good' | 'bad'
}) {
  return (
    <span className="pips" role="group" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <button
          key={i}
          type="button"
          className={`pip ${i < filled ? `on ${tone}` : ''}`}
          aria-label={`${label}: ${i + 1} of ${total}`}
          aria-pressed={i < filled}
          onClick={() => onChange(i < filled ? i : i + 1)}
        />
      ))}
    </span>
  )
}
