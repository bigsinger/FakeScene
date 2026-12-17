import { test as runner } from '@playwright/test'
import { createServer } from 'vite'
export { expect } from '@playwright/test'
export const test = runner.extend<object, { origin: string }>({
  origin: [
    async ({ browserName }, use) => {
      void browserName
      const server = await createServer({
        server: { port: 0, host: '127.0.0.1', hmr: false },
        logLevel: 'error',
      })
      await server.listen()
      try {
        await use(server.resolvedUrls!.local[0])
      } finally {
        await server.close()
      }
    },
    { scope: 'worker' },
  ],
  baseURL: async ({ origin }, use) => use(origin),
})
