# 素材生成规格书（交给第三方出图平台用）

本文档把 frostwatch-demo 里所有跟图片相关的硬性约束集中到一处。
第三方按下列规格交付原图与成品，开发者按接入清单验收。裁切、缺失肢体、混入背景或主体轮廓不清，需要回到原图修正。

更新依据为当前 game-data.js、battlefield.js、app.js、admin/admin.js 与 tools/prep-art.py。项目路径为 D:/project/my/dqq/frostwatch-demo。

---

## 第三方交付摘要

开始出图前，将本文件与 3 张现有模型参考一起交给制作方，建议使用 `archmage-model.png`、`frostguard-model.png` 和 `grunt-model.png`。按职业选最相近的参考，统一视角、光照与材质。下文的主色和装备是外包设计建议，替换已有角色时优先保留原角色识别特征。

| 交付物 | 文件位置 | 检查重点 |
| --- | --- | --- |
| 高分辨率原图 | `art/_raw/<id>-source-v1.png` | 单角色完整全身，建议 1024 × 1024，保留可修改版本 |
| 游戏成品 | `art/<id>-model.png` | 144 × 144、RGBA、真实透明、水平居中、脚底基线约 y=137 |
| 可选源工程 | `art/_raw/<id>-source-v1.psd` 等 | 有分层制作时保留图层，方便改武器和配色 |
| 批次说明 | 随交付包提供 | 写出 id、中文名、版本、原图背景、成品透明情况和特殊体型 |

交付包内保留 `art/` 层级，方便合并到项目。文件名以本文件中的 id 为准，大小写一致。每个成品只包含一个单位造型。迫击炮这类组合单位可以将操作手与武器作为一个完整造型。

替换前备份旧成品，随后将新成品复制到同名路径。完成复制后刷新游戏和数值后台，检查战场、名册、选中面板及商店中的显示。新增兵种需要完成第 14 节的代码接入。

### 导出时特别注意

- **保留画布尺寸和透明留白**。最终导出关闭自动裁掉透明像素，保持 144 × 144。白幕和绿幕只用于原图，游戏成品须保留真实 alpha。
- **用深浅两种底色检查边缘**。棋盘格须来自编辑器的透明预览；把图片放到深色底后，原来的棋盘格应消失。检查白边、绿边、武器间隙和身体内侧的背景残留。
- **保持全身与装备完整**。高帽、长矛、马匹、法杖、锤头、炮口和车轮都应位于画布内。长武器可斜持，身体保留足够面积。
- **把身份画在角色上**。用武器形状、盔甲厚度、帽型和主色区分兵种。以 32px、48px、144px 三种尺寸检查，细小纹章只作补充。
- **保持脚下干净**。引擎绘制地面、脚底阴影、选中圈、精英光环、血条、蓝条与战斗特效。成品将透明空间留给这些效果。
- **使用静态单帧 PNG**。当前渲染器读取一张站姿图，通过代码产生轻微起伏和攻击位移。动作序列、八方向图集或 GIF 如需使用，应另行约定帧布局并开发播放逻辑。
- **统一颜色输出**。建议 sRGB、8 位/通道 RGBA，使用无损压缩。导出后复查颜色与透明通道。
- **确认交付使用权**。交付方注明生成工具或素材来源，并确认图片可用于本项目及后续修改。

---

## 1. 一个兵种只要 1 张图

**全身照，一张，通吃所有位置。**

| 文件 | 尺寸 | 背景 | 画面内容 |
| --- | --- | --- | --- |
| `art/<type>-model.png` | 144 × 144（1:1） | **完全透明** | 全身站立，正面或轻微 3/4 |

这张图同时用于：

- 战场上的单位模型（自动战斗、选中圈、血条蓝条都挂在它上面）
- 名册卡片左侧的小方框（38px，窄屏 32px）
- 单位信息面板左侧的头像格（36px，单选时 76px）
- 商店卡片、作战手册

