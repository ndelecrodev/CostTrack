/**
 * The app never uses Supabase Realtime (no subscriptions, no live channels), but supabase-js
 * always bundles it. vite.config.ts points `@supabase/realtime-js` here so that code (~50 kB) is
 * not shipped. If a feature ever needs Realtime, remove the alias in vite.config.ts.
 */
export class RealtimeClient {
  setAuth(): void {}
  channel(): never {
    throw new Error('Realtime is not available in this build.')
  }
  getChannels(): unknown[] {
    return []
  }
  removeChannel(): Promise<string> {
    return Promise.resolve('ok')
  }
  removeAllChannels(): Promise<string[]> {
    return Promise.resolve([])
  }
  disconnect(): void {}
}
