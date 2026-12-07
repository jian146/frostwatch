# 霜境防线 · 数值后台（admin）

本文件是 `admin/` 后台的功能说明，也是它的维护契约：**每次改动后台功能、字段或同步方式，都要同步更新本文件**。
游戏侧的运行方式与开发约定见根目录 `AGENTS.md`，数值本身见 `game-data.js`。

## 打开方式

双击 `admin/index.html` 即可，无需构建、无需联网、无需本地服务器。

- React 18 与 htm 已本地化在 `admin/vendor/`，模板用 `htm` 标签，不走 JSX 编译。
- 页面用 `<script src="../game-data.js">` 读取当前数据，因此 `admin/` 与 `game-data.js` 的相对位置不能变。
- 数据读写全部在浏览器内完成，没有后端。

## 数据流与同步

```
game-data.js (window.FrostData)  ──读──▶  后台编辑  ──保存并同步──▶  localStorage["frostwatch:data:v1"]
                                                                        │
index.html 加载 game-data.js ──▶ engine.js 启动 ──优先读取 localStorage──┘
```

| 操作 | 效果 | 生效范围 |
| --- | --- | --- |
| 保存并同步 | 把当前数据写入 localStorage 的 `frostwatch:data:v1` | 回到游戏刷新页面即生效 |
| 导出 game-data.js | 下载按后台数据重新生成的 `game-data.js` | 覆盖项目根目录同名文件，改动进入仓库、换机器也能用 |
| 清除本地覆盖 | 删除 localStorage 覆盖 | 游戏回到文件里的数值 |
| 撤销 | 丢弃未保存修改，回到上次保存的状态 | 仅后台 |
| 导入 JSON / game-data.js | 读入外部数据到编辑器 | 需要再点「保存并同步」才进游戏 |

引擎的合并方式是**按顶层键覆盖**：localStorage 里缺的键继续用 `game-data.js` 的默认值，所以旧版本导出的数据不会让新增字段缺失。

注意事项：

- 本地覆盖优先于文件。手动改过 `game-data.js` 后，如果本浏览器还留着覆盖，看到的是旧数据，先去后台点「清除本地覆盖」。
- `file://` 下 localStorage 在同一浏览器内共享；若通过 `http://` 打开后台，游戏（file://）读不到这份覆盖，后台会显示红色提示，此时请用「导出 game-data.js」。
- 覆盖只影响本机当前浏览器，换浏览器 / 隐私窗口需要重新导入或使用导出的文件。

## 页面结构

左侧导航：

| 分类 | 内容 |
| --- | --- |
| 总览与同步 | 数据来源状态、保存/导出/清除/导入、数据校验结果、上手顺序、数量统计 |
| 普通兵种 / 精英兵种 / 首领模板 / 敌军 | 表格 + 详情编辑 |
| 技能库 | 主动技与被动机制（盾墙、连珠箭等）的统一管理入口 |
| 指挥官天赋 | 开局随机天赋及其 effect |
| 商店科技 | 科技的价格、等级上限与每级 effect |
| 关卡与路线 | 关卡怪物数量公式、按公式估算的第 1~N 步表格、路线主题 |
| 全局与商店 | config、shop、开局部队 starting、旧版天赋耗蓝 talentCost |
| 原始 JSON | 整份数据的文本视图，适合批量替换 |

## 兵种表格与筛选

表格列：模型缩略图、名称/ID（名称后带复制图标，点击直接复制名称）、定位、**职业**、**阵营**、生命、攻击、护甲、**攻击速度**（`1 / 攻击间隔`，次/秒，悬停看原始间隔）、每秒伤害（攻击 ÷ 间隔）、射程、造价（敌军显示漏敌耐久）、**技能**、详情。

「职业」与「阵营」列是内联下拉框，选项来自「职业管理」/「阵营羁绊」页的 bonds 条目（按 `kind` 区分），选中即写回该兵种的 `profession` / `faction` 字段，羁绊统计下次计算时按新值生效；首领模板也能改。若直接改了某个职业或阵营的 ID，这里的下拉会自动跟随（详见下文「职业与阵营羁绊」的 ID 同步说明）。

「技能」列展示该单位已分配的全部技能（名称 + 类型）。点击技能 tag 会弹出技能详情弹窗，**可直接在弹窗里编辑该技能的全部字段**（类型、耗蓝、参数、说明等），也可以点「到技能库编辑」跳到对应技能；tag 右侧的 `×` 取消关联，下方下拉框可直接追加技能库条目。

筛选栏（表格上方）：

