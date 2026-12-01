import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GLYPHS } from '../src/assets/icons/glyphs.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

test('GLYPHS contains valid fav and shuffle icons', () => {
  assert.ok(GLYPHS.fav, 'GLYPHS.fav must be defined')
  assert.ok(GLYPHS.favor, 'GLYPHS.favor must be defined')
  assert.ok(GLYPHS.shuffle, 'GLYPHS.shuffle must be defined')
  assert.ok(GLYPHS.fav.startsWith('M16.125'), 'GLYPHS.fav starts with expected coordinates')
  assert.ok(GLYPHS.shuffle.startsWith('M2.95312'), 'GLYPHS.shuffle starts with expected coordinates')
})

test('favor.svg and shuffle.svg exist in assets/icons with currentColor', () => {
  const favorSvgPath = path.resolve(__dirname, '../src/assets/icons/favor.svg')
  const shuffleSvgPath = path.resolve(__dirname, '../src/assets/icons/shuffle.svg')
  
  assert.ok(fs.existsSync(favorSvgPath), 'favor.svg exists')
  assert.ok(fs.existsSync(shuffleSvgPath), 'shuffle.svg exists')

  const favorSvg = fs.readFileSync(favorSvgPath, 'utf8')
  const shuffleSvg = fs.readFileSync(shuffleSvgPath, 'utf8')

  assert.ok(favorSvg.includes('fill="currentColor"'), 'favor.svg uses currentColor')
  assert.ok(shuffleSvg.includes('fill="currentColor"'), 'shuffle.svg uses currentColor')
  assert.ok(favorSvg.includes('viewBox="0 0 24 24"'), 'favor.svg has 24x24 viewBox')
  assert.ok(shuffleSvg.includes('viewBox="0 0 24 24"'), 'shuffle.svg has 24x24 viewBox')
})

test('MusicPlayerCard.vue utilizes GLYPHS.fav and GLYPHS.shuffle with interactive toggle', () => {
  const cardPath = path.resolve(__dirname, '../src/components/system/MusicPlayerCard.vue')
  assert.ok(fs.existsSync(cardPath), 'MusicPlayerCard.vue exists')

  const content = fs.readFileSync(cardPath, 'utf8')
  assert.ok(content.includes('GLYPHS.fav'), 'MusicPlayerCard binds GLYPHS.fav')
  assert.ok(content.includes('GLYPHS.shuffle'), 'MusicPlayerCard binds GLYPHS.shuffle')
  assert.ok(content.includes('is-active-fav'), 'MusicPlayerCard includes is-active-fav class')
  assert.ok(content.includes('is-active-shuffle'), 'MusicPlayerCard includes is-active-shuffle class')
})

// 播放/暂停切换按钮：两个图标必须互斥，PlayIcon 无条件渲染会与暂停图标并排显示。
// 断言先剥注释、逐行精确比，改坏任一处条件立刻变红。
const PLAY_TOGGLE_CASES = [
  {
    file: 'src/components/system/MusicPlayerCard.vue',
    play: '<PlayIcon v-else variant="lg" color="currentColor" />',
    pause: '<svg v-if="control.mediaPlaying" width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>'
  },
  {
    file: 'src/components/system/island/templates/MediaExtendedTemplate.vue',
    play: '<PlayIcon v-else variant="md" color="currentColor" />',
    pause: '<svg v-if="isPlaying" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">'
  },
  {
    file: 'src/components/system/island/templates/MicrophoneTemplate.vue',
    play: '<PlayIcon v-else variant="md" color="white" />',
    pause: '<svg v-if="!isMuted" width="42" height="42" viewBox="470 453 42 42" fill="none">'
  },
  {
    file: 'src/components/system/island/templates/ScreenRecordingTemplate.vue',
    play: '<PlayIcon v-else variant="md" color="white" />',
    pause: '<svg v-if="!isPaused" width="42" height="42" viewBox="414 253 42 42" fill="none">'
  },
  {
    file: 'src/components/system/island/templates/TimerTemplate.vue',
    play: '<PlayIcon v-else variant="md" color="white" />',
    pause: '<svg v-if="!isPaused" width="42" height="42" viewBox="470 453 42 42" fill="none">'
  },
  {
    file: 'src/components/apps/voicememos/VoiceMemosApp.vue',
    play: '<PlayIcon v-if="recorder.isPaused" variant="md" color="currentColor" />',
    pause: '<svg v-else width="22" height="22" viewBox="0 0 24 24" fill="currentColor">'
  }
]

function stripComments(source) {
  return source.replace(/<!--[\s\S]*?-->/g, '')
}

function assertPlayToggle(source, spec, label) {
  const lines = stripComments(source).split('\n').map(line => line.trim())
  assert.equal(lines.filter(line => line === spec.play).length, 1, `${label}: PlayIcon 整行精确匹配一次`)
  assert.equal(lines.filter(line => line.startsWith('<PlayIcon')).length, 1, `${label}: 文件内只有一个 PlayIcon`)
  assert.equal(lines.filter(line => line === spec.pause).length, 1, `${label}: 互斥的暂停分支精确匹配一次`)
}

test('播放/暂停切换按钮两个图标互斥（含灵动岛 4 张卡与音乐卡）', () => {
  for (const spec of PLAY_TOGGLE_CASES) {
    const file = path.resolve(__dirname, '..', spec.file)
    assert.ok(fs.existsSync(file), `${spec.file} exists`)
    assertPlayToggle(fs.readFileSync(file, 'utf8'), spec, spec.file)
  }
})

test('互斥守卫本身有牙齿：去掉 v-else / 改错条件必须变红', () => {
  const spec = PLAY_TOGGLE_CASES[2]
  const broken = `<svg v-if="!isMuted" width="42" height="42" viewBox="470 453 42 42" fill="none">\n${spec.play.replace('v-else ', '')}`
  assert.throws(() => assertPlayToggle(broken, spec, 'broken'), /PlayIcon 整行精确匹配一次/)
  const wrongCondition = spec.play.replace('v-else', 'v-if="!isMuted"')
  assert.throws(() => assertPlayToggle(spec.pause + '\n' + wrongCondition, spec, 'wrong'), /PlayIcon 整行精确匹配一次/)
})
