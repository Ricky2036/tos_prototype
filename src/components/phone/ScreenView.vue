<script setup>
import { wideMode } from '../../config/deviceDesktop.js'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useControlStore } from '../../stores/controlStore'
import { useSystemStore } from '../../stores/systemStore'
import { useSpring } from '../../composables/useSpring'
import { useSwipeGesture } from '../../composables/useSwipeGesture'
import { screenRef } from '../../utils/screenRef'
import StatusBar from './StatusBar.vue'
import PrivacyStatus from '../privacy/PrivacyStatus.vue'
import PrivacyPanel from '../privacy/PrivacyPanel.vue'
import { usePrivacyStore } from '../../stores/privacyStore'
import HomeIndicator from './HomeIndicator.vue'
import ThreeButtonNav from './ThreeButtonNav.vue'
import EdgeBackGesture from './EdgeBackGesture.vue'
import DynamicIsland from '../system/DynamicIsland.vue'
import LockScreen from '../system/LockScreen.vue'
import HomeScreen from '../system/HomeScreen.vue'
import AppWindow from '../system/AppWindow.vue'
import NotificationCenter from '../system/NotificationCenter.vue'
import ControlCenter from '../system/ControlCenter.vue'
import AppLibrary from '../system/AppLibrary.vue'
import AppSwitcher from '../system/AppSwitcher.vue'
import VolumePanel from '../system/VolumePanel.vue'
import FlashlightPanel from '../system/FlashlightPanel.vue'
import SideVolumeOverlay from '../system/SideVolumeOverlay.vue'
import PowerMenu from '../system/PowerMenu.vue'
import ShareSheet from '../system/ShareSheet.vue'
import AiCompanionPanel from '../system/AiCompanionPanel.vue'
import AiScreenGlow from '../system/AiScreenGlow.vue'
import { DARK_BG_APPS } from '../../config/apps'
import { registerDriver } from '../../composables/driverRegistry'
import { runBackHandler } from '../../composables/backRegistry'
import wallpaper from '../../assets/img/wallpaper-lock.jpg'
import { useWallpaperStore } from '../../stores/wallpaperStore'
import { useShareStore } from '../../stores/shareStore'
import { useAiCompanionStore } from '../../stores/aiCompanionStore'

/**
 * 屏幕容器（OS 合成器）：
 * 壁纸（锁屏/桌面统一使用 notificationscreen.tsx 同款）/ 桌面 / 应用窗口 / 通知中心 / 控制中心 / 锁屏 / 系统 chrome / 边缘手势热区。
 */
const privacy = usePrivacyStore()
let privacyTicker = null
function syncPrivacyTicker(shouldRun) {
  if (shouldRun) {
    if (!privacyTicker) privacyTicker = setInterval(() => privacy.tick(), 100)
  } else if (privacyTicker) {
    clearInterval(privacyTicker)
    privacyTicker = null
  }
}
const control = useControlStore()
const system = useSystemStore()
const wallpaperStore = useWallpaperStore()
const shareStore = useShareStore()
const aiCompanion = useAiCompanionStore()
if (typeof window !== 'undefined') {
  window.__aiCompanion = aiCompanion
}
watch(() => system.baseLayer, (layer) => {
  if (layer === 'lock' || layer === 'home') aiCompanion.close()
})
watch(() => system.activeAppId, () => {
  aiCompanion.resetSession()
})
const activeWallpaper = computed(() => (wideMode.value ? wallpaperStore.lockWallpaper : wallpaperStore.homeWallpaper) || wallpaperStore.active || wallpaper)
const heroVisual = ref(null)

const rootEl = ref(null)
const stageEl = ref(null)
const stageSize = ref({ width: 360, height: 788 })
let stageObs = null

function syncStageSize() {
  if (!stageEl.value) return
  const w = stageEl.value.offsetWidth
  const h = stageEl.value.offsetHeight
  if (w > 0 && h > 0) stageSize.value = { width: w, height: h }
}

const oneHandedControlsVisible = ref(false)
const oneHandedResizing = ref(false)

function onOneHandedBackdropClick() {
  if (!control.oneHanded) return
  if (control.oneHandedEditing) {
    control.oneHandedEditing = false
    return
  }
  oneHandedControlsVisible.value = !oneHandedControlsVisible.value
}

function onOneHandedPosClick() {
  control.cycleOneHandedPosition()
}

function onOneHandedEditClick() {
  control.oneHandedEditing = !control.oneHandedEditing
  if (control.oneHandedEditing) {
    oneHandedControlsVisible.value = true
  }
}

function onOneHandedFullClick() {
  control.exitOneHanded()
}

const oneHandedPositionLabel = computed(() => {
  return control.oneHandedPosition === 'left' ? '左下角' : '右下角'
})

const ohGestureArmed = ref(null)
const ohTopShieldActive = ref(false)
const aiCornerSide = ref(null)
const aiCornerProgress = ref(0)

function computeOneHandedLayout(position) {
  const sw = stageSize.value.width || (wideMode.value ? 426.6666667 : 360)
  const sh = stageSize.value.height || (wideMode.value ? 733.3333333 : 788)
  const useSlabRatio = wideMode.value && control.oneHandedRatio === 'slab'
  const vw = useSlabRatio ? 360 : sw
  const vh = useSlabRatio ? 788 : sh
  const fitScale = useSlabRatio ? Math.min(sw / vw, sh / vh) : 1
  const edgeX = control.oneHandedEdgeSnap ? 0 : 8
  const edgeY = control.oneHandedEdgeSnap ? 0 : 10
  const maxVisW = Math.max(160, sw - edgeX - 68)
  const maxVisH = Math.max(240, sh - edgeY - 46)
  const s = Math.min(control.oneHandedScale * fitScale, maxVisW / vw, maxVisH / vh)
  const visW = vw * s
  const visH = vh * s
  const top = Math.max(0, sh - visH - edgeY)
  const isLeft = position === 'left'
  const left = isLeft ? edgeX : sw - visW - edgeX
  return { sw, sh, vw, vh, fitScale, s, visW, visH, left, top, isLeft }
}

