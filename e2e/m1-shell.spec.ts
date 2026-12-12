import { expect, test } from '@playwright/test'

const browserErrors = new WeakMap<import('@playwright/test').Page, { console: string[]; page: string[] }>()

test.beforeEach(async ({ page }) => {
  const errors = { console: [] as string[], page: [] as string[] }
  browserErrors.set(page, errors)
  page.on('console', (message) => { if (message.type() === 'error') errors.console.push(message.text()) })
  page.on('pageerror', (error) => errors.page.push(error.message))
})

test.afterEach(async ({ page }) => {
  const layout = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }))
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth)
  const errors = browserErrors.get(page)
  expect(errors?.console ?? []).toEqual([])
  expect(errors?.page ?? []).toEqual([])
})

test('C1 onboarding, theme persistence, navigation, screenshots and responsive layout', async ({ page }, testInfo) => {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.addInitScript(() => localStorage.setItem('lifeos.ui.theme', 'dark'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome to your space.' })).toBeVisible()
  await expect(page.getByLabel('Daily active window starts')).toHaveValue('05:00')
  await expect(page.getByLabel('Daily active window ends')).toHaveValue('22:00')
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: testInfo.outputPath('m1-onboarding-step1.png'), fullPage: true })

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Record your starting balance.' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Your workspace is ready.' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: testInfo.outputPath('m1-onboarding-step3.png'), fullPage: true })
  await page.getByRole('button', { name: 'Confirm defaults and finish' }).click()

  await expect(page.getByRole('heading', { name: 'Make room for what matters.' })).toBeVisible()
  await expect(page.getByText('No plans for today yet.')).toBeVisible()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lifeos.ui.theme'))).toBe('light')
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: testInfo.outputPath(`m1-overview-${testInfo.project.name}.png`), fullPage: true })

  await page.getByRole('link', { name: /Settings/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible()
  await expect(page.getByLabel('Daily planning starts')).toHaveValue('05:00')
  await expect(page.getByLabel('Daily planning ends')).toHaveValue('22:00')
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: testInfo.outputPath('m1-settings-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lifeos.ui.theme'))).toBe('dark')
  await page.screenshot({ path: testInfo.outputPath('m1-settings-dark.png'), fullPage: true })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/dark/)

  if (testInfo.project.name === 'mobile-390') {
    await page.getByRole('button', { name: 'More' }).click()
    await expect(page.getByRole('link', { name: 'Goals' })).toBeVisible()
    await page.getByRole('link', { name: 'Goals' }).click()
    await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(page.getByRole('dialog', { name: 'Navigation drawer' })).toBeVisible()
    await page.getByRole('link', { name: 'Planning' }).last().click()
    await expect(page.getByRole('heading', { name: 'Planning', exact: true })).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Navigation drawer' })).toHaveCount(0)
  }

  await expectNoHorizontalOverflow(page)
  expect(consoleErrors).toEqual([])
  expect(pageErrors).toEqual([])
})

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const layout = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }))
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth)
}

test('head pre-paint theme initialization handles light, dark, system, missing, and invalid preferences', async ({ page }) => {
  await page.route('**/src/main.tsx', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }))
  const cases: Array<{ value: string | null; system: 'light' | 'dark'; expectedDark: boolean }> = [
    { value: 'light', system: 'dark', expectedDark: false },
    { value: 'dark', system: 'light', expectedDark: true },
    { value: 'system', system: 'dark', expectedDark: true },
    { value: null, system: 'dark', expectedDark: false },
    { value: 'unsupported', system: 'dark', expectedDark: false },
  ]
  for (const scenario of cases) {
    await page.emulateMedia({ colorScheme: scenario.system })
    await page.addInitScript((value) => {
      if (value === null) localStorage.removeItem('lifeos.ui.theme')
      else localStorage.setItem('lifeos.ui.theme', value)
    }, scenario.value)
    await page.goto('/')
    if (scenario.expectedDark) await expect(page.locator('html')).toHaveClass(/dark/)
    else await expect(page.locator('html')).not.toHaveClass(/dark/)
  }
})

test('skip setup at first launch uses defaults and persists after reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Skip Setup (Use Defaults)' }).click()
  await expect(page.getByRole('heading', { name: 'Make room for what matters.' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Make room for what matters.' })).toBeVisible()
})
