import { test, expect } from 'claude-code/testing'
import { asLine, formatParts, formatWindow, formatCache, formatCountdown, formatDuration } from './register'

const NOW = Date.parse('2026-10-09T10:00:00Z')
const MIN = 60_000
const hour = (left: number) => ({ isWarm: left > 0, expiresAt: NOW + left, ttl: '1h' as const })
const five = (left: number) => ({ isWarm: left > 0, expiresAt: NOW + left, ttl: '5m' as const })

const limits = [
  { kind: 'seven_day', percentUsed: 41, resetsAt: '2026-10-12T14:00:00Z' },
  { kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-10-09T12:14:00Z' },
]

test('5h window: bar, percent and time to reset', () => {
  const part = formatWindow('5h', limits[1], NOW)
  expect(part).toEqual({ text: '23.5% reset 2h 14m', gauge: { label: '5h', percent: 23.5 } })
  expect(asLine(part!)).toBe('5h █░░░░░ 23.5% reset 2h 14m')
})

test('7d window shows days', () => {
  expect(asLine(formatWindow('7d', limits[0], NOW)!)).toBe('7d ██░░░░ 41% reset 3d 4h')
})

test('window past its reset says renewed', () => {
  expect(formatWindow('5h', { kind: 'five_hour', percentUsed: 90, resetsAt: '2026-10-09T09:00:00Z' }, NOW)).toEqual({ text: '5h odnowiony' })
})

test('parts: 5h, 7d, then cache', () => {
  expect(formatParts(limits, hour(48 * MIN), NOW).map(asLine)).toEqual([
    '5h █░░░░░ 23.5% reset 2h 14m',
    '7d ██░░░░ 41% reset 3d 4h',
    'cache 1h: zostało 48:00',
  ])
  expect(formatParts([], undefined, NOW)).toEqual([])
})

test('a window at 80% or more is red, below stays dim', () => {
  expect(formatWindow('5h', { kind: 'five_hour', percentUsed: 80 }, NOW)?.tone).toBe('error')
  expect(formatWindow('7d', { kind: 'seven_day', percentUsed: 92.5 }, NOW)?.tone).toBe('error')
  expect(formatWindow('5h', { kind: 'five_hour', percentUsed: 79.9 }, NOW)?.tone).toBe(undefined)
})

test('cache: names its kind and counts down in seconds', () => {
  expect(formatCache(hour(48 * MIN - 1000), NOW)).toEqual({ text: 'cache 1h: zostało 47:59', tone: 'success' })
  expect(formatCache(five(4 * MIN + 5000), NOW)).toEqual({ text: 'cache 5m: zostało 4:05', tone: 'success' })
})

test('cache: the last sixth of its life is yellow', () => {
  expect(formatCache(hour(10 * MIN), NOW)?.tone).toBe('warning')
  expect(formatCache(five(50_000), NOW)?.tone).toBe('warning')
  expect(formatCache(five(51_000), NOW)?.tone).toBe('success')
})

test('cache: expired is red', () => {
  expect(formatCache(hour(-5 * MIN), NOW)).toEqual({ text: 'cache 1h wygasł (5m temu)', tone: 'error' })
})

test('cache: nothing while nothing is cached', () => {
  expect(formatCache(undefined, NOW)).toBe(undefined)
  expect(formatCache({ isWarm: false, ttl: '1h' }, NOW)).toBe(undefined)
})

test('countdown shows minutes and seconds', () => {
  expect(formatCountdown(60 * MIN)).toBe('60:00')
  expect(formatCountdown(999)).toBe('0:01')
})

test('durations round up to whole minutes', () => {
  expect(formatDuration(5 * MIN + 1)).toBe('6m')
})
