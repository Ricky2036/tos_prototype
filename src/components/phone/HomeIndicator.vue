<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import QuickAppSwitch from './QuickAppSwitch.vue'
import { useSwipeGesture } from '../../composables/useSwipeGesture'
import { useSpring } from '../../composables/useSpring'
import { useNavOneHanded } from '../../composables/useNavOneHanded'
import { useControlStore } from '../../stores/controlStore'
import { usePrivacyStore } from '../../stores/privacyStore'
import { useSystemStore } from '../../stores/systemStore'
import { useShareStore } from '../../stores/shareStore'
import { createVelocityTracker } from '../../utils/math'

/**
 * 底部 Home Indicator 手势条：
 * - 点击 = 直接返回桌面 / 解锁 / 收起叠层（点击降级，照顾不会拖拽的评审人）
 * - 上滑 = 跟手缩放预览，松手按速度/进度判定返回或回弹
 * 场景优先级：应用抽屉打开 → 收起抽屉；NC/CC 打开 → 收起对应叠层；
 * 锁屏 → 解锁进桌面；应用内 → 回桌面。
 * 热区比视觉条大（透明延伸区），保证好触发；拖拽后 350ms 内抑制 click。
 */
const props = defineProps({
  dark: { type: Boolean, default: false }
})

const system = useSystemStore()
const control = useControlStore()
const shareStore = useShareStore()
const privacy = usePrivacyStore()
const navOneHanded = useNavOneHanded()
const rootRef = ref(null)
const quickSwitch = ref(null)
const GESTURE_SPAN = 260 // 更小的满量程 → 同样位移给出更大进度，更跟手
const NAV_OH_SPAN = 90
let navOhState = null

const { value: springVal, animateTo, snapTo } = useSpring(0, 'ios-snappy')
watch(springVal, (v) => system.setHomeGestureProgress(v))

