import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const port = process.argv[2] || '8888'
const output = process.env.ARTIFACT_DIR
const chrome = process.env.PLAYWRIGHT_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath: existsSync(chrome) ? chrome : undefined })

async function setup(apps, options = {}) {
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, hasTouch: true, ...options })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.waitForFunction(() => window.__system)
  await page.evaluate((ids) => {
    window.__system.unlock()
    ids.forEach((id) => window.__system.openApp(id))
  }, apps)
  await page.locator('.app-window[data-phase="open"][data-content-ready="true"]').waitFor()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, point, timestamp) => cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: point ? [point] : [],
    timestamp
  })
  return { page, touch, cdp, errors }
}

async function center(locator) {
  const { x, y, width, height } = await locator.boundingBox()
  return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) }
}

function paint(page) {
  return page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

async function drag(touch, point, dx, dy) {
  await touch('touchStart', point)
  for (let step = 1; step <= 8; step++) {
    await touch('touchMove', { x: point.x + dx * step / 8, y: point.y + dy * step / 8 })
  }
}

async function shot(page, name) {
  if (!output) return
  mkdirSync(output, { recursive: true })
  await page.locator('.screen-stage').screenshot({ path: join(output, `${name}.png`) })
}

const state = (page) => page.evaluate(() => ({
  app: window.__system.activeAppId,
  layer: window.__system.baseLayer,
  recent: [...window.__system.recentApps],
  switcher: window.__system.appSwitcherOpen,
  screen: window.__control.oneHanded ? window.__control.oneHandedPosition : null
}))
const snapshot = (locator) => locator.evaluate((el) => ({
  rect: el.getBoundingClientRect().toJSON(),
  opacity: getComputedStyle(el.querySelector('.switcher-card-body')).opacity
}))

function verticalScale(page) {
  return page.locator('.screen-view').evaluate((el) => el.getBoundingClientRect().height / el.offsetHeight)
}

async function verifyDismiss() {
  const { page, touch, errors } = await setup(['calculator'])
  await page.evaluate(() => window.__system.openSwitcher())
  const task = page.locator('.switcher-card.is-deck[data-app-id="calculator"]')
  await page.waitForFunction(() => window.__system.switcherProgress >= 0.999 &&
    document.querySelector('.is-deck') && !document.querySelector('.is-follow'))
  const start = await snapshot(task)
  const point = await center(task)
  const scale = await verticalScale(page)
  const returnToSlot = () => page.waitForFunction((y) => {
    const card = document.querySelector('.is-deck')
    return card && Math.abs(card.getBoundingClientRect().top - y) < 1
  }, start.rect.y)
  const shortTravel = 46 * scale
  const commitTravel = 50 * scale
  await drag(touch, point, 0, -shortTravel)
  await paint(page)
  const followed = start.rect.y - (await snapshot(task)).rect.y
  assert.ok(Math.abs(followed - shortTravel) < 1, `short drag follows finger (travel: ${followed})`)
  await page.waitForTimeout(115)
  await touch('touchEnd')
  await returnToSlot()
  assert.deepEqual((await state(page)).recent, ['calculator'])

  await drag(touch, point, 0, -135)
  await paint(page)
  await touch('touchCancel')
  await returnToSlot()
  assert.deepEqual((await state(page)).recent, ['calculator'], 'touch cancellation cannot dismiss')

  await drag(touch, point, 0, -commitTravel)
  await paint(page)
  const held = await snapshot(task)
  assert.ok(Math.abs(held.rect.y - start.rect.y + commitTravel) < 1)
  assert.equal(held.opacity, '1')
  await shot(page, 'dismiss-held')
  await page.waitForTimeout(115)
  await touch('touchEnd')
  const flying = page.locator('.switcher-card[data-flying]')
  const trajectory = await flying.evaluate((element) => {
    const animation = element.getAnimations().find((item) => item.effect.getTiming().duration === 240)
    animation.pause()
    const samples = [0, 40, 80, 120, 160, 200, 238].map((time) => {
      animation.currentTime = time
      return element.getBoundingClientRect().toJSON()
    })
    animation.play()
    return samples
  })
  assert.ok(Math.abs(trajectory[0].y - held.rect.y) < 1, 'release takes over the exact held position')
  assert.equal((await state(page)).switcher, false, 'empty recents close even while the card is flying')
  assert.deepEqual((await state(page)).recent, [])
  const distances = trajectory.slice(1).map((rect, i) => trajectory[i].y - rect.y)
  distances.slice(1, 5).forEach((distance, i) => assert.ok(distance > distances[i], 'exit accelerates upwards'))
  assert.ok(trajectory.at(-1).bottom < (await page.locator('.screen-view').boundingBox()).y)
  await flying.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await page.context().close()
  console.log('PASS  vertical follow, rollback, touch cancellation, and accelerating last-card exit')
}

async function verifyDismissFlick() {
  const { page, touch, errors } = await setup(['calculator'])
  await page.evaluate(() => window.__system.openSwitcher())
  const task = page.locator('.switcher-card.is-deck[data-app-id="calculator"]')
  await page.waitForFunction(() => window.__system.switcherProgress >= 0.999 && !document.querySelector('.is-follow'))
  const point = await center(task)
  const scale = await verticalScale(page)
  const start = await snapshot(task)
  const returnToSlot = () => page.waitForFunction((y) => {
    const card = document.querySelector('.is-deck')
    return card && Math.abs(card.getBoundingClientRect().top - y) < 1
  }, start.rect.y)
  const flick = async (hold = 0, reverse = false, beforeMove = 160) => {
    const time = Date.now() / 1000
    await touch('touchStart', point, time - beforeMove / 1000)
    for (let step = 1; step <= 4; step++) {
      await touch('touchMove', { x: point.x, y: point.y - 6 * step * scale }, time + step * 0.010)
    }
    if (reverse) {
      await touch('touchMove', { x: point.x, y: point.y - 20 * scale }, time + 0.050)
    }
    await paint(page)
    const held = await snapshot(task)
    await touch('touchEnd', undefined, time + 0.054 + hold)
    return held
  }

  await flick(0.120)
  await returnToSlot()
  assert.deepEqual((await state(page)).recent, ['calculator'], 'a pause expires the earlier speed')
  await flick(0, true)
  await returnToSlot()
  assert.deepEqual((await state(page)).recent, ['calculator'], 'releasing while reversing cannot fling the card up')

  const held = await flick()
  const flying = page.locator('.switcher-card[data-flying]')
  const [y0, y4, y80] = await flying.evaluate((element) => {
    const [animation] = element.getAnimations()
    animation.pause()
    const positions = [0, 4, 80].map((time) => {
      animation.currentTime = time
      return element.getBoundingClientRect().top
    })
    animation.play()
    return positions
  })
  assert.ok(Math.abs(y0 - held.rect.y) < 1, 'short flick starts from the last held position')
  // The final move samples cover 18 px in 30 ms; lifting adds no stationary sample.
  const earlySpeed = (y0 - y4) / (4 * scale)
  assert.ok(earlySpeed > 0.54 && earlySpeed < 0.75, `exit inherits release speed (measured ${earlySpeed})`)
  assert.ok((y4 - y80) / (76 * scale) > earlySpeed, 'the card accelerates after handoff')
  assert.deepEqual((await state(page)).recent, [])
  await flying.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await page.context().close()
  console.log('PASS  24 logical px flick inherits upward velocity, with hold and reversal controls')
}

async function verifyMouseReleaseAfterUpwardDrag(release = 'stale-position', appId = 'phone') {
  const { page, cdp, errors } = await setup(['messages', 'chrome', 'phone'], { viewport: { width: 1440, height: 1000 } })
  await page.evaluate(() => {
    document.body.classList.add('is-capturing')
    window.__system.openSwitcher()
  })
  const root = page.locator('.app-switcher')
  const card = root.locator(`.switcher-card.is-deck[data-app-id="${appId}"]`)
  await page.waitForFunction(() => window.__system.switcherProgress >= 0.999 && !document.querySelector('.is-follow'))
  await root.evaluate((el) => {
    el.addEventListener('gotpointercapture', (e) => { el.dataset.testPointer = e.pointerId })
    el.addEventListener('lostpointercapture', () => { el.dataset.testLostCapture = 'true' })
  })
  const box = await card.boundingBox()
  const slot = Number(await card.getAttribute('data-index'))
  const front = slot ? await root.locator(`.is-deck[data-index="${slot - 1}"]`).boundingBox() : null
  const x = Math.round(front ? (box.x + front.x) / 2 : box.x + box.width * 0.76)
  const y = Math.round(box.y + box.height * 0.9)
  const scale = await verticalScale(page)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 8 * scale, y - 150 * scale, { steps: 4 })
  await paint(page)
  const held = await card.boundingBox()
  assert.ok(Math.abs(box.y - held.y - 150 * scale) < 1)

  if (release !== 'stale-position') {
    const lost = await root.evaluate((el) => {
      const id = Number(el.dataset.testPointer)
      const captured = el.hasPointerCapture(id)
      el.releasePointerCapture(id)
      return captured
    })
    assert.equal(lost, true)
    if (release === 'lost-capture') {
      await page.mouse.move(x + 8 * scale, y - 160 * scale)
      assert.equal(await root.getAttribute('data-test-lost-capture'), 'true')
      await paint(page)
      assert.ok(Math.abs(box.y - (await card.boundingBox()).y - 160 * scale) < 1, 'the card keeps following after capture is lost')
    }
  }

  if (release === 'buttons-zero') {
    // Some desktop input sends an unpressed move when the release event was dropped.
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', buttons: 0, x, y })
  } else {
    // A release coordinate without a matching move should not undo visible drag travel.
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x, y
    })
  }
  const result = await page.evaluate(() => ({ recent: window.__system.recentApps, release: window.__switcherMode }))
  assert.deepEqual(result.recent, ['phone', 'chrome', 'messages'].filter((id) => id !== appId), JSON.stringify(result.release))
  const flying = root.locator('.switcher-card[data-flying]')
  const layering = await flying.evaluate((departing) => {
    const slot = Number(departing.dataset.index)
    const deckCardAt = (index) => departing.parentElement.querySelector(`.is-deck[data-index="${index}"]:not([data-flying])`)
    const filling = deckCardAt(slot)
    const front = deckCardAt(slot - 1)
    const viewport = departing.closest('.app-switcher').getBoundingClientRect()
    const [flight] = departing.getAnimations()
    const pointerEvents = getComputedStyle(departing).pointerEvents
    const fillZ = Number(getComputedStyle(filling).zIndex)
    const flightZ = Number(getComputedStyle(departing).zIndex)
    const frontZ = front ? Number(getComputedStyle(front).zIndex) : null
    flight.pause()
    try {
      // A temporarily hit-testable flight lets elementsFromPoint report paint order.
      departing.style.pointerEvents = 'auto'
      const paintOrder = (other) => {
        const a = departing.getBoundingClientRect()
        const b = other.getBoundingClientRect()
        const left = Math.max(a.left, b.left, viewport.left)
        const right = Math.min(a.right, b.right, viewport.right)
        const top = Math.max(a.top, b.top, viewport.top)
        const bottom = Math.min(a.bottom, b.bottom, viewport.bottom)
        if (right <= left || bottom <= top) return []
        return document.elementsFromPoint((left + right) / 2, (top + bottom) / 2)
          .filter((el) => el === departing || el === other).map((el) => el.dataset.appId)
      }
      const samples = [0, 0.16, 0.32, 0.48].map((progress) => {
        flight.currentTime = flight.effect.getTiming().duration * progress
        return { fill: paintOrder(filling), front: front ? paintOrder(front) : [] }
      })
      return { pointerEvents, fillZ, flightZ, frontZ, samples }
    } finally {
      departing.style.removeProperty('pointer-events')
      flight.play()
    }
  })
  assert.ok(layering.flightZ > layering.fillZ, JSON.stringify(layering))
  const replacement = result.recent[slot]
  if (slot) assert.ok(layering.frontZ > layering.flightZ, JSON.stringify(layering))
  for (const sample of layering.samples) {
    assert.deepEqual(sample.fill, [appId, replacement], 'the departing card paints above its replacement')
    if (slot) assert.deepEqual(sample.front, [result.recent[slot - 1], appId], 'the front card stays above the departing middle card')
  }
  assert.equal(layering.pointerEvents, 'none', 'the departing card must let new gestures reach the deck')
  await flying.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await page.context().close()
  console.log(`PASS  ${appId} mouse release and paint order (${release})`)
}

