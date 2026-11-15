import { useEffect, useState } from 'react'
import type { Timer } from '../domain/types'
import { useStore } from '../store'

const QUICK_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']

const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function Sidebar() {
  return (
    <aside className="sidebar">
      <Dice />
      <Timers />
      <Log />
    </aside>
  )
}

function Dice() {
  const rolls = useStore((s) => s.rolls)
  const act = useStore.getState()
  const [expr, setExpr] = useState('')
  const [error, setError] = useState<string | null>(null)
  const latest = rolls[0]

  const go = (e: string) => setError(act.rollDice(e))

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Dice</h3>
        {rolls.length > 0 && (
          <button className="link" onClick={act.clearRolls}>
            Clear
          </button>
        )}
      </div>
      <div className="dice-quick">
        {QUICK_DICE.map((d) => (
          <button key={d} className="btn die" onClick={() => go(d)}>
            {d}
          </button>
        ))}
      </div>
      <div className="dice-quick">
        <button className="btn" onClick={() => go('2d20kh1')} title="Roll two d20, keep the higher">
          Advantage
        </button>
        <button className="btn" onClick={() => go('2d20kl1')} title="Roll two d20, keep the lower">
          Disadvantage
        </button>
      </div>
      <form
        className="dice-form"
        onSubmit={(e) => {
          e.preventDefault()
          go(expr)
        }}
      >
        <input placeholder="2d6+3, 4d6kh3…" aria-label="Dice expression" value={expr} onChange={(e) => setExpr(e.target.value)} />
        <button className="btn primary" type="submit">
          Roll
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      {latest && (
        <div className="roll-latest" aria-live="polite">
          <span className="roll-total" key={latest.id}>
            {latest.total}
          </span>
          <span className="muted">
            {latest.expr} → {latest.detail}
          </span>
        </div>
      )}
      {rolls.length > 1 && (
        <ul className="roll-history">
          {rolls.slice(1, 8).map((r) => (
            <li key={r.id}>
              <span className="muted">{r.expr}</span>
              <strong>{r.total}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function beep() {
  try {
    const ctx = new AudioContext()
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 880
      gain.gain.value = 0.15
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + i * 0.3)
      osc.stop(ctx.currentTime + i * 0.3 + 0.15)
    }
    setTimeout(() => ctx.close(), 1500)
  } catch {
    // No audio device: the visual alert is enough.
  }
}

const remaining = (t: Timer, now: number) =>
  t.endsAt === null ? t.remainingSec : Math.max(0, (t.endsAt - now) / 1000)

const mmss = (sec: number) => {
  const s = Math.ceil(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function Timers() {
  const timers = useStore((s) => s.timers)
  const act = useStore.getState()
  const [label, setLabel] = useState('')
  const [minutes, setMinutes] = useState('5')
  const [now, setNow] = useState(() => Date.now())
  const anyRunning = timers.some((t) => t.endsAt !== null)

  useEffect(() => {
    if (!anyRunning) return
    const tick = () => {
      const time = Date.now()
      setNow(time)
      for (const t of useStore.getState().timers) {
        if (t.endsAt !== null && t.endsAt <= time) {
          useStore.getState().finishTimer(t.id)
          beep()
        }
      }
    }
    tick()
    const handle = setInterval(tick, 250)
    return () => clearInterval(handle)
  }, [anyRunning])

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Timers</h3>
      </div>
      <form
        className="timer-form"
        onSubmit={(e) => {
          e.preventDefault()
          act.addTimer(label, Math.round(Number(minutes) * 60))
          setLabel('')
        }}
      >
        <input placeholder="Label (e.g. Torch)" aria-label="Timer label" value={label} onChange={(e) => setLabel(e.target.value)} />
        <input className="num" type="number" step="any" aria-label="Minutes" title="Minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <button className="btn" type="submit" disabled={!(Number(minutes) > 0)}>
          Start
        </button>
      </form>
      <ul className="timers">
        {timers.map((t) => {
          const left = remaining(t, now)
          return (
            <li key={t.id} className={t.done ? 'done' : ''}>
              <span className="timer-label">{t.label}</span>
              <span className="timer-time">{t.done ? 'Done' : mmss(left)}</span>
              {!t.done && (
                <button className="link" onClick={() => act.toggleTimer(t.id)}>
                  {t.endsAt === null ? 'Resume' : 'Pause'}
                </button>
              )}
              <button className="link" onClick={() => act.resetTimer(t.id)}>
                Reset
              </button>
              <button className="icon-btn" aria-label={`Remove timer ${t.label}`} onClick={() => act.removeTimer(t.id)}>
                ✕
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Log() {
  const log = useStore((s) => s.log)
  const act = useStore.getState()
  const [text, setText] = useState('')

  return (
    <section className="panel log-panel">
      <div className="panel-head">
        <h3>Session log</h3>
        {log.length > 0 && (
          <button className="link" onClick={() => confirm('Clear the session log?') && act.clearLog()}>
            Clear
          </button>
        )}
      </div>
      <form
        className="dice-form"
        onSubmit={(e) => {
          e.preventDefault()
          act.addLog(text)
          setText('')
        }}
      >
        <input placeholder="Jot something down…" aria-label="Log note" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" type="submit" disabled={!text.trim()}>
          Add
        </button>
      </form>
      {log.length === 0 ? (
        <p className="empty small">Combat events and your notes appear here.</p>
      ) : (
        <ul className="log">
          {log.map((e) => (
            <li key={e.id} className={e.kind}>
              <time>{clock(e.time)}</time>
              <span>{e.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
