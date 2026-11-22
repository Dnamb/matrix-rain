import { expect, test } from 'claude-code/testing'

import { buildScene, nextRain, statusLine } from './register'

test('/rain on, off, bare toggles, anything else is refused', async () => {
  expect(nextRain(' ON ', false)).toBe(true)
  expect(nextRain('off', true)).toBe(false)
  expect(nextRain('', true)).toBe(false)
  expect(nextRain('', false)).toBe(true)
  expect(nextRain('maybe', true)).toBe(undefined)
})

// Each column's -delay, keyed by class, plus its duration.
const delays = (svg: string) =>
  [...svg.matchAll(/\.u(\d+)\{animation:f\d ([\d.]+)s linear -([\d.]+)s infinite\}/g)].map(m => ({ dur: Number(m[2]), delay: Number(m[3]) }))

test('a redraw continues the rain where the last image left it', async () => {
  const a = delays(buildScene(1_000_000))
  const b = delays(buildScene(1_000_000 + 1_700))
  expect(a.length > 0 && a.length === b.length).toBe(true)
  // 1.7 s later every column sits 1.7 s further into its own cycle (to the 0.01 s the markup rounds to).
  const off = a.filter((c, i) => {
    const want = (c.delay + 1.7) % c.dur
    const gap = Math.abs((b[i]?.delay ?? Infinity) - want)
    return Math.min(gap, c.dur - gap) > 0.011
  })
  expect(off.length).toBe(0)
  expect(buildScene(5_000).length < 131_072).toBe(true)
})

test('status line formats context, cost and limits', async () => {
  const line = statusLine(
    'claude-opus-5-5',
    { tokens: 170_000, window: 200_000, percent: 85 },
    [{ kind: 'five_hour', percentUsed: 23.5 }, { kind: 'seven_day', percentUsed: 7 }],
    { usd: 1.234 },
  )
  expect(line).toBe('⚠ ctx ▰▰▰▰▰▰▰▰▰▱ 85%  ·  170k/200k (30k free)  ·  claude-opus-5-5  ·  $1.23  ·  5h 23.5%  ·  7d 7%')
})

test('status line before the first response', async () => {
  expect(statusLine('m', { window: 1_000_000 }, [])).toBe('ctx ▱▱▱▱▱▱▱▱▱▱ 0%  ·  —/1.0M  ·  m')
})