**不再需要大头照和立绘。** 之前那套 `art/<type>.png`（256×256 半身像、384×169 横条立绘）已经废弃，代码不再读取。旧文件留在目录里不影响运行，交付新图时保留现有文件，由项目维护者统一决定清理。

`<type>` 必须和 `game-data.js` 里兵种的 `id` 完全一致，保留原有小写字母与连接符。例如民兵队长的 id 是 `militia-captain`，文件名必须为 `militia-captain-model.png`。新增 id 建议使用小写英文字母、数字与短横线。
现有命名参考：`embermage`、`frostguard`、`stormlancer`、`mountainking`、`archmage`。

**不需要生成的东西：**

- 技能/buff 图标 —— 不是图片，是 `battlefield.js` 里 `drawBuffIcon` 的矢量分支，加代码即可。
- 职业小图标（盾/弓/雪花等）—— 是内联 SVG，在 `app.js` 的 `paths` 里。
- 商店卡片、面板底纹 —— 全部 CSS 绘制。

---

## 2. 为什么尺寸和构图卡这么死

不是审美要求，是渲染代码直接吃这些数值：

- 战场模型是 `ctx.drawImage(model, x - size/2, y, size, size)` —— **整张 144 图被等比缩放到屏幕上的 size**。图内留白比例会影响人物显示大小。血条高度和点选热区由 topGap 调整，体型由 sizeFactor 调整。
- 名册/面板的小方框用 `background-size: contain`，**整张图完整塞进方框**。所以图里的留白会原样变成方框里的空白：顶部留白多，人物就显得小。
- 脚底基线固定在 `y = 137`。这是所有独立模型的对齐点，站位、选中圈、血条都按它算。偏了会出现"人物悬空"或"陷进地里"。

**因为同一张图要缩到 38px 当图标用**，对剪影的要求比纯战场模型更高：缩到指甲盖大小，还得一眼认出是谁。

---

## 3. 技术规格

| 项目 | 要求 | 容差 |
| --- | --- | --- |
| 画布 | 144 × 144，正方形 | 精确 |
| 格式 | 8 位/通道 RGBA PNG（含 alpha） | 必须 |
| 背景 | 完全透明，四角 alpha = 0 | 必须 |
| 人物高度 | 标准人形 **131px**（占画布 91%） | 128–134，矮单位见下 |
| 脚底位置 | 距底边 **7px**（y = 137） | 136–138 |
| 水平居中 | 人物躯干中心对齐 x = 72 | ±8px |
| 四边留白 | 左/右/上至少 4px，内容不贴边 | 必须 |
| 文件体积 | 建议 < 120 KB | 建议 |

**身高不是死的。** 131px 是标准人形（步兵、法师、射手）的高度。刻意矮壮的单位可以更矮：迫击炮小队实测 107px，山丘之王 118px。矮单位的代价是 `topGap` 要相应加大，否则血条会飘在半空。身高低于 120 时，在交付时告诉我，我来调 `topGap`。

---

## 4. 构图规则

- **全身站立**，头到脚完整，不裁切。头顶和脚底都要留出可见的余量——这张图要缩到 38px 当头像，任何裁切都会变成"没头"或"没脚"。
- **正面或轻微 3/4 正视，面部朝向观众**。不要纯侧面剪影。现有模型都是这个站姿：`archmage`、`frostguard` 几乎是正面，`embermage` 偏得最多，接近 3/4。代码不做水平翻转、敌我共用同一张图，站姿不一致会非常扎眼。
- **武器、盾牌可以偏向一侧**（参考霜铠卫士的盾在右、大法师的法杖在右），但身体不要整体侧过去。
- **长武器（长矛、法杖、巨剑）必须收在画布内**，可以斜举，但不能超出边界。武器出界会导致后期缩放时人物被压小，在 38px 里就更看不清了。
- **不画地面、不画投影、不画底座、不画边框**。脚底直接悬空，地面是引擎画的地形；小方框里也不该出现一块影子。
- 不要景深虚化，全身都要清晰 —— 屏幕上一共只有 32–48px 高。