- 名称模糊查询：匹配名称或 ID 的任意片段。
- 定位：下拉框，选项由当前表格的 `role` 去重生成。
- 造价下限 / 上限：闭区间；敌军分类下自动变成「漏敌耐久」上下限。
- 清空筛选 + `当前条数 / 总数` 计数。

点任意一行（或「详情」）进入详情页，返回列表时筛选条件保留。

## 详情页

- 左侧 148px 单位大图：优先 `art/<id>-model.png`（修女复用 `priest` 模型，民兵复用 `guard`）；没有模型时回退到 `art/field-units.webp` 图集格子；都没有则显示 ID 简写占位。
- 基本数值：生命、攻击、护甲、攻击间隔、射程、移速、造价、法力上限、初始法力、每秒回蓝、命中回蓝；（敌军另有）漏敌扣耐久。
- 敌军额外有「复用造型 sprite」下拉（`raider` / `wolf` / `shaman` / `brute` / `warlord`）：新敌军没有独立立绘，靠这个字段复用旧图集造型，留空则按 id 找。
- 文本字段：职业定位、天赋名、描述、职业图标 `icon`、弹道特效 `projectile`。
- 标题区的「召唤物」chip 控制 `summonOnly`：勾上后该兵种不进随机招募池，只能由召唤类技能生成（民兵就是这种）。
- **技能**：列出已分配的技能（名称、id、类型、效果摘要），`×` 解除关联；下方下拉框从技能库追加。一个单位可以挂多个技能，同一 `kind` 只有最后一个生效。技能的数值、类型与属性引用统一在「技能库」页维护。
- 复制 / 删除（首领模板不提供）。

## 技能库

- 技能是独立条目，字段分两类：
  - 公共字段：`id`、`name`、`kind`、`icon`、`description`。
  - `kind: "active"`（主动技）：`cost`、`cooldown`、`radius`、`heal`、`damage`、`stun`、`selfBuff?`、`onMeleeContact?`、`requireCombat?`、`buff?`、`summon?`。
  - 其余 `kind`（被动机制）：统一放在 `params` 里，至少包含 `cost`（触发耗蓝）；`synergy` 协战没有触发，不需要 `cost`。
- 支持的 `kind` 与参数：`block` 受击减伤（`reduce` 抵挡值）、`volley` 连珠箭（`every` / `ratio`）、`heal` 主动治疗（`amount` / `interval` / `radius`）、`splash` 溅射（`ratio` / `radius`）、`charge` 冲锋（`mult` / `cooldown`，间隔为 0 时只在本场首次攻击触发）、`pierce` 穿甲（`mult` / `types`）、`sunder` 破甲（`mult` / `ignore` 无视护甲比例）、`synergy` 协战（`type` 统计兵种 / `attack` 每名加成）、`slow` 减速（`ratio` / `attackSlow` / `duration`）、`feedback` 魔法反馈（`drain`）、`burn` 灼烧（`dps` / `duration`）、`guardian` 霜铠护盾（`absorb` / `cooldown`）、`chain` 连锁闪电（`jumps` / `decay` / `radius`）。
- **召唤**：主动技可以带 `summon: { type }`，`type` 从友军兵种库里选。引擎在施法者身边生成该兵种，并同时写入名册——活下来就随下一波上场，阵亡后永久移除。召唤物一般配 `summonOnly`，免得自己出现在商店里。
- **属性引用**：带「固定值 / 引用属性」切换的数值字段可以写成 `{ stat, mult, add }`，引擎按 `单位属性 × mult + add` 实时计算。`stat` 可选 `armor / attack / hp / maxHp / mana / maxMana / delay / reach / speed / cost`。例如盾墙的 `params.reduce = { stat: "armor" }`，护甲 3 就抵挡 3 点，护甲被 buff 提高后减伤同步变高。
- 兵种用 `skills: ["<技能id>", ...]` 关联，一个技能可被多个兵种复用；表格里的「技能」列可直接追加。
- 技能详情页可改全部字段与附加 buff，并显示「关联单位」；**删除技能会自动从所有单位的 `skills` 里移除该 id**。
- 兼容旧数据：如果导入的数据里兵种还带着内联 `skill` 对象或 `block / volley / heal / splash / charge / pierce / sunder / slow / feedback / burn / guardian / chain` 字段，后台会自动按 `kind` 迁移成具名技能并写入 `params`，耗蓝从旧版 `talentCost` 补上。
- 主动技效果由引擎 `tryCastSkill` 解释：`heal` 是最大生命比例，`damage` 是固定伤害，`stun` 是眩晕秒数，`buff` 走通用 buff 结算，`summon` 走 `summonUnit`；被动机制由 `act()` / `hurt()` / `attackOf()` 按 `kind` 结算。新增 `kind` 时要同时改引擎、后台字段面板与本说明。

