<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { useControlStore } from '../../stores/controlStore'
import { usePrivacyStore } from '../../stores/privacyStore'
import { useSystemStore } from '../../stores/systemStore'
import { useNavOneHanded } from '../../composables/useNavOneHanded'
import { runBackHandler } from '../../composables/backRegistry'
import { createVelocityTracker } from '../../utils/math'

/**
 * 经典三键导航栏（Three-Button Navigation Bar）：
 * - 左键 (三条横线 / 菜单 / 多任务)：收起叠层 / 震动反馈
 * - 中键 (空心圆圈 / Home)：点击返回桌面 / 解锁 / 收起叠层；左右滑动激活单手模式（左滑停左，右滑停右）
 * - 右键 (三角箭头 / 返回)：返回上级应用页面 / 回桌面 / 收起叠层
 * 悬浮于屏幕最底端，高度匹配 --safe-bottom (34px)，深浅自适应。
 */
const props = defineProps({
  dark: { type: Boolean, default: false }
})

const system = useSystemStore()
const control = useControlStore()
const privacy = usePrivacyStore()
const navOneHanded = useNavOneHanded()
const homeBtnRef = ref(null)

const HOME_SWIPE_SPAN = 110
let homeSwipeCleanup = null
let homeDragEndAt = 0

function onHomePointerDown(e) {
  if (e.button !== undefined && e.button !== 0) return
  if (e.isPrimary === false) return
  if (!navOneHanded.canStart()) return

  homeSwipeCleanup?.()

  const outerScale = navOneHanded.measureStageScale(homeBtnRef.value)
  const pointerId = e.pointerId
  const startX = e.clientX
  const startY = e.clientY

  let captured = false
  let finished = false
  let side = 'right'
  let progress = 0
  const velocity = createVelocityTracker()

  const cleanup = () => {
    window.removeEventListener('pointermove', onMove, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('pointercancel', onCancel, true)
    window.removeEventListener('blur', onBlur)
    if (homeSwipeCleanup === cleanup) homeSwipeCleanup = null
  }

  const finish = (cancelled) => {
    if (finished) return
    finished = true
    cleanup()
    if (!captured) return
    homeDragEndAt = Date.now()
    navOneHanded.settleGesture(side, progress, velocity, HOME_SWIPE_SPAN, cancelled)
  }

  const onMove = (ev) => {
    if (ev.pointerId !== pointerId || finished) return
    const dx = (ev.clientX - startX) / outerScale
    const dy = (ev.clientY - startY) / outerScale

    if (!captured) {
      if (Math.abs(dy) >= 12 && Math.abs(dy) > Math.abs(dx) * 1.5) {
        finished = true
        cleanup()
        return
      }
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 0.65) return
      captured = true
      velocity.reset()
      velocity.add(0)
    }

    side = dx < 0 ? 'left' : 'right'
    const absDx = Math.abs(dx)
    progress = Math.min(1, Math.max(0, (absDx - 8) / HOME_SWIPE_SPAN))
    velocity.add(absDx)
    control.setOneHandedGesturePreview(side, progress, true)
    ev.preventDefault?.()
    ev.stopPropagation()
  }

  const onUp = (ev) => {
    if (ev.pointerId !== pointerId) return
    finish(false)
  }

  const onCancel = (ev) => {
    if (ev.pointerId !== pointerId) return
    finish(true)
  }

  const onBlur = () => finish(true)

  homeSwipeCleanup = cleanup
  window.addEventListener('pointermove', onMove, true)
  window.addEventListener('pointerup', onUp, true)
  window.addEventListener('pointercancel', onCancel, true)
  window.addEventListener('blur', onBlur)
}

onBeforeUnmount(() => {
  homeSwipeCleanup?.()
})

