import type { TestBody } from 'claude-code/testing'
import { expect, mock, test } from 'claude-code/testing'

type On = Parameters<TestBody>[1]

/** `/name args` as the person types it at the prompt. */
const typed = (command: string, args: string) => ({
  command,
  args,
  origin: { kind: 'composer' as const },
  presentation: { isFullscreen: false, columns: 80 },
})

import { buildScene, nextSwitch, statusLine } from './register'

test('/matrix and /rain: on, off, bare toggles, anything else is refused', async () => {
  expect(nextSwitch(' ON ', false)).toBe(true)
  expect(nextSwitch('off', true)).toBe(false)
  expect(nextSwitch('', true)).toBe(false)
  expect(nextSwitch('', false)).toBe(true)
  expect(nextSwitch('maybe', true)).toBe(undefined)
})

/**
 * The engine beneath the mod: an in-memory clock, a record of what the mod drew, and `stored`,
 * the store file every thread shares, which a test writes to play another thread.
 */
function engine(on: On, stored: Record<string, unknown> = {}) {
  on('store.get', (_, e) => ({ value: stored[e.key] }))
  on('store.set', (_, e) => {
    stored[e.key] = e.value
    return { value: undefined }
  })
  const seen = { statuses: [] as (string | undefined)[], themeSets: 0, themeClears: 0, clock: mock.clock(on), stored }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.model', () => ({ value: 'm' }))
  on('session.usage', () => ({ value: { context: { window: 1000 }, rateLimits: [] } as never }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.status', (_, e) => {
    seen.statuses.push(e.text)
    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('theme.set', () => {
    seen.themeSets++
    return { value: { isDrawn: true, requestId: 't' } as never }
  })
  on('theme.clear', () => {
    seen.themeClears++
    return { value: { isDrawn: false } as never }
  })
  return seen
}

const TURN = { context: { window: 1000, tokens: 10, percent: 1 }, rateLimits: [], changed: ['context' as const] }

test('/matrix off clears the look, and a turn or /rain on does not bring it back', async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(seen.themeSets).toBe(1)

  await $.command.run(typed('matrix', 'off'))
  expect(seen.themeClears).toBe(1)
  expect(seen.statuses[seen.statuses.length - 1]).toBe(undefined)

  await $.session.measure(TURN)
  await $.command.run(typed('rain', 'on'))
  expect(seen.statuses[seen.statuses.length - 1]).toBe(undefined)
  expect(seen.themeSets).toBe(1)
})

test('stored off: a new session sets no theme or status, and /matrix on keeps the rain choice', async ($, on) => {
  const seen = engine(on, { matrix: false, rain: false })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.measure(TURN)
  expect(seen.themeSets).toBe(0)
  expect(seen.themeClears).toBe(0)
  expect(seen.statuses.length).toBe(0)
  // The sync tick never clears a look this thread didn't draw (it may be another plugin's).
  await seen.clock.advance(5_000)
  expect(seen.themeClears).toBe(0)

  await $.command.run(typed('matrix', 'on'))
  expect(seen.themeSets).toBe(1)
  expect(seen.statuses.length).toBe(1)
})

test("another thread's /matrix off and on reach this thread within a tick", async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(seen.themeSets).toBe(1)

  // Another thread writes the shared switch.
  seen.stored.matrix = false
  await seen.clock.advance(2_500)
  expect(seen.themeClears).toBe(1)
  expect(seen.statuses[seen.statuses.length - 1]).toBe(undefined)
  await seen.clock.advance(5_000)
  expect(seen.themeClears).toBe(1)

  seen.stored.matrix = true
  await seen.clock.advance(2_500)
  expect(seen.themeSets).toBe(2)
  expect(seen.statuses[seen.statuses.length - 1] !== undefined).toBe(true)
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