## 其余分类

- **指挥官天赋**：`effect.gold` 每次结算额外金币，`effect.hp` / `effect.attack` 为全队百分比。引擎只认 `treasury / vigor / fury` 三个 id，改名会被校验拦下。
- **商店科技**：`effect` 为每级增量；价格 = `cost + 已购等级 × shop.techPriceStep`。引擎只认 `steel / doctrine / blizzard / ration`。
- **关卡与路线**：`route` 里的基础兵力、每深度增量、随机上限、精英起始深度与概率、攻坚精英占比、强度系数、精英倍率、奖励公式；下方表格按当前公式估算每一步的敌人数/精英/强度/奖励。路线主题用 chips 多选敌军池。
- **全局与商店**：`config`（步数、刷新价、选中上限、回蓝、开局金币、要塞耐久、战斗上限、分支数）、`shop`（货位、科技涨价、补给价格与回复）、`starting`（开局部队，可增删）、`talentCost`（仅兼容旧存档：机制耗蓝已迁到技能 `params.cost`）。

## 数据文件结构

`game-data.js` 顶层字段：

| 字段 | 说明 |
| --- | --- |
| version | 数据结构版本 |
| config | 全局规则与开局部队 |
| shop | 军需商店货位与补给规则 |
| route | 关卡怪物数量与成长、奖励公式 |
| units / elites | 普通 / 精英兵种 |
| champion | 首领模板（不进随机池） |
| enemies | 敌军与漏敌耐久 |
| skills | 技能库（active 主动技 + 各类被动机制） |
| talents / techs | 天赋与科技 |
| routeThemes | 路线主题与敌军池 |
| talentCost | 旧版兼容：兵种 id → 天赋耗蓝（新数据不再需要） |

新增字段时必须三处同时改：`game-data.js` 默认值、`engine.js` 读取逻辑、后台字段面板（以及本文件）。

## 数据校验

保存前会检查以下问题，有硬错误时「保存并同步」按钮禁用：

- 缺少 `champion`；兵种 / 敌军 / 技能 id 非法或重复。
- 兵种缺少名称，`hp / attack / delay / speed / reach` 不是数字，`delay <= 0`。
- 单位的 `skills` 引用了技能库里不存在的 id；同一单位同一 `kind` 挂了多个技能（只有最后一个生效）。
- 技能的 `kind` 不在支持列表里；主动技耗蓝 / 冷却不是数字，或既无治疗、伤害、buff 也无召唤；主动技的 `summon.type` 不是兵种库里的 id；被动机制缺少 `params`、`params.cost` 不是数字（`synergy` 除外），或参数既不是数字也不是合法属性引用；`synergy` 的 `params.type` 引用了不存在的兵种。
- 路线主题没有敌军池或引用了不存在的敌军；路线主题 / 开局部队引用不存在的 id。
- 科技没有 effect，或科技 / 天赋使用了引擎不认识的 id。

## 新增内容的额外步骤

- **新增兵种**：除数值外，还要补 `art/<id>-model.png` 全身模型，并在 `battlefield.js` 的 `modelTypes` 注册，否则战场不会加载这张图；`icon` / `projectile` 在后台里选。
- **新增技能**：主动技或已有 `kind` 的被动技能，只需在技能库新增条目再到兵种表格关联，无需改代码。要新增一种 `kind`（新的结算方式）时，需要同时改 `engine.js` 的 `act()` / `hurt()` 分支、后台的 `SKILL_KINDS` 字段表与本说明。若技能带来新的 buff 图标，需要在 `battlefield.js` 的 `drawBuffIcon` 补一个分支。
- **新增天赋 / 科技**：需要先在 `engine.js` 里实现对应的结算分支与 id，后台才能让它真正生效（否则校验会提示 id 不被识别）。

## 维护约定

1. 改后台功能、字段名、同步方式或校验规则时，**同一次改动内更新本文件**。
2. 本文件的字段说明必须与 `game-data.js` 和 `engine.js` 的实际读取逻辑一致；三者冲突时以代码为准，并立刻回写文档。
3. 后台改动后至少验证：各分类表格能渲染、进详情能改值、保存后 localStorage 有对应数据、刷新游戏数值跟着变。
# 成长系统与羁绊补充

