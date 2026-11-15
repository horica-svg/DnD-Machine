import { useEffect, useRef, useState } from 'react'
import {
  BUNDLED_FONTS,
  COLOR_GROUPS,
  FONT_SIZE,
  PRESETS,
  RADIUS,
  SYSTEM_FONTS,
  cleanFontName,
  contrastProblems,
  fontStack,
  isHex,
  themesEqual,
  type Theme,
  type ThemeColors,
} from '../domain/theme'
import { pickJsonFile, saveJsonFile } from '../files'
import { useTheme } from '../theme'

export function AppearancePanel({ onClose }: { onClose: () => void }) {
  const theme = useTheme((s) => s.theme)
  const act = useTheme.getState()
  const closeRef = useRef<HTMLButtonElement>(null)
  const problems = contrastProblems(theme.colors)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const exportTheme = () =>
    saveJsonFile('dnd-theme.json', 'DnD Machine theme', act.exportTheme()).catch((e) =>
      alert(`Could not save the file: ${(e as Error).message}`),
    )

  const importTheme = async () => {
    const text = await pickJsonFile()
    if (text === null) return
    const error = act.importTheme(text)
    if (error) alert(error)
  }

  return (
    <aside className="drawer" aria-label="Appearance">
      <div className="drawer-head">
        <h2>Appearance</h2>
        <button ref={closeRef} className="icon-btn" aria-label="Close appearance settings" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="drawer-body">
        <section>
          <h3>Themes</h3>
          <div className="presets">
            {PRESETS.map((p) => (
              <PresetButton key={p.id} name={p.name} theme={p.theme} active={themesEqual(p.theme, theme)} onPick={() => act.setTheme(p.theme)} />
            ))}
          </div>
          <p className="hint">Pick a starting point, then adjust anything below. Changes apply instantly and are saved.</p>
        </section>

        <section>
          <h3>Text</h3>
          <FontPicker key={`b-${theme.bodyFont}`} label="Body font" generic="sans-serif" value={theme.bodyFont} onChange={(v) => act.patch({ bodyFont: v })} />
          <FontPicker key={`h-${theme.headingFont}`} label="Heading font" generic="serif" value={theme.headingFont} onChange={(v) => act.patch({ headingFont: v })} />
          <Slider label="Size" unit="px" hint="Scales the whole interface" value={theme.fontSize} range={FONT_SIZE} onChange={(v) => act.patch({ fontSize: v })} />
          <Slider label="Corner roundness" unit="px" value={theme.radius} range={RADIUS} onChange={(v) => act.patch({ radius: v })} />
        </section>

        {COLOR_GROUPS.map((g) => (
          <section key={g.title}>
            <h3>{g.title}</h3>
            {g.fields.map((f) => (
              <ColorField key={f.key} label={f.label} hint={f.hint} value={theme.colors[f.key]} onChange={(v) => act.setColor(f.key as keyof ThemeColors, v)} />
            ))}
          </section>
        ))}

        {problems.length > 0 && (
          <section className="warnings" aria-live="polite">
            <h3>Hard to read</h3>
            <ul>
              {problems.map((p) => (
                <li key={p.label}>
                  {p.label}: contrast {p.ratio.toFixed(1)}:1 (aim for {p.min}:1 or more)
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="drawer-foot">
        <button className="btn" onClick={() => confirm('Go back to the default theme?') && act.reset()}>
          Reset
        </button>
        <span className="spacer" />
        <button className="btn" onClick={exportTheme} title="Save this theme to a file to share or keep">
          Export theme
        </button>
        <button className="btn" onClick={importTheme}>
          Import theme
        </button>
      </div>
    </aside>
  )
}

function PresetButton({ name, theme, active, onPick }: { name: string; theme: Theme; active: boolean; onPick: () => void }) {
  const c = theme.colors
  return (
    <button
      className={`preset ${active ? 'active' : ''}`}
      aria-pressed={active}
      onClick={onPick}
      style={{ background: c.surface, color: c.text, borderColor: active ? c.accent : c.line, borderRadius: theme.radius }}
    >
      <span className="preset-name" style={{ fontFamily: fontStack(theme.headingFont, 'serif') }}>
        {name}
      </span>
      <span className="preset-swatches" aria-hidden="true">
        {[c.bg, c.accent, c.good, c.bad, c.pc].map((col, i) => (
          <span key={i} style={{ background: col, borderColor: c.line }} />
        ))}
      </span>
    </button>
  )
}

const OTHER = '__other__'

function FontPicker({
  label,
  generic,
  value,
  onChange,
}: {
  label: string
  generic: 'serif' | 'sans-serif'
  value: string
  onChange: (value: string) => void
}) {
  const known = BUNDLED_FONTS.includes(value) || SYSTEM_FONTS.includes(value)
  const [custom, setCustom] = useState(!known)
  const [draft, setDraft] = useState(known ? '' : value)

  const commitDraft = () => {
    const clean = cleanFontName(draft)
    if (clean && clean !== value) onChange(clean)
  }

  return (
    <div className="field">
      <label className="field-label">
        <span>{label}</span>
        <select
          value={custom ? OTHER : value}
          onChange={(e) => {
            if (e.target.value === OTHER) {
              setCustom(true)
              setDraft(value)
            } else {
              setCustom(false)
              onChange(e.target.value)
            }
          }}
        >
          <optgroup label="Fantasy (built in)">
            {BUNDLED_FONTS.map((f) => (
              <option key={f} value={f} style={{ fontFamily: fontStack(f, generic) }}>
                {f}
              </option>
            ))}
          </optgroup>
          <optgroup label="Windows">
            {SYSTEM_FONTS.map((f) => (
              <option key={f} value={f} style={{ fontFamily: fontStack(f, generic) }}>
                {f}
              </option>
            ))}
          </optgroup>
          <option value={OTHER}>Another installed font…</option>
        </select>
      </label>
      {custom && (
        <input
          className="font-custom"
          placeholder="Type a font name installed on this PC"
          aria-label={`${label}: custom font name`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => e.key === 'Enter' && commitDraft()}
        />
      )}
      <p className="font-sample" style={{ fontFamily: fontStack(value, generic) }}>
        The goblin rolls a 17 and hits for 8 damage.
      </p>
    </div>
  )
}

function Slider({
  label,
  unit,
  hint,
  value,
  range,
  onChange,
}: {
  label: string
  unit: string
  hint?: string
  value: number
  range: { min: number; max: number }
  onChange: (value: number) => void
}) {
  return (
    <label className="field slider">
      <span className="field-label">
        <span>{label}</span>
        <output>
          {value}
          {unit}
        </output>
      </span>
      <input type="range" min={range.min} max={range.max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <span className="hint">{hint}</span>}
    </label>
  )
}

function ColorField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    const v = draft.trim().startsWith('#') ? draft.trim() : `#${draft.trim()}`
    setDraft(null)
    if (isHex(v)) onChange(v)
  }

  return (
    <div className="color-field">
      <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="color-text">
        <span>{label}</span>
        <span className="hint">{hint}</span>
      </span>
      <input
        className="hex"
        aria-label={`${label} hex code`}
        spellCheck={false}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
    </div>
  )
}
