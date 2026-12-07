# 霜境防线开发指南

本文件是 frostwatch-demo 的 AI 与智能体开发入口。开始修改前先阅读本文件，再读取涉及的最新源码。其他 AI 工具也可将此文件作为项目上下文手动加载。

每次开发前先通读仓库内的 Markdown：本文件、`BALANCE.md`，以及 `../.workbuddy-ai/memory/` 下的当日记录。文档与代码不一致时，以代码为准并顺手把文档改回来。

## 项目与运行

这是受 Warcraft 风格启发的单人守波策略小游戏，使用原生 HTML、CSS、JavaScript 和 Canvas 2D。源码位于当前目录，直接用现代浏览器打开 index.html 即可游玩。当前没有构建步骤、运行时第三方依赖、后端和持久化存档，刷新网页会重开战役。

全部可调数值（兵种、精英、敌军、天赋、科技、关卡怪物数量与成长、商店与全局规则）集中在 `game-data.js`，engine.js 只负责流程。改数值可以用 `admin/index.html` 的 React 后台，也可以直接手改数据文件。

父目录还包含其他独立项目。本指南的开发范围为 frostwatch-demo。

## 当前玩法

- 战役采用树状路线，共 15 步，开局从三个随机天赋中选一个，初始有 60 金币、100 要塞耐久，以及战争修女 1 名、步兵 2 名、游侠 2 名、牧师 1 名。完成第 5、10 步攻坚后再次选择天赋，已选天赋持续叠加。
- 玩家在备战期购买部队和军需、调整站位，随后开始自动战斗。战斗中允许玩家覆盖单位的默认行为。
- 所有友军均为普通或精英兵种。精英采用 elite 字段，允许重复招募。战争修女、圣骑士、大法师、山丘之王和凛冬统领均属精英。
- roster 是跨回合常驻名册。存活单位保留剩余生命和法力，阵亡单位永久移除。补给恢复生命与法力，科技提升属性上限时不会额外治疗。
- 每回合进入备战时自动免费刷新商店一次，包括初始回合。单批固定有 3 种随机且互不重复的兵种，每件招募 1 名，另有最多 2 件随机科技或补给。
- 普通与精英兵种共同进入随机池，均可在后续库存中再次出现。商品价格按基础价格乘以 1 + (wave - 1) × 0.1 后四舍五入。
- 备战期可反复花费 REROLL_COST 刷新全部库存，当前固定为 10 金币。已购单位保留，售罄标记随库存替换清除。战斗、结算和终局阶段不能刷新或购买。
- state.shopRefreshes 记录本局累计刷新次数，包含免费与付费刷新。UI 重绘不应触发刷新。
- 战斗在敌军全灭、友军全灭或达到 65 秒时结算。存活敌军会扣除要塞耐久，要塞尚存则获得金币。第 15 步后要塞耐久大于 0 即获胜。

## 文件职责

| 文件 | 职责 |
| --- | --- |
| index.html | 页面结构、画布、部队与商店面板、对话框 |
| style.css | 响应式布局、军备面板、精英描边、商店和操作台样式 |
| game-data.js | 全部策划数值，挂到 window.FrostData；engine.js 启动时读取 |
| engine.js | 随机数、名册、商店、指令、战斗推进、结算（数值全部来自 game-data.js） |
| battlefield.js | 地图和单位绘制、特效、选择圈、拖框、单位及 buff 命中检测 |
| app.js | DOM 更新、输入事件、快捷键、音效、主循环、引擎与渲染器连接 |
| admin/ | React 数值后台（本地 UMD React + htm，无构建），保存后写入 localStorage 覆盖 |
| admin.md | 后台功能说明、字段清单与维护约定；改后台必须同步更新 |
| art/ | 单位全身模型（同时当头像用）、地图、敌方图集 |

页面按 game-data.js、engine.js、battlefield.js、app.js 顺序加载。各脚本使用 IIFE 暴露全局入口，兼容本地文件直接打开。

## 数值数据与后台

