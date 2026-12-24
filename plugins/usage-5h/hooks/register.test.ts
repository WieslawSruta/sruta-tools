import { test, expect } from 'claude-code/testing'
import { formatParts, formatWindow, formatCache, formatDuration } from './register'

const NOW = Date.parse('2026-10-09T10:00:00Z')
const MIN = 60_000

const limits = [
  { kind: 'seven_day', percentUsed: 41, resetsAt: '2026-10-12T14:00:00Z' },
  { kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-10-09T12:14:00Z' },
]

test('5h window: bar, percent and time to reset', () => {
  expect(formatWindow('5h', limits[1], NOW)).toEqual({ text: '5h █░░░░░ 23.5% reset 2h 14m' })
})

test('7d window shows days', () => {
  expect(formatWindow('7d', limits[0], NOW)).toEqual({ text: '7d ██░░░░ 41% reset 3d 4h' })
})

test('window past its reset says renewed', () => {
  expect(formatWindow('5h', { kind: 'five_hour', percentUsed: 90, resetsAt: '2026-10-09T09:00:00Z' }, NOW)).toEqual({ text: '5h odnowiony' })
})

test('parts: 5h, 7d, then cache', () => {
  expect(formatParts(limits, NOW - 12 * MIN, NOW).map(p => p.text)).toEqual([
    '5h █░░░░░ 23.5% reset 2h 14m',
    '7d ██░░░░ 41% reset 3d 4h',
    'cache 12m temu, zostało 48m',
  ])
  expect(formatParts([], null, NOW)).toEqual([])
})

test('a window at 80% or more is red, below stays dim', () => {
  expect(formatWindow('5h', { kind: 'five_hour', percentUsed: 80 }, NOW)?.tone).toBe('error')
  expect(formatWindow('7d', { kind: 'seven_day', percentUsed: 92.5 }, NOW)?.tone).toBe('error')
  expect(formatWindow('5h', { kind: 'five_hour', percentUsed: 79.9 }, NOW)?.tone).toBe(undefined)
})

test('cache: warm is green', () => {
  expect(formatCache(NOW - 12 * MIN, NOW)).toEqual({ text: 'cache 12m temu, zostało 48m', tone: 'success' })
})

test('cache: last 10 minutes are yellow', () => {
  expect(formatCache(NOW - 55 * MIN, NOW)?.tone).toBe('warning')
})

test('cache: expired is red', () => {
  expect(formatCache(NOW - 65 * MIN, NOW)).toEqual({ text: 'cache wygasł (1h 5m temu)', tone: 'error' })
})

test('cache: nothing before the first response', () => {
  expect(formatCache(null, NOW)).toBe(undefined)
})

test('durations round up to whole minutes', () => {
  expect(formatDuration(5 * MIN + 1)).toBe('6m')
})
