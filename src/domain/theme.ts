export interface ThemeColors {
  bg: string
  surface: string
  surface2: string
  line: string
  text: string
  muted: string
  accent: string
  good: string
  warn: string
  bad: string
  pc: string
  npc: string
  monster: string
}

export interface Theme {
  colors: ThemeColors
  bodyFont: string
  headingFont: string
  /** Root font size in px. Everything in the interface scales with it. */
  fontSize: number
  /** Corner radius in px. */
  radius: number
}

export const FONT_SIZE = { min: 11, max: 22 }
export const RADIUS = { min: 0, max: 16 }

export const COLOR_GROUPS: { title: string; fields: { key: keyof ThemeColors; label: string; hint: string }[] }[] = [
  {
    title: 'Backgrounds',
    fields: [
      { key: 'bg', label: 'Background', hint: 'Behind everything, and inside text boxes' },
      { key: 'surface', label: 'Panels', hint: 'Cards, combat rows, sidebar' },
      { key: 'surface2', label: 'Buttons', hint: 'Buttons and raised elements' },
      { key: 'line', label: 'Borders', hint: 'Outlines and dividers' },
    ],
  },
  {
    title: 'Text',
    fields: [
      { key: 'text', label: 'Text', hint: 'Main text' },
      { key: 'muted', label: 'Secondary text', hint: 'Labels, hints, timestamps' },
    ],
  },
  {
    title: 'Highlights',
    fields: [
      { key: 'accent', label: 'Accent', hint: 'Current turn, main buttons, headings' },
      { key: 'good', label: 'Healthy', hint: 'Healing, high HP, death save successes' },
      { key: 'warn', label: 'Wounded', hint: 'HP bar at half or below' },
      { key: 'bad', label: 'Danger', hint: 'Damage, low HP, conditions' },
    ],
  },
  {
    title: 'Creature tags',
    fields: [
      { key: 'pc', label: 'Player characters', hint: 'PC tag and temporary HP' },
      { key: 'npc', label: 'NPCs', hint: 'NPC tag and concentration' },
      { key: 'monster', label: 'Monsters', hint: 'Monster tag and combat rows' },
    ],
  },
]

export const BUNDLED_FONTS = ['Cinzel', 'IM Fell English', 'MedievalSharp']

export const SYSTEM_FONTS = [
  'Segoe UI',
  'Arial',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Calibri',
  'Candara',
  'Corbel',
  'Georgia',
  'Palatino Linotype',
  'Book Antiqua',
  'Cambria',
  'Constantia',
  'Times New Roman',
  'Consolas',
  'Comic Sans MS',
  'Gabriola',
  'Segoe Print',
  'Ink Free',
]

export interface Preset {
  id: string
  name: string
  theme: Theme
}

export const PRESETS: Preset[] = [
  {
    id: 'tavern',
    name: 'Tavern Night',
    theme: {
      colors: {
        bg: '#14161b',
        surface: '#1c1f26',
        surface2: '#252932',
        line: '#333845',
        text: '#e8e4da',
        muted: '#9a9daa',
        accent: '#d9a441',
        good: '#5fb37a',
        warn: '#d9a441',
        bad: '#e06456',
        pc: '#6aa5e8',
        npc: '#b48be0',
        monster: '#e0883a',
      },
      bodyFont: 'Segoe UI',
      headingFont: 'Palatino Linotype',
      fontSize: 14,
      radius: 6,
    },
  },
  {
    id: 'parchment',
    name: 'Parchment',
    theme: {
      colors: {
        bg: '#efe4cc',
        surface: '#f8f0dc',
        surface2: '#e6d7b8',
        line: '#c9b48c',
        text: '#2d2216',
        muted: '#6b5841',
        accent: '#8c2f1b',
        good: '#3d7a3a',
        warn: '#a8660b',
        bad: '#b3261e',
        pc: '#1f5a96',
        npc: '#6b3d8f',
        monster: '#9c4a1a',
      },
      bodyFont: 'Georgia',
      headingFont: 'Cinzel',
      fontSize: 14,
      radius: 3,
    },
  },
  {
    id: 'daylight',
    name: 'Daylight',
    theme: {
      colors: {
        bg: '#f4f5f7',
        surface: '#ffffff',
        surface2: '#eceef2',
        line: '#d3d7de',
        text: '#1d2129',
        muted: '#5d6470',
        accent: '#2f6fde',
        good: '#2e8a4a',
        warn: '#b7791f',
        bad: '#c8372d',
        pc: '#2f6fde',
        npc: '#8a4fd1',
        monster: '#d9622b',
      },
      bodyFont: 'Segoe UI',
      headingFont: 'Segoe UI',
      fontSize: 14,
      radius: 8,
    },
  },
  {
    id: 'underdark',
    name: 'Underdark',
    theme: {
      colors: {
        bg: '#0f0d16',
        surface: '#17142a',
        surface2: '#221d3a',
        line: '#352d55',
        text: '#e6e1f5',
        muted: '#9b93b8',
        accent: '#4fd1c5',
        good: '#6ccf8e',
        warn: '#e8b34a',
        bad: '#ef5f6c',
        pc: '#7ab0ff',
        npc: '#d08cf0',
        monster: '#ff9f5a',
      },
      bodyFont: 'Segoe UI',
      headingFont: 'MedievalSharp',
      fontSize: 14,
      radius: 10,
    },
  },
  {
    id: 'contrast',
    name: 'High contrast',
    theme: {
      colors: {
        bg: '#000000',
        surface: '#0a0a0a',
        surface2: '#1f1f1f',
        line: '#8a8a8a',
        text: '#ffffff',
        muted: '#d0d0d0',
        accent: '#ffd400',
        good: '#4cff7a',
        warn: '#ffd400',
        bad: '#ff6b6b',
        pc: '#6cc4ff',
        npc: '#e39bff',
        monster: '#ffa64d',
      },
      bodyFont: 'Segoe UI',
      headingFont: 'Segoe UI',
      fontSize: 16,
      radius: 4,
    },
  },
]

