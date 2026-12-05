import type { EngineInterface, Register, SessionContextUsage, SessionCost, SessionRateLimit, ThemeSetArgs, Timer } from 'claude-code'

import { makeColors } from './make-colors.js'

// ---------- Look: phosphor green on near-black (dark only, it's the Matrix) ----------

const { theme, problems } = makeColors({
  label: 'Matrix',
  only: 'dark',
  roles: { accent: '#00ff41', danger: '#ff4040', success: '#8cff5a', warning: '#e6c229', pro: '#3fe0c5' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#020a04',
        'surface-1': '#06120a',
        'surface-2': '#0a1a0e',
        'surface-3': '#0e2013',
        'text-primary': '#d4ffd9',
        'text-secondary': '#9ee8a8',
        'text-muted': '#6cbf78',
      },
    },
  },
})

// ---------- Scene: digital rain, pure SVG + CSS (no script runs in the backdrop) ----------

const W = 1600
const H = 1000
const STEP = 24 // glyph pitch inside a column
const LEN = 28 // glyphs per falling column
const SLOT = 26 // column spacing
const TEMPLATES = 16 // distinct glyph strings, reused via <use>
// Half-width katakana, digits and a few symbols. No < > & so the markup needs no escaping.
const GLYPHS = 'ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ0123456789Z:.=*+-¦|'
const FONT = "'MS Gothic','Hiragino Kaku Gothic ProN','Noto Sans Mono CJK JP',monospace"

// Three depth layers: far ones smaller, dimmer and slower (parallax).
const LAYERS = [
  { scale: 0.55, opacity: 0.3, density: 0.4, dur: [14, 24] },
  { scale: 0.8, opacity: 0.55, density: 0.4, dur: [9, 15] },
  { scale: 1.15, opacity: 0.9, density: 0.3, dur: [6, 10] },
] as const

// The desktop stops an <img>'s SVG animation a few seconds in, so the Backdrop is redrawn every TICK_MS
// with a fresh image. Each redraw is phased from the wall clock, so the new image continues the old one.
const TICK_MS = 2500

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pick = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]

// Fixed once per load: every redraw must place the same columns at the same speeds.
const xs = Array(LEN).fill(0).join(' ')
const ys = Array.from({ length: LEN }, (_, i) => i * STEP).join(' ')
// Explicit x/y per glyph keeps variable-width glyphs stacked in one straight column.
const TEMPLATE_DEFS = Array.from(
  { length: TEMPLATES },
  (_, t) =>
    `<text id="c${t}" x="${xs}" y="${ys}" fill="url(#trail)" text-anchor="middle" font-size="22" font-family="${FONT}">` +
    `${Array.from({ length: LEN }, pick).join('')}</text>`,
).join('')

// Each layer falls from just above the top to just below the bottom in its own (scaled) units.
const KEYFRAMES = LAYERS.map(
  (l, i) =>
    `@keyframes f${i}{from{transform:translateY(-${LEN * STEP}px)}to{transform:translateY(${Math.ceil(H / l.scale) + STEP}px)}}`,
).join('')

type Column = { x: number; dur: number; phase: number; tpl: number }
const COLUMNS: Column[][] = LAYERS.map(l => {
  const cols: Column[] = []
  for (let x = SLOT / 2; x < W / l.scale; x += SLOT) {
    if (Math.random() > l.density) continue
    const dur = Number(rand(l.dur[0], l.dur[1]).toFixed(1))
    cols.push({ x, dur, phase: rand(0, dur), tpl: Math.floor(Math.random() * TEMPLATES) })
  }
  return cols
})

