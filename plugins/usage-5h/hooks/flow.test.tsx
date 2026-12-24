import { test, expect, mock } from 'claude-code/testing'

const usage = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'm' }

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a main-thread response puts the cache timer in the band (${surface})`, async ($, on) => {
    mock.clock(on)
    on('turn.step', async function* ($, e) {
      return { turnId: e.turnId, index: e.index, answer: 'hi', toolUses: [], stopReason: 'end_turn', usage }
    })

    for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'm', messageCount: 1 })) { /* drain */ }

    const band = await $.ui.mount({ plugin: 'usage-5h', surface, component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} } })
    expect((await band.find({ type: 'Text', text: 'cache 0m temu' }))?.props.color).toBe('success')
  })
}
