import { test, expect, mock } from 'claude-code/testing'
import type { On, SessionPromptCache, SessionRateLimit } from 'claude-code'

const MIN = 60_000
const props = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} }

// the engine beneath the mod: its cache figures, how often they are read, and any model request
function engine(on: On, promptCache?: SessionPromptCache, rateLimits: SessionRateLimit[] = []) {
  const state = { promptCache, reads: 0, modelCalls: 0 }
  on('session.usage', () => {
    state.reads += 1
    return { value: { startedAt: 0, context: { window: 200_000 }, rateLimits, promptCache: state.promptCache } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('model.complete', (_, _e, next) => { state.modelCalls += 1; return next(_e) })
  on('model.fork', (_, _e, next) => { state.modelCalls += 1; return next(_e) })
  return state
}
const START = { cwd: '/x', surface: 'desktop', isInteractive: true } as const

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a resumed session shows its cache at once and ticks every second (${surface})`, async ($, on) => {
    const clock = mock.clock(on)
    engine(on, { isWarm: true, expiresAt: 40 * MIN, ttl: '1h' })
    await $.session.start(START)
    const band = await $.ui.mount({ plugin: 'usage-5h', surface, component: 'AbovePrompt', props })
    expect(await band.find({ type: 'Text', text: 'cache 1h: zostało 40:00' })).toBeDefined()
    await clock.advance(1000)
    expect(await band.find({ type: 'Text', text: 'cache 1h: zostało 39:59' })).toBeDefined()
  })
}

test('a 5m cache counts from five minutes, expires, and only then stops ticking every second', async ($, on) => {
  const clock = mock.clock(on)
  const state = engine(on, { isWarm: true, expiresAt: 5 * MIN, ttl: '5m' })
  await $.session.start(START)
  const band = await $.ui.mount({ plugin: 'usage-5h', surface: 'desktop', component: 'AbovePrompt', props })
  expect(await band.find({ type: 'Text', text: 'cache 5m: zostało 5:00' })).toBeDefined()
  await clock.advance(5 * MIN)
  expect((await band.find({ type: 'Text', text: 'cache 5m wygasł (0m temu)' }))?.props.color).toBe('error')
  const before = state.reads
  await clock.advance(10 * MIN)
  expect(state.reads - before).toBe(10)
  expect(state.modelCalls).toBe(0)
})

test('a renewal the engine reports restarts the countdown', async ($, on) => {
  const clock = mock.clock(on)
  const state = engine(on)
  await $.session.start(START)
  const band = await $.ui.mount({ plugin: 'usage-5h', surface: 'desktop', component: 'AbovePrompt', props })
  expect(await band.find({ type: 'Text' })).toBe(undefined)
  state.promptCache = { isWarm: true, expiresAt: clock.now() + 60 * MIN, ttl: '1h' }
  await $.session.measure({ context: { window: 200_000 }, rateLimits: [], promptCache: state.promptCache, changed: ['promptCache'] })
  await clock.advance(30 * MIN)
  expect(await band.find({ type: 'Text', text: 'cache 1h: zostało 30:00' })).toBeDefined()
  state.promptCache = { isWarm: true, expiresAt: clock.now() + 60 * MIN, ttl: '1h' }
  await clock.advance(1000)
  expect(await band.find({ type: 'Text', text: 'cache 1h: zostało 59:59' })).toBeDefined()
})

const week = (percentUsed: number): SessionRateLimit[] => [{ kind: 'seven_day', percentUsed }]

test('desktop draws the bar as an even box, filled to the percent', async ($, on) => {
  mock.clock(on)
  engine(on, undefined, week(41))
  await $.session.start(START)
  const band = await $.ui.mount({ plugin: 'usage-5h', surface: 'desktop', component: 'AbovePrompt', props })
  const boxes = (await band.findAll({ type: 'Box' })).map(b => b.props)
  const track = boxes.find(p => p.backgroundColor === 'promptBorder')
  const fill = boxes.find(p => p.backgroundColor === 'text')
  expect(fill?.width).toBe('41%')
  expect(fill?.height).toBe(track?.height)
  expect(await band.find({ type: 'Text', text: '41%' })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /[█░]/ })).toBe(undefined)
})

test('desktop fills the bar red from 80% and never past its end', async ($, on) => {
  mock.clock(on)
  engine(on, undefined, week(104))
  await $.session.start(START)
  const band = await $.ui.mount({ plugin: 'usage-5h', surface: 'desktop', component: 'AbovePrompt', props })
  const fill = (await band.findAll({ type: 'Box' })).map(b => b.props).find(p => p.backgroundColor === 'error')
  expect(fill?.width).toBe('100%')
})

test('the terminal keeps the bar of characters', async ($, on) => {
  mock.clock(on)
  engine(on, undefined, week(41))
  await $.session.start(START)
  const band = await $.ui.mount({ plugin: 'usage-5h', surface: 'terminal', component: 'AbovePrompt', props })
  expect(await band.find({ type: 'Text', text: '7d ██░░░░ 41%' })).toBeDefined()
})
