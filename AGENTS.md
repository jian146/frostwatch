# 霜境防线开发指南

本文件是 frostwatch-demo 的 AI 与智能体开发入口。开始修改前先阅读本文件，再读取涉及的最新源码。其他 AI 工具也可将此文件作为项目上下文手动加载。

## 项目与运行

这是受 Warcraft 风格启发的单人守波策略小游戏，使用原生 HTML、CSS、JavaScript 和 Canvas 2D。源码位于当前目录，直接用现代浏览器打开 index.html 即可游玩。当前没有构建步骤、运行时第三方依赖、后端和持久化存档，刷新网页会重开战役。

父目录还包含其他独立项目。本指南的开发范围为 frostwatch-demo。

## 当前玩法

- 战役共 8 回合，开局随机获得一个全局天赋、60 金币、100 要塞耐久，以及战争修女 1 名、步兵 2 名、游侠 2 名、牧师 1 名。
- 玩家在备战期购买部队和军需、调整站位，随后开始自动战斗。战斗中允许玩家覆盖单位的默认行为。
- 所有友军均为普通或精英兵种。精英采用 elite 字段，允许重复招募。战争修女、圣骑士、大法师、山丘之王和凛冬统领均属精英。
- roster 是跨回合常驻名册。存活单位保留剩余生命和法力，阵亡单位永久移除。补给恢复生命与法力，科技提升属性上限时不会额外治疗。
- 每回合进入备战时自动免费刷新商店一次，包括初始回合。单批固定有 3 种随机且互不重复的兵种，每件招募 1 名，另有最多 2 件随机科技或补给。
- 普通与精英兵种共同进入随机池，均可在后续库存中再次出现。商品价格按基础价格乘以 1 + (wave - 1) × 0.1 后四舍五入。
- 备战期可反复花费 REROLL_COST 刷新全部库存，当前固定为 10 金币。已购单位保留，售罄标记随库存替换清除。战斗、结算和终局阶段不能刷新或购买。
- state.shopRefreshes 记录本局累计刷新次数，包含免费与付费刷新。UI 重绘与切换标签页不应触发刷新。
- 战斗在敌军全灭、友军全灭或达到 65 秒时结算。存活敌军会扣除要塞耐久，要塞尚存则获得金币。第 8 波后要塞耐久大于 0 即获胜。

## 文件职责

| 文件 | 职责 |
| --- | --- |
| index.html | 页面结构、画布、部队与商店面板、对话框 |
| style.css | 响应式布局、军备面板、精英描边、商店和操作台样式 |
| engine.js | 兵种和科技定义、随机数、名册、商店、指令、战斗推进、结算 |
| battlefield.js | 地图和单位绘制、特效、选择圈、拖框、单位及 buff 命中检测 |
| app.js | DOM 更新、输入事件、快捷键、音效、主循环、引擎与渲染器连接 |
| art/ | 本地头像、透明战场模型、地图和原有单位图集 |

页面按 engine.js、battlefield.js、app.js 顺序加载。各脚本使用 IIFE 暴露全局入口，兼容本地文件直接打开。

## 引擎接口与状态

FrostGame.create({ seed }) 返回独立游戏实例。seed 为可选数字，指定后随机结果可复现。单位基础定义通过 FrostGame.definitions[type] 访问，普通兵种在 units，精英兵种在 elites，凛冬统领单独保存在 champion，敌军在 enemies。

主要方法如下。

| 方法 | 作用 |
| --- | --- |
| preview() | 当前波次敌军、说明、奖励 |
| buy(index) / price(index) | 按当前库存索引购买或读取价格 |
| rerollShop() | 验证阶段与余额后扣费并更换库存，成功返回 true |
| start() / tick(seconds) / next() | 开战、按时间推进战斗、进入下一回合 |
| statsOf(unit) | 根据科技与开局天赋计算名册单位属性上限 |
| attackOf(actor) / armorOf(actor) | 读取包含临时 buff 的实时属性 |
| setSelection(ids, primaryId) / toggleSelection(id) / clearSelection() | 管理选中单位 |
| commandMove(x, y) / commandAttack(id) / commandStop() / commandRetreat() | 下达单位指令 |
| setFieldAspect(height / width) | 更新战场纵横比例，保证世界距离与画面一致 |

state.phase 的合法值为 prep、battle、result、won、lost。主流程为 prep → battle → result → 下一回合 prep，最终转入 won 或 lost。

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
- 法力支持战斗回复、攻击回蓝和天赋扣费。技能、减速、眩晕与增益在引擎中结算，渲染器只显示状态。

## 素材约定

原有模型在 art/field-units.webp 中，为 6 × 2 格图集，每格 144 像素。spriteOrder 决定槽位，sister 通过 spriteAlias 复用牧师造型。

女巫 sorceress、破法者 breaker、迫击炮 mortar、圣骑士 paladin、大法师 archmage、山丘之王 mountainking 使用独立素材。

- art/<type>.png 是 256 × 256 头像，用于名册和选中面板。
- art/<type>-model.png 是 144 × 144 透明战场模型，脚底基线约在 y = 137。
- battlefield.js 的 modelTypes 注册独立模型，sizeFactor 控制显示体型，topGap 控制血条高度及点选热区。
- app.js 的 portraitArt 注册独立头像，roles 决定职业图标。
- 新增兵种要同时检查定义、随机招募池、头像、战场模型、热区、面板和作战手册。模型与头像应具有可辨识的配色、装备和轮廓。

## 开发与验证

新增复杂代码应添加中文注释，说明状态约束、计算方式和边界行为。复用已有逻辑，并保持文档与最新实现一致。

语法检查可在父目录执行以下命令。

```powershell
node --check frostwatch-demo/engine.js
node --check frostwatch-demo/app.js
node --check frostwatch-demo/battlefield.js
```

engine.js 可在 Node 中直接 require 后使用 globalThis.FrostGame。验证引擎时优先指定 seed，检查扣费、余额不足、重复购买、刷新阶段限制、每回合免费刷新次数、精英重复招募以及结算状态。

浏览器验证应从 index.html 的正常入口检查名册、商店切换、金币刷新、购买、跨回合更新、右键指令和精英显示。检查控制台错误、移动端布局、模型透明背景及点选范围。当前仓库未附带专用测试框架，浏览器自动化依赖可按本机已有环境使用。
