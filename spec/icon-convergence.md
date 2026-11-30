# 图标收敛审计（2026-11-27）

## 方法

用脚本扫 `src/**/*.vue` 共 **490 个文件**，把每个内联 `<svg>` 按
「viewBox + 排序后的 path 集合 + 子元素数」做指纹，忽略尺寸/颜色差异后分组，
取出出现 **≥3 次** 的重复组，共 **49 组**。

## 重复最严重的 10 组

| 图标 | 处数 | 文件数 | 现状 | 处理 |
|---|---|---|---|---|
| 右箭头 `viewBox 0 0 7 12` | 57 | 18 | 内联（50 处带 `.lc-chevron` 等 class） | **未收敛**，见下 |
| 右箭头 `M9 18l6-6-6-6` | 54 | 13 | 内联 | **未收敛** |
| 搜索放大镜 | 47 | 38 | 内联 + 部分 LIcon | 后续 |
| 勾选 ✓ | 38 | 25 | 内联 | 后续 |
| 关闭 × | 37 | 31 | 内联（多形态） | 部分收敛（形状唯一那支） |
| `CLOCK_ICONS.*` | 59 | 4–5 | **已是共享常量** | 无需处理 |
| 垃圾桶 | 13 | 7 | 部分内联 | **已收敛** |
| 关闭 ×（18×24 版） | 13 | 2 | 内联 | **已收敛** |
| 电话听筒（填充） | 9 | 7 | 内联 | **已收敛** |
| 加号 `M12 5v14M5 12h14` | 8 | 7 | 内联 | **已收敛** |

## 本轮落地：4 个通用件 / 40 处 / 20 个文件

| 组件 | 路径 | API | 替换处数 |
|---|---|---|---|
| `PhoneIcon` | `ui/PhoneIcon.vue` | `size` `color` `style` | 9 / 7 文件 |
| `PlusIcon` | `ui/PlusIcon.vue` | `size` `color` `strokeWidth` | 8 / 7 文件 |
| `CloseIcon` | `ui/CloseIcon.vue` | `size` `color` `strokeWidth` | 13 / 2 文件 |
| `TrashIcon` | `ui/TrashIcon.vue` | `size` `color` `strokeWidth` | 10 / 4 文件（system 层）+ 之前电话 6 处 |

`TrashIcon` 同时是「带两条竖线」的唯一正确来源，单测已固化这条。

## 右箭头：已全部收敛（2026-11-28）

`ui/ChevronRight.vue`（24×24 网格）成为唯一来源，共替换 **134 处 / 32 文件**：

| 批次 | 来源 | 处数 | 处理 |
|---|---|---|---|
| 一 | 24 网格 `M9 18l6-6-6-6` + `m9 18 6-6-6-6` 变体 | 70 | size / stroke 语义不变，纯替换 |
| 二 | 7×12 网格 `M1.25 1.25L5.75 6L1.25 10.75` | 57 | 换算 size / stroke |
| 二 | 7×12 变体 `M1 1L6 6L1 11` 与 `M1.5 1.5L5.5 6L1.5 10.5` | 7 | 换算 size / stroke |

**换算公式**（保持渲染后的墨迹宽与线宽不变）：

```
size        = origWidth × (墨迹宽 / viewBox宽) ÷ (6/24)
strokeWidth = 原渲染线宽 × 24 ÷ size
```

7×12 版：`size = w × 2.571`、`strokeWidth = sw × 1.333`
（w=7 / sw=1.6 → size=18 / stroke=2.13，渲染墨迹 4.5px、线宽 1.6px，与原版逐项相等）

**class 依赖已确认无风险**：20 个文件里 `.lc-chevron` / `.chevron-icon` / `.tm-chevron` 等
选择器都没有 width/height/stroke 规则，替换后 class 直接挂在组件根 svg 上，样式不受影响。

### 尺寸收口（2026-11-29）

只统一下载来源还不够 —— 调用方各自传 size 依然会歪（首页 18 / 电话 16 / 闹钟 20）。
组件改为**两档标准形态**，尺寸写死在控件里，**删掉 `size` 与 `strokeWidth` 两个 prop**：

| variant | 尺寸 | 描边 | 用在哪 |
|---|---|---|---|
| `row`（默认） | 18px | 2.13 | 列表行右侧箭头（设置 / 电话 / 模式 / 时钟 / 分享面板传输行） |
| `inline` | 12px | 2.2 | 文本内联（分享面板「隐私保护已开启 >」） |