---

## 5. 画风基线

现有素材的共同点，新图必须能混进去：

- 欧美奇幻厚涂（painterly realism），不是日式、不是卡通、不是 3D 渲染。
- 暗色调为主，冷色环境 + 暖色轮廓光（左上打光）。
- 材质区分明确：金属高光锐利、毛皮哑光、布料有褶皱。
- **剪影优先**：缩到 32px 还能靠轮廓认出是谁。配色要比真实世界更饱和一点，否则缩小后全糊成一团灰。

---

## 6. 提示词模板（英文，通用性最好）

```
Full-body game unit sprite of {a}, standing upright, entire body from head to feet fully visible,
front-facing with a slight three-quarter turn, face toward the viewer,
{equipment}, {palette}, dark fantasy painterly realism, hand-painted illustration,
crisp readable silhouette, saturated accents, warm rim light from upper left, cool ambient shadow,
detailed armor and cloth, isolated on a solid pure white background,
no ground, no cast shadow, no base, no border, no text, no watermark,
entire figure and weapon fully inside the frame, feet near the bottom with visible padding, horizontally centered.
```

## 7. 提示词模板（中文，即梦/可灵/通义等用）

```
全身游戏单位立绘，{职业}，站立姿态，从头顶到脚底完整可见，
正面、轻微 3/4 转身，面部朝向观众，
{装备}，{配色}，暗黑奇幻厚涂写实风，手绘插画质感，剪影清晰可辨，点缀色饱和，
左上方暖色轮廓光，冷色环境阴影，盔甲与布料细节丰富，
纯白纯色背景，无地面、无投影、无底座、无边框、无文字水印，
人物与武器完整位于画布内，双脚靠近底部并保留余量，水平居中。
```

---

## 8. 三个填好的例子（照抄改词即可）

**远程法系**

```
Full-body game unit sprite of a battle mage, standing upright, entire body from head to feet fully visible,
front-facing with a slight three-quarter turn, face toward the viewer,
holding a tall gnarled staff crowned with a floating ember flame, hooded crimson and black robe with gold trim,
deep crimson and charcoal palette with orange fire accents, dark fantasy painterly realism, hand-painted illustration,
crisp readable silhouette, saturated accents, warm rim light from upper left, cool ambient shadow,
detailed cloth and metal, isolated on a solid pure white background,
no ground, no cast shadow, no base, no border, no text, no watermark,
entire figure and staff fully inside the frame, feet near the bottom with visible padding, horizontally centered.
```

**重甲前排**

```
Full-body game unit sprite of a heavy armored shieldmaiden, standing upright, entire body from head to feet fully visible,
front-facing with a slight three-quarter turn, face toward the viewer,
holding a large spiked round shield and a short axe, ice-blue plate armor with white fur mantle and horned helm,
pale blue, steel and white fur palette with frost accents, dark fantasy painterly realism, hand-painted illustration,
crisp readable silhouette, saturated accents, warm rim light from upper left, cool ambient shadow,
detailed armor and fur, isolated on a solid pure white background,
no ground, no cast shadow, no base, no border, no text, no watermark,
entire figure and weapons fully inside the frame, feet near the bottom with visible padding, horizontally centered.
```

**敏捷射手**

```
Full-body game unit sprite of a lightning spearman, standing upright, entire body from head to feet fully visible,
front-facing with a slight three-quarter turn, face toward the viewer,
raising a long spear crackling with blue electricity, light leather armor with fur shoulders and a bronze helm,
olive leather, bronze and electric blue palette, dark fantasy painterly realism, hand-painted illustration,
crisp readable silhouette, saturated accents, warm rim light from upper left, cool ambient shadow,
detailed leather and metal, isolated on a solid pure white background,
no ground, no cast shadow, no base, no border, no text, no watermark,
entire figure and spear fully inside the frame, feet near the bottom with visible padding, horizontally centered.
```

