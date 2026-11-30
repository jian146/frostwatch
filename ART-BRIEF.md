# 素材生成规格书（交给第三方出图平台用）

本文档把 frostwatch-demo 里所有跟图片相关的硬性约束集中到一处。
照着生成，回来基本不用返工；不符合的部分 `tools/prep-art.py` 会处理掉。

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

**不再需要大头照和立绘。** 之前那套 `art/<type>.png`（256×256 半身像、384×169 横条立绘）已经废弃，代码不再读取。旧文件留在目录里不影响运行，想清理可以删。

`<type>` 必须和 `engine.js` 里兵种的 `id` 完全一致，全小写、无连字符、无下划线。
现有命名参考：`embermage`、`frostguard`、`stormlancer`、`mountainking`、`archmage`。

**不需要生成的东西：**

- 技能/buff 图标 —— 不是图片，是 `battlefield.js` 里 `drawBuffIcon` 的矢量分支，加代码即可。
- 职业小图标（盾/弓/雪花等）—— 是内联 SVG，在 `app.js` 的 `paths` 里。
- 商店卡片、面板底纹 —— 全部 CSS 绘制。

---

## 2. 为什么尺寸和构图卡这么死

不是审美要求，是渲染代码直接吃这些数值：

- 战场模型是 `ctx.drawImage(model, x - size/2, y, size, size)` —— **整张 144 图被等比缩放到屏幕上的 size**。图内的留白比例会直接变成屏幕上人物和血条的间距，改不了。
- 名册/面板的小方框用 `background-size: contain`，**整张图完整塞进方框**。所以图里的留白会原样变成方框里的空白：顶部留白多，人物就显得小。
- 脚底基线固定在 `y = 137`。这是所有独立模型的对齐点，站位、选中圈、血条都按它算。偏了会出现"人物悬空"或"陷进地里"。

**因为同一张图要缩到 38px 当图标用**，对剪影的要求比纯战场模型更高：缩到指甲盖大小，还得一眼认出是谁。

---

## 3. 技术规格

| 项目 | 要求 | 容差 |
| --- | --- | --- |
| 画布 | 144 × 144，正方形 | 精确 |
| 格式 | PNG-24 带 alpha（RGBA） | 必须 |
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
entire figure and weapon fully inside the frame, feet at the bottom of the canvas, centered.
```

## 7. 提示词模板（中文，即梦/可灵/通义等用）

```
全身游戏单位立绘，{职业}，站立姿态，从头顶到脚底完整可见，
正面、轻微 3/4 转身，面部朝向观众，
{装备}，{配色}，暗黑奇幻厚涂写实风，手绘插画质感，剪影清晰可辨，点缀色饱和，
左上方暖色轮廓光，冷色环境阴影，盔甲与布料细节丰富，
纯白纯色背景，无地面、无投影、无底座、无边框、无文字水印，
人物与武器完整位于画布内，双脚贴近画布底边，水平居中。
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
entire figure and staff fully inside the frame, feet at the bottom of the canvas, centered.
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
entire figure and weapons fully inside the frame, feet at the bottom of the canvas, centered.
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
entire figure and spear fully inside the frame, feet at the bottom of the canvas, centered.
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
| 分辨率 | ≥ 1024 × 1024，越高越好（后期要缩到 144） |
| 背景 | 纯白（首选）或纯绿，**不要**"透明背景"选项 |
| 张数 | 一次 4 张挑 1 张，重点看剪影、朝向、是否全身 |
| 后处理 | 关掉自动加边框、文字、水印、logo |

---

## 11. 拿回来之后：一条命令转成可用素材

原图直接丢进 `art/_raw/`，不用改名（平台给的文件名通常是一长串时间戳，脚本按 `--type` 决定输出名）。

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

如果抠图失败（背景不是纯色、或者出了棋盘格），脚本会直接报错并说明原因，不会静默产出一张带底的图。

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

1. `engine.js`：`definitions` 里的兵种数据（血量/攻击/护甲/射程/移速/法力/价格）。
2. `engine.js`：商店随机池，否则永远刷不出来。
3. `battlefield.js`：`modelTypes` 加 id（不加就不会加载这张图）、`sizeFactor` 定体型、`topGap` 定血条高度。
4. `app.js`：`roles` 选职业图标。头像不用单独注册——只要 `modelTypes` 里有这个 id，名册和面板会自动用同一张全身图。
5. `BALANCE.md`：两张面板表 + 技能表。
6. `AGENTS.md`：素材段。

`topGap` 的算法：模型顶部留白越多，这个值越大（血条离头顶越远）。人物顶到 y=5 时填 0.035–0.05；像迫击炮那种只占下半格的填 0.2 左右。

---

## 附：旧素材的历史差异

旧图集 `art/field-units.webp` 里的 6 个友军（铁卫、游侠、牧师、法师、骑士、火枪）是从 144 格裁出来的，**脚底在 y = 142**，不是 137，内容高 138。它们的 `topGap` 早就按这个构图调好了，所以战场表现正常，不用改。

新素材一律按 137 对齐。两者在名册方框里会有约 3% 的高低差，肉眼看不出来；如果你介意，我可以把这 6 个也重采样到 137。
