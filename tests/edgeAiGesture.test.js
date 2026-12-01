import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { useAiCompanionStore } from '../src/stores/aiCompanionStore.js'

test('EdgeBackGesture component integrates hover loading spinner and AI star icon', () => {
  const edgePath = resolve(process.cwd(), 'src/components/phone/EdgeBackGesture.vue')
  const content = readFileSync(edgePath, 'utf8')

  // 必须声明 ai-companion 事件派发
  assert.ok(content.includes("defineEmits(['back', 'ai-companion'])"))

  // 必须包含悬停加载圈圈与 AI 星星图标的 DOM 容器与 testid
  assert.ok(content.includes('data-testid="edge-ai-spinner"'), '应包含加载圈圈容器')
  assert.ok(content.includes('data-testid="edge-ai-star"'), '应包含 AI 星星图标容器')

  // 必须使用四角星 sparkle SVG 路径
  assert.ok(content.includes('M12 2L14.39 9.61L22 12L14.39 14.39L12 22L9.61 14.39L2 12L9.61 9.61L12 2z'), '应使用标准四角星 AI 矢量路径')

  // 必须包含悬停和加载时长配置
  assert.ok(content.includes('HOVER_HOLD_DELAY'), '应定义悬停停顿时间')
  assert.ok(content.includes('LOADING_DURATION'), '应定义圈圈加载时长')

  // 样式中必须定义旋转与弹出动效，且加载时箭头隐藏
  assert.ok(content.includes('.is-ai-loading'), '应支持 is-ai-loading 状态')
  assert.ok(content.includes('.is-ai-ready'), '应支持 is-ai-ready 状态')
  assert.ok(content.includes('edge-ai-spin'), '应包含圈圈旋转动画')
  assert.ok(content.includes('edge-ai-star-pop'), '应包含星星弹出动画')
})

test('ScreenView binds @ai-companion to open compact AI companion panel', () => {
  const screenPath = resolve(process.cwd(), 'src/components/phone/ScreenView.vue')
  const content = readFileSync(screenPath, 'utf8')

  assert.ok(content.includes('@ai-companion="onEdgeAiCompanion"'), 'ScreenView 应监听 EdgeBackGesture 的 ai-companion 事件')
  assert.ok(content.includes('function onEdgeAiCompanion()'), 'ScreenView 应实现 onEdgeAiCompanion 响应函数')
  assert.ok(content.includes('aiCompanion.openCompact()'), 'onEdgeAiCompanion 应调用 openCompact 展开面板')
  assert.ok(content.includes("if (system.baseLayer === 'home') return 'home'"), '桌面层应允许边缘手势目标以支持唤起 AI 伴随')
})

test('aiCompanionStore opens and manages compact companion mode', () => {
  setActivePinia(createPinia())
  const ai = useAiCompanionStore()

  assert.equal(ai.mode, 'closed')
  assert.equal(ai.isOpen, false)

  ai.openCompact()
  assert.equal(ai.mode, 'compact')
  assert.equal(ai.isOpen, true)
  assert.equal(ai.isCompact, true)

  ai.close()
  assert.equal(ai.mode, 'closed')
  assert.equal(ai.isOpen, false)
})