---

## 9. 负面提示词（务必带上）

```
checkerboard, transparency grid, alpha pattern, drop shadow, ground plane, base, pedestal,
frame, border, text, watermark, signature, logo, multiple characters, duplicate limbs,
cropped head, cropped feet, cropped weapon, cut off at edge, close-up, portrait, headshot,
half body, bust, motion blur, lens flare, depth of field,
photorealistic photograph, 3d render, octane, cartoon, chibi, anime, pixel art
```

**为什么要把 `portrait, headshot, half body, bust` 写进负面词：** 出图模型看到"游戏单位图"很容易给半身像。这里只要全身，一旦出了半身，缩到 38px 就是一张糊掉的脸。

**为什么要把 `checkerboard, transparency grid` 写进负面词：** 很多模型会把"透明背景"画成灰白棋盘格图案并烘进像素。那不是真透明，导进游戏会看到一块方格。要求**纯白纯色背景**，后期用脚本抠掉，比让它画透明可靠得多。

---

## 10. 出图平台的参数建议

| 项目 | 建议 |
| --- | --- |
| 比例 | 1:1 正方形（不要 16:9、不要 3:4、不要竖构图） |
| 分辨率 | 建议 1024 × 1024，正方形，保留高分辨率原图用于调整 |
| 背景 | 支持真实 alpha 时交付透明原图；使用本项目 prep-art.py 时交付纯白或纯绿原图 |
| 张数 | 一次 4 张挑 1 张，重点看剪影、朝向、是否全身 |
| 后处理 | 关掉自动加边框、文字、水印、logo |

---

## 11. 拿回来之后：一条命令转成可用素材

以下命令从 `frostwatch-demo` 目录执行，依赖可用的 Python 与 Pillow。原图放进 `art/_raw/`，脚本按 `--type` 决定输出名，执行时会覆盖同名成品，先保留旧版本副本。

**仅对白底或绿底原图使用此脚本。** 当前 flood_background() 会先转成 RGB，丢弃输入 alpha，已有透明 PNG 应由图像编辑工具保留 alpha、裁切内容、等比缩放、对齐到 144 × 144 后直接交付，避免送入此脚本。

```bash
# 抠背景 + 缩到 144 + 对齐基线 137 + 水平居中
python tools/prep-art.py --type embermage art/_raw/Single_full_body_game_unit_spr_xxx.png

# 只想先看尺寸对不对，不写文件
python tools/prep-art.py --type embermage --keep art/_raw/xxx.png
```

脚本会自动做这些事，并打印实测的 bbox / 高度 / 居中偏差：

1. 从四条边泛洪抠掉纯色背景（白幕、绿幕都支持）。
2. 裁到内容边界。
3. 按内容高度缩放到 131px。
4. 贴到 144×144 透明画布：水平居中，脚底压在 y = 137。
5. 存成 `art/<type>-model.png`。

如果抠图失败（背景不是纯色、或者出了棋盘格），脚本可能报错，也可能遗留封闭背景、白边或绿边，输出后仍需在深色与浅色背景上人工检查。

---

## 12. 验收清单（我会逐条检查）

| # | 检查项 | 判定 |
| --- | --- | --- |
| 1 | 尺寸精确 144×144 | 必须 |
| 2 | RGBA，四角 alpha = 0 | 必须 |
| 3 | 内容高度 128–134（标准人形），底边 y 136–138 | 必须 |
| 4 | 水平居中偏差 ≤ 8px | 必须 |
| 5 | 内容不贴边（左/右/上 ≥ 4px） | 必须 |
| 6 | 无阴影、底座、边框、文字、水印 | 必须 |
| 7 | 缩到 32px 仍能认出是谁 | 人工看 |
| 8 | 正面/轻微 3/4 正视，不是纯侧面 | 人工看 |
| 9 | 全身完整，不是半身像 | 人工看 |
| 10 | 画风和现有模型能混排 | 人工看 |