136 处调用点全部清掉 `:size` / `:stroke-width`，只保留 `color`。
实测三处页面箭头屏幕尺寸统一为 17px（画布 18），电话设置由 16 放大、闹钟由 20 缩小，行高无撑破。

像素验证：设置首页替换前后差异 0.595%（含状态栏时间变化），密码与安全 0.097%，
箭头几何逐项等价（墨迹 4.5px / 线宽 1.6px）。

## 防回归

`tests/messagesApp.test.js` 里三条用例守门：
1. `TrashIcon` 必须有 2 条 `<line>`（桶内竖线）
2. 电话 6 个文件必须用 `<TrashIcon>`，不得再出现缺竖线的内联 path
3. 短信左滑 + 多选栏必须都用 `<TrashIcon>`

## 附录：右箭头 127 处明细（按文件 / 行号）

```
════ 7×12 网格：57 处 / 18 文件 ════
   10  apps/settings/SettingsPrayer.vue  [cell-chevron]  行 512,536,547,564,657,672,691,726,757,767
    8  apps/settings/SettingsAccount.vue  [chevron-icon]  行 146,161,180,197,214,234,252,278
    8  apps/settings/SettingsCloudBackup.vue  [cb-cell-state / cb-restore / cb-cell-sub]  行 538,572,612,652,692,820,1000,1021
    7  apps/settings/SettingsAccountSecurity.vue  [chevron-icon]  行 199,212,224,250,262,274,286
    4  apps/clock/subpages/MuslimAlarmSettings.vue  [setting-chevron]  行 146,159,172,185
    3  apps/settings/SettingsDND.vue  [dc-val / dc-right]  行 132,148,160
    3  apps/settings/SettingsCloudHome.vue  [chevron-icon / apps-sync-all]  行 96,122,282
    2  apps/settings/SettingsWallet.vue  [chevron-icon]  行 85,107
    2  apps/settings/sim/TrafficManage.vue  [tm-chevron]  行 187,206
    2  apps/settings/sim/TmSettings.vue  [tm-chevron]  行 46,70
    1  ui/RegisteredAppList.vue  [lc-chevron]  行 57
    1  ui/ListCell.vue  [lc-chevron]  行 52
    1  apps/settings/SettingsNotifications.vue  [pm-label]  行 360
    1  apps/settings/SettingsApp.vue  [lc-chevron]  行 393
    1  apps/settings/infinixai/AiSubPage.vue  [lc-chevron]  行 87
    1  apps/settings/sim/TmLimit.vue  [tm-chevron]  行 92
    1  apps/settings/sim/TmSaveMode.vue  [tm-chevron]  行 44
    1  apps/settings/accessibility/AccAppClone.vue  [clone-chevron]  行 89

════ 24×24 网格：54 处 / 13 文件 ════
   14  apps/phone/settings/PhoneSettings.vue  [chevron-icon]  行 85,95,105,112,122,129,136,143,152,162,170,180,187,194
   10  apps/phone/settings/PhoneAiAssistant.vue  [row-label / red-dot / summary-text]  行 81,91,123,133,140,178,188,210,220,233
    6  apps/phone/settings/PhoneAdvancedSettings.vue  [row-label / summary-text / row-sub]  行 129,136,149,159,169,241
    5  apps/phone/settings/PhoneCarrierFeatures.vue  [row-label / row-sub]  行 60,74,109,116,123
    4  apps/phone/settings/PhoneHarassmentInterception.vue  [badge-count / row-sub]  行 198,215,228,243
    3  apps/phone/PhoneCallDetailModal.vue  [menu-text]  行 217,224,233
    3  apps/phone/PhoneContactDetailModal.vue  [menu-text]  行 167,174,183
    2  system/ShareSheet.vue  [share-privacy-link / share-transfer-arrow]  行 148,220
    2  apps/phone/settings/PhoneUnknownId.vue  [summary-text / row-label]  行 103,111
    2  apps/phone/settings/PhoneNoiseReduction.vue  [summary-text]  行 68,78
    1  apps/phone/settings/PhoneAbout.vue  [row-sub]  行 49
    1  apps/phone/settings/PhoneAutoRecord.vue  [badge-count]  行 146
    1  apps/phone/settings/PhoneFlashCallSettings.vue  [add-text]  行 103

════ 24 变体：16 处 / 9 文件 ════
    4  apps/settings/modes/ModeDetailView.vue  [cell-chevron]  行 188,214,240,294
    2  apps/settings/modes/ModeActionCategoriesPage.vue  [search-item-cat / cat-chevron]  行 112,143
    2  apps/settings/modes/ModesTab.vue  [mode-chevron]  行 109,124
    2  apps/settings/modes/ModeDndSubpage.vue  [chevron-icon]  行 63,73
    2  apps/settings/modes/AddCustomModeModal.vue  [chevron-icon]  行 96,114
    1  apps/settings/modes/RoutineActionPicker.vue  [picker-row-action]  行 123
    1  apps/settings/modes/ModeActionListPage.vue  [action-item-arrow]  行 98
    1  apps/settings/modes/RoutineConditionPicker.vue  [picker-row-action]  行 134
    1  apps/settings/modes/ModeConditionCategoriesPage.vue  [condition-item-arrow]  行 124

════ 7×12 变体：8 处 / 2 文件 ════
    6  apps/clock/subpages/AlarmEditModal.vue  [chevron-icon]  行 196,230,248,261,274,289
    2  apps/clock/subpages/ClockGeneralSettings.vue  [setting-hint / setting-value]  行 27,40
```