const oneHandedLayout = computed(() => {
  if (!control.oneHanded) return null
  return computeOneHandedLayout(control.oneHandedPosition)
})

const oneHandedViewStyle = computed(() => {
  if (!control.oneHanded && control.oneHandedGestureCorner && control.oneHandedGestureProgress > 0) {
    const L = computeOneHandedLayout(control.oneHandedGestureCorner)
    const p = control.oneHandedGestureProgress
    const curX = L.left * p
    const curY = L.top * p
    const curScale = 1 + (L.s - 1) * p
    const radius = control.oneHandedEdgeSnap
      ? 'var(--screen-radius)'
      : 'calc(var(--screen-radius) * 0.88)'
    return {
      width: `${L.vw}px`,
      height: `${L.vh}px`,
      right: 'auto',
      bottom: 'auto',
      transform: `translate3d(${curX}px, ${curY}px, 0) scale(${curScale})`,
      borderRadius: radius,
      clipPath: `inset(0 round ${radius})`,
      transition: 'none'
    }
  }
  const L = oneHandedLayout.value
  if (!L) return undefined
  const radius = control.oneHandedEdgeSnap
    ? 'var(--screen-radius)'
    : 'calc(var(--screen-radius) * 0.88)'
  return {
    width: `${L.vw}px`,
    height: `${L.vh}px`,
    right: 'auto',
    bottom: 'auto',
    transform: `translate3d(${L.left}px, ${L.top}px, 0) scale(${L.s})`,
    borderRadius: radius,
    clipPath: `inset(0 round ${radius})`,
    transition: oneHandedResizing.value
      ? 'none'
      : 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.34s ease, clip-path 0.34s ease'
  }
})

const oneHandedControlsStyle = computed(() => {
  const L = oneHandedLayout.value
  if (!L) return undefined
  const btnSize = 42
  const leftGap = L.left
  const rightGap = L.sw - (L.left + L.visW)
  const centerY = L.top + L.visH / 2
  if (!L.isLeft && leftGap >= btnSize + 8) {
    return {
      left: `${leftGap / 2}px`,
      top: `${centerY}px`,
      transform: 'translate(-50%, -50%)',
      flexDirection: 'column'
    }
  }
  if (L.isLeft && rightGap >= btnSize + 8) {
    return {
      left: `${L.left + L.visW + rightGap / 2}px`,
      top: `${centerY}px`,
      transform: 'translate(-50%, -50%)',
      flexDirection: 'column'
    }
  }
  return {
    left: `${L.sw / 2}px`,
    top: `${Math.max(56, L.top - 52)}px`,
    transform: 'translate(-50%, 0)',
    flexDirection: 'row'
  }
})

const oneHandedEditFrameStyle = computed(() => {
  const L = oneHandedLayout.value
  if (!L) return undefined
  return {
    left: `${L.left}px`,
    top: `${L.top}px`,
    width: `${L.visW}px`,
    height: `${L.visH}px`,
    borderRadius: control.oneHandedEdgeSnap
      ? 'var(--screen-radius)'
      : 'calc(var(--screen-radius) * 0.88)',
    transition: oneHandedResizing.value
      ? 'none'
      : 'left 0.34s cubic-bezier(0.22, 1, 0.36, 1), top 0.34s cubic-bezier(0.22, 1, 0.36, 1), width 0.34s cubic-bezier(0.22, 1, 0.36, 1), height 0.34s cubic-bezier(0.22, 1, 0.36, 1)'
  }
})

