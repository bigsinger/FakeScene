import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
export async function getFile(page: Page, name: string) {
  const [d] = await Promise.all([page.waitForEvent('download'), button(page, name).click()])
  return readFileSync(await d.path())
}
