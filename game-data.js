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

    // 兵种天赋触发时消耗的法力（键为兵种 id，天赋写在 act() 里按类型触发）
    talentCost: { guard: 6, archer: 8, priest: 20, mage: 14, knight: 18, gunner: 9 },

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
    units: [
      { id: "guard", name: "铁卫步兵", role: "重装战士", talent: "盾墙", description: "受击时消耗法力抵挡 3 点伤害。", hp: 186, attack: 9, armor: 3, reach: 0.07, speed: 270, delay: 1.5, maxMana: 60, cost: 34, icon: "shield", projectile: "strike", block: 3 },
      { id: "archer", name: "林地游侠", role: "远程射手", talent: "连珠箭", description: "每第三次攻击追加一箭，造成 70% 伤害。", hp: 99, attack: 14, armor: 0, reach: 0.30, speed: 375, delay: 1.35, maxMana: 48, cost: 35, icon: "bow", projectile: "arrow", volley: { every: 3, ratio: 0.7 } },
      { id: "priest", name: "圣光牧师", role: "治疗辅助", talent: "圣愈", description: "为一名受伤友军回复 34 点生命。", hp: 106, attack: 7, armor: 0, reach: 0.28, speed: 325, delay: 1.5, maxMana: 80, cost: 37, icon: "cross", projectile: "bolt", heal: { amount: 34, interval: 3, radius: 0.42 } },
      { id: "mage", name: "寒霜法师", role: "元素法师", talent: "寒冰溅射", description: "冰弹对目标周围的敌人造成 50% 溅射伤害。", hp: 87, attack: 17, armor: 0, reach: 0.30, speed: 325, delay: 1.65, maxMana: 84, cost: 42, icon: "snow", projectile: "bolt", splash: { ratio: 0.5, radius: 0.13, cost: 14 } },
      { id: "knight", name: "银翼骑士", role: "突击骑兵", talent: "冲锋", description: "首次攻击造成双倍伤害。", hp: 182, attack: 18, armor: 1, reach: 0.08, speed: 510, delay: 1.55, maxMana: 36, cost: 48, icon: "horse", projectile: "strike", charge: { mult: 2 } },
      { id: "gunner", name: "矮人火枪手", role: "破甲射手", talent: "穿甲弹", description: "攻击蛮兵与督军时，伤害提高 50%。", hp: 103, attack: 18, armor: 0, reach: 0.35, speed: 305, delay: 1.65, maxMana: 54, cost: 41, icon: "bullet", projectile: "shell", pierce: { mult: 1.5, types: ["brute", "warlord"] } },
      { id: "sorceress", name: "女巫", role: "控制法师", talent: "减速术", description: "攻击消耗 12 法力，使敌人移动速度降低 40%，持续 3 秒。", hp: 99, attack: 10, armor: 0, reach: 0.30, speed: 300, delay: 1.5, maxMana: 72, cost: 33, icon: "spark", projectile: "bolt", slow: { ratio: 0.4, duration: 3, cost: 12 } },
      { id: "breaker", name: "破法者", role: "反法前排", talent: "魔法反馈", description: "攻击消耗 8 法力，摧毁目标最多 15 法力，并造成等量额外伤害。", hp: 169, attack: 13, armor: 4, reach: 0.08, speed: 300, delay: 1.5, maxMana: 48, cost: 44, icon: "shield", projectile: "strike", feedback: { drain: 15, cost: 8 } },
      { id: "mortar", name: "迫击炮小队", role: "攻城火力", talent: "爆裂炮弹", description: "炮击对目标周围 140 范围内的敌人造成 60% 溅射伤害。", hp: 118, attack: 28, armor: 0, reach: 0.44, speed: 220, delay: 2.6, maxMana: 0, cost: 52, icon: "bullet", projectile: "shell", splash: { ratio: 0.6, radius: 0.14 } },
      { id: "embermage", name: "灰烬法师", role: "持续伤害", talent: "灼烧", description: "攻击消耗 10 法力，使目标每秒受到 3.5 点灼烧伤害，持续 3 秒，无视护甲。", hp: 95, attack: 14, armor: 0, reach: 0.32, speed: 310, delay: 1.6, maxMana: 60, cost: 44, icon: "flame", projectile: "fire", burn: { cost: 10, dps: 3.5, duration: 3 } },
      { id: "frostguard", name: "霜铠卫士", role: "护盾前排", talent: "霜铠", description: "每 12 秒消耗 20 法力，获得可吸收 57 点伤害的霜铠。", hp: 190, attack: 10, armor: 3, reach: 0.07, speed: 275, delay: 1.55, maxMana: 55, cost: 42, icon: "shield", projectile: "strike", guardian: { cost: 20, absorb: 57, cooldown: 12 } },
      { id: "stormlancer", name: "雷矛手", role: "连锁射手", talent: "连锁闪电", description: "攻击消耗 14 法力，闪电弹射至多 2 名附近敌人，每跳伤害衰减 40%。", hp: 99, attack: 13, armor: 0, reach: 0.34, speed: 320, delay: 1.7, maxMana: 50, cost: 44, icon: "bolt", projectile: "javelin", chain: { cost: 14, jumps: 2, decay: 0.4, radius: 0.18 } },
      { id: "grunt", name: "兽族步兵", role: "兽族前排", talent: "蛮力", description: "生命、攻击与护甲都高于铁卫步兵，代价是攻速更慢、造价更高。", hp: 195, attack: 11, armor: 4, reach: 0.07, speed: 265, delay: 1.7, maxMana: 0, cost: 45, icon: "axe", projectile: "strike" },
      {
        id: "bloodshaman", name: "兽族萨满", role: "嗜血辅助", talent: "嗜血术", description: "消耗 40 法力，使 350 范围内友军攻击速度提高 25%，持续 4 秒。", hp: 140, attack: 14, armor: 0, reach: 0.32, speed: 305, delay: 1.75, maxMana: 80, cost: 58, manaRegen: 2, icon: "totem", projectile: "bolt", skill: "bloodlust"
      }
    ],

    // 精英兵种：elite 为 true，可重复招募，可携带主动技能 skill
    elites: [
      {
        id: "sister", name: "战争修女", role: "战地辅助", elite: true,
        talent: "战争赐福", description: "消耗 55 法力，为 350 范围内的友军回复 10% 最大生命，并提高 12% 攻击与 2 点防御，持续 4 秒。",
        hp: 122, attack: 7, armor: 1, reach: 0.6, speed: 300, delay: 2.2, maxMana: 90, startMana: 20, cost: 56,
        manaRegen: 2, manaGain: 5, icon: "bless", projectile: "holy", skill: "blessing"
      },
      {
        id: "paladin", name: "圣骑士", role: "治疗坦克", elite: true,
        talent: "圣光守护", description: "消耗 50 法力，为 300 范围友军治疗 18% 最大生命并提高 3 防御，持续 4 秒。",
        hp: 243, attack: 14, armor: 4, reach: 0.08, speed: 290, delay: 1.65, maxMana: 90, cost: 80, icon: "cross", projectile: "strike",
        skill: "holy-guard"
      },
      {
        id: "archmage", name: "大法师", role: "范围法术", elite: true,
        talent: "奥术风暴", description: "消耗 60 法力，对 420 范围敌军造成 24 伤害，并提高附近友军 10% 攻击，持续 5 秒。",
        hp: 144, attack: 18, armor: 0, reach: 0.35, speed: 300, delay: 1.8, maxMana: 110, cost: 82, icon: "snow", projectile: "bolt",
        skill: "arcane-storm"
      },
      {
        id: "mountainking", name: "山丘之王", role: "近战控制", elite: true,
        talent: "雷霆一击", description: "消耗 45 法力，对 180 范围敌军造成 25 伤害并眩晕 1 秒，自身获得 3 防御，持续 4 秒。",
        hp: 277, attack: 20, armor: 4, reach: 0.07, speed: 270, delay: 1.8, maxMana: 85, cost: 89, icon: "swords", projectile: "strike",
        skill: "thunder-clap"
      }
    ],

    // 凛冬统领：单独的精英模板，不进随机池（可按需在后台改成精英）
    champion: {
      id: "champion", name: "凛冬统领", role: "精英战士", elite: true, talent: "凛冬号令",
      description: "敌人进入自身射程时，为 250 范围友军提高 12% 攻击，持续 4 秒。",
      hp: 270, attack: 23, armor: 3, reach: 0.09, speed: 410, delay: 1.55, maxMana: 60, cost: 80, icon: "crown", projectile: "strike",
      skill: "winter-command"
    },

    // 技能库：主动技能统一放这里，兵种用 skill 字段存技能 id 来关联（旧版内联技能对象仍兼容）
    skills: [
      {
        id: "blessing", name: "战争赐福", icon: "bless", cost: 55, cooldown: 8, radius: 0.35, heal: 0.1,
        description: "为范围内友军回复生命并提高攻击与防御。",
        buff: { id: "blessing", name: "战争赐福", icon: "bless", duration: 4, attack: 0.12, armor: 2, detail: "攻击 +12%，防御 +2" }
      },
      {
        id: "holy-guard", name: "圣光守护", icon: "bless", cost: 50, cooldown: 8, radius: 0.30, heal: 0.18,
        description: "为范围内友军大幅治疗并提高防御。",
        buff: { id: "devotion", name: "虔诚护佑", duration: 4, armor: 3, detail: "防御 +3" }
      },
      {
        id: "arcane-storm", name: "奥术风暴", icon: "snow", cost: 60, cooldown: 8, radius: 0.42, heal: 0, damage: 24,
        description: "对范围内敌军造成法术伤害，并提高附近友军攻击。",
        buff: { id: "arcane", name: "奥术激励", duration: 5, attack: 0.1, detail: "攻击 +10%" }
      },
      {
        id: "thunder-clap", name: "雷霆一击", icon: "shield", selfBuff: true, cost: 45, cooldown: 8, radius: 0.18, heal: 0, damage: 25, stun: 1,
        description: "对身边敌军造成伤害并眩晕，自身获得防御。",
        buff: { id: "thunder", name: "雷霆护体", duration: 4, armor: 3, detail: "防御 +3" }
      },
      {
        id: "winter-command", name: "凛冬号令", icon: "bless", cost: 30, cooldown: 6, radius: 0.25, onMeleeContact: true,
        description: "敌人近身时号令周围友军提高攻击。",
        buff: { id: "rally", name: "凛冬号令", duration: 4, attack: 0.12, detail: "攻击 +12%" }
      },
      {
        id: "bloodlust", name: "嗜血术", icon: "haste", cost: 40, cooldown: 5, radius: 0.35, requireCombat: true,
        description: "附近出现敌人时，为友军提高攻击速度。",
        buff: { id: "bloodlust", name: "嗜血术", icon: "haste", duration: 4, haste: 0.25, detail: "攻击速度 +25%" }
      }
    ],

    // 敌军：leakDamage 是漏到要塞时扣除的耐久
    enemies: [
      { id: "raider", name: "冻原掠兵", role: "轻装步兵", talent: "劫掠", description: "成群推进的轻装步兵。", hp: 95, attack: 9, armor: 1, reach: 0.07, speed: 290, delay: 1.4, leakDamage: 5 },
      { id: "wolf", name: "霜牙战狼", role: "快速突袭", talent: "疾行", description: "移动极快，专扑后排。", hp: 67, attack: 8, armor: 0, reach: 0.07, speed: 545, delay: 0.95, leakDamage: 5 },
      { id: "shaman", name: "荒原巫师", role: "远程巫师", talent: "巫火", description: "在后排投掷远程法术。", hp: 80, attack: 17, armor: 0, reach: 0.28, speed: 325, delay: 1.65, maxMana: 90, leakDamage: 5 },
      { id: "brute", name: "重甲蛮兵", role: "重装前排", talent: "厚甲", description: "血厚的前排，掩护巫师推进。", hp: 182, attack: 18, armor: 4, reach: 0.08, speed: 255, delay: 1.5, leakDamage: 9 },
      { id: "warlord", name: "霜角督军", role: "波次首领", talent: "霜角威压", description: "每 8 波的最终首领。", hp: 836, attack: 31, armor: 5, reach: 0.1, speed: 270, delay: 1.4, leakDamage: 30 }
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
    routeThemes: [
      { id: "wolf", name: "霜牙兽径", description: "高速兽群夹击，注意保护后排。", types: ["wolf", "raider"] },
      { id: "shaman", name: "巫火遗迹", description: "远程巫师聚集，尽快接近法术阵线。", types: ["shaman", "raider"] },
      { id: "brute", name: "铁甲山道", description: "重甲蛮兵挡路，需要集中火力破阵。", types: ["brute", "raider"] },
      { id: "raider", name: "掠兵营地", description: "成群步兵据守，范围攻击能压制密集敌人。", types: ["raider", "wolf", "shaman"] },
      { id: "mixed", name: "冰封峡谷", description: "重装与远程混编，考验前后排配合。", types: ["brute", "shaman", "wolf"] }
    ]
  };
})(typeof window === "undefined" ? globalThis : window);
