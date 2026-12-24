export type LastResponseAt = number | null

declare module 'claude-code' {
  interface PluginState {
    'usage-5h': { lastResponseAt: LastResponseAt }
  }
}