export const DEFAULT_THEME: Theme = PRESETS[0].theme

const HEX = /^#[0-9a-f]{6}$/i

export function isHex(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value)
}

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two colors, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Near-black or white, whichever reads better on the given background. */
export function inkFor(bg: string): string {
  const dark = '#14110a'
  return contrastRatio(bg, dark) >= contrastRatio(bg, '#ffffff') ? dark : '#ffffff'
}

export function isDarkColor(hex: string): boolean {
  return luminance(hex) < 0.2
}

/** Pairs of colors that are read together, checked so the panel can warn about unreadable choices. */
export const CONTRAST_CHECKS: { fg: keyof ThemeColors; bg: keyof ThemeColors; label: string; min: number }[] = [
  { fg: 'text', bg: 'bg', label: 'Text on background', min: 4.5 },
  { fg: 'text', bg: 'surface', label: 'Text on panels', min: 4.5 },
  { fg: 'text', bg: 'surface2', label: 'Text on buttons', min: 4.5 },
  { fg: 'muted', bg: 'surface', label: 'Secondary text on panels', min: 3 },
  { fg: 'accent', bg: 'surface', label: 'Accent on panels', min: 3 },
  { fg: 'bad', bg: 'surface', label: 'Danger on panels', min: 3 },
]

export function contrastProblems(colors: ThemeColors) {
  return CONTRAST_CHECKS.map((c) => ({ ...c, ratio: contrastRatio(colors[c.fg], colors[c.bg]) })).filter(
    (c) => c.ratio < c.min,
  )
}

/** Keeps only characters that can appear in a font family name. */
export function cleanFontName(name: string): string {
  return name.replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60)
}

export function fontStack(name: string, generic: 'serif' | 'sans-serif'): string {
  const clean = cleanFontName(name)
  return clean ? `"${clean}", ${generic}` : generic
}

const clamp = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, Math.round(n)))

/** Builds a valid theme from untrusted input (saved data or an imported file), filling gaps from the default. */
export function sanitizeTheme(input: unknown): Theme | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Record<string, unknown>
  const rawColors = (raw.colors && typeof raw.colors === 'object' ? raw.colors : {}) as Record<string, unknown>
  const colors = { ...DEFAULT_THEME.colors }
  let validColors = 0
  for (const key of Object.keys(colors) as (keyof ThemeColors)[]) {
    if (isHex(rawColors[key])) {
      colors[key] = (rawColors[key] as string).toLowerCase()
      validColors++
    }
  }
  const font = (v: unknown, fallback: string) => (typeof v === 'string' && cleanFontName(v)) || fallback
  const num = (v: unknown, fallback: number, range: { min: number; max: number }) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, range) : fallback

  const theme: Theme = {
    colors,
    bodyFont: font(raw.bodyFont, DEFAULT_THEME.bodyFont),
    headingFont: font(raw.headingFont, DEFAULT_THEME.headingFont),
    fontSize: num(raw.fontSize, DEFAULT_THEME.fontSize, FONT_SIZE),
    radius: num(raw.radius, DEFAULT_THEME.radius, RADIUS),
  }
  // Reject things that clearly are not a theme at all.
  const looksLikeTheme =
    validColors > 0 || typeof raw.bodyFont === 'string' || typeof raw.fontSize === 'number'
  return looksLikeTheme ? theme : null
}

export function themesEqual(a: Theme, b: Theme): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
