import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'

const port = process.argv[2] || '1111'
const chrome = process.env.PLAYWRIGHT_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath: existsSync(chrome) ? chrome : undefined })

async function edgePoint(screen, side) {
  const box = await screen.boundingBox()
  const width = await screen.evaluate(el => el.offsetWidth)
  const direction = side === 'left' ? 1 : -1
  const scale = box.width / width
  return {
    x: side === 'left' ? box.x + 6 * scale : box.x + box.width - 6 * scale,
    y: box.y + box.height * 0.51,
    dx: distance => direction * distance * scale
  }
}

async function verifyEdgeAiGesture() {
  const context = await browser.newContext({ viewport: { width: 1080, height: 740 } })
  const page = await context.newPage()
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.waitForFunction(() => window.__system)

  // 1. 解锁进入桌面
  await page.evaluate(() => {
    window.__system.unlock()
  })

  const screen = page.locator('.screen-view')
  const bubble = page.getByTestId('edge-back-bubble')
  const mouse = page.mouse

  const left = await edgePoint(screen, 'left')
  const right = await edgePoint(screen, 'right')

  // 测试 1：桌面上左侧滑并悬停 -> 加载圈圈 -> 完成后替换为 AI 星星 -> 松手呼出 AI 伴随面板
  await mouse.move(left.x, left.y)
  await mouse.down()
  await mouse.move(left.x + left.dx(38), left.y, { steps: 5 })
  await bubble.waitFor({ state: 'visible' })

  // 刚滑入时为返回箭头
  const chevron = bubble.locator('.edge-back-chevron')
  assert.ok(await chevron.isVisible())
  assert.equal(await bubble.locator('[data-testid="edge-ai-spinner"]').count(), 0)
  assert.equal(await bubble.locator('[data-testid="edge-ai-star"]').count(), 0)

  // 悬停 320ms：箭头被替换为加载圈圈
  await page.waitForTimeout(320)
  const spinner = bubble.locator('[data-testid="edge-ai-spinner"]')
  assert.equal(await spinner.count(), 1, '悬停时应出现加载圈圈')
  assert.ok(await spinner.isVisible(), '加载圈圈应可见')
  // 箭头此时隐藏/透明
  const chevronOpacity = await chevron.evaluate(el => getComputedStyle(el).opacity)
  assert.equal(chevronOpacity, '0', '加载中箭头应隐藏')

  // 加载圈圈加载完成（再等 460ms）：无需松手，直接呼出 AI 伴随面板
  await page.waitForTimeout(460)
  await bubble.waitFor({ state: 'detached' })
  await page.waitForSelector('.ai-panel.is-open')
  const isCompanionOpen = await page.evaluate(() => {
    return window.__aiCompanion?.mode === 'compact'
  })
  assert.ok(isCompanionOpen, '加载完成后无需松手即应呼出 AI 伴随面板（compact 模式）')
  await mouse.up()
  assert.equal(await page.evaluate(() => window.__aiCompanion?.mode), 'compact', '松手后伴随面板应保持展开')
  console.log('PASS: 左侧滑悬停加载圈圈 -> 加载完成无需松手即呼出AI伴随面板')

  // 点击背景收起 AI 面板
  await page.evaluate(() => {
    window.__aiCompanion?.close()
  })
  await page.waitForTimeout(100)

  // 测试 2：右侧滑并悬停 -> 加载圈圈 -> 加载完成无需松手即呼出
  await mouse.move(right.x, right.y)
  await mouse.down()
  await mouse.move(right.x + right.dx(40), right.y, { steps: 5 })
  await bubble.waitFor({ state: 'visible' })

  await page.waitForTimeout(320)
  assert.equal(await bubble.locator('[data-testid="edge-ai-spinner"]').count(), 1, '右侧悬停应出现加载圈圈')

  await page.waitForTimeout(460)
  await bubble.waitFor({ state: 'detached' })
  await page.waitForSelector('.ai-panel.is-open')
  assert.equal(await page.evaluate(() => window.__aiCompanion?.mode), 'compact')
  await mouse.up()
  console.log('PASS: 右侧滑悬停对称触发 AI 伴随面板（无需松手）')

  // 收起 AI 面板
  await page.evaluate(() => {
    window.__aiCompanion?.close()
  })

  // 测试 3：悬停加载未完成即松手 -> 不触发 AI 伴随
  await mouse.move(left.x, left.y)
  await mouse.down()
  await mouse.move(left.x + left.dx(36), left.y, { steps: 5 })
  await bubble.waitFor({ state: 'visible' })
  // 刚出现加载圈圈（310ms）立即松手
  await page.waitForTimeout(310)
  assert.equal(await bubble.locator('[data-testid="edge-ai-spinner"]').count(), 1)
  await mouse.up()
  await bubble.waitFor({ state: 'detached' })
  const isOpenPremature = await page.evaluate(() => {
    return window.__aiCompanion?.isOpen
  })
  assert.equal(isOpenPremature, false, '加载中提前松手不应呼出 AI 伴随面板')
  console.log('PASS: 加载未完成松手安全取消')

  // 测试 4：加载中反向拖回屏幕边缘 -> 取消触发
  await mouse.move(left.x, left.y)
  await mouse.down()
  await mouse.move(left.x + left.dx(38), left.y, { steps: 5 })
  await page.waitForTimeout(340)
  assert.equal(await bubble.locator('[data-testid="edge-ai-spinner"]').count(), 1)
  // 拖回边缘
  await mouse.move(left.x + left.dx(8), left.y, { steps: 6 })
  await mouse.up()
  await bubble.waitFor({ state: 'detached' })
  const isOpenAborted = await page.evaluate(() => {
    return window.__aiCompanion?.isOpen
  })
  assert.equal(isOpenAborted, false, '拖回边缘松手不应呼出 AI 伴随面板')
  console.log('PASS: 拖回边缘取消触发')

  // 测试 5：自然对角线弧线侧滑返回（dx=42, dy=28，模拟真实拇指滑动）
  await page.evaluate(() => {
    window.__system?.openApp('settings')
  })
  await page.waitForTimeout(150)
  const row = page.locator('.settings-scroll-container .list-cell').filter({ hasText: '显示与亮度' }).first()
  await row.click()
  await page.waitForSelector('.settings-display-page')

  await mouse.move(left.x, left.y)
  await mouse.down()
  // 斜向划动：同时产生纵向和横向位移
  await mouse.move(left.x + left.dx(42), left.y + 26, { steps: 6 })
  await mouse.up()
  await page.waitForSelector('.settings-display-page', { state: 'hidden' })
  console.log('PASS: 自然对角线弧线侧滑成功返回')

  await context.close()
}

try {
  await verifyEdgeAiGesture()
  console.log('ALL EDGE AI GESTURE TESTS PASSED!')
} finally {
  await browser.close()
}