const color = computed(() => (props.dark ? 'rgba(0, 0, 0, 0.75)' : 'rgba(255, 255, 255, 0.9)'))
const bgColor = computed(() => {
  if (system.baseLayer === 'home' && !system.anyOverlayOpen() && !privacy.settingsPage) {
    return 'transparent'
  }
  return props.dark ? '#ffffff' : '#000000'
})

function onOverview() {
  if (navigator.vibrate) navigator.vibrate(10)
  // 如果当前有叠层打开，收起叠层
  if (system.anyOverlayOpen()) {
    for (const key of ['appLibrary', 'notificationCenter', 'controlCenter']) {
      if (system.overlays[key].status !== 'closed') system.requestCloseOverlay(key)
    }
    return
  }
}

function onHome() {
  if (Date.now() - homeDragEndAt < 350) return
  if (navigator.vibrate) navigator.vibrate(10)
  // 叠层关闭优先
  if (system.overlays.appLibrary.status !== 'closed') {
    system.requestCloseOverlay('appLibrary')
    return
  }
  if (system.overlays.notificationCenter.status !== 'closed') {
    system.requestCloseOverlay('notificationCenter')
    return
  }
  if (system.overlays.controlCenter.status !== 'closed') {
    system.requestCloseOverlay('controlCenter')
    return
  }
  if (privacy.settingsPage) {
    privacy.page = null
    return
  }
  if (system.baseLayer === 'lock') {
    system.unlock()
    return
  }
  if (system.baseLayer === 'app') {
    system.goHome()
  }
}

function onBack() {
  if (navigator.vibrate) navigator.vibrate(10)
  // 1. 叠层打开时，优先关闭叠层
  if (system.anyOverlayOpen()) {
    for (const key of ['appLibrary', 'notificationCenter', 'controlCenter']) {
      if (system.overlays[key].status !== 'closed') {
        system.requestCloseOverlay(key)
        return
      }
    }
  }
  // 2. 检查应用内部是否有二级页面可以返回（例如信息对话页）
  if (runBackHandler()) {
    return
  }
  // 3. 应用内返回桌面
  if (system.baseLayer === 'app') {
    system.goHome()
    return
  }
  // 4. 锁屏则解锁
  if (system.baseLayer === 'lock') {
    system.unlock()
  }
}
</script>

<template>
  <div class="three-button-nav" :style="{ color: color, backgroundColor: bgColor }">
    <!-- 左键：任务 / 菜单 (三条横线) -->
    <button class="nav-btn" @click.stop="onOverview" title="多任务">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
        <line x1="4" y1="7" x2="20" y2="7" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <line x1="4" y1="17" x2="20" y2="17" />
      </svg>
    </button>

    <!-- 中键：主屏幕 (空心圆圈，点击回桌面 / 左右滑动激活单手模式) -->
    <button
      ref="homeBtnRef"
      class="nav-btn nav-btn-home"
      data-testid="three-btn-home"
      @pointerdown="onHomePointerDown"
      @click.stop="onHome"
      title="主屏幕"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6">
        <circle cx="12" cy="12" r="8" />
      </svg>
    </button>

    <!-- 右键：返回 (向左空心三角) -->
    <button class="nav-btn" @click.stop="onBack" title="返回">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="17 4 7 12 17 20 17 4" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.three-button-nav {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: var(--safe-bottom);
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 0 32px 4px;
  z-index: var(--z-home-indicator);
  pointer-events: auto;
  user-select: none;
  touch-action: none;
  transition: color 0.2s ease, background-color 0.2s ease;
}

.nav-btn {
  background: transparent;
  border: none;
  padding: 8px 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: inherit;
  cursor: pointer;
  border-radius: 12px;
  transition: transform 0.15s ease, opacity 0.15s ease, background 0.15s ease;
  -webkit-tap-highlight-color: transparent;
  outline: none;
}

.nav-btn:active {
  transform: scale(0.84);
  opacity: 0.65;
  background: rgba(255, 255, 255, 0.12);
}

.nav-btn-home {
  touch-action: none;
}
</style>