- `game-data.js` 是唯一数值来源：units、elites、champion、enemies、skills、talents、techs、routeThemes、config、shop、route。给数据加新字段时，要同时补 engine.js 的读取逻辑和后台的字段面板。
- 所有技能（主动技与被动机制）统一放在 skills 库里，条目用 `kind` 区分结算方式：`active` 主动施法，`block / volley / heal / splash / charge / pierce / sunder / synergy / slow / feedback / burn / guardian / chain` 是受击或普攻触发的被动机制，参数统一放 `params`。兵种用 `skills: ["<技能id>", ...]` 关联，同一 `kind` 只有最后一个生效；engine.js 通过 `traitOf(type, kind)` 解析，`skillOf(type)` 等价于 `traitOf(type, "active")`，app.js 的面板与作战手册也读同一个入口。
- 技能数值可以引用单位实时属性：`{ stat, mult, add }` 表示 `属性 × mult + add`，在 `act()` / `hurt()` 里通过 `resolveValue` 结算。盾墙的抵挡值默认 `{ stat: "armor" }`，所以护甲被 buff 提高后减伤同步变高。
- engine.js 启动时先读 localStorage 的 `frostwatch:data:v1`（后台保存的覆盖），没有覆盖才用 window.FrostData；Node 下没有 localStorage，会 require 同目录的 game-data.js。合并按顶层键覆盖，缺项继续用文件默认值。
- 兵种特殊行为都是「技能数据 + 少量分支」：`block` 受击减伤（抵挡值取护甲）、`volley` 连珠箭、`heal` 主动治疗、`splash` 溅射（`params.cost` 为 0 时免费）、`charge` 冲锋（带 `cooldown` 时周期性触发，否则每场首次）、`pierce` 对指定兵种加成、`sunder` 按比例无视护甲、`synergy` 协战（按场上同兵种数量加固定攻击，在 `attackOf` 里结算）、`slow` 降低移速与攻速、`feedback` 摧毁法力、`burn` 灼烧、`guardian` 霜铠、`chain` 连锁，以及 `active` 主动技。触发耗蓝写在技能 `params.cost`，旧存档仍回退读取顶层 `talentCost`。
- 召唤写在主动技的 `summon: { type }` 上，由 `summonUnit` 执行：召唤物同时写进 roster 与 actors，所以活下来会跟着进入下一波，阵亡后随名册永久移除。召唤物用 `summonOnly: true` 排除在商店随机池外（engine.js 的 `refreshOffers` 过滤）。
- 天赋与科技的增益写在各自的 effect 上，statsOf / preview / battleStep 通过 talentNumber / techNumber 读取，查不到时回退旧默认值。
- route 决定关卡怪物数量：普通与攻坚各有基础兵力、每深度增量，randomExtra 是随机上限，eliteFromDepth / eliteChance / strongholdEliteShare 控制精英配比，hpPerDepth 与精英倍率控制强度；节点生成时把 scale 与 eliteScale 快照进节点。
- 后台使用方式：双击 admin/index.html，用 `<script src="../game-data.js">` 读当前数据；兵种、敌军、技能、天赋、科技、路线主题都以表格列出，点一行进入详情页编辑（详情页左侧是单位大图，敌方单位没有独立模型时回退到 field-units.webp 图集格子）；表格支持名称模糊查询、定位筛选、造价区间筛选，兵种表格的「技能」列可直接关联技能库条目，点击技能 tag 弹出可直接编辑的详情窗，也可跳转到技能库，tag 右侧的 × 取消关联；「保存并同步」写 localStorage，回到游戏刷新即生效；「导出 game-data.js」下载文件覆盖仓库里的数据文件，用来固化改动；「清除本地覆盖」回到文件数据。若浏览器没有共享 file:// 的本地存储，就走导出文件这条路径。
- 后台的完整功能说明、字段清单与维护约定见 `admin.md`：改动后台功能或字段时，必须在同一次改动里同步更新它。
- 新增兵种除了数据，还要补 art/&lt;id&gt;-model.png 并在 battlefield.js 的 modelTypes 注册；职业图标与弹道特效由数据里的 icon / projectile 指定。
- 敌军有 57 条（原生 5 条 + 巨魔 / 不死 / 恶魔 / 霜裔 / 野兽 5 族共 52 条），全部复用旧图集里的 5 套敌方造型：数据里写 `sprite: "raider|wolf|shaman|brute|warlord"`，渲染按 `actor.sprite → spriteAlias → type` 解析，所以新增敌军不需要出图。敌军也能挂 `skills` 复用技能库（减速、灼烧、盾墙、治疗、冲锋等），频率由 `maxMana` / `manaRegen` 控制。

## 引擎接口与状态

FrostGame.create({ seed }) 返回独立游戏实例。seed 为可选数字，指定后随机结果可复现。单位基础定义通过 FrostGame.definitions[type] 访问，普通兵种在 units，精英兵种在 elites，凛冬统领单独保存在 champion，敌军在 enemies。

主要方法如下。