async function verifyDesktopTitleDrag() {
  const { page, errors } = await setup(['clock', 'calculator'], { viewport: { width: 1100, height: 780 } })
  await page.evaluate(() => window.__system.openSwitcher())
  const task = page.locator('.switcher-card.is-deck[data-app-id="calculator"]')
  await page.waitForFunction(() => window.__system.switcherProgress >= 0.999 && !document.querySelector('.is-follow'))
  const start = await snapshot(task)
  const point = await center(task.locator('.switcher-card-label'))
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  const travel = 50 * await verticalScale(page)
  await page.mouse.move(point.x, point.y - travel, { steps: 8 })
  await paint(page)
  assert.ok(Math.abs((await snapshot(task)).rect.y - start.rect.y + travel) < 1, 'the visible title band moves its card')
  await page.mouse.up()
  await page.waitForFunction(() => !window.__system.recentApps.includes('calculator'))
  assert.deepEqual((await state(page)).recent, ['clock'])
  await page.locator('[data-flying]').waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await page.context().close()
  console.log('PASS  title-band drag on the scaled desktop stage')
}

async function verifyContinuousQuickSwitch(reducedMotion) {
  const { page, touch, errors } = await setup(['clock', 'settings', 'calculator'], { reducedMotion })
  const indicator = page.locator('.home-indicator')
  const point = await center(indicator)
  const previews = page.locator('.quick-switch-card')
  const preview = (id) => previews.filter({ visible: true }).and(page.locator(`[data-app-id="${id}"]`))
  await page.evaluate(() => window.__control.setOneHandedGestureEnabled(false))

  // Start the second drag without waiting for Settings to finish mounting.
  await drag(touch, point, 130, 0)
  await touch('touchEnd')
  await drag(touch, point, 105, 0)
  await paint(page)
  const clock = preview('clock')
  assert.equal(await clock.count(), 1, 'the next app must follow during a second immediate swipe')
  const settings = preview('settings')
  const clockStart = await clock.boundingBox()
  const settingsStart = await settings.boundingBox()
  await touch('touchMove', { x: point.x + 145, y: point.y })
  await paint(page)
  assert.ok(Math.abs((await clock.boundingBox()).x - clockStart.x - 40) < 1)
  assert.ok(Math.abs((await settings.boundingBox()).x - settingsStart.x - 40) < 1)
  await touch('touchEnd')
  await page.waitForFunction(() => window.__system.activeAppId === 'clock')

  // Reverse while Clock is still handing off to its live window.
  await drag(touch, point, -140, 0)
  await paint(page)
  assert.equal(await preview('settings').count(), 1)
  await touch('touchEnd')
  await previews.first().waitFor({ state: 'detached' })
  assert.equal((await state(page)).app, 'settings')
  assert.deepEqual(errors, [])
  await page.context().close()
  console.log(`PASS  immediate repeat and reversal during app handoff (${reducedMotion})`)
}