/** 当前应该执行的「回退/前进」动作 */
function doAction() {
  if (shareStore.isOpen) {
    shareStore.closeShare()
    return
  }
  // 切换器打开时：点击手势条 = 关闭切换器（回到之前所在层）
  if (system.appSwitcherOpen) {
    system.closeSwitcher()
    return
  }
  const o = system.overlays
  if (o.appLibrary.status !== 'closed') {
    system.requestCloseOverlay('appLibrary')
    return
  }
  if (o.notificationCenter.status !== 'closed') {
    system.requestCloseOverlay('notificationCenter')
    return
  }
  if (o.controlCenter.status !== 'closed') {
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

/* 悬停判定：上滑超过 5% 后【手指停住】→ 激活切换器。
 *
 * 历史问题（Ricky 2026-09-12 第一次反馈）：旧实现每次 pointermove 都 clearTimeout 重计 0.2s，
 * 而真实触摸屏上手指永远有 1~2px 微抖 → 计时器几乎永远凑不满 → 「停留很久也进不了 Recent」。
 * 当时改成「4px 位移容差」。
 *
 * 第五轮再修（Ricky：桌面路径「很难激活」）：4px 位移容差依然不够 ——
 * 实测（/tmp/probe-home-feedback.mjs，停住 360ms）：
 *     完全静止 / 慢飘 20 / 40 / 60 px/s → 都能触发；
 *     慢飘 90 px/s                     → ❌ 计时器被反复清零，永远不触发。
 * 而真实手指「上滑后停住」的头 100~200ms 恰恰还在减速飘移（几十到上百 px/s），
 * 正好落在失败区间 → 体感就是「明明停住了却进不去」。
 *
 * 新判据 = 【速度】：只有速度超过 REST_SPEED 才认为「还在滑」并重置倒计时；
 * 低于阈值（含慢飘）时计时器一直跑，不再被打断。定时器只起一次，靠「重新计时」复位。
 *
 * 拖动全程把进度写给 switcherProgress（跟手缩放连续，滑得越远缩得越小），
 * hero 预览在这条路径不启动（避免双重渲染）。 */
const DWELL_MS = 120
const REST_SPEED = 150 // px/s：低于它视为「停住」（含手指减速末段的慢飘）
let dwellArm = null
let lastMoveAt = 0
let lastRaw = 0

function armDwell() {
  clearTimeout(dwellArm)
  dwellArm = setTimeout(() => {
    dwellArm = null
    system.switcherDwell = true
  }, DWELL_MS)
}

function clearDwellArm() {
  clearTimeout(dwellArm)
  dwellArm = null
  lastMoveAt = 0
}

onBeforeUnmount(clearDwellArm)

const gesture = useSwipeGesture(rootRef, {
  axis: 'y',
  direction: -1,
  span: GESTURE_SPAN,
  threshold: 5,
  alternateAxis: {
    canStart: () => quickSwitch.value?.canStart(),
    onStart: () => quickSwitch.value?.begin(),
    onProgress: (x) => quickSwitch.value?.move(x),
    onRelease: (_, cancelled) => quickSwitch.value?.release(cancelled)
  },
  reverseAxis: {
    canStart: () => navOneHanded.canStart(),
    onStart() {
      navOhState = {
        outerScale: navOneHanded.measureStageScale(rootRef.value),
        side: control.oneHandedPosition || 'right',
        lockedSide: false,
        progress: 0,
        velocity: createVelocityTracker()
      }
      navOhState.velocity.add(0)
      control.setOneHandedGesturePreview(navOhState.side, 0, true)
    },
    onProgress(revPx, otherPx) {
      if (!navOhState) return
      const dy = Math.max(0, revPx / navOhState.outerScale)
      const dx = otherPx / navOhState.outerScale
      if (dx <= -2) {
        navOhState.side = 'left'
        navOhState.lockedSide = true
      } else if (dx >= 2) {
        navOhState.side = 'right'
        navOhState.lockedSide = true
      } else if (!navOhState.lockedSide) {
        if (dx < 0) navOhState.side = 'left'
        else if (dx > 0) navOhState.side = 'right'
      }
      const effectiveTravel = dy + Math.min(Math.abs(dx), dy) * 0.35
      const progress = Math.min(1, Math.max(0, (effectiveTravel - 6) / NAV_OH_SPAN))
      navOhState.progress = progress
      navOhState.velocity.add(effectiveTravel)
      control.setOneHandedGesturePreview(navOhState.side, progress, true)
    },
    onRelease(_, __, cancelled) {
      if (!navOhState) return
      const { side, progress, velocity } = navOhState
      navOhState = null
      navOneHanded.settleGesture(side, progress, velocity, NAV_OH_SPAN, cancelled)
    }
  },
  canStart: () =>
    Boolean(privacy.settingsPage) ||
    system.baseLayer === 'app' ||
    system.baseLayer === 'lock' ||
    system.appSwitcherOpen ||
    system.anyOverlayOpen() ||
    // 桌面上也允许：有最近任务时，上滑停驻 = 打开切换器（iOS 同样支持）
    (system.baseLayer === 'home' && system.recentApps.length > 0),
  onStart() {
    snapTo(system.homeGestureProgress)
    clearDwellArm()
    // 每次手势开始都重置悬停标记：上一次手势（尤其是从切换器恢复应用那条路径）
    // 可能把它留成 true，否则这一次轻微上滑会被误判为「已悬停」而直接打开切换器。
    system.switcherDwell = false
    /* 第八轮（需求⑥）：清掉上一次手势残留的横向/纵向位移与速度 ——
       否则卡片会带着上一轮的偏移与形变出生。 */
    system.resetSwitcherDrag()
  },
  onProgress(p, d, other) {
    const switcherCandidate =
      !privacy.settingsPage &&
      system.recentApps.length > 0 &&
      system.baseLayer !== 'lock' &&
      !system.anyOverlayOpen() &&
      !system.appSwitcherOpen // 切换器已打开时不再驱动跟手进度（否则会在堆叠上再叠跟手卡）
    if (switcherCandidate) {
      /* 跟手缩放：进度直接用【原始位移】除以满量程，而不是 useSwipeGesture 传来的
         已截断到 0..1 的 p —— 这样越过满量程（GESTURE_SPAN）之后手指继续上滑，
         卡片还会继续无极变小（Ricky 2026-09-12：上滑越远缩得越小，但不许缩到不见）。
         d 本身带橡皮筋（越界后增速放缓），所以不会失控。 */
      const raw = typeof d === 'number' ? d : p * GESTURE_SPAN
      system.setSwitcherProgress(Math.max(0, raw / GESTURE_SPAN))
      /* 「停住」判定（第五轮改为速度判据，见上方注释）：
         算出这一帧的手指速度 —— 超过 REST_SPEED 才算「还在滑」并重置倒计时；
         低于阈值（含慢飘）就什么都不做，让已起的计时器继续跑。 */
      const now = performance.now()
      let speed = 0
      if (lastMoveAt) {
        const dt = now - lastMoveAt
        speed = dt > 0 ? (Math.abs(raw - lastRaw) / dt) * 1000 : 0
        if (speed > REST_SPEED) {
          if (system.switcherDwell) system.switcherDwell = false // 又快起来了 → 撤销
          if (p >= 0.05) armDwell()
          else clearDwellArm()
        } else if (p >= 0.05 && dwellArm === null && !system.switcherDwell) {
          armDwell()
        } else if (p < 0.05) {
          clearDwellArm() // 上滑量不足 → 撤销待激活状态，避免浅滑也被判成停驻
        }
      } else if (p >= 0.05 && dwellArm === null && !system.switcherDwell) {
        // 手势的第一帧：没有上一帧可算速度 → 直接起算
        armDwell()
      }
      /* 第八轮（需求⑥）：把【副轴（横向）位移】与纵向瞬时速度一并发布出去。
         AppSwitcher 的跟手卡用 other 做 X 轴跟随、用 speed 做弹性挤压拉伸。
         other 在 useSwipeGesture 里不做任何截断/橡皮筋（它是被丢弃的那个分量），
         所以这里原样透传；纵向仍走 progress（与旧行为完全一致）。 */
      system.setSwitcherDrag(other || 0, raw, speed)
      lastMoveAt = now
      lastRaw = raw
    } else {
      snapTo(p) // 无最近任务：保持原 hero 预览
    }
  },
  onRelease(p, velocity, cancelled) {
    clearDwellArm()
    if (cancelled) {
      system.switcherDwell = false
      system.setSwitcherProgress(0)
      system.resetSwitcherDrag()
      animateTo(0)
      return 0
    }
    /* 第八轮（需求⑥）：松手即刻把「手指瞬时速度」清零 —— 速度项驱动的是
       弹性挤压（scaleX/scaleY 反向变化），松手后它必须立刻退场，
       否则卡片会带着形变停在原地。横向/纵向【位移】保留，由 AppSwitcher 的
       followFree 弹簧在落位过程中平滑归零（落位那一刻必须严格等于槽位几何，
       否则与堆叠前卡交接会跳一下）。 */
    system.switcherDragV = 0
    /* 激活条件（第五轮）：上滑 >5% 且【速度 ≥150px/s 的停顿持续了 120ms】。
       松手时的速度门槛与 REST_SPEED 同源 —— 要求「到松手那一刻手指仍处于停住状态」，
       所以真正的快甩（手指一直在动，凑不满 120ms 的静止）依旧走回桌面，与 iOS 一致。 */
    const canDwellOpen =
      system.switcherDwell &&
      Math.abs(velocity) * GESTURE_SPAN <= REST_SPEED &&
      !privacy.settingsPage &&
      system.recentApps.length > 0 &&
      !system.anyOverlayOpen() &&
      system.baseLayer !== 'lock'

    if (canDwellOpen) {
      system.openSwitcher()
      return 0
    }

    // 未激活：跟手进度归零，走原逻辑（回桌面 / 回弹）
    system.setSwitcherProgress(0)
    /* 第八轮：这条路径上跟手卡会立刻卸载（进度归零），横向/纵向偏移不再有人消费
       —— 一并清掉，避免在下一次手势真正开始前残留在 store 里。 */
    system.resetSwitcherDrag()

    if (system.baseLayer === 'home' && !privacy.settingsPage && !system.anyOverlayOpen()) {
      animateTo(0, { initialVelocity: velocity })
      return 0
    }

    const goHome = p > 0.16 || velocity > 0.4
    if (goHome) {
      // AppWindow 必须先捕获当前跟手矩形；动画接管后再清空进度。
      doAction()
    } else {
      animateTo(0, { initialVelocity: velocity })
    }
    return goHome ? 1 : 0
  }
})

/* 深色（浅色背景上，如白色设置页）与浅色（深色背景，如桌面壁纸/深色页面）：
 * 浅色状态下采用 0.65 保持在深黑背景下的高对比与可见性；深色状态下采用 0.4 保持在浅底上的清晰度 */
const bg = computed(() => (props.dark ? 'rgba(0, 0, 0, 0.4)' : 'rgba(255, 255, 255, 0.65)'))

function onTap() {
  // 拖拽松手后浏览器会补发 click，350ms 内忽略防误回桌面
  if (Date.now() - gesture.lastDragEndAt() < 350) return
  doAction()
}
</script>

<template>
  <QuickAppSwitch ref="quickSwitch" />
  <div ref="rootRef" class="home-indicator" @click="onTap">
    <div class="bar" :style="{ background: bg }"></div>
  </div>
</template>

<style scoped>
.home-indicator {
  position: absolute;
  bottom: 0;
  left: 76px;
  right: 76px;
  /* 热区高于视觉条：向上透明延伸，同时避开左右底角 AI 伴随手势热区 */
  height: var(--home-indicator-zone);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 9px;
  z-index: var(--z-home-indicator);
  cursor: pointer;
  touch-action: none;
}
.bar {
  width: 134px;
  height: 5px;
  border-radius: 2.5px;
  transition: transform 0.15s ease, background 0.22s ease;
  pointer-events: none;
}
.home-indicator:active .bar { transform: scaleX(0.92); }
@media (prefers-reduced-motion: reduce) {
  :global(.screen-view.is-one-handed:has(> .home-indicator)) { transition: none !important; }
}
</style>