| 方法 | 作用 |
| --- | --- |
| preview() | 当前波次敌军、说明、奖励 |
| buy(index) / price(index) | 按当前库存索引购买或读取价格 |
| rerollShop() | 验证阶段与余额后扣费并更换库存，成功返回 true |
| start() / tick(seconds) / next(routeId) | 开战、按时间推进战斗、选择当前节点的子路线并进入备战 |
| statsOf(unit) | 根据科技与开局天赋计算名册单位属性上限 |
| attackOf(actor) / armorOf(actor) | 读取包含临时 buff 的实时属性 |
| setSelection(ids, primaryId) / toggleSelection(id) / clearSelection() | 管理选中单位 |
| commandMove(x, y) / commandAttack(id) / commandStop() / commandRetreat() | 下达单位指令 |
| setFieldAspect(height / width) | 更新战场纵横比例，保证世界距离与画面一致 |

state.phase 的合法值为 augment、prep、battle、node、result、won、lost。开局 augment 选择天赋后进入 prep，战斗按 prep → battle → result 进行。功能路线进入 node，选择一次效果后转入 result。第 5、10 步战斗结算先经过 augment，再返回 result 选路。

关键状态如下。

- roster 保存 { uid, type, hp, mana }。uid 是实例身份，type 是兵种身份，同种部队也必须各自拥有 uid。
- actors 保存当场友军与敌军实例，附带坐标、实时属性、order、buffs、攻击及受击特效状态。
- syncRoster() 在结算时将 actors 的生命与法力回写 roster，购买后 deploy() 从名册重建战场。
- offers 保存当批库存，kind 为 troop、tech 或 supply，另含 index、cost、sold 及对应兵种或科技字段。
- selection 保存实例 id，primary 是操作面板主单位，layout 保存备战手动站位。
- tech 保存本局科技等级。effects 保存具有剩余寿命的临时特效。

刷新库存只更换 offers 并计数，避免重新 deploy 影响选中状态或手动布阵。付费操作的阶段和余额检查必须保留在引擎入口，按钮禁用只负责界面反馈。

## 战斗与输入

- tick 使用 1/30 秒固定步长累计推进。app.js 通过 requestAnimationFrame 传入时间差，支持 1 倍、2 倍战速，页面隐藏或打开对话框时暂停推进。
- x、y 为归一化画布坐标。世界距离使用 hypot(dx, dy × fieldAspect)，移动速度为 speed / 1000 个战场宽度每秒。手动移动和自动追击都通过 travel()。
- 左键点选，拖拽框选友军，Shift 增减选择，最多同时选中 12 个实例。可以查看敌人，但命令只作用于存活友军。
- 右键地面下达移动指令，右键敌人下达持续追击和集火指令。敌人死亡后恢复自动寻敌。
- 移动途中不普通攻击，到达后原地待命，只攻击射程内敌人。备战阶段移动是直接布阵并记录 layout。
- M 为移动瞄准，A 为指定攻击，S 为停止，R 为撤退，Escape 退出指令模式并清空选择。
- 法力支持战斗回复、攻击回蓝和技能触发扣费。技能、减速、眩晕与增益在引擎中结算，渲染器只显示状态。
- 三种特色机制的结算位置：持续伤害（灼烧）走 buff 的 `dot` 字段在 battleStep 逐帧扣血并跳过护甲；护盾是可消耗的 buff 数值 `absorb`，在护甲之后吸收，扣空即移除；连锁闪电按 `(1 - decay)` 逐跳递减，附近没有第二目标时不扣法力。
- 攻速增益走 buff 的 `haste` 字段，结算在 `act()` 设置攻击间隔处：`delay / (1 + haste)`。用除法而不是 `delay × (1 - haste)`，否则 haste 接近 1 时间隔归零、每帧连打。纯增益技能要配 `skill.requireCombat`，否则开场会把法力倒在空地上。
- 新增兵种如果带来新的 buff 图标，要在 battlefield.js 的 `drawBuffIcon` 里补一个 `icon` 分支，否则会退化成十字图标。

## 素材约定

**每个兵种只有一张图**：`art/<type>-model.png`，144 × 144 透明 PNG，全身站立，脚底基线约在 y = 137。这张图同时用于战场模型、名册小方框、单位面板头像和商店卡——不再有单独的大头照或立绘。

旧图集 art/field-units.webp 为 6 × 2 格，每格 144 像素，现在只剩敌方单位在用；sister 通过 spriteAlias 复用牧师造型，召唤物 militia 复用铁卫步兵造型。

