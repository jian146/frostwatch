/* 霜境防线 · 全部可调策划数据
 *
 * 这个文件是游戏的唯一数值来源：engine.js 只负责流程，不再内联写死任何兵种、科技或关卡数字。
 * 后台管理系统（admin/index.html）读写的就是同一个结构：
 *   - 后台「保存并同步」会把这棵树写进 localStorage 的 frostwatch:data:v1，游戏刷新即生效；
 *   - 后台「导出 game-data.js」会按本文件的格式重新生成它，用来把改动固化进仓库。
 * 修改时请保持字段名不变，engine.js 按字段名取值；新增兵种还要补 art/<id>-model.png。
 */
(function (global) {
  "use strict";

  global.FrostData = {
    // 数据结构版本：后台导出时会带上，便于以后做迁移。
    version: 1,

    // 全局规则
    config: {
      routeSteps: 15,        // 远征总步数，第 15 步打完判定胜负
      rerollCost: 10,        // 备战期付费刷新商店的价格
      maxSelection: 12,      // 同时选中的单位上限
      manaRegen: 3,          // 战斗中每秒回蓝，兵种的 manaRegen 可覆盖
      startGold: 60,         // 开局金币
      fortHp: 100,           // 要塞初始耐久
      battleLimit: 65,       // 单场战斗的时间上限（秒）
      branchCount: 3,        // 每次结算生成几条可选路线
      starting: [["sister", 1], ["guard", 2], ["archer", 2], ["priest", 1]]
    },

    // 军需商店的货位数量与补给规则
    shop: {
      troopSlots: 3,         // 每批固定的兵种货位（互不重复）
      supportSlots: 2,       // 科技/补给货位上限
      techPriceStep: 20,     // 每升一级科技后价格上涨的金额
      supplyCost: 32,        // 战地补给价格
      supplyHeal: 0.35,      // 补给回复的最大生命比例
      supplyMana: 40         // 补给回复的法力点数
    },

    // 关卡（路线节点）生成规则：怪物数量、成长曲线、精英配比与奖励
    route: {
      strongholdEvery: 5,    // 每逢第 N 步为攻坚节点
      normalBase: 3,         // 普通节点基础敌军数
      normalPerDepth: 0.55,  // 普通节点每深度追加的敌军数（向下取整后叠加）
      strongholdBase: 8,     // 攻坚节点基础敌军数
      strongholdPerDepth: 0.9,
      randomExtra: 3,        // 额外随机 0 ~ 该值-1 名敌人
      eliteFromDepth: 3,     // 从第几步开始普通节点会混入精英
      eliteChance: 0.35,     // 普通节点混入精英的概率
      strongholdEliteShare: 0.25, // 攻坚节点精英占比
      hpPerDepth: 0.06,      // 每深度增加的怪物生命/攻击系数
      eliteHp: 1.65,         // 精英生命倍率
      eliteAttack: 1.2,      // 精英攻击倍率
      eliteArmor: 1,         // 精英额外护甲
      rewardBase: 55,        // 奖励基础金币
      rewardPerDepth: 15,    // 每深度追加奖励
      strongholdReward: 35   // 攻坚节点额外奖励
    },

    // 普通兵种（可重复招募，无 elite 字段）
    // skills 数组里放技能库 id，可以同时挂多个；同一 kind 只有最后一个生效。
    units: [
      { id: "guard", name: "铁卫步兵", role: "重装战士", talent: "盾墙", description: "受击时消耗 6 点法力，抵挡等同于自身护甲的伤害。", hp: 186, attack: 9, armor: 3, reach: 0.07, speed: 270, delay: 1.5, maxMana: 60, cost: 34, icon: "shield", projectile: "strike", skills: ["shield-wall"] },
      { id: "archer", name: "林地游侠", role: "远程射手", talent: "连珠箭", description: "每第三次攻击追加一箭，造成 70% 伤害。", hp: 99, attack: 14, armor: 0, reach: 0.30, speed: 375, delay: 1.35, maxMana: 48, cost: 35, icon: "bow", projectile: "arrow", skills: ["volley-arrows"] },
      { id: "priest", name: "圣光牧师", role: "治疗辅助", talent: "圣愈", description: "消耗 20 法力，为一名受伤友军回复 34 点生命。", hp: 106, attack: 7, armor: 0, reach: 0.28, speed: 325, delay: 1.5, maxMana: 80, cost: 37, icon: "cross", projectile: "bolt", skills: ["holy-mend"] },
      { id: "mage", name: "寒霜法师", role: "元素法师", talent: "寒冰溅射", description: "冰弹对目标周围的敌人造成 50% 溅射伤害。", hp: 87, attack: 17, armor: 0, reach: 0.30, speed: 325, delay: 1.65, maxMana: 84, cost: 42, icon: "snow", projectile: "bolt", skills: ["frost-splash"] },
      { id: "knight", name: "银翼骑士", role: "突击骑兵", talent: "银翼冲锋", description: "每 6 秒，下一次攻击造成 240% 伤害。", hp: 182, attack: 18, armor: 1, reach: 0.08, speed: 510, delay: 1.55, maxMana: 36, cost: 48, icon: "horse", projectile: "strike", skills: ["silver-charge"] },
      { id: "gunner", name: "矮人火枪手", role: "破甲射手", talent: "破甲射击", description: "攻击无视目标 50% 护甲，并提高 20% 伤害。", hp: 103, attack: 18, armor: 0, reach: 0.35, speed: 305, delay: 1.65, maxMana: 54, cost: 41, icon: "bullet", projectile: "shell", skills: ["armor-break"] },
      { id: "sorceress", name: "女巫", role: "控制法师", talent: "减速术", description: "攻击消耗 12 法力，使敌人移动速度降低 40%、攻击速度降低 25%，持续 3 秒。", hp: 99, attack: 10, armor: 0, reach: 0.30, speed: 300, delay: 1.5, maxMana: 72, cost: 33, icon: "spark", projectile: "bolt", skills: ["slow-curse"] },
      { id: "breaker", name: "破法者", role: "反法前排", talent: "魔法反馈", description: "攻击消耗 8 法力，摧毁目标最多 15 法力，并造成等量额外伤害。", hp: 169, attack: 13, armor: 4, reach: 0.08, speed: 300, delay: 1.5, maxMana: 48, cost: 44, icon: "shield", projectile: "strike", skills: ["mana-feedback"] },
      { id: "mortar", name: "迫击炮小队", role: "攻城火力", talent: "爆裂炮弹", description: "炮击对目标周围 140 范围内的敌人造成 60% 溅射伤害。", hp: 118, attack: 28, armor: 0, reach: 0.44, speed: 220, delay: 2.6, maxMana: 0, cost: 52, icon: "bullet", projectile: "shell", skills: ["explosive-shell"] },
      { id: "embermage", name: "灰烬法师", role: "持续伤害", talent: "灼烧", description: "攻击消耗 10 法力，使目标在 2 秒内受到等同于自身攻击力的灼烧伤害，无视护甲。", hp: 95, attack: 10, armor: 0, reach: 0.32, speed: 310, delay: 1.6, maxMana: 60, cost: 44, icon: "flame", projectile: "fire", skills: ["ember-burn"] },
      { id: "frostguard", name: "霜铠卫士", role: "护盾前排", talent: "霜铠", description: "每 12 秒消耗 20 法力，获得可吸收 57 点伤害的霜铠。", hp: 190, attack: 10, armor: 3, reach: 0.07, speed: 275, delay: 1.55, maxMana: 55, cost: 42, icon: "shield", projectile: "strike", skills: ["frost-armor"] },
      { id: "stormlancer", name: "雷矛手", role: "连锁射手", talent: "连锁闪电", description: "攻击消耗 14 法力，闪电弹射至多 2 名附近敌人，每跳伤害衰减 40%。", hp: 99, attack: 13, armor: 0, reach: 0.34, speed: 320, delay: 1.7, maxMana: 50, cost: 44, icon: "bolt", projectile: "javelin", skills: ["chain-lightning"] },
      {
        id: "militia-captain", name: "民兵队长", role: "召唤指挥", talent: "召集民兵",
        description: "消耗 100 法力，永久召唤一名拥有自身 50% 生命与攻击的民兵。民兵阵亡后不会复活。",
        hp: 100, attack: 5, armor: 1, reach: 0.07, speed: 280, delay: 1.5, maxMana: 100, manaRegen: 5,
        cost: 30, icon: "crown", projectile: "strike", skills: ["muster-militia"]
      },
      {
        // 召唤物：不进随机招募池，只能由「召集民兵」产生。
        // 面板数值按队长的一半填写（生命 50、攻击 2.5），护甲与法力不做半值继承。
        id: "militia", name: "民兵", role: "召唤物", talent: "协战-民兵", summonOnly: true,
        description: "场上每有一个民兵，自身攻击 +2。",
        hp: 50, attack: 2.5, armor: 0, reach: 0.07, speed: 280, delay: 1.5, maxMana: 0,
        cost: 0, icon: "swords", projectile: "strike", skills: ["militia-synergy"]
      },
      { id: "grunt", name: "兽族步兵", role: "兽族前排", talent: "蛮力", description: "生命、攻击与护甲都高于铁卫步兵，代价是攻速更慢、造价更高。", hp: 195, attack: 11, armor: 4, reach: 0.07, speed: 265, delay: 1.7, maxMana: 0, cost: 45, icon: "axe", projectile: "strike" },
      {
        id: "bloodshaman", name: "兽族萨满", role: "嗜血辅助", talent: "嗜血术", description: "消耗 40 法力，使 350 范围内友军攻击速度提高 25%，持续 4 秒。", hp: 140, attack: 14, armor: 0, reach: 0.32, speed: 305, delay: 1.75, maxMana: 80, cost: 58, manaRegen: 2, icon: "totem", projectile: "bolt", skills: ["bloodlust"]
      }
    ],

    // 精英兵种：elite 为 true，可重复招募，可携带主动技能 skill
    elites: [
      {
        id: "sister", name: "战争修女", role: "战地辅助", elite: true,
        talent: "战争赐福", description: "消耗 55 法力，为 350 范围内的友军回复 10% 最大生命，并提高 12% 攻击与 2 点防御，持续 4 秒。",
        hp: 122, attack: 7, armor: 1, reach: 0.6, speed: 300, delay: 2.2, maxMana: 90, startMana: 20, cost: 56,
        manaRegen: 2, manaGain: 5, icon: "bless", projectile: "holy", skills: ["blessing"]
      },
      {
        id: "paladin", name: "圣骑士", role: "治疗坦克", elite: true,
        talent: "圣光守护", description: "消耗 50 法力，为 300 范围友军治疗 18% 最大生命并提高 3 防御，持续 4 秒。",
        hp: 243, attack: 14, armor: 4, reach: 0.08, speed: 290, delay: 1.65, maxMana: 90, cost: 80, icon: "cross", projectile: "strike",
        skills: ["holy-guard"]
      },
      {
        id: "archmage", name: "大法师", role: "范围法术", elite: true,
        talent: "奥术风暴", description: "消耗 60 法力，对 420 范围敌军造成 24 伤害，并提高附近友军 10% 攻击，持续 5 秒。",
        hp: 144, attack: 18, armor: 0, reach: 0.35, speed: 300, delay: 1.8, maxMana: 110, cost: 82, icon: "snow", projectile: "bolt",
        skills: ["arcane-storm"]
      },
      {
        id: "mountainking", name: "山丘之王", role: "近战控制", elite: true,
        talent: "雷霆一击", description: "消耗 45 法力，对 180 范围敌军造成 25 伤害并眩晕 1 秒，自身获得 3 防御，持续 4 秒。",
        hp: 277, attack: 20, armor: 4, reach: 0.07, speed: 270, delay: 1.8, maxMana: 85, cost: 89, icon: "swords", projectile: "strike",
        skills: ["thunder-clap"]
      }
    ],

    // 凛冬统领：单独的精英模板，不进随机池（可按需在后台改成精英）
    champion: {
      id: "champion", name: "凛冬统领", role: "精英战士", elite: true, talent: "凛冬号令",
      description: "敌人进入自身射程时，为 250 范围友军提高 12% 攻击，持续 4 秒。",
      hp: 270, attack: 23, armor: 3, reach: 0.09, speed: 410, delay: 1.55, maxMana: 60, cost: 80, icon: "crown", projectile: "strike",
      skills: ["winter-command"]
    },

    // 技能库：主动技与被动机制都放在这里，兵种用 skills 数组关联技能 id。
    // kind 决定引擎里的结算分支：active 是主动施法，其余是普攻/受击时触发的被动机制。
    // params 里的数值可以写成 { stat, mult, add } 引用单位实时属性，例如盾墙的抵挡值取护甲。
    skills: [
      {
        id: "blessing", name: "战争赐福", kind: "active", icon: "bless", cost: 55, cooldown: 8, radius: 0.35, heal: 0.1,
        description: "为范围内友军回复生命并提高攻击与防御。",
        buff: { id: "blessing", name: "战争赐福", icon: "bless", duration: 4, attack: 0.12, armor: 2, detail: "攻击 +12%，防御 +2" }
      },
      {
        id: "holy-guard", name: "圣光守护", kind: "active", icon: "bless", cost: 50, cooldown: 8, radius: 0.30, heal: 0.18,
        description: "为范围内友军大幅治疗并提高防御。",
        buff: { id: "devotion", name: "虔诚护佑", duration: 4, armor: 3, detail: "防御 +3" }
      },
      {
        id: "arcane-storm", name: "奥术风暴", kind: "active", icon: "snow", cost: 60, cooldown: 8, radius: 0.42, heal: 0, damage: 24,
        description: "对范围内敌军造成法术伤害，并提高附近友军攻击。",
        buff: { id: "arcane", name: "奥术激励", duration: 5, attack: 0.1, detail: "攻击 +10%" }
      },
      {
        id: "thunder-clap", name: "雷霆一击", kind: "active", icon: "shield", selfBuff: true, cost: 45, cooldown: 8, radius: 0.18, heal: 0, damage: 25, stun: 1,
        description: "对身边敌军造成伤害并眩晕，自身获得防御。",
        buff: { id: "thunder", name: "雷霆护体", duration: 4, armor: 3, detail: "防御 +3" }
      },
      {
        id: "winter-command", name: "凛冬号令", kind: "active", icon: "bless", cost: 30, cooldown: 6, radius: 0.25, onMeleeContact: true,
        description: "敌人近身时号令周围友军提高攻击。",
        buff: { id: "rally", name: "凛冬号令", duration: 4, attack: 0.12, detail: "攻击 +12%" }
      },
      {
        id: "bloodlust", name: "嗜血术", kind: "active", icon: "haste", cost: 40, cooldown: 5, radius: 0.35, requireCombat: true,
        description: "附近出现敌人时，为友军提高攻击速度。",
        buff: { id: "bloodlust", name: "嗜血术", icon: "haste", duration: 4, haste: 0.25, detail: "攻击速度 +25%" }
      },
      {
        id: "shield-wall", name: "盾墙", kind: "block", icon: "shield",
        description: "受击时消耗法力，抵挡等同于自身护甲的伤害。",
        params: { cost: 6, reduce: { stat: "armor" } }
      },
      {
        id: "volley-arrows", name: "连珠箭", kind: "volley", icon: "bow",
        description: "每第 N 次攻击追加一箭，造成一定比例的伤害。",
        params: { cost: 8, every: 3, ratio: 0.7 }
      },
      {
        id: "holy-mend", name: "圣愈", kind: "heal", icon: "cross",
        description: "定期为范围内生命比例最低的友军回复生命。",
        params: { cost: 20, amount: 34, interval: 3, radius: 0.42 }
      },
      {
        id: "frost-splash", name: "寒冰溅射", kind: "splash", icon: "snow",
        description: "命中后对目标周围的敌人造成比例溅射伤害。",
        params: { cost: 14, ratio: 0.5, radius: 0.13 }
      },
      {
        id: "silver-charge", name: "银翼冲锋", kind: "charge", icon: "horse",
        description: "每 6 秒，下一次攻击造成 240% 伤害。",
        params: { cost: 15, mult: 2.4, cooldown: 6 }
      },
      {
        id: "armor-break", name: "破甲射击", kind: "sunder", icon: "bullet",
        description: "攻击无视目标 50% 护甲，并提高 20% 伤害。",
        params: { cost: 9, mult: 1.2, ignore: 0.5 }
      },
      {
        id: "slow-curse", name: "减速术", kind: "slow", icon: "spark",
        description: "攻击命中后降低目标移动速度与攻击速度。",
        params: { cost: 12, ratio: 0.4, attackSlow: 0.25, duration: 3 }
      },
      {
        id: "mana-feedback", name: "魔法反馈", kind: "feedback", icon: "shield",
        description: "攻击时摧毁目标法力，并造成等量额外伤害。",
        params: { cost: 8, drain: 15 }
      },
      {
        id: "explosive-shell", name: "爆裂炮弹", kind: "splash", icon: "bullet",
        description: "炮击对目标周围的敌人造成比例溅射伤害，不消耗法力。",
        params: { cost: 0, ratio: 0.6, radius: 0.14 }
      },
      {
        id: "ember-burn", name: "灼烧", kind: "burn", icon: "flame",
        description: "攻击附加灼烧，在持续时间内合计造成等同于自身攻击力的伤害，结算时无视护甲。",
        params: { cost: 10, dps: { stat: "attack", mult: 0.5 }, duration: 2 }
      },
      {
        id: "frost-armor", name: "霜铠", kind: "guardian", icon: "shield",
        description: "周期性获得可吸收伤害的护盾。",
        params: { cost: 20, absorb: 57, cooldown: 12 }
      },
      {
        id: "chain-lightning", name: "连锁闪电", kind: "chain", icon: "bolt",
        description: "攻击后闪电弹射至附近敌人，每跳伤害递减。",
        params: { cost: 14, jumps: 2, decay: 0.4, radius: 0.18 }
      },
      {
        // 召唤类主动技：summon.type 指向兵种库里的一条定义，引擎会在施法者身边生成单位，
        // 同时写入名册，所以活下来的民兵会跟着进入下一波。
        id: "muster-militia", name: "召集民兵", kind: "active", icon: "crown", cost: 100, cooldown: 0, radius: 0.25, selfBuff: true,
        description: "消耗 100 法力，在自身身边召唤一名民兵。民兵存活时随名册进入下一波，阵亡后永久移除。",
        summon: { type: "militia" }
      },
      {
        // 协战：按场上存活的同兵种数量给自己加固定攻击，数值写死避免引用攻击时自我递归。
        id: "militia-synergy", name: "协战-民兵", kind: "synergy", icon: "swords",
        description: "场上每有一个民兵，自身攻击 +2。",
        params: { type: "militia", attack: 2 }
      }
    ],

    // 敌军：leakDamage 是漏到要塞时扣除的耐久
    enemies: [
      { id: "raider", name: "冻原掠兵", role: "轻装步兵", talent: "劫掠", description: "成群推进的轻装步兵。", hp: 95, attack: 9, armor: 1, reach: 0.07, speed: 290, delay: 1.4, leakDamage: 5 },
      { id: "wolf", name: "霜牙战狼", role: "快速突袭", talent: "疾行", description: "移动极快，专扑后排。", hp: 67, attack: 8, armor: 0, reach: 0.07, speed: 545, delay: 0.95, leakDamage: 5 },
      { id: "shaman", name: "荒原巫师", role: "远程巫师", talent: "巫火", description: "在后排投掷远程法术。", hp: 80, attack: 17, armor: 0, reach: 0.28, speed: 325, delay: 1.65, maxMana: 90, leakDamage: 5 },
      { id: "brute", name: "重甲蛮兵", role: "重装前排", talent: "厚甲", description: "血厚的前排，掩护巫师推进。", hp: 182, attack: 18, armor: 4, reach: 0.08, speed: 255, delay: 1.5, leakDamage: 9 },
      { id: "warlord", name: "霜角督军", role: "波次首领", talent: "霜角威压", description: "每 8 波的最终首领。", hp: 836, attack: 31, armor: 5, reach: 0.1, speed: 270, delay: 1.4, leakDamage: 30 },

      // ---- 多族敌军：全部复用现有敌方图集造型（sprite=raider/wolf/shaman/brute/warlord），不单独出图。
      // 数值区间参考原生四种敌军：轻装 60~140 血、重装 170~260 血、首领 280~340 血；护甲 0~6，漏敌耐久 3~15。
      // 带 skills 的条目复用技能库里的机制，靠 maxMana / manaRegen 控制触发频率。

      // 巨魔部族：血厚、攻速慢、前排为主
      { id: "troll-whelp", name: "巨魔幼崽", role: "巨魔幼体", talent: "嗜血撕咬", description: "体型尚小的巨魔，成群冲阵。", hp: 88, attack: 8, armor: 1, reach: 0.07, speed: 300, delay: 1.25, leakDamage: 5, sprite: "raider" },
      { id: "troll-spear", name: "巨魔掷矛手", role: "远程投掷", talent: "投矛", description: "把粗木标枪掷向阵线。", hp: 104, attack: 13, armor: 1, reach: 0.26, speed: 290, delay: 1.8, leakDamage: 5, sprite: "raider" },
      { id: "troll-basher", name: "巨魔重锤手", role: "破阵前排", talent: "碎骨锤", description: "重锤砸地，一拳换一拳。", hp: 176, attack: 17, armor: 3, reach: 0.08, speed: 255, delay: 1.9, leakDamage: 9, sprite: "brute" },
      { id: "troll-witchdoctor", name: "巨魔巫医", role: "诅咒祭司", talent: "乱魂咒", description: "以骨杖扰乱敌人的行动。", hp: 116, attack: 11, armor: 0, reach: 0.28, speed: 280, delay: 1.8, maxMana: 60, manaRegen: 3, leakDamage: 5, sprite: "shaman", skills: ["slow-curse"] },
      { id: "troll-brute", name: "巨魔蛮兵", role: "重装巨魔", talent: "厚皮", description: "皮糙肉厚，替后排吃伤害。", hp: 214, attack: 19, armor: 4, reach: 0.08, speed: 250, delay: 2, leakDamage: 9, sprite: "brute" },
      { id: "troll-hurler", name: "巨魔投石手", role: "攻城外敌", talent: "投石", description: "抛掷碎石，溅伤一整片。", hp: 128, attack: 20, armor: 0, reach: 0.33, speed: 265, delay: 2.2, leakDamage: 6, sprite: "brute", skills: ["explosive-shell"] },
      { id: "troll-frosthide", name: "霜皮巨魔", role: "冰霜巨魔", talent: "寒皮", description: "披着冰壳的巨魔，耐打而迟缓。", hp: 188, attack: 15, armor: 3, reach: 0.08, speed: 265, delay: 1.8, leakDamage: 8, sprite: "brute" },
      { id: "troll-bruiser", name: "碎颅巨魔", role: "突击巨魔", talent: "碎颅", description: "双臂发力，专砸前排。", hp: 198, attack: 21, armor: 2, reach: 0.08, speed: 260, delay: 1.75, leakDamage: 8, sprite: "brute" },
      { id: "troll-warden", name: "巨魔守望者", role: "精英护卫", talent: "骨盾", description: "手持骨板大盾的巨魔护卫。", hp: 232, attack: 16, armor: 5, reach: 0.08, speed: 240, delay: 1.9, maxMana: 30, manaRegen: 2, leakDamage: 10, sprite: "brute", skills: ["shield-wall"] },
      { id: "troll-king", name: "巨魔督军", role: "部族首领", talent: "战吼", description: "巨魔部族的首领，亲自压阵。", hp: 320, attack: 24, armor: 5, reach: 0.1, speed: 250, delay: 1.9, leakDamage: 14, sprite: "warlord" },

      // 不死军团：个体脆弱、数量多，带治疗与吸蓝
      { id: "skel-warrior", name: "骸骨战士", role: "骷髅步兵", talent: "亡者行军", description: "不知疲倦的枯骨队列。", hp: 74, attack: 9, armor: 1, reach: 0.07, speed: 300, delay: 1.3, leakDamage: 4, sprite: "raider" },
      { id: "skel-archer", name: "骸骨弓手", role: "骷髅射手", talent: "骨箭", description: "以断裂的肋骨作弓。", hp: 66, attack: 12, armor: 0, reach: 0.3, speed: 310, delay: 1.5, leakDamage: 4, sprite: "raider" },
      { id: "grave-wraith", name: "墓穴幽魂", role: "穿行幽魂", talent: "虚体", description: "穿过前排直扑后排。", hp: 82, attack: 13, armor: 0, reach: 0.12, speed: 360, delay: 1.4, leakDamage: 5, sprite: "shaman" },
      { id: "tomb-guard", name: "陵墓守卫", role: "守墓重甲", talent: "陵墓之壁", description: "锈蚀铠甲下的守墓者。", hp: 150, attack: 13, armor: 5, reach: 0.08, speed: 250, delay: 1.7, maxMana: 36, manaRegen: 2, leakDamage: 8, sprite: "brute", skills: ["shield-wall"] },
      { id: "bone-priest", name: "白骨祭司", role: "亡灵祭司", talent: "亡者赐福", description: "为不死军团缝合伤口。", hp: 96, attack: 10, armor: 0, reach: 0.28, speed: 285, delay: 1.7, maxMana: 70, manaRegen: 3, leakDamage: 5, sprite: "shaman", skills: ["holy-mend"] },
      { id: "death-knight", name: "死亡骑士", role: "亡灵骑士", talent: "亡者冲锋", description: "骑着骸骨战马的堕落骑士。", hp: 168, attack: 19, armor: 3, reach: 0.08, speed: 330, delay: 1.6, maxMana: 45, manaRegen: 2, leakDamage: 8, sprite: "brute", skills: ["silver-charge"] },
      { id: "wraith-lord", name: "幽魂领主", role: "吸魂法师", talent: "噬魂", description: "触碰即抽干敌人的法力。", hp: 150, attack: 18, armor: 1, reach: 0.1, speed: 350, delay: 1.5, maxMana: 40, manaRegen: 2, leakDamage: 8, sprite: "shaman", skills: ["mana-feedback"] },
      { id: "plague-bearer", name: "瘟疫信徒", role: "疫病传播", talent: "疫火", description: "身上燃着幽绿的疫火。", hp: 118, attack: 11, armor: 1, reach: 0.07, speed: 290, delay: 1.6, maxMana: 40, manaRegen: 2, leakDamage: 6, sprite: "raider", skills: ["ember-burn"] },
      { id: "crypt-horror", name: "墓穴憎恶", role: "缝合怪物", talent: "腐肉堆积", description: "缝合尸块拼成的庞然大物。", hp: 205, attack: 20, armor: 3, reach: 0.08, speed: 235, delay: 2, leakDamage: 10, sprite: "brute" },
      { id: "necro-acolyte", name: "死灵学徒", role: "暗影术士", talent: "暗影箭", description: "在后方编织暗影锁链。", hp: 88, attack: 14, armor: 0, reach: 0.3, speed: 300, delay: 1.8, maxMana: 80, manaRegen: 3, leakDamage: 5, sprite: "shaman", skills: ["chain-lightning"] },
      { id: "bone-colossus", name: "骨甲巨兽", role: "亡骨巨兽", talent: "骸骨壁垒", description: "以战死者骨骼堆成的巨兽。", hp: 260, attack: 22, armor: 4, reach: 0.09, speed: 240, delay: 2.1, leakDamage: 12, sprite: "warlord" },

      // 炼狱恶魔：高攻速、火焰与冲锋
      { id: "imp", name: "小恶魔", role: "恶魔仆从", talent: "灼爪", description: "细小的恶魔成群乱窜。", hp: 60, attack: 10, armor: 0, reach: 0.07, speed: 400, delay: 1.05, leakDamage: 4, sprite: "wolf" },
      { id: "hellhound", name: "地狱犬", role: "猎杀野兽", talent: "追猎", description: "嗅到血腥味的炼狱猎犬。", hp: 78, attack: 13, armor: 1, reach: 0.07, speed: 520, delay: 1, leakDamage: 5, sprite: "wolf" },
      { id: "demon-legion", name: "恶魔步兵", role: "炼狱步卒", talent: "焦土", description: "踏过之处留下焦痕。", hp: 135, attack: 16, armor: 2, reach: 0.07, speed: 300, delay: 1.45, leakDamage: 7, sprite: "raider" },
      { id: "flame-caster", name: "焰术士", role: "火焰法师", talent: "烈焰缠身", description: "让目标持续燃烧。", hp: 92, attack: 18, armor: 0, reach: 0.3, speed: 300, delay: 1.7, maxMana: 60, manaRegen: 3, leakDamage: 5, sprite: "shaman", skills: ["ember-burn"] },
      { id: "demon-brute", name: "炼狱蛮魔", role: "恶魔前排", talent: "熔岩皮", description: "皮肤裂开露出熔岩。", hp: 196, attack: 20, armor: 3, reach: 0.08, speed: 270, delay: 1.7, leakDamage: 9, sprite: "brute" },
      { id: "succubus", name: "魅魔", role: "精神控制", talent: "迷魅", description: "削弱敌人的移动与出手。", hp: 110, attack: 15, armor: 0, reach: 0.26, speed: 340, delay: 1.5, maxMana: 50, manaRegen: 2, leakDamage: 6, sprite: "shaman", skills: ["slow-curse"] },
      { id: "hell-knight", name: "地狱骑士", role: "冲锋骑兵", talent: "炼狱冲锋", description: "每隔数秒发起一次致命冲锋。", hp: 185, attack: 21, armor: 3, reach: 0.08, speed: 380, delay: 1.6, maxMana: 45, manaRegen: 2, leakDamage: 9, sprite: "brute", skills: ["silver-charge"] },
      { id: "pit-warden", name: "深渊魔卫", role: "护盾恶魔", talent: "血盾", description: "以血为盾挡在前方。", hp: 220, attack: 18, armor: 5, reach: 0.08, speed: 250, delay: 1.8, maxMana: 48, manaRegen: 2, leakDamage: 10, sprite: "brute", skills: ["shield-wall"] },
      { id: "doom-guard", name: "末日守卫", role: "深渊重装", talent: "末日守望", description: "深渊军团的精锐守卫。", hp: 240, attack: 23, armor: 4, reach: 0.08, speed: 255, delay: 1.9, leakDamage: 11, sprite: "brute" },
      { id: "ash-sprite", name: "灰烬妖精", role: "空中骚扰", talent: "余烬", description: "在灰烬中忽隐忽现。", hp: 70, attack: 12, armor: 0, reach: 0.28, speed: 360, delay: 1.4, leakDamage: 4, sprite: "shaman" },
      { id: "demon-lord", name: "魔将", role: "深渊领主", talent: "炼狱威压", description: "深渊军团的统帅。", hp: 340, attack: 26, armor: 5, reach: 0.1, speed: 270, delay: 1.8, leakDamage: 15, sprite: "warlord" },

      // 霜裔北境：减速与冰甲
      { id: "frost-wolf", name: "霜魂狼", role: "霜兽", talent: "霜行", description: "在雪雾里倏忽而至。", hp: 70, attack: 9, armor: 0, reach: 0.07, speed: 540, delay: 1, leakDamage: 4, sprite: "wolf" },
      { id: "ice-slinger", name: "冰投手", role: "远程投掷", talent: "冰棱", description: "投掷锋利的冰棱。", hp: 84, attack: 12, armor: 0, reach: 0.29, speed: 300, delay: 1.6, leakDamage: 5, sprite: "raider" },
      { id: "winter-raider", name: "寒冬劫掠者", role: "北地步兵", talent: "寒冬之握", description: "裹着毛皮的北地战团。", hp: 105, attack: 12, armor: 2, reach: 0.07, speed: 295, delay: 1.5, leakDamage: 6, sprite: "raider" },
      { id: "frost-witch", name: "霜语女巫", role: "减速法师", talent: "霜语", description: "让敌人寸步难行。", hp: 90, attack: 13, armor: 0, reach: 0.3, speed: 300, delay: 1.65, maxMana: 60, manaRegen: 3, leakDamage: 5, sprite: "shaman", skills: ["slow-curse"] },
      { id: "glacier-guard", name: "冰川卫士", role: "护盾前排", talent: "冰川之铠", description: "以坚冰凝成护甲。", hp: 175, attack: 14, armor: 5, reach: 0.08, speed: 250, delay: 1.8, maxMana: 40, manaRegen: 2, leakDamage: 8, sprite: "brute", skills: ["frost-armor"] },
      { id: "snow-stalker", name: "雪原潜行者", role: "高速刺客", talent: "雪盲", description: "贴着雪面接近后排。", hp: 96, attack: 15, armor: 1, reach: 0.07, speed: 380, delay: 1.3, leakDamage: 6, sprite: "wolf" },
      { id: "blizzard-shaman", name: "暴雪萨满", role: "范围法师", talent: "暴雪", description: "冰弹炸开一片寒气。", hp: 128, attack: 16, armor: 0, reach: 0.32, speed: 285, delay: 1.9, maxMana: 70, manaRegen: 3, leakDamage: 6, sprite: "shaman", skills: ["frost-splash"] },
      { id: "ice-elemental", name: "寒冰元素", role: "元素守卫", talent: "寒冰之躯", description: "由寒气凝成的守卫。", hp: 190, attack: 17, armor: 6, reach: 0.08, speed: 235, delay: 2.1, leakDamage: 9, sprite: "brute" },
      { id: "ice-troll", name: "冰霜巨魔", role: "冰壳巨魔", talent: "霜甲", description: "冰壳包裹的巨魔。", hp: 210, attack: 18, armor: 4, reach: 0.08, speed: 245, delay: 2, leakDamage: 9, sprite: "brute" },
      { id: "frozen-king", name: "冰封之王", role: "北地君主", talent: "永冬", description: "北境最古老的霜之王。", hp: 300, attack: 24, armor: 5, reach: 0.1, speed: 260, delay: 1.85, leakDamage: 14, sprite: "warlord" },

      // 荒野兽群：速度与毒
      { id: "swarm-bat", name: "血蝠群", role: "骚扰兽群", talent: "吸血", description: "铺天盖地的小型飞行兽。", hp: 55, attack: 8, armor: 0, reach: 0.07, speed: 480, delay: 0.85, leakDamage: 3, sprite: "wolf" },
      { id: "dire-wolf", name: "恐狼", role: "快速突袭", talent: "围猎", description: "比霜牙战狼更凶猛的狼群首领。", hp: 74, attack: 10, armor: 0, reach: 0.07, speed: 550, delay: 0.95, leakDamage: 4, sprite: "wolf" },
      { id: "carrion-crow", name: "食腐巨鸦", role: "空中骚扰", talent: "啄食", description: "盘旋在战场上方。", hp: 62, attack: 11, armor: 0, reach: 0.07, speed: 470, delay: 1.1, leakDamage: 4, sprite: "wolf" },
      { id: "tusk-boar", name: "獠牙野猪", role: "冲击野兽", talent: "獠牙冲撞", description: "直线冲撞前排。", hp: 120, attack: 12, armor: 2, reach: 0.07, speed: 350, delay: 1.3, leakDamage: 6, sprite: "wolf" },
      { id: "forest-spider", name: "林间巨蛛", role: "毒液控制", talent: "蛛毒", description: "毒液让敌人行动迟缓。", hp: 88, attack: 12, armor: 1, reach: 0.1, speed: 330, delay: 1.25, maxMana: 30, manaRegen: 2, leakDamage: 5, sprite: "raider", skills: ["slow-curse"] },
      { id: "harpy", name: "鹰身女妖", role: "空中射手", talent: "尖啸", description: "俯冲投掷碎石。", hp: 78, attack: 13, armor: 0, reach: 0.24, speed: 420, delay: 1.25, leakDamage: 5, sprite: "shaman" },
      { id: "stag-charger", name: "角鹿冲兽", role: "冲锋野兽", talent: "角撞", description: "助跑后一头撞进阵线。", hp: 140, attack: 15, armor: 1, reach: 0.07, speed: 400, delay: 1.45, maxMana: 30, manaRegen: 2, leakDamage: 7, sprite: "wolf", skills: ["silver-charge"] },
      { id: "bear-brute", name: "铁爪熊", role: "野兽前排", talent: "铁爪", description: "一掌拍碎盾牌。", hp: 200, attack: 19, armor: 3, reach: 0.08, speed: 265, delay: 1.8, leakDamage: 9, sprite: "brute" },
      { id: "manticore", name: "蝎尾狮", role: "精英野兽", talent: "毒尾", description: "蝎尾带毒，远近皆能伤人。", hp: 235, attack: 21, armor: 3, reach: 0.12, speed: 320, delay: 1.6, leakDamage: 10, sprite: "brute" },
      { id: "blood-wolf-king", name: "血牙狼王", role: "兽群首领", talent: "狼王嚎叫", description: "统领兽群的白毛巨狼。", hp: 290, attack: 25, armor: 2, reach: 0.07, speed: 360, delay: 1.35, leakDamage: 14, sprite: "warlord" }
    ],

    // 开局随机天赋
    talents: [
      { id: "treasury", name: "王室津贴", description: "每波结算额外获得 12 金币。", icon: "coins", effect: { gold: 12 } },
      { id: "vigor", name: "北境之血", description: "全体友军最大生命提高 18%。", icon: "heart", effect: { hp: 0.18 } },
      { id: "fury", name: "战歌回响", description: "全体友军攻击提高 12%。", icon: "swords", effect: { attack: 0.12 } }
    ],

    // 商店科技：effect 里的数值都是「每级」增量，等级上限由 max 控制
    techs: [
      { id: "steel", name: "精钢武装", category: "装备科技", description: "每级使全体友军攻击提高 12%。", cost: 40, max: 3, icon: "swords", effect: { attack: 0.12 } },
      { id: "doctrine", name: "联盟军制", category: "种族科技", description: "每级使全体友军生命提高 20%、攻击提高 5%。", cost: 46, max: 3, icon: "castle", effect: { hp: 0.2, attack: 0.05 } },
      { id: "blizzard", name: "暴风雪", category: "战术科技", description: "每 5 秒对所有敌军造成每级 8 点法术伤害。", cost: 56, max: 3, icon: "snow", effect: { damage: 8, interval: 5 } },
      { id: "ration", name: "北境军粮", category: "后勤科技", description: "每级使全体友军战斗中法力回复提高 1 点/秒。", cost: 38, max: 2, icon: "heart", effect: { manaRegen: 1 } }
    ],

    // 路线主题：types 为敌军兵种池，前几名会优先铺满
    // 每个主题按「轻装 → 重装 → 首领」排序，普通节点只会遇到前几名，攻坚节点才会见到压轴的大家伙。
    routeThemes: [
      { id: "wolf", name: "霜牙兽径", description: "高速兽群夹击，注意保护后排。", types: ["wolf", "raider"] },
      { id: "shaman", name: "巫火遗迹", description: "远程巫师聚集，尽快接近法术阵线。", types: ["shaman", "raider"] },
      { id: "brute", name: "铁甲山道", description: "重甲蛮兵挡路，需要集中火力破阵。", types: ["brute", "raider"] },
      { id: "raider", name: "掠兵营地", description: "成群步兵据守，范围攻击能压制密集敌人。", types: ["raider", "wolf", "shaman"] },
      { id: "mixed", name: "冰封峡谷", description: "重装与远程混编，考验前后排配合。", types: ["brute", "shaman", "wolf"] },
      { id: "troll", name: "巨魔巢穴", description: "巨魔皮糙肉厚，还夹着投石与诅咒巫医。", types: ["troll-whelp", "troll-spear", "troll-basher", "troll-witchdoctor", "troll-brute", "troll-hurler", "troll-frosthide", "troll-bruiser", "troll-warden", "troll-king"] },
      { id: "undead", name: "亡者墓园", description: "枯骨成潮，白骨祭司在后方不断救回伤兵。", types: ["skel-warrior", "skel-archer", "grave-wraith", "tomb-guard", "bone-priest", "death-knight", "plague-bearer", "wraith-lord", "crypt-horror", "necro-acolyte", "bone-colossus"] },
      { id: "demon", name: "炼狱裂隙", description: "高攻速恶魔混着火焰与冲锋，后排压力极大。", types: ["imp", "hellhound", "demon-legion", "flame-caster", "demon-brute", "succubus", "hell-knight", "pit-warden", "doom-guard", "ash-sprite", "demon-lord"] },
      { id: "frost", name: "永冬冰原", description: "减速术与冰甲组成的北地军团，推进极慢。", types: ["frost-wolf", "ice-slinger", "winter-raider", "frost-witch", "glacier-guard", "snow-stalker", "blizzard-shaman", "ice-elemental", "ice-troll", "frozen-king"] },
      { id: "beast", name: "野兽巢窟", description: "兽群从四面八方扑来，专挑后排。", types: ["swarm-bat", "dire-wolf", "carrion-crow", "tusk-boar", "forest-spider", "harpy", "stag-charger", "bear-brute", "manticore", "blood-wolf-king"] }
    ]
  };

  // 成长系统数据：职业与阵营共同组成羁绊，同兵种在一方阵营中只计一次。
  const data = global.FrostData;
  data.version = 2;
  data.progression = {
    augmentDepths: [0, 5, 10],
    augmentChoices: 3,
    campHeal: 0.4,
    campMana: 0.6,
    campRepair: 25,
    barracksDiscount: 0.8,
    eventFortCost: 15,
    eventGoldCost: 25,
    dangerScale: 1.2,
    dangerReward: 1.5,
    nodeWeights: { battle: 45, camp: 18, barracks: 15, danger: 12, event: 10 },
  };
  data.bonds = [
    {
      id: "guardian",
      name: "卫士",
      kind: "职业",
      tiers: [
        { count: 2, effect: { armor: 2 } },
        { count: 4, effect: { armor: 4, hp: 0.1 } },
      ],
    },
    {
      id: "warrior",
      name: "战士",
      kind: "职业",
      tiers: [
        { count: 2, effect: { hp: 0.12 } },
        { count: 4, effect: { hp: 0.25, attack: 0.08 } },
      ],
    },
    {
      id: "ranger",
      name: "射手",
      kind: "职业",
      tiers: [
        { count: 2, effect: { haste: 0.15 } },
        { count: 4, effect: { haste: 0.3 } },
      ],
    },
    {
      id: "mage",
      name: "法师",
      kind: "职业",
      tiers: [
        { count: 2, effect: { manaRegen: 1 } },
        { count: 4, effect: { manaRegen: 2, attack: 0.12 } },
      ],
    },
    {
      id: "support",
      name: "辅助",
      kind: "职业",
      tiers: [
        { count: 2, effect: { healing: 0.2 } },
        { count: 3, effect: { healing: 0.4, manaRegen: 1 } },
      ],
    },
    {
      id: "cavalry",
      name: "突击",
      kind: "职业",
      tiers: [
        { count: 2, effect: { speed: 0.15, attack: 0.1 } },
        { count: 3, effect: { speed: 0.25, attack: 0.2 } },
      ],
    },
    {
      id: "artillery",
      name: "炮手",
      kind: "职业",
      tiers: [
        { count: 2, effect: { attack: 0.2 } },
        { count: 3, effect: { attack: 0.35 } },
      ],
    },
  ];
  for (const [id, name, effect] of [
    ["human", "人族", { hp: 0.12 }],
    ["elf", "精灵", { haste: 0.12 }],
    ["dwarf", "矮人", { armor: 2 }],
    ["orc", "兽族", { attack: 0.12 }],
    ["troll", "巨魔", { hp: 0.12 }],
    ["undead", "亡灵", { manaRegen: 1 }],
    ["demon", "恶魔", { attack: 0.12 }],
    ["frost", "霜裔", { armor: 2 }],
    ["beast", "野兽", { speed: 0.15 }],
  ])
    data.bonds.push({
      id,
      name,
      kind: "阵营",
      tiers: [
        { count: 2, effect },
        {
          count: 4,
          effect: Object.fromEntries(Object.entries(effect).map(([key, value]) => [key, value * 2])),
        },
      ],
    });

  const professions = {
    guard: "guardian",
    archer: "ranger",
    priest: "support",
    mage: "mage",
    knight: "cavalry",
    gunner: "artillery",
    sorceress: "mage",
    breaker: "guardian",
    mortar: "artillery",
    embermage: "mage",
    frostguard: "guardian",
    stormlancer: "ranger",
    "militia-captain": "warrior",
    militia: "warrior",
    grunt: "warrior",
    bloodshaman: "support",
    sister: "support",
    paladin: "guardian",
    archmage: "mage",
    mountainking: "warrior",
    champion: "cavalry",
  };
  const allyFactions = {
    archer: "elf",
    breaker: "elf",
    gunner: "dwarf",
    mortar: "dwarf",
    mountainking: "dwarf",
    grunt: "orc",
    bloodshaman: "orc",
  };
  const enemyFactions = {};
  for (const theme of data.routeThemes) {
    const faction = { troll: "troll", undead: "undead", demon: "demon", frost: "frost", beast: "beast" }[
      theme.id
    ];
    if (faction) for (const id of theme.types) enemyFactions[id] = faction;
  }
  for (const unit of [...data.units, ...data.elites, data.champion, ...data.enemies]) {
    const enemy = data.enemies.includes(unit);
    unit.profession =
      professions[unit.id] ||
      (/骑士|冲锋/.test(unit.role)
        ? "cavalry"
        : /炮|投石|攻城/.test(unit.role)
          ? "artillery"
          : /治疗|祭司/.test(unit.role)
            ? "support"
            : /法师|巫|术士|诅咒/.test(unit.role)
              ? "mage"
              : /射手|投掷/.test(unit.role)
                ? "ranger"
                : (unit.armor || 0) >= 3
                  ? "guardian"
                  : "warrior");
    unit.faction = enemy
      ? enemyFactions[unit.id] || (unit.id === "wolf" ? "beast" : "frost")
      : allyFactions[unit.id] || "human";
  }
  data.talents.push(
    {
      id: "shieldline",
      name: "盾阵",
      icon: "shield",
      description: "近战单位生命 +20%、护甲 +2，移动速度 -15%。",
      effect: { meleeHp: 0.2, meleeArmor: 2, meleeSpeed: -0.15 },
    },
    {
      id: "arcane-legion",
      name: "奥术军团",
      icon: "snow",
      description: "全军每秒回蓝 +2，普攻攻击力 -12%。",
      effect: { manaRegen: 2, attack: -0.12 },
    },
    {
      id: "skirmish",
      name: "游击战术",
      icon: "bow",
      description: "远程单位移速 +15%；累计移动 100 距离或切换攻击目标后，下一次普攻伤害 +25%，触发间隔 3 秒。",
      effect: { rangedSpeed: 0.15, skirmish: 0.25 },
    },
    {
      id: "conscription",
      name: "征召令",
      icon: "flag",
      description: "召唤物生命 +35%、攻击 +25%，每场最多出战 2 名精英，其余留在预备队。",
      effect: { summonHp: 0.35, summonAttack: 0.25, eliteCap: 2 },
    },
    {
      id: "field-medic",
      name: "战地急救",
      icon: "heart",
      description: "每场战斗结束后，存活部队回复 12% 最大生命。",
      effect: { postHeal: 0.12 },
    },
    {
      id: "focus-fire",
      name: "破阵火力",
      icon: "target",
      description: "全军攻击 +18%，最大生命 -10%。",
      effect: { attack: 0.18, hp: -0.1 },
    },
    {
      id: "veterans",
      name: "铁壁老兵",
      icon: "castle",
      description: "全军护甲 +1，攻击速度 -8%。",
      effect: { armor: 1, haste: -0.08 },
    },
    {
      id: "scholar",
      name: "法术储备",
      icon: "spark",
      description: "有法力的单位法力上限 +30，新兵额外携带 20 法力。",
      effect: { mana: 30, startMana: 20 },
    },
    {
      id: "merchant",
      name: "军需契约",
      icon: "coins",
      description: "每个战斗节点额外奖励 8 金币，兵种招募费用降低 10%。",
      effect: { gold: 8, discount: 0.1 },
    },
    {
      id: "rapid-fire",
      name: "疾速齐射",
      icon: "fast",
      description: "全军攻击速度 +20%，单次攻击力 -10%。",
      effect: { haste: 0.2, attack: -0.1 },
    },
    {
      id: "sanctuary",
      name: "圣光回响",
      icon: "cross",
      description: "全军治疗效果 +25%，普通攻击力 -5%。",
      effect: { healing: 0.25, attack: -0.05 },
    },
    {
      id: "supply-chain",
      name: "战术补给",
      icon: "shop",
      description: "战后存活部队额外回复 20 法力。",
      effect: { postMana: 20 },
    },
  );


  // 装备定义始终生成稳定 ID，名字与词条固定，随机性仅发生在商店和战利品抽取。
  data.version = 3;
  data.equipmentQualities = [
    { id: "white", name: "白色", color: "#d4dbe5", weight: 50, minDepth: 1, cost: 18 },
    { id: "green", name: "绿色", color: "#73d991", weight: 28, minDepth: 2, cost: 30 },
    { id: "blue", name: "蓝色", color: "#79b6ff", weight: 14, minDepth: 4, cost: 48 },
    { id: "purple", name: "紫色", color: "#c599ff", weight: 6, minDepth: 6, cost: 76 },
    { id: "gold", name: "金色", color: "#edc777", weight: 2, minDepth: 8, cost: 112 },
    { id: "red", name: "红色", color: "#ff8181", weight: 0.8, minDepth: 10, cost: 175 },
  ];
  data.equipmentConfig = { slots: 3, shopSlots: 2, dropChance: 0.65, starting: ["white-01", "white-06"] };
  const gearTemplates = [
    { type: "武器", icon: "swords", effect: { attack: 3 }, text: "攻击 +{attack}" },
    { type: "武器", icon: "axe", effect: { attackRatio: 0.06 }, text: "攻击提高 {attackRatio}" },
    { type: "武器", icon: "bow", effect: { haste: 0.08 }, text: "攻击速度提高 {haste}" },
    { type: "武器", icon: "bullet", effect: { crit: 0.08 }, text: "普攻暴击率 +{crit}，暴击造成 150% 伤害" },
    { type: "武器", icon: "swords", effect: { armorIgnore: 0.1 }, text: "普攻无视目标 {armorIgnore} 护甲" },
    { type: "防具", icon: "shield", effect: { hp: 30 }, text: "最大生命 +{hp}" },
    { type: "防具", icon: "heart", effect: { hpRatio: 0.08 }, text: "最大生命提高 {hpRatio}" },
    { type: "防具", icon: "castle", effect: { armor: 1 }, text: "护甲 +{armor}" },
    { type: "防具", icon: "shield", effect: { shield: 24 }, text: "每场开战获得 {shield} 护盾" },
    { type: "饰品", icon: "heart", effect: { regen: 0.6 }, text: "战斗中每秒恢复 {regen} 生命" },
    {
      type: "饰品",
      icon: "snow",
      effect: { mana: 15, manaRegen: 0.3 },
      text: "法力上限 +{mana}，每秒回蓝 +{manaRegen}",
    },
    { type: "饰品", icon: "spark", effect: { manaOnHit: 1.5 }, text: "每次普攻命中后恢复 {manaOnHit} 法力" },
    {
      type: "饰品",
      icon: "cross",
      effect: { healing: 0.1, attack: 1 },
      text: "治疗效果提高 {healing}，攻击 +{attack}",
    },
    {
      type: "武器",
      icon: "heart",
      effect: { lifesteal: 0.06, attack: 1 },
      text: "普攻主目标实际生命伤害的 {lifesteal} 转为治疗，攻击 +{attack}",
    },
    {
      type: "防具",
      icon: "shield",
      effect: { thorns: 2 },
      text: "被普攻时向攻击者反伤 {thorns}，反伤单独扣甲且不再次反弹",
    },
    {
      type: "饰品",
      icon: "fast",
      effect: { speed: 0.08, haste: 0.02 },
      text: "移动速度提高 {speed}，攻击速度提高 {haste}",
    },
    {
      type: "饰品",
      icon: "spark",
      effect: { cooldownRate: 0.1 },
      text: "主动技能冷却计时速度提高 {cooldownRate}",
    },
    {
      type: "武器",
      icon: "flame",
      effect: { splash: 0.12 },
      text: "普攻向目标周围 120 范围的其他敌军造成 {splash} 攻击力的溅射",
    },
    {
      type: "武器",
      icon: "snow",
      effect: { slow: 0.12 },
      text: "普攻使存活目标移速降低 {slow}，持续 2 秒，同名减速刷新时长",
    },
    {
      type: "饰品",
      icon: "heart",
      effect: { killHeal: 0.04 },
      text: "普攻及其装备效果击杀主目标时，恢复 {killHeal} 最大生命",
    },
  ];
  const names = [
    [
      "磨铁短剑",
      "裂口战斧",
      "猎户短弓",
      "尖牙匕首",
      "锥头战矛",
      "缝补皮衣",
      "粗布战袍",
      "包铁木盾",
      "旧卫兵徽记",
      "草药吊坠",
      "黯淡法珠",
      "学徒指环",
      "祈祷木符",
      "锈血小刀",
      "荆棘护腕",
      "斥候短靴",
      "简易沙漏",
      "火星石",
      "霜纹箭头",
      "拾荒者项链",
    ],
    [
      "青锋佩剑",
      "林莽巨斧",
      "翠羽长弓",
      "毒牙双刃",
      "猎兽投枪",
      "林鹿皮甲",
      "青藤斗篷",
      "橡木重盾",
      "守林徽章",
      "嫩芽护符",
      "月露宝珠",
      "泉涌指环",
      "苔光圣契",
      "渴血弯刀",
      "刺藤肩甲",
      "疾行皮靴",
      "叶脉时计",
      "余烬坠饰",
      "寒藤箭簇",
      "回春项链",
    ],
    [
      "苍穹长剑",
      "破浪战斧",
      "鹰眼战弓",
      "夜幕匕首",
      "碎甲长枪",
      "深海鳞衣",
      "凛风披风",
      "苍钢塔盾",
      "蓝狮徽记",
      "潮汐之心",
      "星河法珠",
      "灵泉戒指",
      "晨曦圣典",
      "赤潮军刀",
      "反击铠片",
      "逐风战靴",
      "星砂时计",
      "霹雳火石",
      "冰川箭簇",
      "勇士铭牌",
    ],
    [
      "暮影巨剑",
      "山崩巨斧",
      "紫鸦强弓",
      "幻影双刃",
      "穿城龙枪",
      "幽影战甲",
      "星幕长袍",
      "黑曜壁垒",
      "永夜徽章",
      "古树之心",
      "虚空法球",
      "奥术涡环",
      "银月圣典",
      "血月之刃",
      "暗棘重铠",
      "幻步长靴",
      "逆流时钟",
      "陨星火种",
      "永冻箭簇",
      "不屈军牌",
    ],
    [
      "黎明裁决",
      "裂天战斧",
      "天鹰王弓",
      "太阳双刃",
      "弑龙金枪",
      "圣狮金铠",
      "王者披风",
      "不落城墙",
      "不灭军徽",
      "世界树枝",
      "创世法珠",
      "天启戒指",
      "圣域真典",
      "赤金饮血剑",
      "千棘圣铠",
      "追日战靴",
    ],
    ["赤霄断界", "末日碎星斧", "诸神落日弓", "命运终针"],
  ];
  data.equipment = [];
  const ratios = new Set([
    "attackRatio",
    "hpRatio",
    "haste",
    "crit",
    "armorIgnore",
    "healing",
    "lifesteal",
    "speed",
    "cooldownRate",
    "splash",
    "slow",
    "killHeal",
  ]);
  const multipliers = [1, 1.6, 2.3, 3.1, 4.1, 5.2];
  names.forEach((group, tier) =>
    group.forEach((name, index) => {
      const template = gearTemplates[index],
        effect = {};
      for (const [key, value] of Object.entries(template.effect))
        effect[key] = ratios.has(key)
          ? Math.round(value * multipliers[tier] * 1000) / 1000
          : Math.round(value * multipliers[tier] * 10) / 10;
      const description = template.text.replace(/\{(\w+)\}/g, (_, key) =>
        ratios.has(key) ? Number((effect[key] * 100).toFixed(1)) + "%" : effect[key],
      );
      data.equipment.push({
        id: data.equipmentQualities[tier].id + "-" + String(index + 1).padStart(2, "0"),
        name,
        quality: data.equipmentQualities[tier].id,
        type: template.type,
        icon: template.icon,
        cost: data.equipmentQualities[tier].cost + (index % 4) * 2,
        effect,
        description,
      });
    }),
  );
  // 十件红色机制装各自走独立触发入口，数值均在 mechanic.params 中供后台编辑。
  data.equipment.push(
    {
      id: "red-phoenix",
      name: "不死鸟之心",
      quality: "red",
      type: "饰品",
      icon: "flame",
      cost: 220,
      effect: { hp: 60 },
      description: "每场首次受到致命伤害时立即回复 35% 最大生命。",
      mechanic: { id: "phoenix", params: { heal: 0.35 } },
    },
    {
      id: "red-blood",
      name: "血契饮魂刃",
      quality: "red",
      type: "武器",
      icon: "heart",
      cost: 220,
      effect: { attack: 10 },
      description: "普攻生命伤害的 25% 转为治疗，溢出治疗转为护盾，护盾最多为最大生命的 25%。",
      mechanic: { id: "blood", params: { lifesteal: 0.25, shieldCap: 0.25 } },
    },
    {
      id: "red-thunder",
      name: "雷狱审判",
      quality: "red",
      type: "武器",
      icon: "bolt",
      cost: 230,
      effect: { attack: 8 },
      description: "每第 4 次普攻对主目标周围最多 3 名其他敌人施加 65% 攻击力的雷击。",
      mechanic: { id: "thunder", params: { every: 4, targets: 3, radius: 0.24, ratio: 0.65 } },
    },
    {
      id: "red-hourglass",
      name: "时空回响沙漏",
      quality: "red",
      type: "饰品",
      icon: "spark",
      cost: 210,
      effect: { mana: 40 },
      description: "每第 3 次主动施法返还 50% 本次耗蓝，并立即削减 50% 本次技能冷却。",
      mechanic: { id: "hourglass", params: { every: 3, refund: 0.5, reduction: 0.5 } },
    },
    {
      id: "red-manashield",
      name: "法力洪流",
      quality: "red",
      type: "防具",
      icon: "snow",
      cost: 215,
      effect: { manaRegen: 1.5 },
      description: "每次技能实际耗蓝的 80% 转为自身护盾，护盾累计上限为最大生命的 30%。",
      mechanic: { id: "manashield", params: { ratio: 0.8, cap: 0.3 } },
    },
    {
      id: "red-oath",
      name: "守护者誓约",
      quality: "red",
      type: "防具",
      icon: "shield",
      cost: 220,
      effect: { hp: 80 },
      description: "为 220 范围内友军分担 30% 扣甲和护盾后的直接伤害（不含持续灼烧），分担伤害不会再次转移。",
      mechanic: { id: "oath", params: { radius: 0.22, ratio: 0.3 } },
    },
    {
      id: "red-bastion",
      name: "铁血堡垒",
      quality: "red",
      type: "防具",
      icon: "castle",
      cost: 210,
      effect: { armor: 2, speed: -0.1 },
      description: "每次被普攻后护甲 +1，最多叠 5 次，触发间隔 0.5 秒，每场重置。",
      mechanic: { id: "bastion", params: { armor: 1, stacks: 5, cooldown: 0.5 } },
    },
    {
      id: "red-summon",
      name: "星界召令",
      quality: "red",
      type: "饰品",
      icon: "flag",
      cost: 230,
      effect: { mana: 20 },
      description: "每场开战召唤 2 名临时民兵；战后离场，不提供羁绊计数。",
      mechanic: { id: "summon", params: { type: "militia", count: 2 } },
    },
    {
      id: "red-lonewolf",
      name: "孤狼王冠",
      quality: "red",
      type: "饰品",
      icon: "crown",
      cost: 215,
      effect: { hp: 40 },
      description: "附近 180 范围没有其他存活友军时，攻击提高 35%、护甲 +3。",
      mechanic: { id: "lonewolf", params: { radius: 0.18, attack: 0.35, armor: 3 } },
    },
    {
      id: "red-reaper",
      name: "终焉收割者",
      quality: "red",
      type: "武器",
      icon: "skull",
      cost: 240,
      effect: { attack: 10 },
      description:
        "普攻后目标生命低于 20% 时追加收割伤害，最多为自身攻击的 3 倍，冷却 8 秒；击杀主目标额外获 3 金币，每场至多 10 次。",
      mechanic: { id: "reaper", params: { threshold: 0.2, mult: 3, cooldown: 8, gold: 3, maxKills: 10 } },
    },
  );

  // 机制描述同时显示基础属性，避免商店只展示触发效果而隐藏装备本身的数值。
  const gearStatNames = {
    attack: "攻击",
    hp: "最大生命",
    armor: "护甲",
    mana: "法力上限",
    manaRegen: "每秒回蓝",
    speed: "移动速度",
  };
  for (const item of data.equipment.filter((item) => item.mechanic)) {
    const stats = Object.entries(item.effect).map(
      ([key, value]) =>
        gearStatNames[key] + (value >= 0 ? " +" : " ") + (key === "speed" ? value * 100 + "%" : value),
    );
    item.description = stats.join("，") + "；" + item.description;
  }

})(typeof window === "undefined" ? globalThis : window);
