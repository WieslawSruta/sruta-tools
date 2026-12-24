import type { EngineInterface, Register, SessionPromptCache, SessionRateLimit, Timer } from 'claude-code'

const BAR_WIDTH = 6
// while the cache is warm the countdown moves every second
const LIVE_TICK_MS = 1_000
// with no countdown running, the band only shows whole minutes
const IDLE_TICK_MS = 60_000
const CACHE_TTL_MS = { '5m': 5 * 60_000, '1h': 60 * 60_000 }
// from this share of a rate-limit window used, the window shows red
const LIMIT_WARN_PERCENT = 80

export type Tone = 'success' | 'warning' | 'error'

// one piece of the band; without a tone it is drawn dim
export type Part = { text: string; tone?: Tone }

export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000))
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  const m = minutes % 60
  if (d > 0) return `${d}d ${h}h`
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function formatWindow(label: string, w: SessionRateLimit | undefined, now: number): Part | undefined {
  if (!w) return undefined

  const resetsAt = w.resetsAt ? Date.parse(w.resetsAt) : NaN
  if (!Number.isNaN(resetsAt) && resetsAt <= now) return { text: `${label} odnowiony` }

  const pct = Math.min(100, w.percentUsed)
  const filled = Math.round((pct / 100) * BAR_WIDTH)
  const bar = '█'.repeat(filled) + '░'.repeat(BAR_WIDTH - filled)
  const reset = Number.isNaN(resetsAt) ? '' : ` reset ${formatDuration(resetsAt - now)}`
  const text = `${label} ${bar} ${w.percentUsed}%${reset}`
  return w.percentUsed >= LIMIT_WARN_PERCENT ? { text, tone: 'error' } : { text }
}

export function formatParts(limits: readonly SessionRateLimit[], cache: SessionPromptCache | undefined, now: number): Part[] {
  return [
    formatWindow('5h', limits.find(l => l.kind === 'five_hour'), now),
    formatWindow('7d', limits.find(l => l.kind === 'seven_day'), now),
    formatCache(cache, now),
  ].filter(p => p !== undefined)
}

export function formatCache(cache: SessionPromptCache | undefined, now: number): Part | undefined {
  if (cache?.expiresAt === undefined) return undefined
  const left = cache.expiresAt - now
  if (left <= 0) return { text: `cache ${cache.ttl} wygasł (${formatDuration(-left)} temu)`, tone: 'error' }
  return {
    text: `cache ${cache.ttl}: zostało ${formatCountdown(left)}`,
    // the last sixth of its life: 10 minutes of 1h, 50 seconds of 5m
    tone: left <= CACHE_TTL_MS[cache.ttl] / 6 ? 'warning' : 'success',
  }
}

type Figures = { rateLimits: readonly SessionRateLimit[]; promptCache?: SessionPromptCache }

let limits: readonly SessionRateLimit[] = []
let cache: SessionPromptCache | undefined
let timer: Timer | undefined
let tickMs = 0

async function show($: EngineInterface, figures: Figures) {
  limits = figures.rateLimits
  cache = figures.promptCache
  $.ui.invalidate('ui.render')

  const isCounting = cache?.expiresAt !== undefined && cache.expiresAt > (await $.clock.now())
  const wantedMs = isCounting ? LIVE_TICK_MS : IDLE_TICK_MS
  if (timer && tickMs === wantedMs) return
  timer?.cancel()
  tickMs = wantedMs
  timer = $.clock.every(wantedMs, () => refresh($))
}

// the engine's own figures, read locally: no model request, no tokens
async function refresh($: EngineInterface) {
  await show($, await $.session.usage())
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  // raised after a response, and whenever the cache's lifetime or expiry moves
  on('session.measure', async ($, e, next) => {
    await show($, e)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const parts = formatParts(limits, cache, await $.clock.now())
    if (parts.length === 0) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    return (
      // one empty row keeps the band apart from the chat above
      <Box marginTop={1}>
        {parts.map((part, i) => [
          i > 0 && <Text dimColor>{' │ '}</Text>,
          part.tone ? <Text color={part.tone}>{part.text}</Text> : <Text dimColor>{part.text}</Text>,
        ])}
      </Box>
    )
  })
}