- battlefield.js 的 modelTypes 注册独立模型（不加就不会加载这张图），sizeFactor 控制显示体型，topGap 控制血条高度及点选热区。
- 名册与面板的小方框用 `background-size: contain` 显示同一张全身图，所以模型必须全身完整、四边不贴边、剪影清晰——它要缩到 32px 当图标用。
- 战场血条栈：血条 2px；有法力上限的单位在血条下方再挂一条 2px 蓝条（中间留 1px 缝），整块以模型头顶为底边向上生长，所以蓝条不会压住模型。maxMana 为 0 的兵种（如迫击炮）不画蓝条。buff 图标挂在血条正上方，位置随栈高自动上移。
- app.js 的 roles 决定职业图标。头像不需要单独注册，只要 modelTypes 里有这个 id 就会自动使用同一张全身图。
- 新增兵种要同时检查定义、随机招募池、全身图、热区、面板和作战手册。模型应具有可辨识的配色、装备和轮廓。
- 素材交给外部平台生成时，按 ART-BRIEF.md 的规格和提示词走。生成的原图放 art/_raw/，用 `python tools/prep-art.py --type <id> <原图>` 抠背景、缩放到 144 并对齐脚底基线 y=137。站姿是正面或轻微 3/4、面部朝观众，不是纯侧面（代码不做水平翻转，敌我共用同一张图）。

## 开发与验证

新增复杂代码应添加中文注释，说明状态约束、计算方式和边界行为。复用已有逻辑，并保持文档与最新实现一致。

语法检查可在父目录执行以下命令。

```powershell
node --check frostwatch-demo/game-data.js
node --check frostwatch-demo/engine.js
node --check frostwatch-demo/app.js
node --check frostwatch-demo/battlefield.js
node --check frostwatch-demo/admin/admin.js
```

engine.js 可在 Node 中直接 require 后使用 globalThis.FrostGame（会自动加载 game-data.js）。验证引擎时优先指定 seed，检查扣费、余额不足、重复购买、刷新阶段限制、每回合免费刷新次数、精英重复招募以及结算状态。改数据层时用同一 seed 对比改动前后的金币、库存、敌军、名册与战斗结果，确认没有行为漂移。

浏览器验证应从 index.html 的正常入口检查名册与商店（两块常驻同屏，商店在名册下方，不再有标签页）、金币刷新、购买、跨回合更新、右键指令和精英显示。检查控制台错误、移动端布局、模型透明背景及点选范围。后台改数值后要回到游戏刷新，确认开局金币、敌军数量等改动真的生效。当前仓库未附带专用测试框架，浏览器自动化依赖可按本机已有环境使用。

## 树状路线规则

- route 为当前节点，routeHistory 为已选节点路径，routeChoices 为结算时生成的三个直接子节点。仅在 result 阶段接受 next(routeId)，未选择路线不能进入下一步。分支选择完成后免费刷新一次商店。
- 节点采用懒生成的树结构，各节点有唯一 id、parentId、depth、theme、enemies、count、eliteCount、scale、reward。抽怪结果只在生成节点时确定，界面重绘、购买和刷店不会改变敌军。
- 十种路线主题（原生 5 种 + 巨魔 / 不死 / 恶魔 / 霜裔 / 野兽 5 种）分别有独立的兵种组合，下一步抽取三个不同主题。每 5 步全部候选路线均为攻坚节点，敌人数更多，至少四分之一为精英。暂不在路线中生成独立督军 Boss。
- 普通节点怪数为 normalBase + floor(depth × normalPerDepth) + [0, randomExtra - 1]，攻坚为 strongholdBase + floor(depth × strongholdPerDepth) + 同段随机；普通路线从 eliteFromDepth 起可随机出现精英。以上都取自 game-data.js 的 route，默认值依次为 3 / 0.55 / 8 / 0.9 / 3 / 3。
- 怪物生命与攻击按 1 + (depth - 1) × hpPerDepth 成长。精英在该系数基础上再乘 eliteHp 与 eliteAttack、护甲加 eliteArmor，actor.elite 用于金色光环标识。
- 首步随机选择起点，完成第 15 步后结算胜负。ROUTE_STEPS 是章节总长度，修改时应保持每五步攻坚的节奏。wave/maxWaves 字段兼容现有战斗与商店，语义为路线深度/远征总步数。

## 成长节点、随机天赋和羁绊