---

## 图标控件档位表（2026-11-30 定稿）

原则：**控件不暴露 `size` / `strokeWidth`**，只暴露 `variant`。档位数量 = 真实语义数量，
每档尺寸互不相同（`tests/iconKit.test.js` 守门）。

| 控件 | 档位 | 尺寸 / 描边 | 用在哪 | 处数 |
|---|---|---|---|---|
| `ChevronRight` | `row` | 18 / 2.13 | 列表行箭头 | 130 |
| | `inline` | 12 / 2.2 | 文本内联（隐私保护链接） | 6 |
| `TrashIcon` | `action` | 18 / 2.2 | 滑动删除、多选删除栏 | 8 |
| | `circle` | 20 / 1.8 | 通知中心 / 锁屏 / 灵动岛 / 最近任务 | 10 |
| | `menu` | 16 / 2 | 详情页菜单行 | 2 |
| `PlusIcon` | `fab` | 26 / 2 | 新建会话浮动按钮 | 1 |
| | `field` | 24 / 1.7 | 输入栏、新建页 | 2 |
| | `row` | 21 / 2.2 | 模式 / 例程列表行 | 5 |
| `PhoneIcon` | `action` | 18 | 左滑呼叫、联系人行 | 3 |
| | `row` | 20 | 详情菜单、搜索行 | 4 |
| | `dial` | 30 | 拨号盘呼叫键 | 1 |
| | `hangup` | 34 | 通话中挂断 | 1 |
| `CloseIcon` | —（只有一档） | 20 / 2.2 | 弹窗关闭 | 13 |

### 这轮修正的不一致

| 问题 | 改前 | 改后 |
|---|---|---|
| 同一语义两个尺寸（滑动删除） | 短信 21、通话 18 | 统一 `action` 18 |
| 多选删除栏与滑动删除不一致 | 22 vs 21 | 都 `action` 18 |
| 短信左滑两个图标大小不一 | 置顶箭头 24、垃圾桶 21 | 都 18 / 2.2 |

保留差异的部分（语义不同，强行统一会破坏页面比例）：拨号盘 30、挂断 34、FAB 26。


---

## 组件铁律：盒子 = 图标本身（2026-11-30 定稿）

这是这一轮返工两次换来的教训，后续所有图标控件都按这条来。

**错误做法**：用标准 24×24 网格，箭头墨迹只占 x 9→15、y 6→18，盒子四周都是空白。
- 左侧：盒子内空白把「辅助文案 → 箭头」的间距撑大 6.75px
- 右侧：为了贴边又要加 `margin-right: -6.15px`
- 结果两边都在打补丁，改一处冒一处

**正确做法**：`viewBox` 裁到「墨迹 + 描边」的包围盒，`width/height` 直接等于图标视觉尺寸。

```vue
<!-- ChevronRight row 档 -->
<svg width="6.1" height="10.6" viewBox="7.935 4.935 8.13 14.13" stroke-width="2.13" />
```

换算：24 网格墨迹 6×12，描边 2.13 外扩 1.065 → 包围盒 8.13×14.13；
要让视觉宽 6.1，缩放比 6.1/8.13 = 0.75 → 高 10.6、视觉线宽 2.13×0.75 = 1.6。