---

## 13. 新兵种填空表

要一次做多个兵种，先把这张表填完，再按行生成，避免风格漂移。

| id（小写） | 中文名 | 定位 | 主武器 | 主色 | 关键轮廓特征 | 全身图 |
| --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  | ☐ |
|  |  |  |  |  |  | ☐ |
|  |  |  |  |  |  | ☐ |

填完之后，`{a}` = 中文名+定位（如 "a heavily armored shieldmaiden"），`{equipment}` = 主武器 + 护甲，`{palette}` = 主色 + 点缀色。

---

## 14. 图到位之后还要改的代码（给我做，不是给平台）

素材放好只是第一步，一个兵种真正能上场还需要：

1. `game-data.js`：确认对应 id 的兵种定义；新增兵种的技能关联也在此文件，技能条目在 skills。
2. `engine.js`：确认数据所属类别会进入商店随机池；summonOnly 单位仅通过召唤获得。替换现有图片时无需更改数值或技能。
3. `battlefield.js`：`modelTypes` 加 id（不加就不会加载这张图）、`sizeFactor` 定体型、`topGap` 定血条高度。
4. `app.js`：名册和面板从 modelTypes 自动读取模型，职业图标由数据的 icon 指定。若为 sister 或 militia 制作独立图，还需删除 battlefield.js 与 admin/admin.js 中对应的 spriteAlias / SPRITE_ALIAS 复用项，并注册 modelTypes。
5. `BALANCE.md`：两张面板表 + 技能表。
6. `AGENTS.md`：素材段。

`topGap` 可从非透明内容上边界 y ÷ 144 估算，顶部留白越多，这个值越大，用于将血条和热区贴近真实模型顶部。人物顶到 y=5 时填 0.035–0.05；像迫击炮那种只占下半格的填 0.2 左右。

---

## 附：旧素材的历史差异

旧图集 `art/field-units.webp` 里的 6 个友军（铁卫、游侠、牧师、法师、骑士、火枪）是从 144 格裁出来的，**脚底在 y = 142**，不是 137，内容高 138。它们的 `topGap` 早就按这个构图调好了，所以战场表现正常，不用改。

新素材一律按 137 对齐。两者在名册方框里会有约 3% 的高低差，肉眼看不出来；第三方替换这些模型时统一交付 y=137 基线，维护者同时复核 topGap。


## 15. 当前角色清单与文件名

本表根据当前 game-data.js 的 id 整理。造型列用于向第三方说明识别方向，制作方应对照现有 PNG 保持一致。标记为“待独立接入”的角色可以制作素材，接入前按第 14 节调整注册与别名。

