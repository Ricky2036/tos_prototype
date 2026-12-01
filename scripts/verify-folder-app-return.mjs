import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const port = process.argv[2] || '8888'
const chrome = process.env.PLAYWRIGHT_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const output = process.env.ARTIFACT_DIR
const browser = await chromium.launch({ executablePath: existsSync(chrome) ? chrome : undefined })

try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 780 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.waitForFunction(() => window.__system && window.__home)
  await page.evaluate(() => document.fonts.ready)
  const folderId = await page.evaluate(() => {
    window.__system.unlock()
    return window.__home.createFolder(['app:phone', 'app:settings'], 0, 0)
  })
  assert.ok(folderId)
  const tile = page.locator(`[data-home-item="${folderId}"]`)
  const folder = page.locator('.folder-overlay')
  await tile.click()
  await page.locator('.folder-overlay.phase-open').waitFor()

  const appWindow = page.locator('.app-window')
  const indicator = page.locator('.home-indicator')
  for (const [id, swipe] of [['phone', false], ['settings', true]]) {
    const anchor = folder.locator(`[data-folder-app="${id}"] .app-icon-anchor`)
    const original = await anchor.boundingBox()
    await page.mouse.click(original.x + original.width / 2, original.y + original.height / 2)
    await page.locator(`.app-window[data-app-id="${id}"][data-phase="open"][data-content-ready="true"]`).waitFor()
    assert.equal(await folder.count(), 1, 'the expanded folder is still mounted behind the app')
    assert.equal(await folder.getAttribute('inert'), '')
    await page.evaluate((id) => {
      const frames = []
      window.__folderReturnFrames = frames
      const sample = () => {
        const app = document.querySelector('.app-window')
        const folder = document.querySelector('.folder-overlay')
        const icon = folder?.querySelector(`[data-folder-app="${id}"] .app-icon-anchor`)
        const rect = (element) => {
          const bounds = element?.getBoundingClientRect()
          return bounds && { x: bounds.x, y: bounds.y, width: bounds.width }
        }
        frames.push({
          phase: app?.dataset.phase,
          folder: folder?.classList.contains('phase-open'),
          window: rect(app),
          icon: rect(icon)
        })
        if (app?.dataset.appId === id) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }, id)

    if (swipe) {
      const bar = await indicator.boundingBox()
      const x = bar.x + bar.width / 2
      const y = bar.y + bar.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y - 145, { steps: 3 })
      await page.mouse.up()
    } else {
      await indicator.click()
    }

    await appWindow.waitFor({ state: 'detached' })
    assert.equal(await folder.getAttribute('inert'), null)
    const frames = await page.evaluate(() => window.__folderReturnFrames)
    const closing = frames.filter((frame) => ['closing', 'handoff'].includes(frame.phase))
    assert.ok(closing.length > 2, 'the existing Hero animation ran')
    assert.ok(closing.every((frame) => frame.folder), 'the destination folder remains expanded throughout the transition')
    const handoff = closing.findLast((frame) => frame.phase === 'handoff')
    assert.ok(handoff?.icon, `the live folder icon is available at Hero handoff: ${id}`)
    const { window: end, icon } = handoff
    assert.ok(Math.abs(end.x - icon.x) < 3 && Math.abs(end.y - icon.y) < 3 &&
      Math.abs(end.width - icon.width) < 3, `Hero lands on the expanded-folder icon: ${JSON.stringify({ id, end, icon, original })}`)
    assert.equal(await anchor.locator('.icon-tile').evaluate((element) => getComputedStyle(element).visibility), 'visible')
  }

  if (output) {
    mkdirSync(output, { recursive: true })
    await page.locator('.screen-view').screenshot({ path: join(output, 'folder-after-app-return.png') })
  }
  const viewport = await folder.boundingBox()
  const panel = await folder.locator('.folder-panel').boundingBox()
  const panelCenter = panel.x + panel.width / 2
  assert.ok(Math.abs(panelCenter - viewport.x - viewport.width / 2) < 1, 'the expanded folder stays centered')
  await page.mouse.click(panelCenter, (viewport.y + panel.y) / 2)
  await folder.waitFor({ state: 'detached' })
  assert.ok(await tile.isVisible(), 'the folder can still be closed normally')
  assert.deepEqual(errors, [])
  console.log('PASS  tap and swipe exit to the same expanded folder and live icon')
} finally {
  await browser.close()
}
