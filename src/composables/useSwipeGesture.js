import { onMounted, onUnmounted } from 'vue'
import { clamp, rubberBand, createVelocityTracker } from '../utils/math'

/**
 * 通用跟手滑动手势（Pointer Events，鼠标/触摸统一）。
 *
 * useSwipeGesture(elRef, {
 *   axis: 'y',            // 主轴
 *   direction: -1,        // 有效方向（上滑=-1，下滑=+1，左滑=-1，右滑=+1）
 *   edgeZone: null,       // { from: 'top'|'bottom'|'left'|'right', size: 28 } 起始热区（相对元素自身）
 *   span: 848,            // 进度满量程（px）
 *   canStart: () => true, // 前置条件
 *   onStart,              // 手势捕获成功
 *   onProgress(p, deltaPx, otherPx),   // 拖拽中：p 为 0..1 进度；
 *                                      //   deltaPx = 主轴位移（带橡皮筋）；
 *                                      //   otherPx = 【副轴】原始位移（第八轮新增，
 *                                      //   需求⑥「X、Y 轴共同跟手」要用它做横向跟随）
 *   alternateAxis,        // 可选的副轴手势，包含 canStart / onStart / onProgress(px) / onRelease(px, cancelled)
 *   reverseAxis,          // 可选的主轴反向手势（delta < 0），包含 canStart / onStart(e) / onProgress(revPx, otherPx) / onRelease(revPx, otherPx, cancelled)
 *   onRelease(p, velocity, cancelled) => target // 松手：返回 0|1 作为弹簧落点；velocity 单位 progress/s
 * })
 *
 * 关键点：pointerdown 在元素上，move/up/cancel 挂在 window 上 ——
 * 窄热区（如 22px 侧缘）内第一步移动就离开元素也能持续追踪。
 * 返回值暴露 lastDragEndAt()：拖拽结束时间戳，click 处理器用它抑制
 * 拖拽松手后紧随的合成 click（避免误触 tap 行为）。
 */
