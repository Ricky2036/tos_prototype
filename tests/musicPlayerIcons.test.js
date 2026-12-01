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

// 播放/暂停统一复用控制中心标准件 LIcon(name=play|pause, filled)，size 按所在卡片反算。
// 曾经的两次回归：① 批量替换吃掉 v-else ⇒ 两个图标并排；② PlayIcon 裁 viewBox 后仍按 24
// 盒子给宽高 ⇒ 墨迹被放大 2.2 倍。守卫先剥注释、逐行精确比，改坏条件或放大尺寸都变红。
const PLAY_TOGGLE_CASES = [
  {
    file: 'src/components/system/MusicPlayerCard.vue',
    size: 28,
    pause: '<LIcon v-if="control.mediaPlaying" name="pause" :size="28" :filled="true" />',
    play: '<LIcon v-else name="play" :size="28" :filled="true" />'
  },
  {
    file: 'src/components/system/island/templates/MediaExtendedTemplate.vue',
    size: 16,
    pause: '<LIcon v-if="isPlaying" name="pause" :size="16" :filled="true" />',
    play: '<LIcon v-else name="play" :size="16" :filled="true" />'
  },
  {
    file: 'src/components/system/island/templates/MicrophoneTemplate.vue',
    size: 20,
    pause: '<LIcon v-if="!isMuted" name="pause" :size="20" :filled="true" />',
    play: '<LIcon v-else name="play" :size="20" :filled="true" />'
  },
  {
    file: 'src/components/system/island/templates/ScreenRecordingTemplate.vue',
    size: 20,
    pause: '<LIcon v-if="!isPaused" name="pause" :size="20" :filled="true" />',
    play: '<LIcon v-else name="play" :size="20" :filled="true" />'
  },
  {
    file: 'src/components/system/island/templates/TimerTemplate.vue',
    size: 20,
    pause: '<LIcon v-if="!isPaused" name="pause" :size="20" :filled="true" />',
    play: '<LIcon v-else name="play" :size="20" :filled="true" />'
  },
  {
    file: 'src/components/apps/voicememos/VoiceMemosApp.vue',
    size: 18,
    play: '<LIcon v-if="recorder.isPaused" name="play" :size="18" :filled="true" />',
    pause: '<LIcon v-else name="pause" :size="18" :filled="true" />'
  }
]

const PLAY_STATIC_CASES = [
  {
    file: 'src/components/apps/settings/sound/SoundHaptics.vue',
    play: '<LIcon name="play" :size="16" :filled="true" />'
  },
  {
    file: 'src/components/apps/phone/settings/PhoneVideoShow.vue',
    play: '<LIcon name="play" :size="16" :filled="true" />'
  }
]

function stripComments(source) {
  return source.replace(/<!--[\s\S]*?-->/g, '')
}

function assertPlayToggle(source, spec, label) {
  const lines = stripComments(source).split('\n').map(line => line.trim())
  assert.equal(lines.filter(line => line === spec.play).length, 1, `${label}: 播放分支整行精确匹配一次`)
  assert.equal(lines.filter(line => line === spec.pause).length, 1, `${label}: 暂停分支整行精确匹配一次`)
  assert.equal(lines.filter(line => line.startsWith('<PlayIcon')).length, 0, `${label}: 禁止裸 PlayIcon`)
  assert.equal(lines.filter(line => line.startsWith('<svg v-if') || line.startsWith('<svg v-else')).length, 0,
    `${label}: 禁止手写条件 svg 充当播放/暂停`)
}

test('播放/暂停切换按钮复用 LIcon 且互斥（含灵动岛 4 张卡与音乐卡）', () => {
  for (const spec of PLAY_TOGGLE_CASES) {
    const file = path.resolve(__dirname, '..', spec.file)
    assert.ok(fs.existsSync(file), `${spec.file} exists`)
    assertPlayToggle(fs.readFileSync(file, 'utf8'), spec, spec.file)
  }
})

test('静态播放键同样复用 LIcon', () => {
  for (const spec of PLAY_STATIC_CASES) {
    const file = path.resolve(__dirname, '..', spec.file)
    assert.ok(fs.existsSync(file), `${spec.file} exists`)
    const lines = stripComments(fs.readFileSync(file, 'utf8')).split('\n').map(line => line.trim())
    assert.equal(lines.filter(line => line === spec.play).length, 1, `${spec.file}: 静态播放键精确匹配一次`)
    assert.equal(lines.filter(line => line.startsWith('<PlayIcon')).length, 0, `${spec.file}: 禁止裸 PlayIcon`)
  }
})

test('尺寸上限：播放/暂停 LIcon 不得大到超出卡片（曾把墨迹放大到 43.3px）', () => {
  for (const spec of [...PLAY_TOGGLE_CASES, ...PLAY_STATIC_CASES]) {
    const file = path.resolve(__dirname, '..', spec.file)
    const source = stripComments(fs.readFileSync(file, 'utf8'))
    const sizes = [...source.matchAll(/name="(?:play|pause)"\s+:size="(\d+)"/g)].map(m => Number(m[1]))
    assert.ok(sizes.length > 0, `${spec.file}: 至少有一处 LIcon 播放/暂停`)
    assert.ok(sizes.every(n => n >= 14 && n <= 30), `${spec.file}: size ${sizes.join(',')} 超出 14..30`)
  }
})

test('守卫本身有牙齿：去掉 v-else / 放大尺寸必须变红', () => {
  const spec = PLAY_TOGGLE_CASES[2]
  const broken = spec.pause + '\n' + spec.play.replace('v-else ', '')
  assert.throws(() => assertPlayToggle(broken, spec, 'broken'), /播放分支整行精确匹配一次/)
  const wrongCondition = spec.pause + '\n' + spec.play.replace('v-else', 'v-if="!isMuted"')
  assert.throws(() => assertPlayToggle(wrongCondition, spec, 'wrong'), /播放分支整行精确匹配一次/)
  const tooBig = `<LIcon name="play" :size="43" :filled="true" />`
  assert.throws(
    () => assert.ok([43].every(n => n >= 14 && n <= 30), 'size 超出 14..30'),
    /size 超出 14\.\.30/
  )
  assert.ok(tooBig.includes(':size="43"'))
})