let resizeCleanup = null
function onOneHandedResizeDown(e) {
  const L = oneHandedLayout.value
  if (!L || !stageEl.value) return
  oneHandedResizing.value = true
  const startX = e.clientX
  const startY = e.clientY
  const startScale = control.oneHandedScale
  const stageRect = stageEl.value.getBoundingClientRect()
  const outerScale = L.sw > 0 ? stageRect.width / L.sw : 1
  const dirX = L.isLeft ? 1 : -1
  const edgeX = control.oneHandedEdgeSnap ? 0 : 8
  const edgeY = control.oneHandedEdgeSnap ? 0 : 10
  const maxScaleByBounds = Math.min(
    (L.sw - edgeX - 68) / (L.vw * L.fitScale),
    (L.sh - edgeY - 46) / (L.vh * L.fitScale)
  )
  const onMove = (ev) => {
    const dx = ((ev.clientX - startX) / outerScale) * dirX
    const dy = -((ev.clientY - startY) / outerScale)
    const delta = (dx / L.sw + dy / L.sh) * 0.65
    control.setOneHandedScale(Math.min(startScale + delta, maxScaleByBounds))
  }
  const onUp = () => {
    oneHandedResizing.value = false
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    resizeCleanup = null
  }
  resizeCleanup = onUp
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

const aiCornerIndicatorStyle = computed(() => {
  if (!aiCornerSide.value || aiCornerProgress.value <= 0) return undefined
  const p = aiCornerProgress.value
  const dirX = aiCornerSide.value === 'left' ? 1 : -1
  const tx = dirX * (6 + p * 26)
  const ty = -(6 + p * 26)
  const scale = 0.65 + p * 0.4
  return {
    transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`,
    opacity: Math.min(1, 0.25 + p * 1.4)
  }
})

let ohGestureCleanup = null
function onStagePointerDownCapture(e) {
  if (e.button !== undefined && e.button !== 0) return
  if (!system.screenOn || control.oneHanded || system.baseLayer === 'lock' || system.anyOverlayOpen()) return
  if (control.oneHandedEditing || control.powerMenuOpen || control.volumePanelOpen || control.flashlightPanelOpen || control.sideVolumeMode !== 'hidden') return
  if (!stageEl.value) return
  if (e.target instanceof Element && e.target.closest('.dev-console, .pc-drawer, .pc-modal')) return

  const mode = control.oneHandedGestureMode || 'both'
  const allowTop = control.oneHandedGestureEnabled && (mode === 'both' || mode === 'top')
  const allowAiCorner = !aiCompanion.isOpen && !system.appSwitcherOpen

  const stageRect = stageEl.value.getBoundingClientRect()
  const sw = stageSize.value.width || (wideMode.value ? 426.6666667 : 360)
  const sh = stageSize.value.height || (wideMode.value ? 733.3333333 : 788)
  const outerScale = sw > 0 ? stageRect.width / sw : 1
  const relX = (e.clientX - stageRect.left) / outerScale
  const relY = (e.clientY - stageRect.top) / outerScale
  const outerMargin = 56
  const topCornerSize = 48

  // 左右下角斜向内滑改为呼出 AI 伴随面板（始终在右侧展开，不区分左右激活）
  const inBottomCornerZone = allowAiCorner
    && relY >= sh - 76
    && relY <= sh + outerMargin
    && ((relX >= -outerMargin && relX <= 76) || (relX >= sw - 76 && relX <= sw + outerMargin))
  const inTopZone = !inBottomCornerZone
    && allowTop
    && relY >= -outerMargin
    && relY <= topCornerSize
    && ((relX >= -outerMargin && relX <= topCornerSize) || (relX >= sw - topCornerSize && relX <= sw + outerMargin))
  if (!inBottomCornerZone && !inTopZone) return

  ohGestureCleanup?.()

  const scheme = inBottomCornerZone ? 'ai-corner' : 'top'
  const startSide = relX <= sw / 2 ? 'left' : 'right'
  // 顶部手势向屏幕对侧内部滑动，窗口落在对侧底角
  const targetSide = startSide === 'left' ? 'right' : 'left'
  const startX = e.clientX
  const startY = e.clientY
  const downAt = performance.now()
  const pointerId = e.pointerId

  let armed = scheme === 'ai-corner'
  let tracking = false
  let cancelled = false
  let lastDiag = 0
  let lastTime = performance.now()
  let velocity = 0
  let holdTimer = null

  if (scheme === 'top') {
    holdTimer = setTimeout(() => {
      holdTimer = null
      if (cancelled) return
      armed = true
      ohGestureArmed.value = startSide
      ohTopShieldActive.value = true
      control.oneHandedGestureActive = true
      if (system.overlays.notificationCenter.status !== 'closed') system.settleOverlay('notificationCenter', false)
      if (system.overlays.controlCenter.status !== 'closed') system.settleOverlay('controlCenter', false)
    }, 200)
  }

  const suppressNextClick = () => {
    const stopClick = (ev) => {
      ev.stopPropagation()
      ev.preventDefault()
      window.removeEventListener('click', stopClick, true)
    }
    window.addEventListener('click', stopClick, true)
    setTimeout(() => window.removeEventListener('click', stopClick, true), 120)
  }

  const cleanup = () => {
    if (holdTimer) {
      clearTimeout(holdTimer)
      holdTimer = null
    }
    window.removeEventListener('pointermove', onMove, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('pointercancel', onCancel, true)
    window.removeEventListener('touchmove', onTouchMove, true)
    if (ohGestureCleanup === cleanup) ohGestureCleanup = null
  }

  const onTouchMove = (ev) => {
    if (tracking && ev.touches?.length === 1 && ev.cancelable) {
      ev.preventDefault()
    }
  }

  const onCancel = (ev) => {
    if (ev.pointerId !== pointerId) return
    // 顶部圆角长按激活后忽略合成的 (0,0) pointercancel，交由真实 pointerup 结算
    if (scheme === 'top' && armed) return
    onUp(ev)
  }

  const onMove = (ev) => {
    if (ev.pointerId !== pointerId || cancelled) return
    const dx = (ev.clientX - startX) / outerScale
    const dy = (ev.clientY - startY) / outerScale
    const dist = Math.hypot(dx, dy)

    if (!armed) {
      if (scheme === 'top' && performance.now() - downAt >= 200) {
        if (holdTimer) {
          clearTimeout(holdTimer)
          holdTimer = null
        }
        armed = true
        ohGestureArmed.value = startSide
        ohTopShieldActive.value = true
        control.oneHandedGestureActive = true
        if (system.overlays.notificationCenter.status !== 'closed') system.settleOverlay('notificationCenter', false)
        if (system.overlays.controlCenter.status !== 'closed') system.settleOverlay('controlCenter', false)
      } else {
        if (dist > 12) {
          cancelled = true
          cleanup()
        }
        return
      }
    }

    const inwardX = startSide === 'left' ? dx : -dx
    const inwardY = scheme === 'ai-corner' ? -dy : dy

    if (!tracking) {
      if (dist < 10) return
      const validDirection = scheme === 'ai-corner'
        ? (inwardX > 8 && inwardY > 8)
        : (inwardX > 5 && inwardY > 5)
      if (!validDirection) {
        cancelled = true
        ohGestureArmed.value = null
        if (scheme !== 'top') cleanup()
        return
      }
      tracking = true
      if (scheme === 'ai-corner') {
        aiCornerSide.value = startSide
      } else {
        control.setOneHandedGesturePreview(targetSide, 0, true)
      }
    }

    ev.stopPropagation()
    ev.preventDefault?.()
    const diag = Math.max(0, (inwardX + inwardY) * 0.707)
    const now = performance.now()
    const dt = Math.max(1, now - lastTime)
    velocity = (diag - lastDiag) / dt
    lastDiag = diag
    lastTime = now
    const progress = Math.min(1, Math.max(0, (diag - 8) / 145))
    if (scheme === 'ai-corner') {
      aiCornerProgress.value = progress
    } else {
      control.setOneHandedGesturePreview(targetSide, progress, true)
    }
  }

  const onUp = (ev) => {
    if (ev.pointerId !== pointerId) return
    const wasTracking = tracking
    const wasTopArmed = scheme === 'top' && armed
    const finalProgress = scheme === 'ai-corner' ? aiCornerProgress.value : control.oneHandedGestureProgress
    const shouldActivate = wasTracking && (finalProgress >= 0.3 || (finalProgress >= 0.16 && velocity > 0.45))

    cleanup()
    ohGestureArmed.value = null
    if (scheme === 'ai-corner') {
      aiCornerSide.value = null
      aiCornerProgress.value = 0
    } else {
      control.clearOneHandedGesturePreview()
    }

    if (wasTracking || wasTopArmed) {
      ev.stopPropagation()
      suppressNextClick()
      setTimeout(() => { ohTopShieldActive.value = false }, 0)
    } else {
      ohTopShieldActive.value = false
    }
    if (shouldActivate) {
      if (scheme === 'ai-corner') {
        aiCompanion.openCompact()
      } else {
        control.activateOneHanded(targetSide)
      }
    }
  }

  ohGestureCleanup = cleanup
  window.addEventListener('pointermove', onMove, true)
  window.addEventListener('pointerup', onUp, true)
  window.addEventListener('pointercancel', onCancel, true)
  window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false })
}

onMounted(() => {
  screenRef.el = rootEl.value
  syncStageSize()
  if (stageEl.value && typeof ResizeObserver !== 'undefined') {
    stageObs = new ResizeObserver(syncStageSize)
    stageObs.observe(stageEl.value)
  }
  privacy.tick()
  syncPrivacyTicker(privacy.needsTick)
  window.addEventListener('pointerdown', onStagePointerDownCapture, true)
})
watch(() => privacy.needsTick, (shouldRun) => {
  syncPrivacyTicker(shouldRun)
})
watch(() => [system.baseLayer, system.screenOn], ([layer, on]) => {
  if ((layer === 'lock' || !on) && control.oneHanded) {
    control.exitOneHanded()
  }
})
watch(() => control.oneHanded, (active) => {
  if (active) {
    syncStageSize()
    oneHandedControlsVisible.value = true
  } else {
    oneHandedControlsVisible.value = false
    control.oneHandedEditing = false
    resizeCleanup?.()
  }
})
watch(() => control.oneHandedEditing, (editing) => {
  if (editing) {
    oneHandedControlsVisible.value = true
  }
})
onBeforeUnmount(() => {
  syncPrivacyTicker(false)
  resizeCleanup?.()
  ohGestureCleanup?.()
  window.removeEventListener('pointerdown', onStagePointerDownCapture, true)
  if (stageObs) {
    stageObs.disconnect()
    stageObs = null
  }
})

/** 亮度滤镜：控制中心亮度滑块真实压暗屏幕（打开叠层时不遮罩控制中心/通知中心自身） */
const dimOpacity = computed(() => system.anyOverlayOpen() ? 0 : (1 - control.brightness) * 0.72)

const heroBackdropStrength = computed(() => Math.min(
  1,
  Math.max(0, heroVisual.value?.backdropStrength || 0)
))
const heroBackdropStyle = computed(() => {
  const strength = heroBackdropStrength.value
  return {
    opacity: strength
  }
})

function onHeroFrame(nextFrame) {
  heroVisual.value = nextFrame
}

/** 应用打开时桌面不响应手势 */
const homeInteractive = computed(() => system.baseLayer !== 'app' && !privacy.settingsPage)

/**
 * 壁纸可见性：
 * 基础层为 app 时，若应用处于静态铺满 open 态且无手势拉起（homeGestureProgress === 0），
 * 隐藏底部的 wallpaper，杜绝四角圆角拟合误差及页面缩放时的透底。
 * 注意：home-layer 必须常驻 DOM 布局树以提供物理锚点，不可使用 v-show 隐藏。
 */
const isWallpaperVisible = computed(() => {
  if (!system.screenOn) return false
  if (system.baseLayer === 'app') {
    const isFollowingSwipe = system.switcherProgress > 0.01
    if (heroVisual.value?.phase === 'open' && system.homeGestureProgress === 0 && !isFollowingSwipe) {
      return false
    }
  }
  return true
})

/** 状态栏/Home 条配色：
 * 1. 显式覆盖优先（如子页面/弹窗/全屏预览请求 useSystemChrome('light' | 'dark')）
 * 2. 应用内默认：深色背景应用（由 apps.js 的 darkStatusBar 派生）为浅色 chrome（白字/白条），浅色背景应用为深色 chrome（黑字/黑条）
 * 3. 锁屏/桌面默认：浅色 chrome（白字/白条）
 */
const chromeLight = computed(() => {
  if (heroVisual.value?.showingWidgetOnOpen) return true
  if (privacy.settingsPage) return false
  if (system.chromeStyleOverride === 'light') return true
  if (system.chromeStyleOverride === 'dark') return false
  if (system.baseLayer === 'app') return DARK_BG_APPS.includes(system.activeAppId)
  return true
})

/** 底部导航栏自适应深色（白色分享面板或浅色页面使用深色导航条） */
const navDark = computed(() => {
  if (shareStore.isOpen) return true
  return !chromeLight.value
})

/* ================= 叠层手势驱动（NC / CC） ================= */

const GESTURE_SPAN = 620

/**
 * 为一个叠层创建 spring + 进度同步 + closing 动画监听。
 * 手势进行中 progress 由 onProgress 直写（status=dragging）；
 * 松手后 spring 推进（status=settling/closing），到位后 settle。
 */
function useOverlayDriver(name, { axis = 'y', direction = 1, span = GESTURE_SPAN, canStartExtra = null } = {}) {
  const { value, animateTo, snapTo } = useSpring(0, 'ios-gentle')
  let lastDragEnd = 0 // 拖拽结束后抑制紧随的 click，防误关

  // spring 推进 → store（拖拽中不覆盖，拖拽由 onProgress 直写）
  watch(value, (v) => {
    if (system.overlays[name].status !== 'dragging') {
      system.updateSettleProgress(name, v)
    }
  })

  // 外部请求关闭（点空白/点热区/Home 条）→ 播收起动画
  watch(
    () => system.overlays[name].status,
    (status) => {
      if (status === 'closing') {
        animateTo(0, {
          onDone: () => system.settleOverlay(name, false)
        })
      }
    }
  )

  /** 手势配置（供 useSwipeGesture） */
  const gesture = {
    axis,
    direction,
    span,
    threshold: 5,
    canStart: () => {
      if (canStartExtra && !canStartExtra()) return false
      const self = system.overlays[name]
      if (self.status === 'open') return false // 已打开时不重新拖拽
      if (name === 'notificationCenter' || name === 'controlCenter') {
        const other = system.overlays[name === 'notificationCenter' ? 'controlCenter' : 'notificationCenter']
        return other.status === 'closed' || other.status === 'closing'
      }
      return true
    },
    onStart: () => {
      if (ohTopShieldActive.value || control.oneHandedGestureCorner) return
      snapTo(system.overlays[name].progress)
    },
    onProgress: (p) => {
      if (ohTopShieldActive.value || control.oneHandedGestureCorner) {
        if (system.overlays[name].status !== 'closed') system.settleOverlay(name, false)
        snapTo(0)
        return
      }
      system.setOverlayProgress(name, p)
      snapTo(p)
    },
    onRelease: (p, velocity) => {
      if (ohTopShieldActive.value || control.oneHandedGestureCorner) {
        system.settleOverlay(name, false)
        snapTo(0)
        return 0
      }
      lastDragEnd = Date.now()
      const open = p > 0.3 || velocity > 0.45
      system.beginSettle(name, p)
      animateTo(open ? 1 : 0, {
        initialVelocity: velocity,
        onDone: () => system.settleOverlay(name, open)
      })
      return open ? 1 : 0
    }
  }

  /** 面板打开后的「反向滑关闭」手势（挂在叠层根元素上，如 NC 上滑收起） */
  const closeGesture = {
    axis,
    direction: -direction,
    span,
    threshold: 5,
    canStart: () => {
      const status = system.overlays[name].status
      return status === 'open' || status === 'settling'
    },
    onStart: () => snapTo(system.overlays[name].progress),
    onProgress: (p) => {
      const next = 1 - p
      system.setOverlayProgress(name, next)
      snapTo(next)
    },
    onRelease: (p, velocity) => {
      lastDragEnd = Date.now()
      const close = p > 0.18 || velocity > 0.35
      const next = 1 - p
      system.beginSettle(name, next)
      animateTo(close ? 0 : 1, {
        initialVelocity: -velocity,
        onDone: () => system.settleOverlay(name, !close)
      })
      return close ? 1 : 0
    }
  }

  /** 点击热区降级：关⇄开（拖拽后 350ms 内的 click 忽略） */
  function toggle() {
    if (Date.now() - lastDragEnd < 350) return
    const status = system.overlays[name].status
    if (status === 'closed') {
      snapTo(0)
      system.beginSettle(name, 0)
      animateTo(1, { onDone: () => system.settleOverlay(name, true) })
    } else if (status === 'open') {
      system.requestCloseOverlay(name)
    }
  }

  return { gesture, closeGesture, toggle, snapTo, animateTo }
}

const ncStripRef = ref(null)
const ccStripRef = ref(null)
const ncDriver = useOverlayDriver('notificationCenter')
const ccDriver = useOverlayDriver('controlCenter')
registerDriver('notificationCenter', ncDriver)
registerDriver('controlCenter', ccDriver)

/* 应用抽屉驱动：桌面纵向上滑打开（轴 y，span 450） */
const libDriver = useOverlayDriver('appLibrary', {
  axis: 'y',
  direction: -1,
  span: 450,
  canStartExtra: () => system.baseLayer === 'home'
})
registerDriver('appLibrary', libDriver)

useSwipeGesture(ncStripRef, ncDriver.gesture)
useSwipeGesture(ccStripRef, ccDriver.gesture)

const backOverlays = computed(() => ['appLibrary', 'notificationCenter', 'controlCenter']
  .filter(key => system.overlays[key].status !== 'closed'))
const edgeBackTarget = computed(() => {
  const systemModalOpen = control.volumePanelOpen || control.flashlightPanelOpen ||
    control.powerMenuOpen || control.sideVolumeMode !== 'hidden' || privacy.page === 'detail'
  if (!system.screenOn || system.navigationMode !== 'gesture' || system.baseLayer === 'lock' ||
      systemModalOpen || control.oneHandedEditing || system.appSwitcherOpen || system.switcherProgress > 0 ||
      system.homeGestureProgress > 0) return null
  if (backOverlays.value.length) return `overlay:${backOverlays.value.join(',')}`
  if (privacy.settingsPage) return `privacy:${privacy.settingsPage}`
  if (system.baseLayer === 'app') return `app:${system.activeAppId}:${shareStore.isOpen}`
  if (system.baseLayer === 'home') return 'home'
  return null
})

function onEdgeAiCompanion() {
  aiCompanion.openCompact()
}

function onEdgeBack(target) {
  if (backOverlays.value.length) {
    for (const key of backOverlays.value) system.requestCloseOverlay(key)
  } else if (!runBackHandler() && (system.baseLayer === 'app' || target?.startsWith('app:'))) {
    system.goHome()
  }
}
</script>

<template>
  <div
    ref="stageEl"
    class="screen-stage"
    :class="{ 'is-one-handed': control.oneHanded, 'is-one-handed-dragging': !control.oneHanded && control.oneHandedGestureProgress > 0 }"
  >
    <div
      v-show="control.oneHanded || control.oneHandedGestureProgress > 0"
      class="onehanded-backdrop"
      :class="{ 'is-black': control.oneHandedBackdrop === 'black' }"
      :style="{
        backgroundImage: `url(${activeWallpaper})`,
        opacity: control.oneHanded ? 1 : control.oneHandedGestureProgress,
        transition: !control.oneHanded && control.oneHandedGestureProgress > 0 ? 'none' : undefined
      }"
      @click="onOneHandedBackdropClick"
    ></div>

    <div
      v-if="ohGestureArmed"
      class="oh-corner-hold-indicator"
      :class="ohGestureArmed === 'left' ? 'is-left' : 'is-right'"
      data-testid="oh-corner-hold-indicator"
    ></div>

    <!-- 单手模式空白区域控制按钮（竖排单个圆形玻璃按钮，无整体背板，5秒自动隐藏） -->
    <Transition name="oh-bar">
      <div
        v-if="control.oneHanded && oneHandedControlsVisible"
        class="onehanded-controls"
        data-testid="onehanded-controls"
        :style="oneHandedControlsStyle"
        @click.stop
      >
        <button
          type="button"
          class="oh-cc-btn"
          aria-label="恢复全屏"
          title="恢复全屏"
          data-testid="onehanded-full-btn"
          @click="onOneHandedFullClick"
        >
          <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <defs>
              <mask id="oh-full-cut">
                <rect width="32" height="32" fill="white"/>
                <path d="M8.5 12.8V8.5H12.8M23.5 12.8V8.5H19.2M8.5 19.2V23.5H12.8M23.5 19.2V23.5H19.2" stroke="black" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              </mask>
            </defs>
            <rect x="4" y="4" width="24" height="24" rx="6.5" fill="currentColor" mask="url(#oh-full-cut)"/>
          </svg>
        </button>
        <button
          type="button"
          class="oh-cc-btn"
          :class="{ 'is-active': control.oneHandedEditing }"
          :aria-label="control.oneHandedEditing ? '保存尺寸' : '尺寸调节'"
          :title="control.oneHandedEditing ? '保存' : '尺寸调节'"
          data-testid="onehanded-resize-btn"
          @click="onOneHandedEditClick"
        >
          <svg v-if="control.oneHandedEditing" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5.5 12.5L10 17L18.5 7.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <svg
            v-else
            width="24"
            height="24"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            :style="{ transform: control.oneHandedPosition === 'left' ? 'scaleX(-1)' : undefined }"
          >
            <defs>
              <mask id="oh-resize-cut">
                <rect width="32" height="32" fill="white"/>
                <path d="M18 18L11.2 11.2M11.2 17V11.2H17" stroke="black" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              </mask>
            </defs>
            <rect x="4" y="4" width="24" height="24" rx="6.5" fill="currentColor" mask="url(#oh-resize-cut)"/>
          </svg>
        </button>
        <button
          type="button"
          class="oh-cc-btn"
          :aria-label="`切换窗口位置（当前：${oneHandedPositionLabel}）`"
          :title="`切换窗口位置（当前：${oneHandedPositionLabel}）`"
          data-testid="onehanded-pos-btn"
          @click="onOneHandedPosClick"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            :style="{ transform: control.oneHandedPosition === 'right' ? 'scaleX(-1)' : undefined }"
          >
            <defs>
              <clipPath id="oh-cc-pos-clip"><rect x="7" y="3.5" width="18" height="25" rx="4"/></clipPath>
            </defs>
            <path d="M14.2 16C14.2 14.2327 15.6327 12.8 17.4 12.8H25V28.5H14.2V16Z" fill="currentColor" clip-path="url(#oh-cc-pos-clip)"/>
            <rect x="7" y="3.5" width="18" height="25" rx="4" stroke="currentColor" stroke-width="2.4"/>
          </svg>
        </button>
      </div>
    </Transition>

    <div
      ref="rootEl"
      class="screen-view"
      :class="{ 'is-screen-off': !system.screenOn, 'is-one-handed': control.oneHanded }"
      :style="oneHandedViewStyle"
    >
    <!-- 桌面/锁屏统一壁纸（notificationscreen.tsx 同款，本地化） -->
    <div
      v-show="isWallpaperVisible"
      class="wallpaper"
      :style="{ backgroundImage: `url(${activeWallpaper})` }"
    ></div>

    <!-- 桌面（常驻 DOM，支撑解锁入场动效与 Hero 实时锚点计算） -->
    <div
      class="home-layer"
      :style="{ pointerEvents: homeInteractive ? 'auto' : 'none' }"
    >
      <HomeScreen @open-library="libDriver.toggle()" />
    </div>

    <!-- 只在 Hero 过渡期间存在：不变换桌面布局，因此不会污染实时锚点。 -->
    <div
      v-show="heroBackdropStrength > 0"
      class="hero-desktop-backdrop"
      :class="{ 'is-active': heroBackdropStrength > 0 }"
      :style="heroBackdropStyle"
    ></div>

    <!-- 打开中的应用窗口（切换器跟手/打开期间让位给 AppSwitcher 的跟手卡，避免双重渲染） -->
    <AppWindow
      v-if="system.activeAppId"
      v-show="system.switcherProgress <= 0.01"
      :key="system.activeAppId"
      :app-id="system.activeAppId"
      @hero-frame="onHeroFrame"
    />

    <!-- 锁屏（lock 基础层时挂载） -->
    <LockScreen v-if="system.baseLayer === 'lock'" />

    <!-- 系统叠层 -->
    <NotificationCenter />
    <ControlCenter />
    <AppLibrary />

    <!-- 最近任务切换器（App Switcher / Recent） -->
    <AppSwitcher />

    <!-- 音量 Plus 浮层：全屏音量面板 / 侧边音量 / 电源菜单（层级见 tokens.css 的 --z-volume-* / --z-side-volume* / --z-power-menu） -->
    <VolumePanel />
    <FlashlightPanel />
    <SideVolumeOverlay />
    <PowerMenu />
    <ShareSheet />
    <AiScreenGlow :active="system.screenOn && (aiCompanion.isOpen || system.baseLayer === 'app') && (system.activeAppId === 'whatsapp' || system.activeAppId === 'chrome') && aiCompanion.scanning" />
    <AiCompanionPanel v-if="system.screenOn && (aiCompanion.isOpen || system.baseLayer !== 'lock')" />

    <!-- 顶部边缘手势热区：左/中 = 通知中心，右 1/4 = 控制中心 (当叠层打开时禁用热区避免遮挡头部按钮) -->
    <div
      ref="ncStripRef"
      class="edge-zone edge-nc"
      :style="{ pointerEvents: system.anyOverlayOpen() ? 'none' : 'auto' }"
      @click="ncDriver.toggle"
    ></div>
    <div
      ref="ccStripRef"
      class="edge-zone edge-cc"
      :style="{ pointerEvents: system.anyOverlayOpen() ? 'none' : 'auto' }"
      @click="ccDriver.toggle"
    ></div>

    <EdgeBackGesture
      :surface="rootEl"
      :target="edgeBackTarget"
      :show-bubble="backOverlays.length === 0"
      @back="onEdgeBack"
      @ai-companion="onEdgeAiCompanion"
    />

    <!-- 左右底角斜向内滑呼出 AI 伴随视觉指示器 -->
    <div
      v-if="aiCornerSide && aiCornerProgress > 0"
      class="ai-corner-indicator"
      :class="[aiCornerSide === 'left' ? 'is-left' : 'is-right', { 'is-armed': aiCornerProgress >= 0.3 }]"
      :style="aiCornerIndicatorStyle"
      data-testid="ai-corner-indicator"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" class="ai-corner-star">
        <path d="M12 2L14.39 9.61L22 12L14.39 14.39L12 22L9.61 14.39L2 12L9.61 9.61L12 2z" fill="currentColor" />
      </svg>
    </div>

    <!-- 亮度滤镜（永远最上，不拦截事件） -->
    <div class="brightness-filter" :style="{ opacity: dimOpacity }"></div>

    <!-- 灭屏黑幕（控制台模拟关屏，阻断一切交互） -->
    <div v-if="!system.screenOn" class="screen-off"></div>

    <DynamicIsland v-if="!system.anyOverlayOpen() && system.baseLayer !== 'lock'" />
    <PrivacyStatus />
    <PrivacyPanel />
    <StatusBar v-if="!system.anyOverlayOpen()" :light="chromeLight" />
    <!-- 底部导航栏：支持手势条 (HomeIndicator) 与三键导航 (ThreeButtonNav) 切换 -->
    <HomeIndicator v-if="system.navigationMode === 'gesture'" :dark="navDark" />
    <ThreeButtonNav v-else :dark="navDark" />
  </div>

    <!-- 单手模式尺寸调节框 + 贴合圆角的弧形拖动 Bar -->
    <div
      v-if="control.oneHanded && control.oneHandedEditing"
      class="onehanded-edit-frame"
      data-testid="onehanded-edit-frame"
      :style="oneHandedEditFrameStyle"
      @click.stop
    >
      <button
        type="button"
        class="onehanded-resize-handle"
        :class="`pos-${control.oneHandedPosition}`"
        data-testid="onehanded-resize-handle"
        aria-label="等比例缩放调节单手窗口尺寸"
        @pointerdown.prevent.stop="onOneHandedResizeDown"
      >
        <svg width="42" height="42" viewBox="0 0 42 42" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M4.5 29.5A34 34 0 0 1 29.5 4.5"
            stroke="rgba(255, 255, 255, 0.55)"
            stroke-width="4.5"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>

.screen-stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
  background: #000;
}

.onehanded-backdrop {
  position: absolute;
  inset: -24px;
  background-size: cover;
  background-position: center;
  filter: blur(28px) brightness(0.42) saturate(1.1);
  transform: scale(1.06);
}

.onehanded-backdrop::after {
  content: '';
  position: absolute;
  inset: 0;
  background: #000;
  opacity: 0;
  transition: opacity 0.24s ease;
  pointer-events: none;
}

.onehanded-backdrop.is-black::after {
  opacity: 1;
}

.onehanded-controls {
  position: absolute;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 14px;
}

.oh-cc-btn {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  border: 0;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.2);
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.18));
  cursor: pointer;
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, color 0.2s ease;
}

.oh-cc-btn:active {
  transform: scale(0.92);
}

.oh-cc-btn.is-active {
  background: #fff;
  color: #258FFF;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2);
}

.oh-bar-enter-active,
.oh-bar-leave-active {
  transition: opacity 0.24s ease;
}

.oh-bar-enter-from,
.oh-bar-leave-to {
  opacity: 0;
}

.onehanded-edit-frame {
  position: absolute;
  z-index: 45;
  background: transparent;
  box-sizing: border-box;
  touch-action: none;
}

.onehanded-resize-handle {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: nwse-resize;
  touch-action: none;
  filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.35));
}

.onehanded-resize-handle svg {
  display: block;
}

.onehanded-resize-handle.pos-right {
  top: -7px;
  left: -7px;
}

.onehanded-resize-handle.pos-left {
  top: -7px;
  right: -7px;
  cursor: nesw-resize;
  transform: scaleX(-1);
}

.screen-view {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: var(--screen-radius);
  /* 🔴 `overflow: hidden` + `border-radius` 的圆角裁剪在**合成层**上会丢：
     应用根一旦被提升为独立合成层（transform / will-change / filter 等），
     Chrome 会把它的方形纹理整块贴上，**不套父级圆角** ⇒ 屏幕四角会戳出方形直角，
     在机身圆弧之外露出一块页面底色（实测于有头 Chrome；无头软件合成不复现）。
     `clip-path` 是**绘制期**裁剪，合成时按路径生效，不会再丢。
     与 border-radius 同值，视觉不变。 */
  clip-path: inset(0 round var(--screen-radius));
  background: #000;
  transform-origin: top left;
  transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.34s ease, clip-path 0.34s ease;
}

.screen-view.is-one-handed,
.screen-stage.is-one-handed-dragging .screen-view {
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.42);
}

.oh-corner-hold-indicator {
  position: absolute;
  top: 12px;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.34);
  border: 1.5px solid rgba(255, 255, 255, 0.72);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
  pointer-events: none;
  z-index: 95;
  animation: oh-hold-pulse 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.oh-corner-hold-indicator.is-left {
  left: 12px;
}

.oh-corner-hold-indicator.is-right {
  right: 12px;
}

.ai-corner-indicator {
  position: absolute;
  bottom: 14px;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(24, 30, 44, 0.72);
  color: rgba(255, 255, 255, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.32);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  pointer-events: none;
  z-index: 95;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.ai-corner-indicator.is-left {
  left: 14px;
}

.ai-corner-indicator.is-right {
  right: 14px;
}

.ai-corner-indicator.is-armed {
  background: linear-gradient(135deg, rgba(46, 134, 255, 0.92), rgba(108, 92, 231, 0.92));
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.75);
  box-shadow: 0 0 18px rgba(84, 160, 255, 0.65);
}

.ai-corner-star {
  width: 17px;
  height: 17px;
}

@keyframes oh-hold-pulse {
  from {
    opacity: 0;
    transform: scale(0.55);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.home-layer {
  position: absolute;
  inset: 0;
  z-index: var(--z-home);
}

.hero-desktop-backdrop {
  position: absolute;
  inset: 0;
  z-index: var(--z-hero-backdrop);
  pointer-events: none;
  background-color: rgba(0, 0, 0, 0.08);
  backdrop-filter: blur(12px) saturate(92%);
  -webkit-backdrop-filter: blur(12px) saturate(92%);
  will-change: opacity;
}
.hero-desktop-backdrop.is-active {
  will-change: opacity;
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .hero-desktop-backdrop {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    background-color: rgba(0, 0, 0, 0.28);
  }
}

/* 壁纸铺满屏幕（桌面与锁屏同款图片壁纸） */
.wallpaper {
  position: absolute;
  inset: 0;
  z-index: 1;
  background-size: cover;
  background-position: center;
  /* 轻微暗化，让桌面图标/文字更清晰 */
}
.wallpaper::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.12);
}

.edge-zone {
  position: absolute;
  top: 0;
  height: 64px; /* 覆盖状态栏全区，提升下拉可触发性 */
  z-index: var(--z-edge-zone);
  touch-action: none;
}
.edge-nc {
  left: 0;
  right: 26%;
}
.edge-cc {
  right: 0;
  width: 26%;
}

/* 🔴 右上角应用控件让位区（Rect Yield）
   `LargeTitleHeader` 的 `#accessory` 槽（相册右上胶囊）按参考图落在
   y 44.65–85.14、右内缩 17px、宽 144px ⇒ 与上面 64px 高的热区重叠 **44.65–64**。
   不让位的话按钮上半部的点击会被热区截走（点齿轮会翻出控制中心，点列表会拉下通知中心）。
   `.edge-cc` 压到 44px 高；`.edge-nc` 在 y≥44px 处只保留 x < 199px 的部分
   （199 = 360 机身宽 − 17 右内缩 − 144 胶囊宽）。
   ⚠️ 只在真的存在 accessory 时生效 —— 桌面 / 锁屏 / 其余应用仍是完整 64px 全宽热区。 */
.screen-view:has([data-large-title-accessory]) {
  --edge-yield-top: 44px;
  --edge-yield-left: 199px;
}
.screen-view:has([data-large-title-accessory]) .edge-nc {
  clip-path: polygon(
    0 0,
    100% 0,
    100% var(--edge-yield-top),
    var(--edge-yield-left) var(--edge-yield-top),
    var(--edge-yield-left) 100%,
    0 100%
  );
}
.screen-view:has([data-large-title-accessory]) .edge-cc {
  height: var(--edge-yield-top);
}

/* 🔴 沉浸态（Immersive Chrome Yield）
   应用在全屏查看时可以在自己的子树里挂 `data-immersive-chrome`，声明「请把系统状态栏也藏起来」。
   必要性：`StatusBar` 挂在本组件里（应用树之外），`--z-status-bar`(90) > `--z-app-window`(30)
   ⇒ 应用**无论怎么调 z-index 都盖不住它**，只能由这里用 `:has()` 响应。
   ⚠️ 任何应用都可以用这个钩子（不是相册专用）；只在属性真的存在时生效。
   ⚠️ 属性必须用 `|| null` 绑定 —— `false` 会让属性以 "false" 存在，`:has()` 会命中。 */
.screen-view:has([data-immersive-chrome]) .status-bar { opacity: 0; }

.brightness-filter {
  position: absolute;
  inset: 0;
  background: #000;
  pointer-events: none;
  z-index: var(--z-brightness-filter);
  transition: opacity 0.12s linear;
}

/* 灭屏状态：彻底隐藏所有底层图层（桌面、锁屏、壁纸、叠层、状态栏），杜绝四角圆角抗锯齿和硬件加速透色漏光 */
.screen-view.is-screen-off > *:not(.screen-off) {
  visibility: hidden !important;
}

/* 灭屏黑幕：盖住整块屏幕（含状态栏/Home 条），阻断所有指针事件 */
.screen-off {
  position: absolute;
  inset: 0;
  background: #000;
  z-index: 120;
  cursor: default;
}
</style>