export function useSwipeGesture(elRef, options) {
  const {
    axis = 'y',
    direction = -1,
    edgeZone = null,
    span = 800,
    threshold = 8,
    canStart = null,
    onStart = null,
    onProgress = null,
    onRelease = null,
    alternateAxis = null,
    reverseAxis = null
  } = options

  let el = null
  let tracking = false   // 已按下，等待方向锁定
  let captured = false   // 方向已锁定，手势归我
  let pointerId = null
  let primaryAllowed = false
  let alternateAllowed = false
  let reverseAllowed = false
  let useAlternate = false
  let useReverse = false
  let startPos = 0
  let startOther = 0
  let lastDelta = 0
  let lastOther = 0
  let dragEndAt = 0
  const tracker = createVelocityTracker()

  const posOf = (e) => (axis === 'y' ? e.clientY : e.clientX)
  const otherOf = (e) => (axis === 'y' ? e.clientX : e.clientY)

  function inEdgeZone(e) {
    if (!edgeZone || !el) return true
    const r = el.getBoundingClientRect()
    const scale = axis === 'y' ? r.height / (options.logicalHeight || r.height)
                               : r.width / (options.logicalWidth || r.width)
    const size = edgeZone.size * (scale || 1)
    switch (edgeZone.from) {
      case 'top': return e.clientY - r.top <= size
      case 'bottom': return r.bottom - e.clientY <= size
      case 'left': return e.clientX - r.left <= size
      case 'right': return r.right - e.clientX <= size
      default: return true
    }
  }

  function onPointerDown(e) {
    if (e.button != null && e.button !== 0) return
    if (tracking || e.isPrimary === false || !inEdgeZone(e)) return
    primaryAllowed = !canStart || canStart(e)
    alternateAllowed = Boolean(alternateAxis && (!alternateAxis.canStart || alternateAxis.canStart(e)))
    reverseAllowed = Boolean(reverseAxis && (!reverseAxis.canStart || reverseAxis.canStart(e)))
    if (!primaryAllowed && !alternateAllowed && !reverseAllowed) return
    tracking = true
    captured = false
    useAlternate = false
    useReverse = false
    pointerId = e.pointerId
    startPos = posOf(e)
    startOther = otherOf(e)
    lastDelta = 0
    lastOther = 0
    tracker.reset()
    tracker.add(0)
    // move/up 挂 window：指针离开窄热区后仍能追踪到阈值并完成手势
    window.addEventListener('pointermove', onPointerMove, true)
    window.addEventListener('pointerup', onPointerUp, true)
    window.addEventListener('pointercancel', onPointerCancel, true)
    window.addEventListener('blur', onBlur)
  }

  function unbindWindow() {
    window.removeEventListener('pointermove', onPointerMove, true)
    window.removeEventListener('pointerup', onPointerUp, true)
    window.removeEventListener('pointercancel', onPointerCancel, true)
    window.removeEventListener('blur', onBlur)
  }

  function onPointerMove(e) {
    if (!tracking || e.pointerId !== pointerId) return
    const delta = (posOf(e) - startPos) * direction
    const otherDelta = otherOf(e) - startOther

    if (!captured) {
      // 方向锁定：主轴位移超阈值且明显大于副轴
      if (Math.abs(delta) < threshold && Math.abs(otherDelta) < threshold) return
      // 若已显露反向位移且水平尚未远超阈值，暂留一帧以区分“斜向反向滑”与“纯横向切应用”
      if (reverseAllowed && delta < -2 && Math.abs(delta) < threshold && Math.abs(otherDelta) < threshold * 2) return
      useReverse = reverseAllowed && delta <= -threshold && Math.abs(delta) >= Math.abs(otherDelta) * 0.45
      useAlternate = !useReverse && Math.abs(otherDelta) > Math.abs(delta) * 1.2
      if (useReverse ? !reverseAllowed : useAlternate ? !alternateAllowed : !primaryAllowed || delta < 0) {
        tracking = false
        unbindWindow()
        return
      }
      captured = true
      tracker.reset()
      tracker.add(0)
      if (useReverse) reverseAxis.onStart?.(e)
      else if (useAlternate) alternateAxis.onStart?.()
      else onStart?.()
    }

    if (useReverse) {
      const revDelta = Math.max(0, -delta)
      lastDelta = revDelta
      lastOther = otherDelta
      reverseAxis.onProgress?.(revDelta, otherDelta)
      e.preventDefault?.()
      return
    }

    if (useAlternate) {
      lastDelta = otherDelta
      alternateAxis.onProgress(otherDelta)
      e.preventDefault?.()
      return
    }

    let d = delta
    // 越界橡皮筋（0..span 之外）
    if (d < 0) d = rubberBand(d, span * 0.4)
    if (d > span) d = span + rubberBand(d - span, span * 0.4)
    lastDelta = d
    tracker.add(d)
    const p = clamp(d / span, -0.2, 1.2)
    /* 第三个参数 = 副轴位移（第八轮新增）。它【不】参与方向锁定与进度计算，
       只是原样交给调用方 —— HomeIndicator 用它驱动卡片的横向跟手（需求⑥）。 */
    onProgress && onProgress(clamp(p, 0, 1), d, otherDelta)
    // 捕获期间抑制事件继续传播（防文本选中/点击穿透等默认行为）
    e.preventDefault?.()
  }

  /** 结束（松手或系统取消）：有捕获就走完整 release 流程，绝不留下悬空进度 */
  function finish(cancelled) {
    if (!tracking) return
    tracking = false
    unbindWindow()
    if (!captured) return
    captured = false
    dragEndAt = Date.now()
    if (useReverse) {
      reverseAxis.onRelease?.(lastDelta, lastOther, cancelled)
      return
    }
    if (useAlternate) {
      alternateAxis.onRelease(lastDelta, cancelled)
      return
    }
    const vPx = cancelled ? 0 : tracker.velocity()  // px/ms
    const vProgress = (vPx * 1000) / span           // progress/s
    const p = clamp(lastDelta / span, 0, 1)
    const target = onRelease ? onRelease(p, vProgress, cancelled) : (p > 0.5 ? 1 : 0)
    return target
  }

  function onPointerUp(e) { if (e.pointerId === pointerId) finish(false) }
  function onPointerCancel(e) { if (e.pointerId === pointerId) finish(true) }
  function onBlur() { finish(true) }

  onMounted(() => {
    el = elRef.value
    if (!el) return
    el.style.touchAction = 'none'
    el.addEventListener('pointerdown', onPointerDown)
  })

  onUnmounted(() => {
    unbindWindow()
    if (!el) return
    el.removeEventListener('pointerdown', onPointerDown)
  })

  return {
    /** 拖拽结束时间戳（含 cancel），用于抑制紧随的 click */
    lastDragEndAt: () => dragEndAt
  }
}
