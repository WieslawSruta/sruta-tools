import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionRateLimit } from 'claude-code'

const BAR_WIDTH = 6
// prompt cache TTL of this session's requests (1h; 5m when usage goes into overage)
const CACHE_TTL_MS = 60 * 60_000
// under this much time left the cache shows as about to expire
const CACHE_WARN_MS = 10 * 60_000
// from this share of a rate-limit window used, the window shows red
const LIMIT_WARN_PERCENT = 80

const lastResponseAt = atom({ plugin: 'usage-5h', key: 'lastResponseAt' } as const, null)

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

export function formatParts(limits: readonly SessionRateLimit[], lastAt: number | null, now: number): Part[] {
  return [
    formatWindow('5h', limits.find(l => l.kind === 'five_hour'), now),
    formatWindow('7d', limits.find(l => l.kind === 'seven_day'), now),
    formatCache(lastAt, now),
  ].filter(p => p !== undefined)
}

export function formatCache(lastAt: number | null, now: number): Part | undefined {
  if (lastAt === null) return undefined
  const ago = now - lastAt
  const left = CACHE_TTL_MS - ago
  if (left <= 0) return { text: `cache wygasł (${formatDuration(ago)} temu)`, tone: 'error' }
  return {
    text: `cache ${formatDuration(ago)} temu, zostało ${formatDuration(left)}`,
    tone: left <= CACHE_WARN_MS ? 'warning' : 'success',
  }
}

let limits: readonly SessionRateLimit[] = []

function redraw($: EngineInterface) {
  $.ui.invalidate('ui.render')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // the line moved from the status line to the band above the prompt
    $.ui.status(undefined)
    limits = (await $.session.usage()).rateLimits
    redraw($)
    $.clock.every(30_000, () => redraw($))
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    limits = e.rateLimits
    redraw($)
    return next(e)
  })

  // every main-thread model response refreshes the prompt cache
  on('turn.step', async function* ($, e, next) {
    const response = yield* next(e)
    if (e.agentId === undefined && response.usage !== null) {
      const now = await $.clock.now()
      await update($, lastResponseAt, () => now)
      redraw($)
    }
    return response
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const parts = formatParts(limits, await read($, lastResponseAt), await $.clock.now())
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