async function verifyQuickSwitch(reducedMotion) {
  const { page, touch, errors } = await setup(['clock', 'settings', 'calculator'], { reducedMotion })
  const indicator = page.locator('.home-indicator')
  const incoming = page.locator('.quick-switch-card')
  const outgoing = page.locator('.app-window')
  const go = async (dx) => {
    await drag(touch, await center(indicator), dx, 0)
    await paint(page)
  }
  const finish = async (id, type = 'touchEnd') => {
    await touch(type)
    await incoming.waitFor({ state: 'detached' })
    assert.equal((await state(page)).app, id)
  }

  const clip = (locator) => locator.evaluate((el) => getComputedStyle(el).clipPath)
  const assertRounded = async (locator) => {
    assert.match(await clip(locator), /^inset\(.*round [1-9][\d.]*px/)
  }

  const initial = await outgoing.boundingBox()
  await page.evaluate(() => window.__control.setOneHandedGestureEnabled(false))
  await go(120)
  const entered = await incoming.boundingBox()
  const shifted = await outgoing.boundingBox()
  assert.equal(await incoming.getAttribute('data-app-id'), 'settings')
  await assertRounded(outgoing)
  await assertRounded(incoming)
  assert.ok(Math.abs(shifted.x - initial.x - 120) < 1)
  const firstIncomingX = entered.x
  const point = await center(indicator)
  await touch('touchMove', { x: point.x + 145, y: point.y })
  await paint(page)
  assert.ok(Math.abs((await incoming.boundingBox()).x - firstIncomingX - 25) < 1)
  assert.equal((await state(page)).app, 'calculator')
  if (reducedMotion === 'no-preference') await shot(page, 'quick-switch-rounded')
  await finish('settings')
  assert.equal(await clip(outgoing), 'none')
  await page.evaluate(() => window.__control.setOneHandedGestureEnabled(true))
  await go(140)
  await finish('clock')
  await go(-140)
  await finish('settings')

  await go(125)
  await finish('settings', 'touchCancel')
  assert.equal(await clip(outgoing), 'none')
  await go(24)
  await page.waitForTimeout(140)
  await finish('settings')
  assert.equal((await state(page)).layer, 'app')

  for (const [dx, side] of [[-120, 'left'], [120, 'right']]) {
    await go(dx)
    await page.waitForFunction((side) => window.__control.oneHanded && window.__control.oneHandedPosition === side, side)
    await incoming.waitFor({ state: 'detached' })
    await touch('touchEnd')
    await page.waitForTimeout(160)
    assert.equal((await state(page)).app, 'settings', 'dwell does not activate the adjacent app')
    const screen = page.locator('.screen-view')
    const stage = page.locator('.screen-stage')
    const windowBox = await screen.boundingBox()
    const stageBox = await stage.boundingBox()
    const centerOffset = (windowBox.x + windowBox.width / 2) - (stageBox.x + stageBox.width / 2)
    assert.ok(side === 'left' ? centerOffset < 0 : centerOffset > 0)
    if (reducedMotion === 'reduce') {
      assert.equal(await screen.evaluate((el) => getComputedStyle(el).transitionDuration), '0s')
    } else {
      await shot(page, `one-handed-${side}`)
    }
    await page.evaluate(() => window.__control.exitOneHanded())
    await page.waitForTimeout(410)
  }
  assert.deepEqual(errors, [])
  await page.context().close()
  console.log(`PASS  bidirectional quick switch, rounded clipping, and rollback (${reducedMotion})`)
}

try {
  await verifyContinuousQuickSwitch('no-preference')
  await verifyContinuousQuickSwitch('reduce')
  await verifyMouseReleaseAfterUpwardDrag('stale-position', 'chrome')
  await verifyMouseReleaseAfterUpwardDrag('lost-capture')
  await verifyMouseReleaseAfterUpwardDrag('buttons-zero')
  await verifyMouseReleaseAfterUpwardDrag()
  await verifyDismiss()
  await verifyDismissFlick()
  await verifyDesktopTitleDrag()
  await verifyQuickSwitch('no-preference')
  await verifyQuickSwitch('reduce')
} finally {
  await browser.close()
}