| id | 中文名 | 成品文件 | 当前加载方式 | 造型识别方向 |
| --- | --- | --- | --- | --- |
| guard | 铁卫步兵 | `guard-model.png` | 独立模型 | 钢甲、蓝色披布、大盾，厚重方形轮廓 |
| archer | 林地游侠 | `archer-model.png` | 独立模型 | 绿色斗篷、长弓、箭袋，轻装轮廓 |
| priest | 圣光牧师 | `priest-model.png` | 独立模型 | 白金法袍、治疗法杖，温暖圣光点缀 |
| mage | 寒霜法师 | `mage-model.png` | 独立模型 | 冰蓝长袍、冰晶法杖，尖锐冰晶形状 |
| knight | 银翼骑士 | `knight-model.png` | 独立模型 | 银蓝骑甲、马匹、骑枪，完整人马轮廓 |
| gunner | 矮人火枪手 | `gunner-model.png` | 独立模型 | 矮人、棕橙胡须、长火枪，低矮横向武器 |
| sorceress | 女巫 | `sorceress-model.png` | 独立模型 | 紫袍、银发、月牙水晶杖 |
| breaker | 破法者 | `breaker-model.png` | 独立模型 | 红金重甲、符文盾、双头刃 |
| mortar | 迫击炮小队 | `mortar-model.png` | 独立模型 | 橄榄绿操作手、铜炮管、轮式炮架 |
| embermage | 灰烬法师 | `embermage-model.png` | 独立模型 | 赤黑长袍、橙色火焰法杖 |
| frostguard | 霜铠卫士 | `frostguard-model.png` | 独立模型 | 冰蓝板甲、白毛披肩、大盾 |
| stormlancer | 雷矛手 | `stormlancer-model.png` | 独立模型 | 轻甲、长矛、蓝色闪电点缀 |
| militia-captain | 民兵队长 | `militia-captain-model.png` | 独立模型 | 人类队长、醒目肩甲与指挥装备，区别于普通民兵 |
| militia | 民兵 | `militia-model.png` | 当前复用 guard，待独立接入 | 简易皮甲、朴素武器，保持召唤步兵身份 |
| grunt | 兽族步兵 | `grunt-model.png` | 独立模型 | 绿色皮肤、宽肩肌肉、大斧 |
| bloodshaman | 兽族萨满 | `bloodshaman-model.png` | 独立模型 | 兽族法袍、图腾法杖、红色仪式装饰 |
| sister | 战争修女 | `sister-model.png` | 当前复用 priest，待独立接入 | 白金修女战袍、圣徽，区别于普通牧师 |
| paladin | 圣骑士 | `paladin-model.png` | 独立模型 | 金白板甲、金发、方头战锤 |
| archmage | 大法师 | `archmage-model.png` | 独立模型 | 蓝色尖帽、长白胡须、青色水晶杖 |
| mountainking | 山丘之王 | `mountainking-model.png` | 独立模型 | 橙色编辫胡须、角盔、双锤、矮壮体型 |
| champion | 凛冬统领 | `champion-model.png` | 当前使用旧图集，待独立接入 | 统领重甲、指挥披风，区别于圣骑士与山丘之王 |
| raider | 冻原掠兵 | `raider-model.png` | 当前使用旧图集，待独立接入 | 粗制近战武器、冻原掠兵轻甲 |
| wolf | 霜牙战狼 | `wolf-model.png` | 当前使用旧图集，待独立接入 | 完整四足狼体、尖耳、獠牙 |
| shaman | 荒原巫师 | `shaman-model.png` | 当前使用旧图集，待独立接入 | 敌方法袍、巫火法杖，与友军 bloodshaman 区分 |
| brute | 重甲蛮兵 | `brute-model.png` | 当前使用旧图集，待独立接入 | 厚重蛮兵甲、大型近战武器 |
| warlord | 霜角督军 | `warlord-model.png` | 当前使用旧图集，待独立接入 | 醒目霜角与督军重甲；当前树状路线的攻坚关使用普通怪和精英怪组合 |

### 地图与图集的交付边界

`art/frost-pass.webp` 是整张雪地地图，`art/field-units.webp` 是旧单位图集。制作单个角色时交付独立 PNG。若要替换敌军，可按本表生成 raider / wolf / shaman / brute / warlord 独立模型，然后注册 modelTypes。旧图集按固定 6 × 2 格、每格 144px 取样，整张尺寸为 864 × 288；移动槽位或改变格数会影响原有单位。

### 可直接转发给制作方的需求单

> 请按本文指定 id 制作单个全身角色，参考提供的现有模型统一画风与视角。每个角色交付一张高分辨率原图和一张 144 × 144 RGBA 透明 PNG 成品，成品命名为 <id>-model.png。角色水平居中，脚底基线约 y=137，头、脚、武器完整，四边留出透明余量。请在 32px 缩略图下确认身份可辨，并在深浅底色上确认真实透明及干净边缘。交付时注明特殊体型、来源与使用权。