- 新数据结构版本为 2。game-data.js 的 progression 定义天赋选择时机、营地、军营、事件与危险路线参数，bonds 定义职业和阵营的档位效果。v1 本地后台覆盖按兵种 id 补上缺少的职业和阵营，补入新增天赋，并保留旧数值。
- 节点 kind 为 battle、danger、camp、barracks、event。每次分支保留第一条战斗路线，其余按 progression.nodeWeights 抽取。每五步强制全部分支为 battle 攻坚关，功能节点同样占用一次深度。
- 营地在回复 40% 最大生命、回复 60% 最大法力、修复 25 要塞耐久中选一项，上限夹取。军营按战士、射手、法师三个方向各提供两名候选兵，招募一名后完成节点，也可离开。
- 军营价格在节点生成时快照，为同深度招募价的 80%。事件可支付 15 耐久换一名随机精英，或花 25 金币购买补给，也可离开；耐久必须严格大于代价。resolveNode(id) 校验阶段、余额和耐久，结算后立即退出 node，阻止重复领取。
- 危险战斗的生命与攻击系数乘 1.2，基础金币奖励乘 1.5。天赋的额外战斗金币在危险倍率之后叠加。
- chooseAugment(id) 仅接受当前 augmentChoices 中的 id，已选天赋不重复进入后续抽取。state.talents 是全部已选天赋，state.talent 仅为最近选中的展示对象。pendingPhase 决定选择后回到 prep 还是 result。
- 所有单位包含 profession 和 faction，包括敌军与召唤物。职业有卫士、战士、射手、法师、辅助、突击、炮手，阵营有人族、精灵、矮人、兽族、巨魔、亡灵、恶魔、霜裔、野兽。
- calculateBonds 按出战的不同 type 计数，召唤物不提供计数。同一个羁绊仅取最高达到的档位，效果仅作用于拥有该职业或阵营的单位，职业与阵营效果可相加。友军与敌军独立计算，布阵时快照，战中阵亡不会移除羁绊，召唤不会提升档位。
- 征召令将精英出战限制为 2，state.eliteSelection 保存显式出战名单。activeRoster() 返回真实出战部队，预备队不凑羁绊。备战时 toggleReserve(uid) 撤下或换入精英，战斗中不可调整。新招募精英在有空位时自动出战，超额精英保留在名册。
- 属性上限通过 statsOf 计算，护甲、攻击、移速和间隔分别通过 armorOf、attackOf、speedOf、attackInterval 获取。羁绊和天赋提高上限时保留原有绝对生命，初始首次选择天赋后初始部队满血出发。治疗增幅作用于战斗技能，营地和商店恢复采用各自固定比例。
- 游击战术按远程单位累计实际移动 0.1 战场宽度或切换攻击目标触发，下一次普攻提高 25%，触发后有 3 秒内部冷却，避免通过重复指令连续刷伤害。
- 付费刷店与购买只在 prep 生效。战斗节点进入备战免费刷新一次商店，功能节点使用自身选项，不刷新军需商店。
- 后台“成长节点”页编辑节点参数、权重和选择深度，“职业管理”和“阵营羁绊”分别以表格维护职业与阵营的羁绊门槛和效果。兵种详情中编辑 profession / faction，天赋详情支持正负 effect 数值。后台使用方式见 admin.md。
- 后台使用 Hash 路由，职业表格为 #/professions，阵营羁绊表格为 #/bonds。详情通过 ?item=<id> 定位，useRoutedIndex 统一处理刷新与前进后退。职业或阵营改 ID 时原子更新兵种引用；删除有关联的条目需先解除关联。数值修改按保存并同步流程落盘到 localStorage。

## 装备系统（数据版本 3）

- 完整设计与 110 件装备图鉴见 `EQUIPMENT.md`，包括 100 件常规装备和 10 件机制红装，六档品质为白、绿、蓝、紫、金、红。
- 新增 equipmentQualities、equipmentConfig、equipment 顶层数据，仍通过既有顶层覆盖合并读取，旧本地覆盖缺少装备字段时回退文件默认值。后台规范化输出版本 3。
- state.inventory 保存 `{ uid, type, owner }`，owner 为名册 uid 或 null。offers.kind 新增 equipment。equip(gearUid,ownerUid) / unequip(gearUid) 只允许 prep，默认每单位三槽，同 ID 禁止重复。阵亡后结算回收装备。
- 装备持久绑定名册实例，gearFor(uid) 返回装备定义；不要用兵种 type 匹配，否则同种兵会共享装备。换装只夹取上限，不治疗或补蓝。
- 临时装备召唤使用 summonUnit 的 temporary 标记，禁止写入 roster，结算移除 actors。普通技能召唤仍遵循原有常驻规则。
- 商店额外装备货位和战后掉落由 equipmentConfig 控制，品质按深度解锁后加权抽取，机制装与常规红装同池。结果包含 loot 和 equipmentGold。后台装备路由 #/equipment，详情 ?item=<id>。
- 复杂触发必须避免额外伤害递归派生普攻效果，承伤分担也只能转移一次。修改后执行 node tools/equipment-check.js，新增机制时同步补充效果测试与 EQUIPMENT.md。