好处：
1. 间距完全由容器 `gap` / `padding` 决定，组件内部零 margin 补偿
2. 右对齐时墨迹右缘天然等于容器右缘，不需要负边距
3. 换网格、换描边都不用再改调用点

**守门**：`tests/iconKit.test.js` 断言 ChevronRight 不得出现负 margin、
`viewBox` 必须裁到墨迹+描边范围、盒子宽度不得回到 18。

同规矩适用范围：`ChevronRight`（row 6.1×10.6 / inline 4.1×7.13）、
`SelectorIcon`（7.6×11.6，SIM 页上网卡/拨号卡的双向箭头）。


---

## 箭头还有三种画法（2026-11-30 补漏）

第一轮只按 `<path d="M9 18l6-6-6-6">` 匹配，漏掉了同形状的其他写法。Wi-Fi 页箭头偏小就是
因为它用的是 `<polyline>`。以后审计图标必须把四种写法都扫：

| # | 画法 | 例子 | 处数 | 状态 |
|---|---|---|---|---|
| 1 | `<path d>` 标准 24 网格 | `M9 18l6-6-6-6` | 54 | 已收敛 |
| 2 | `<path d>` 7×12 网格 | `M1.25 1.25L5.75 6L1.25 10.75` | 57 | 已收敛 |
| 3 | `<path d>` 变体 | `M1 1L6 6L1 11` / `m9 5 7 7-7 7` | 8 | 已收敛 |
| 4 | `<polyline points>` | `points="9 18 15 12 9 6"` | 5 | 已收敛 |
| 5 | 字符 | 直接用 `›` 当箭头 | 11 | 已收敛 |
| 6 | 自绘 9×16 | `M1.4 1.6L7.4 8l-6 6.4`（短信设置） | 7 | 已收敛 |
| — | 导航 / 播放器按钮 | 20px 返回、26px 更多、7px 装饰 caret | 5+ | 保留 |

**审计命令（六种都要扫）**：
```sh
grep -rn 'M9 18l6-6-6-6\|m9 18 6-6-6-6\|M1.25 1.25L5.75\|M1 1L6 6L1 11' src/
grep -rn 'm9 5 7 7' src/ && grep -rn 'points="9 18 15 12 9 6"' src/
grep -rn 'M1.4 1.6L7.4 8' src/ && grep -rn '>›<' src/
```

**未纳入的 3 处**（尺寸必须更大，不是列表行箭头）：
OneLeap 顶部返回钮（20px 左箭头）、通话中「更多」钮（26px 下箭头）、
分享面板渠道 caret（7px 装饰小三角）。

`ChevronRight` 现已支持 `direction="right|left|down|up"`，上/下方向盒子为 10.6 × 6.1，
同样遵守「盒子 = 图标」。


---

## 收尾状态（2026-11-30 20:xx）

**九个图标组件，262 处调用，全仓无重复内联实现。**

| 组件 | 档位 | 调用 |
|---|---|---|
| `ChevronRight` | row 6.1×10.6 · inline 4.1×7.13 · 四方向 | 163 |
| `TrashIcon` | action 18 · circle 20 · menu 16 | 18 |
| `CheckIcon` | sm 10 · md 14 · lg 15.5 | 19 |
| `CloseIcon` | 单档 20 | 18 |
| `SearchIcon` | inline 14 · field 17 · large 33 | 17 |
| `PhoneIcon` | action 18 · row 20 · dial 30 · hangup 34 | 9 |
| `PlusIcon` | fab 26 · field 24 · row 21 | 8 |
| `PlayIcon` | sm 18 · md 22 · lg 34 | 8 |
| `SelectorIcon` | 单档 7.6×11.6（SIM 页双向箭头） | 2 |

**不算「重复实现」、无需收敛的**：
- `CLOCK_ICONS.*` / `GLYPHS.*` / `LIcon`：本来就是共享常量 / 组件，各处只是引用 + 传尺寸
- 业务图形（Wi-Fi 弧线、蓝牙、锁、日历、电池等）：语义不重复，各画各的属正常

**保留的 3 处自绘箭头**（语义不是列表行箭头，尺寸必须更大）：
OneLeap 顶部返回钮（20px）、通话中「更多」钮（26px）、分享面板渠道 caret（7px）。
