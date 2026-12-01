import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { useControlStore } from '../src/stores/controlStore.js'

test('controlStore one-handed gesture mode and activateOneHanded transitions', () => {
  setActivePinia(createPinia())
  const control = useControlStore()

  assert.equal(control.oneHanded, false)
  assert.equal(control.oneHandedPosition, 'right')
  assert.equal(control.oneHandedGestureEnabled, true)
  assert.equal(control.oneHandedGestureMode, 'both')

  // Gesture toggle
  control.setOneHandedGestureEnabled(false)
  assert.equal(control.oneHandedGestureEnabled, false)
  control.setOneHandedGestureEnabled(true)
  assert.equal(control.oneHandedGestureEnabled, true)

  // Valid gesture modes
  control.setOneHandedGestureMode('bottom')
  assert.equal(control.oneHandedGestureMode, 'bottom')

  control.setOneHandedGestureMode('top')
  assert.equal(control.oneHandedGestureMode, 'top')

  control.setOneHandedGestureMode('both')
  assert.equal(control.oneHandedGestureMode, 'both')

  // Invalid mode is ignored
  control.setOneHandedGestureMode('invalid')
  assert.equal(control.oneHandedGestureMode, 'both')

  // Activate into bottom-left corner
  control.activateOneHanded('left')
  assert.equal(control.oneHanded, true)
  assert.equal(control.oneHandedPosition, 'left')
  assert.equal(control.oneHandedEditing, false)

  // Exit resets oneHanded
  control.exitOneHanded()
  assert.equal(control.oneHanded, false)

  // Activate into bottom-right corner
  control.activateOneHanded('right')
  assert.equal(control.oneHanded, true)
  assert.equal(control.oneHandedPosition, 'right')

  // Gesture preview updates and resets cleanly
  control.exitOneHanded()
  control.setOneHandedGesturePreview('left', 0.45, true)
  assert.equal(control.oneHandedGestureCorner, 'left')
  assert.equal(control.oneHandedGestureProgress, 0.45)
  assert.equal(control.oneHandedGestureActive, true)

  control.clearOneHandedGesturePreview()
  assert.equal(control.oneHandedGestureCorner, null)
  assert.equal(control.oneHandedGestureProgress, 0)
  assert.equal(control.oneHandedGestureActive, false)

  control.setOneHandedGesturePreview('right', 0.6, true)
  control.activateOneHanded('right')
  assert.equal(control.oneHandedGestureCorner, null)
  assert.equal(control.oneHandedGestureProgress, 0)
  assert.equal(control.oneHandedGestureActive, false)
})

test('bottom corners open AI companion and nav-bar / three-button Home swipe activate one-handed mode', () => {
  const screenContent = readFileSync(resolve(process.cwd(), 'src/components/phone/ScreenView.vue'), 'utf8')
  const indicatorContent = readFileSync(resolve(process.cwd(), 'src/components/phone/HomeIndicator.vue'), 'utf8')
  const threeBtnContent = readFileSync(resolve(process.cwd(), 'src/components/phone/ThreeButtonNav.vue'), 'utf8')

  assert.ok(screenContent.includes("const scheme = inBottomCornerZone ? 'ai-corner' : 'top'"))
  assert.ok(screenContent.includes('aiCompanion.openCompact()'))
  assert.ok(screenContent.includes('data-testid="ai-corner-indicator"'))

  assert.ok(indicatorContent.includes('reverseAxis:'))
  assert.ok(indicatorContent.includes('useNavOneHanded'))

  assert.ok(threeBtnContent.includes('data-testid="three-btn-home"'))
  assert.ok(threeBtnContent.includes('onHomePointerDown'))
  assert.ok(threeBtnContent.includes('useNavOneHanded'))
})
