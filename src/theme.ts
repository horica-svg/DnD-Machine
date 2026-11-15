import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  DEFAULT_THEME,
  fontStack,
  inkFor,
  isDarkColor,
  sanitizeTheme,
  type Theme,
  type ThemeColors,
} from './domain/theme'

interface ThemeState {
  theme: Theme
  setTheme: (theme: Theme) => void
  patch: (patch: Partial<Omit<Theme, 'colors'>>) => void
  setColor: (key: keyof ThemeColors, value: string) => void
  reset: () => void
  exportTheme: () => string
  /** Returns an error message when the file is not usable. */
  importTheme: (json: string) => string | null
}

export const useTheme = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: DEFAULT_THEME,
      setTheme: (theme) => set({ theme }),
      patch: (patch) => set((s) => ({ theme: { ...s.theme, ...patch } })),
      setColor: (key, value) =>
        set((s) => ({ theme: { ...s.theme, colors: { ...s.theme.colors, [key]: value.toLowerCase() } } })),
      reset: () => set({ theme: DEFAULT_THEME }),
      exportTheme: () => JSON.stringify({ app: 'dndmachine-theme', version: 1, theme: get().theme }, null, 2),
      importTheme: (json) => {
        let data: { app?: string; theme?: unknown }
        try {
          data = JSON.parse(json)
        } catch {
          return 'That file is not valid JSON.'
        }
        const theme = data?.app === 'dndmachine-theme' ? sanitizeTheme(data.theme) : null
        if (!theme) return 'That file is not a DnD Machine theme.'
        set({ theme })
        return null
      },
    }),
    {
      name: 'dndmachine-theme',
      version: 1,
      partialize: (s) => ({ theme: s.theme }),
      // Never trust stored values blindly: a hand-edited or old save falls back to the default.
      merge: (persisted, current) => ({
        ...current,
        theme: sanitizeTheme((persisted as { theme?: unknown } | undefined)?.theme) ?? current.theme,
      }),
    },
  ),
)

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  // Each color is the CSS variable of the same name: colors.surface2 -> --surface2.
  for (const [key, value] of Object.entries(theme.colors)) root.style.setProperty(`--${key}`, value)
  root.style.setProperty('--accent-ink', inkFor(theme.colors.accent))
  root.style.setProperty('--font-body', fontStack(theme.bodyFont, 'sans-serif'))
  root.style.setProperty('--font-heading', fontStack(theme.headingFont, 'serif'))
  root.style.setProperty('--radius', `${theme.radius}px`)
  root.style.fontSize = `${theme.fontSize}px`
  // Native controls (scrollbars, dropdowns, date pickers) follow the background brightness.
  root.style.colorScheme = isDarkColor(theme.colors.bg) ? 'dark' : 'light'
}

/** Applies the saved theme now and whenever it changes. Call once before the first render. */
export function startTheming() {
  applyTheme(useTheme.getState().theme)
  useTheme.subscribe((s, prev) => {
    if (s.theme !== prev.theme) applyTheme(s.theme)
  })
}