数据版本 2 增加 progression、bonds 和兵种的 profession、faction。后台加载 v1 覆盖时按 id 继承文件默认职业、阵营和新增天赋，保留用户已编辑的数值。

- 在普通兵种、精英、首领模板和敌军的详情页，通过“职业”和“阵营”下拉框关联羁绊。原 role 继续保存兵种的文字定位。
- “成长节点”页维护天赋候选数、选择深度、营地恢复量、军营折扣、事件代价、危险节点倍率和随机权重。深度 0 代表开局，默认另在第 5、10 步完成战斗后选择。
- 羁绊条目含 id、name、kind、tiers。kind 取职业或阵营，tiers 的 count 是不同兵种数门槛，effect 支持 hp、attack、armor、haste、speed、manaRegen、healing。每个羁绊只应用最高已达档位，作用于对应单位。召唤物不提供计数。
- “指挥官天赋”支持 15 种默认天赋，effect 可编辑负数。hp、attack、haste、speed、healing、discount、postHeal 等为比例，armor、mana、startMana、manaRegen、postMana、gold 为绝对量。meleeHp、meleeArmor、meleeSpeed 作用于近战，rangedSpeed、skirmish 作用于远程，summonHp、summonAttack 作用于召唤物，eliteCap 为精英出战上限。
- 羁绊 id 关联职业和阵营字段，在详情页修改 ID 并离开输入框时自动同步所有关联单位。可在对应独立表格页新增条目，在详情页新增或删除档位。
- 后台“保存并同步”后刷新游戏开启新局，或导出 game-data.js 固化到项目。新系统使用引擎校验阶段和资源，界面禁用按钮用于反馈。

# 职业、羁绊与页面路由

后台使用 Hash 路由，兼容双击本地文件和静态服务器访问。侧栏切换、表格进入详情、返回列表都会更新地址，刷新与浏览器前进、后退从 URL 恢复页面。详情通过稳定条目 id 定位。

| 页面 | 路由 |
| --- | --- |
| 总览与同步 | `#/overview` |
| 普通兵种、精英、首领模板、敌军 | `#/units`、`#/elites`、`#/champion`、`#/enemies` |
| 技能库、指挥官天赋、商店科技 | `#/skills`、`#/talents`、`#/techs` |
| 关卡与路线、全局与商店 | `#/route`、`#/global` |
| 成长节点 | `#/growth` |
| 职业管理 | `#/professions` |
| 阵营羁绊 | `#/bonds` |
| 原始 JSON | `#/json` |

详情链接使用 `?item=<id>`，例如 `#/professions?item=guardian`、`#/bonds?item=human`、`#/units?item=guard`。空路由和未知页面回退到总览，条目不存在时显示对应分类表格。数值修改按“保存并同步”的流程保存。

职业与阵营羁绊共用底层 bonds 数据，按 kind 分别显示。两个表格页均展示名称、ID、激活门槛、各档位效果和关联单位数，可按名称或 ID 搜索。点击行或详情按钮进入编辑，支持新增条目、新增与删除档位、修改效果。

有单位关联的职业或阵营需先在单位详情中变更关联，才能删除。在职业或阵营详情中修改 ID 时会原子更新 units、elites、enemies、champion 的对应引用，并同步当前详情地址。复杂路由逻辑在 admin.js 的 readRoute、navigateRoute 与 useRoutedIndex 中实现。


## 装备库

新增独立表格页面 `#/equipment`，详情链接为 `#/equipment?item=<装备ID>`，刷新、前进和后退保留所定位的详情。初始共有 110 条，支持名称/ID/效果搜索、六品质筛选和类型筛选。

详情可编辑名称、ID、品质、类型、价格、图标、描述、21 种基础词条，以及十种红装现有机制的数值或兵种 ID 参数。机制 ID 由引擎实现固定定义，添加全新机制仍需写引擎逻辑。品质权重、最低深度、装备槽数、商店货位和普通掉率可在表格底部调整。颜色、初始装备列表及其他原始字段可通过 JSON 页编辑。

基础词条是 effect 对象，所有比例字段采用小数，例如 0.1 为 10%。特殊机制采用 mechanic.id 与 mechanic.params。描述是独立文本，改数值后需同步描述。保存检查装备 ID、品质引用、价格、词条数值与开局装备引用。改装备 ID 时同步 equipmentConfig.starting，完整字段和 110 件图鉴见 EQUIPMENT.md。数据版本已升为 3，旧覆盖缺少装备字段时使用文件默认值。
