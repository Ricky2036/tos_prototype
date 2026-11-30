import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * 图标控件契约
 * ============
 * Ricky 2026-11-30：「控件的目的就是为了保障一致性」。
 * 所以这几个通用图标**不暴露 size / strokeWidth**，只暴露语义档位（variant）。
 * 一旦有人给调用点传像素值，这条用例就会红。
 */
const UI = 'src/components/ui'

const KITS = {
  TrashIcon: ['action', 'circle', 'menu'],
  PlusIcon: ['fab', 'field', 'row'],
  PhoneIcon: ['action', 'row', 'dial', 'hangup'],
  SearchIcon: ['inline', 'field', 'large'],
  CheckIcon: ['sm', 'md', 'lg'],
  CloseIcon: []            // 只有一档，连 variant 都不需要
}

const read = (f) => readFileSync(f, 'utf8')

function walkVue(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walkVue(p, out)
    else if (name.endsWith('.vue')) out.push(p)
  }
  return out
}

test('通用图标控件不暴露 size / strokeWidth', () => {
  for (const c of Object.keys(KITS)) {
    const src = read(join(UI, `${c}.vue`))
    assert.ok(!/\bsize:\s*\{/.test(src), `${c} 不应定义 size prop`)
    assert.ok(!/\bstrokeWidth:\s*\{/.test(src), `${c} 不应定义 strokeWidth prop`)
  }
})

test('档位齐全且每档尺寸唯一', () => {
  for (const [c, variants] of Object.entries(KITS)) {
    const src = read(join(UI, `${c}.vue`))
    for (const v of variants) {
      assert.ok(new RegExp(`\\b${v}:\\s*\\{`).test(src), `${c} 缺 ${v} 档`)
    }
    // 档位尺寸不可重复（否则就是没分档）；size 或 w 两种写法都认
    const sizes = [...src.matchAll(/(?:size|w):\s*([\d.]+)/g)].map(m => m[1])
    if (variants.length > 0) {
      assert.equal(new Set(sizes).size, sizes.length, `${c} 各档尺寸应互不相同`)
    }
  }
})

test('调用点不得给图标传像素尺寸', () => {
  const files = walkVue('src/components').filter(f => !f.includes('/ui/'))
  for (const f of files) {
    const src = read(f)
    for (const c of Object.keys(KITS)) {
      const re = new RegExp(`<${c}\\b[^>]*\\b:size=`)
      assert.ok(!re.test(src), `${f} 仍给 ${c} 传 :size`)
      const re2 = new RegExp(`<${c}\\b[^>]*\\b:stroke-width=`)
      assert.ok(!re2.test(src), `${f} 仍给 ${c} 传 :stroke-width`)
    }
  }
})

test('ChevronRight 盒子等于图标本身，不靠负边距补偿', () => {
  const src = read(join(UI, 'ChevronRight.vue'))
  // 反例：18×18 方形盒子 + margin-right 负值 —— 会造成左侧文案间距被撑大、右侧要打补丁
  assert.ok(!/margin(?:-right)?\s*:\s*-/.test(src), '不得用负边距补偿盒子空白')
  assert.ok(src.includes('7.935 4.935 8.13 14.13'), 'viewBox 应裁到墨迹+描边范围')
  assert.ok(src.includes('4.935 7.935 14.13 8.13'), '上/下方向同理')
  for (const m of src.matchAll(/w:\s*([\d.]+)/g)) {
    assert.ok(Number(m[1]) <= 11, '盒子宽度应接近图标视觉宽度（不得回到 18）')
  }
})

test('选择器图标与 ChevronRight 同规矩', () => {
  const src = read(join(UI, 'SelectorIcon.vue'))
  assert.match(src, /viewBox="2\.2 1\.2 7\.6 11\.6"/, 'viewBox 裁到墨迹+描边')
})

test('滑动删除与多选删除栏同一档（同为 action）', () => {
  const src = read('src/components/apps/messages/ConversationListView.vue')
  const hits = [...src.matchAll(/<TrashIcon\s+variant="([^"]+)"/g)].map(m => m[1])
  assert.equal(hits.length, 2, '短信列表两处删除入口')
  assert.deepEqual([...new Set(hits)], ['action'], '两处必须同档')
})