/** The rain as it stands at `nowMs`: each column's negative delay puts it where the wall clock says. */
export function buildScene(nowMs: number): string {
  const t = nowMs / 1000
  // Animations live in <style> as class rules: the desktop's SVG scrub strips inline style="" attributes.
  const rules: string[] = []
  const layers = LAYERS.map((l, i) => {
    const cols = (COLUMNS[i] ?? []).map(c => {
      const n = rules.length
      const delay = ((t + c.phase) % c.dur).toFixed(2)
      rules.push(`.u${n}{animation:f${i} ${c.dur}s linear -${delay}s infinite}`)
      return `<g class="r u${n}"><use href="#c${c.tpl}" x="${c.x}"/></g>`
    })
    return `<g transform="scale(${l.scale})" opacity="${l.opacity}">${cols.join('')}</g>`
  }).join('')
  const keyframes = KEYFRAMES
  const columns = TEMPLATE_DEFS

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
    `<style>${keyframes}${rules.join('')}.r{will-change:transform}` +
    `@media (prefers-reduced-motion:reduce){.r{animation-play-state:paused}}</style>` +
    `<defs>` +
    // Trail: transparent tail -> green body -> near-white leading glyph at the bottom.
    `<linearGradient id="trail" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#00ff41" stop-opacity="0"/>` +
    `<stop offset=".55" stop-color="#00b82e" stop-opacity=".55"/>` +
    `<stop offset=".93" stop-color="#39ff6a"/>` +
    `<stop offset="1" stop-color="#eaffea"/>` +
    `</linearGradient>` +
    `<radialGradient id="vig" cx=".5" cy=".5" r=".75">` +
    `<stop offset=".55" stop-color="#000" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#000" stop-opacity=".75"/>` +
    `</radialGradient>` +
    columns +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="#010a03"/>` +
    layers +
    `<rect width="${W}" height="${H}" fill="url(#vig)"/>` +
    `</svg>`
  )
}

let tick: Timer | undefined

const LOOK: ThemeSetArgs = {
  colors: theme,
  // Dark green frosted glass keeps the chat readable over the rain.
  backdrop: { scene: 'rain', glass: { blur: 10, tint: '#020c05', opacity: 0.72 } },
}

// ---------- /matrix on|off: the whole look; /rain on|off: the backdrop alone. Both remembered. ----------

const LOOK_KEY = 'matrix'
const RAIN_KEY = 'rain'

/** What `/matrix <args>` or `/rain <args>` asks for: on, off, or (no args) the opposite of now; undefined for anything else. */
export function nextSwitch(args: string, isOn: boolean): boolean | undefined {
  const word = args.trim().toLowerCase()
  return word === '' ? !isOn : word === 'on' ? true : word === 'off' ? false : undefined
}

// Never stored means on, so existing installs keep the look.
const isSwitchOn = async ($: EngineInterface, key: string) => (await $.store.get(key)) !== false

// What this thread shows now. Module state, so a hot reload starts it over at nothing shown.
let shown = { look: false, rain: false }

/**
 * Brings this thread in line with the saved switches, which every thread shares.
 * Without `force` it clears only a look this thread drew, so another plugin's theme is never wiped.
 */
async function follow($: EngineInterface, force = false): Promise<void> {
  const look = await isSwitchOn($, LOOK_KEY)
  const rain = look && (await isSwitchOn($, RAIN_KEY))
  if (!force && look === shown.look && rain === shown.rain) return
  if (look) {
    await $.theme.set(rain ? LOOK : { colors: theme })
    if (!shown.look) await paintStatus($)
  } else {
    $.ui.status(undefined)
    await $.theme.clear() // resolves isDrawn: false, the expected answer
  }
  shown = { look, rain }
}

// ---------- Status line: context window, model, cost, rate limits ----------

const LIMIT_LABEL: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: 'spend' }

const short = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`

const bar = (pct: number, width = 10) => {
  const filled = Math.min(width, Math.max(0, Math.round((pct / 100) * width)))
  return '▰'.repeat(filled) + '▱'.repeat(width - filled)
}

/** One status line from the engine's usage figures. Pure, so the test can pin its format. */
export function statusLine(
  model: string,
  ctx: SessionContextUsage,
  limits: readonly SessionRateLimit[],
  cost?: SessionCost,
): string {
  const pct = ctx.percent ?? 0
  const used = ctx.tokens === undefined ? '—' : short(ctx.tokens)
  const free = ctx.tokens === undefined ? '' : ` (${short(Math.max(0, ctx.window - ctx.tokens))} free)`
  const parts = [`${pct >= 80 ? '⚠ ' : ''}ctx ${bar(pct)} ${pct}%`, `${used}/${short(ctx.window)}${free}`, model]
  if (cost !== undefined) parts.push(`$${cost.usd.toFixed(2)}`)
  for (const l of limits) parts.push(`${LIMIT_LABEL[l.kind] ?? l.kind} ${l.percentUsed}%`)
  return parts.join('  ·  ')
}

async function paintStatus($: EngineInterface): Promise<void> {
  try {
    const u = await $.session.usage()
    $.ui.status(statusLine(await $.session.model(), u.context, u.rateLimits, u.cost))
  } catch {
    $.ui.status('ctx: waiting for first response')
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // Off: shown starts at nothing, so follow sets nothing and clears nothing (no wiping another plugin's theme).
    await follow($)
    if (shown.look) {
      const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
      if (unpainted !== undefined) $.ui.toast(unpainted)
    }
    // One timer per thread: redraws the rain, and picks up /matrix or /rain typed in another thread.
    // ponytail: reads the store every tick; swap for a store-change event if the engine gains one.
    tick?.cancel()
    tick = $.clock.every(TICK_MS, () => {
      // Only Backdrop has a ui.render matcher here, so this redraws just the rain.
      if (shown.rain) $.ui.invalidate('ui.render')
      follow($).catch(() => {}) // a failed read is retried next tick
    })
    await $.command.register({ name: 'matrix', description: 'Whole Matrix look (theme, rain, status line): /matrix on, /matrix off, or /matrix to toggle' })
    await $.command.register({ name: 'rain', description: 'Matrix rain backdrop: /rain on, /rain off, or /rain to toggle' })
    return next(e)
  })

  // Pushed after every turn (and when a rate-limit window moves), so no polling.
  on('session.measure', async ($, e, next) => {
    try {
      if (shown.look) $.ui.status(statusLine(await $.session.model(), e.context, e.rateLimits, e.cost))
    } catch {
      // Keep the last good line rather than blanking it.
    }
    return next(e)
  })

  on('command.run', { command: 'matrix' }, async ($, e) => {
    const isOn = nextSwitch(e.args, await isSwitchOn($, LOOK_KEY))
    if (isOn === undefined) return { text: 'Usage: /matrix on, /matrix off, or /matrix to toggle' }
    try {
      await $.store.set(LOOK_KEY, isOn)
      // Typed here, so this thread acts even on a look it didn't draw (say, one left over from before a reload).
      await follow($, true)
    } catch (err) {
      return { text: `Could not switch the Matrix look ${isOn ? 'on' : 'off'}: ${String(err)}` }
    }
    return {
      text: isOn
        ? 'Matrix look on, here and in your other open threads.'
        : 'Matrix look off, here and in your other open threads: theme, rain and status line cleared. /matrix on brings them back.',
    }
  })

  on('command.run', { command: 'rain' }, async ($, e) => {
    // /rain sets the theme, so it must not bring the look back while /matrix has it off.
    if (!(await isSwitchOn($, LOOK_KEY))) return { text: 'The Matrix look is off. Run /matrix on first.' }
    const isOn = nextSwitch(e.args, await isSwitchOn($, RAIN_KEY))
    if (isOn === undefined) return { text: 'Usage: /rain on, /rain off, or /rain to toggle' }
    try {
      await $.store.set(RAIN_KEY, isOn)
      await follow($)
    } catch (err) {
      return { text: `Could not switch the rain ${isOn ? 'on' : 'off'}: ${String(err)}` }
    }
    return { text: isOn ? 'Matrix rain on.' : 'Matrix rain off. The theme and status line stay; /matrix off turns those off too.' }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.plugin !== $.plugin.name) {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)
    // Image mode, not isInteractive: the desktop's sandboxed frame stalls its CSS animation after a scroll.
    return <Svg source={buildScene(Date.now())} alt="Green digital rain falling down the screen" />
  })
}
