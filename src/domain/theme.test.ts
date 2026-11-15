import { describe, expect, it } from 'vitest'
import {
  DEFAULT_THEME,
  PRESETS,
  cleanFontName,
  contrastProblems,
  contrastRatio,
  fontStack,
  inkFor,
  sanitizeTheme,
} from './theme'

describe('color math', () => {
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1)
  })

  it('picks readable ink for a background', () => {
    expect(inkFor('#ffd400')).toBe('#14110a')
    expect(inkFor('#2f6fde')).toBe('#ffffff')
  })
})

describe('presets', () => {
  it.each(PRESETS.map((p) => [p.name, p.theme] as const))('%s is readable and valid', (_, theme) => {
    expect(contrastProblems(theme.colors)).toEqual([])
    expect(sanitizeTheme(theme)).toEqual(theme)
  })
})

describe('sanitizeTheme', () => {
  it('rejects things that are not themes', () => {
    for (const bad of [null, 42, 'theme', [], {}, { foo: 1 }]) expect(sanitizeTheme(bad)).toBeNull()
  })

  it('fills gaps from the default and drops invalid values', () => {
    const t = sanitizeTheme({ colors: { bg: '#ABCDEF', text: 'red', line: '#12' }, fontSize: 'big' })!
    expect(t.colors.bg).toBe('#abcdef')
    expect(t.colors.text).toBe(DEFAULT_THEME.colors.text)
    expect(t.colors.line).toBe(DEFAULT_THEME.colors.line)
    expect(t.fontSize).toBe(DEFAULT_THEME.fontSize)
  })

  it('clamps sizes', () => {
    expect(sanitizeTheme({ fontSize: 400, radius: -3 })).toMatchObject({ fontSize: 22, radius: 0 })
  })

  it('strips characters that could break out of a CSS value', () => {
    expect(cleanFontName('Comic Sans"; background:url(x)')).toBe('Comic Sans backgroundurlx')
    expect(sanitizeTheme({ bodyFont: '";{}' })!.bodyFont).toBe(DEFAULT_THEME.bodyFont)
    expect(fontStack('IM Fell English', 'serif')).toBe('"IM Fell English", serif')
    expect(fontStack('', 'serif')).toBe('serif')
  })
})
