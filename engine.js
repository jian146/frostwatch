(function (global) {
  "use strict";

  // speed 是移动速度（越高越快，量纲与 war3 的单位移速一致：每 1000 点 = 每秒走完一个战场宽度）。
  // 自动追击和玩家指令都只读这一个值，面板上标多少，跑起来就是多少。
  const units = [
    { id: "guard", name: "铁卫步兵", role: "重装战士", talent: "盾墙", description: "受击时消耗法力抵挡 3 点伤害。", hp: 98, attack: 8, armor: 2, reach: 0.07, speed: 270, delay: 1.5, maxMana: 60, cost: 34 },
    { id: "archer", name: "林地游侠", role: "远程射手", talent: "连珠箭", description: "每第三次攻击追加一箭，造成 70% 伤害。", hp: 52, attack: 12, armor: 0, reach: 0.30, speed: 375, delay: 1.35, maxMana: 48, cost: 35 },
    { id: "priest", name: "圣光牧师", role: "治疗辅助", talent: "圣愈", description: "为一名受伤友军回复 18 点生命。", hp: 56, attack: 6, armor: 0, reach: 0.28, speed: 325, delay: 1.5, maxMana: 80, cost: 37 },
    { id: "mage", name: "寒霜法师", role: "元素法师", talent: "寒冰溅射", description: "冰弹对目标周围的敌人造成 50% 溅射伤害。", hp: 46, attack: 15, armor: 0, reach: 0.30, speed: 325, delay: 1.65, maxMana: 84, cost: 42 },
    { id: "knight", name: "银翼骑士", role: "突击骑兵", talent: "冲锋", description: "首次攻击造成双倍伤害。", hp: 96, attack: 16, armor: 1, reach: 0.08, speed: 510, delay: 1.55, maxMana: 36, cost: 48 },
    { id: "gunner", name: "矮人火枪手", role: "破甲射手", talent: "穿甲弹", description: "攻击蛮兵与督军时，伤害提高 50%。", hp: 54, attack: 16, armor: 0, reach: 0.35, speed: 305, delay: 1.65, maxMana: 54, cost: 41 }
  ];
  // 修女开局直接随军，所有精英兵种都可在军需商店重复招募。reach 与 speed 同一量纲：1000 = 一个战场宽度，所以 600 = 0.6 个宽度。
  // manaRegen / manaGain 覆盖默认值：她自己每秒只回 2 点，但每次攻击额外回 5 点。
  const elites = [
    {
      id: "sister", name: "战争修女", role: "战地辅助", elite: true,
      talent: "战争赐福", description: "消耗 55 法力，为 350 范围内的友军回复 10% 最大生命，并提高 12% 攻击与 2 点防御，持续 4 秒。",
      hp: 64, attack: 6, armor: 1, reach: 0.6, speed: 300, delay: 2.2, maxMana: 90, startMana: 20, cost: 56,
      manaRegen: 2, manaGain: 5,
      skill: {
        id: "blessing", name: "战争赐福", icon: "bless", cost: 55, cooldown: 8, radius: 0.35, heal: 0.1,
        buff: {
          id: "blessing", name: "战争赐福", icon: "bless", duration: 4, attack: 0.12, armor: 2,
          detail: "攻击 +12%，防御 +2"
        }
      }
    }
  ];
  const champion = { id: "champion", name: "凛冬统领", role: "精英战士", elite: true, talent: "凛冬号令", description: "敌人进入自身射程时，为 250 范围友军提高 12% 攻击，持续 4 秒。", hp: 142, attack: 20, armor: 2, reach: 0.09, speed: 410, delay: 1.55, maxMana: 60, cost: 80 };
  champion.skill = {
    name: "凛冬号令", cost: 30, cooldown: 6, radius: 0.25, onMeleeContact: true,
    buff: { id: "rally", name: "凛冬号令", duration: 4, attack: 0.12, detail: "攻击 +12%" }
  };
  const enemies = [
    { id: "raider", name: "冻原掠兵", role: "轻装步兵", talent: "劫掠", description: "成群推进的轻装步兵。", hp: 50, attack: 8, armor: 1, reach: 0.07, speed: 290, delay: 1.4 },
    { id: "wolf", name: "霜牙战狼", role: "快速突袭", talent: "疾行", description: "移动极快，专扑后排。", hp: 35, attack: 7, armor: 0, reach: 0.07, speed: 545, delay: 0.95 },
    { id: "shaman", name: "荒原巫师", role: "远程巫师", talent: "巫火", description: "在后排投掷远程法术。", hp: 42, attack: 15, armor: 0, reach: 0.28, speed: 325, delay: 1.65 },
    { id: "brute", name: "重甲蛮兵", role: "重装前排", talent: "厚甲", description: "血厚的前排，掩护巫师推进。", hp: 96, attack: 16, armor: 3, reach: 0.08, speed: 255, delay: 1.5 },
    { id: "warlord", name: "霜角督军", role: "波次首领", talent: "霜角威压", description: "每 8 波的最终首领。", hp: 440, attack: 27, armor: 4, reach: 0.1, speed: 270, delay: 1.4 }
  ];
  // 新兵种通过定义字段共享攻击流程，避免为每个兵种复制整套寻敌和移动逻辑。
  units.push(
    { id: "sorceress", name: "女巫", role: "控制法师", talent: "减速术", description: "攻击消耗 12 法力，使敌人移动速度降低 40%，持续 3 秒。", hp: 52, attack: 9, armor: 0, reach: 0.30, speed: 300, delay: 1.5, maxMana: 72, cost: 33, slow: 0.4 },
    { id: "breaker", name: "破法者", role: "反法前排", talent: "魔法反馈", description: "攻击消耗 8 法力，摧毁目标最多 15 法力，并造成等量额外伤害。", hp: 89, attack: 11, armor: 3, reach: 0.08, speed: 300, delay: 1.5, maxMana: 48, cost: 44 },
    { id: "mortar", name: "迫击炮小队", role: "攻城火力", talent: "爆裂炮弹", description: "炮击对目标周围 140 范围内的敌人造成 60% 溅射伤害。", hp: 62, attack: 24, armor: 0, reach: 0.44, speed: 220, delay: 2.6, maxMana: 0, cost: 52, splash: 0.6 }
  );
  // 精英技能沿用治疗/增益结构，并可附带范围伤害或控制。
  elites.push(
    { id: "paladin", name: "圣骑士", role: "治疗坦克", elite: true, talent: "圣光守护", description: "消耗 50 法力，为 300 范围友军治疗 18% 最大生命并提高 3 防御，持续 4 秒。", hp: 128, attack: 12, armor: 3, reach: 0.08, speed: 290, delay: 1.65, maxMana: 90, cost: 80,
      skill: { name: "圣光守护", cost: 50, cooldown: 8, radius: 0.30, heal: 0.18, buff: { id: "devotion", name: "虔诚护佑", duration: 4, armor: 3, detail: "防御 +3" } } },
    { id: "archmage", name: "大法师", role: "范围法术", elite: true, talent: "奥术风暴", description: "消耗 60 法力，对 420 范围敌军造成 21 伤害，并提高附近友军 10% 攻击，持续 5 秒。", hp: 76, attack: 16, armor: 0, reach: 0.35, speed: 300, delay: 1.8, maxMana: 110, cost: 82,
      skill: { name: "奥术风暴", cost: 60, cooldown: 8, radius: 0.42, heal: 0, damage: 21, buff: { id: "arcane", name: "奥术激励", duration: 5, attack: 0.1, detail: "攻击 +10%" } } },
    { id: "mountainking", name: "山丘之王", role: "近战控制", elite: true, talent: "雷霆一击", description: "消耗 45 法力，对 180 范围敌军造成 22 伤害并眩晕 1 秒，自身获得 3 防御，持续 4 秒。", hp: 146, attack: 17, armor: 3, reach: 0.07, speed: 270, delay: 1.8, maxMana: 85, cost: 89,
      skill: { name: "雷霆一击", selfBuff: true, cost: 45, cooldown: 8, radius: 0.18, heal: 0, damage: 22, stun: 1, buff: { id: "thunder", name: "雷霆护体", duration: 4, armor: 3, detail: "防御 +3" } } }
  );
  const definitions = Object.fromEntries([...units, ...elites, champion, ...enemies].map(unit => [unit.id, unit]));
  const talents = [
    { id: "treasury", name: "王室津贴", description: "每波结算额外获得 12 金币。" },
    { id: "vigor", name: "北境之血", description: "全体友军最大生命提高 18%。" },
    { id: "fury", name: "战歌回响", description: "全体友军攻击提高 12%。" }
  ];
  // 商店里的科技：只做永久增益。
  const techs = [
    { id: "steel", name: "精钢武装", category: "装备科技", description: "每级使全体友军攻击提高 12%。", cost: 40, max: 3 },
    { id: "doctrine", name: "联盟军制", category: "种族科技", description: "每级使全体友军生命提高 20%、攻击提高 5%。", cost: 46, max: 3 },
    { id: "blizzard", name: "暴风雪", category: "战术科技", description: "每 5 秒对所有敌军造成每级 7 点法术伤害。", cost: 56, max: 3 },
    { id: "ration", name: "北境军粮", category: "后勤科技", description: "每级使全体友军战斗中法力回复提高 1 点/秒。", cost: 38, max: 2 }
  ];
  const waves = [
    ["边境斥候", "掠兵正从东侧山道接近。", { raider: 4 }],
    ["狼群突袭", "霜牙战狼速度极快，保护后排。", { wolf: 4, raider: 2 }],
    ["巫火前锋", "巫师混在掠兵后方，发射远程法术。", { raider: 4, shaman: 2 }],
    ["铁甲先遣队", "重甲蛮兵抵达，穿甲弹能有效克制。", { brute: 2, shaman: 2, wolf: 3 }],
    ["冻原狼潮", "大量战狼集结，范围法术能打击密集目标。", { wolf: 7, shaman: 2 }],
    ["破城军团", "重甲部队掩护巫师推进。", { brute: 3, shaman: 2, raider: 2 }],
    ["长夜围攻", "战狼与重甲部队合流，准备迎击。", { wolf: 4, brute: 3, shaman: 2 }],
    ["霜角督军", "霜角督军亲征，守住北境最后一道防线。", { warlord: 1, brute: 3, shaman: 2, wolf: 3 }]
  ];

  const REROLL_COST = 10;
  const MAX_SELECTION = 12;
  const MANA_REGEN = 3;
  // 天赋不再是白送的，每次触发都要扣法力；法力打完就只剩平A。
  const TALENT_COST = { guard: 6, archer: 8, priest: 20, mage: 14, knight: 18, gunner: 9 };
  const STARTING = [["sister", 1], ["guard", 2], ["archer", 2], ["priest", 1]];
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function create(options = {}) {
    let seed = Number.isFinite(options.seed) ? options.seed >>> 0 : Math.floor(Math.random() * 4294967296);
    let uidSeed = 0;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const state = {
      phase: "prep", wave: 1, maxWaves: waves.length, gold: 60, fortHp: 100, maxFortHp: 100,
      talent: talents[Math.floor(random() * talents.length)],
      // roster 是常驻部队：每个单位有自己的血量和法力，打完一波不会回满，阵亡就永久移除。
      roster: [], fallen: 0, tech: Object.fromEntries(techs.map(item => [item.id, 0])),
      offers: [], shopRefreshes: 0,
      actors: [], effects: [], elapsed: 0, result: null,
      // 玩家指挥层：selection 是单位实例 id 列表，primary 是面板主显示单位，
      // layout 记住备战阶段手动摆好的站位，换兵/开战时不会被阵型重排冲掉。
      selection: [], primary: null, layout: {}
    };
    // 纵轴归一化坐标换算为战场宽度，随实际画布比例更新。
    let fieldAspect = 0.45;
    function setFieldAspect(value) {
      if (Number.isFinite(value) && value > 0) fieldAspect = value;
    }
    let frostTimer = 0;
    let remainder = 0;
    let battleCount = 0;

    function shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    function preview() {
      const [name, description, groups] = waves[state.wave - 1];
      const roster = Object.entries(groups).map(([id, count]) => ({ id, name: definitions[id].name, count }));
      return {
        name, description, enemies: roster,
        count: roster.reduce((sum, row) => sum + row.count, 0),
        reward: 55 + state.wave * 15 + (state.talent.id === "treasury" ? 12 : 0)
      };
    }

    // 上限随科技/天赋浮动，当前值始终是绝对值：科技提升上限不会顺带回血。
    function statsOf(unit) {
      const def = definitions[unit.type];
      const doctrine = state.tech.doctrine || 0;
      const vigor = state.talent.id === "vigor" ? 0.18 : 0;
      const fury = state.talent.id === "fury" ? 0.12 : 0;
      return {
        maxHp: Math.round(def.hp * (1 + 0.2 * doctrine + vigor)),
        maxMana: def.maxMana || 0,
        armor: def.armor ?? 0,
        attack: def.attack * (1 + 0.05 * doctrine + 0.12 * (state.tech.steel || 0) + fury)
      };
    }

    // buff 只是一串数字增益 + 一段倒计时，所以攻击/防御直接从这里求和，不额外维护状态。
    function buffValue(actor, key) {
      let sum = 0;
      for (const buff of actor.buffs || []) sum += buff[key] || 0;
      return sum;
    }
    function attackOf(actor) {
      return actor.attack * (1 + buffValue(actor, "attack"));
    }
    function armorOf(actor) {
      return actor.armor + buffValue(actor, "armor");
    }

    function addUnits(type, count) {
      const def = definitions[type];
      if (!def) return;
      for (let i = 0; i < count; i++) {
        const stats = statsOf({ type });
        // 配置了起始法力的兵种按该值入队，其他单位满蓝入队。
        state.roster.push({ uid: "u" + (++uidSeed), type, hp: stats.maxHp, mana: def.startMana ?? stats.maxMana });
      }
    }

    function troopCost(type) {
      return Math.round(definitions[type].cost * (1 + (state.wave - 1) * 0.1));
    }

    // 固定保留三个随机兵种货位，再提供两个科技/补给货位。
    // 每轮对完整兵种池洗牌，同一批不重复，下一次刷新仍可招募同种精英。
    function refreshOffers() {
      const troops = shuffle([...units, ...elites, champion]).slice(0, 3)
        .map(unit => ({ kind: "troop", type: unit.id, count: 1, cost: troopCost(unit.id) }));
      const support = techs.filter(tech => (state.tech[tech.id] || 0) < tech.max)
        .map(tech => ({ kind: "tech", id: tech.id, cost: tech.cost + (state.tech[tech.id] || 0) * 20 }));
      if (state.roster.some(unit => unit.hp < statsOf(unit).maxHp || unit.mana < statsOf(unit).maxMana)) {
        support.push({ kind: "supply", cost: 32 });
      }
      state.offers = [...troops, ...shuffle(support).slice(0, 2)]
        .map((offer, index) => ({ ...offer, index, sold: false }));
      state.shopRefreshes++;
    }

    // 所有付费刷新统一经过此入口，先验证阶段与余额，再扣费并替换库存。
    // 不重建战场，避免刷新商店时清空选中单位或改变已经布置的站位。
    function rerollShop() {
      if (state.phase !== "prep" || state.gold < REROLL_COST) return false;
      state.gold -= REROLL_COST;
      refreshOffers();
      return true;
    }

    function deploy() {
      state.actors = [];
      const allies = state.roster.map(unit => {
        const def = definitions[unit.type];
        const stats = statsOf(unit);
        return {
          id: unit.uid, team: "ally", type: unit.type, name: def.name,
          x: 0, y: 0, hp: clamp(unit.hp, 1, stats.maxHp), maxHp: stats.maxHp,
          mana: clamp(unit.mana, 0, stats.maxMana), maxMana: stats.maxMana,
          attack: stats.attack, armor: stats.armor, attackFlash: 0, hitFlash: 0,
          cooldown: 0.15, skillCooldown: 0, healTimer: 0, strikes: 0, order: null, buffs: []
        };
      });
      const melee = allies.filter(actor => definitions[actor.type].reach < 0.2);
      const ranged = allies.filter(actor => definitions[actor.type].reach >= 0.2);
      column(melee, 0.34);
      column(ranged, 0.19);
      for (const actor of allies) {
        const spot = state.layout[actor.id];
        if (spot) { actor.x = spot.x; actor.y = spot.y; }
      }
      state.actors.push(...allies);
      deployEnemies();
      const living = new Set(state.actors.map(actor => actor.id));
      state.selection = state.selection.filter(id => living.has(id));
      if (!living.has(state.primary)) state.primary = state.selection[0] || null;
    }

    function column(group, homeX) {
      const rows = Math.min(5, group.length) || 1;
      group.forEach((actor, index) => {
        const rank = Math.floor(index / rows);
        const slot = index % rows;
        actor.x = homeX - rank * 0.055 + (slot % 2) * 0.014;
        actor.y = 0.45 + 0.4 * (slot + 0.5) / rows + rank * 0.02;
      });
    }

    function deployEnemies() {
      const sides = [[], []];
      for (const group of preview().enemies) {
        const unit = definitions[group.id];
        for (let i = 0; i < group.count; i++) sides[unit.reach < 0.2 ? 0 : 1].push(unit);
      }
      const waveScale = 1 + (state.wave - 1) * 0.025;
      sides.forEach((group, back) => group.forEach((unit, index) => {
        const rows = Math.min(6, group.length);
        const rank = Math.floor(index / rows);
        const homeX = 0.74 + back * 0.13 + rank * 0.052;
        const hp = Math.round(unit.hp * waveScale);
        state.actors.push({
          id: "foe-" + back + "-" + index, team: "enemy", type: unit.id, name: unit.name,
          x: homeX + (index % 2) * 0.016,
          y: 0.45 + 0.4 * ((index % rows) + 0.5) / rows + rank * 0.018,
          hp, maxHp: hp, mana: unit.id === "shaman" ? 90 : 0, maxMana: unit.id === "shaman" ? 90 : 0,
          attack: unit.attack * waveScale, armor: unit.armor ?? 0, attackFlash: 0, hitFlash: 0,
          cooldown: 0.15 + (index % 4) * 0.13, skillCooldown: 0, healTimer: 0, strikes: 0, order: null, buffs: []
        });
      }));
    }

    // 把战场上的血量/法力写回名册，顺手把阵亡的永久移除。
    function syncRoster() {
      let lost = 0;
      for (const unit of state.roster) {
        const actor = state.actors.find(item => item.id === unit.uid);
        if (!actor) continue;
        unit.hp = Math.max(0, actor.hp);
        unit.mana = Math.max(0, actor.mana);
        if (unit.hp <= 0) lost++;
      }
      state.roster = state.roster.filter(unit => unit.hp > 0);
      state.fallen += lost;
    }

    function actorById(id) {
      return state.actors.find(actor => actor.id === id) || null;
    }

    function selectedAllies() {
      return state.selection
        .map(actorById)
        .filter(actor => actor && actor.hp > 0 && actor.team === "ally");
    }

    function setSelection(ids, primaryId) {
      const wanted = [];
      for (const id of ids) {
        if (wanted.length >= MAX_SELECTION) break;
        const actor = actorById(id);
        if (actor && actor.hp > 0 && !wanted.includes(id)) wanted.push(id);
      }
      state.selection = wanted;
      state.primary = wanted.includes(primaryId) ? primaryId : wanted[0] || null;
      return state.selection;
    }

    function toggleSelection(id) {
      const actor = actorById(id);
      if (!actor || actor.hp <= 0) return state.selection;
      const index = state.selection.indexOf(id);
      if (index >= 0) {
        state.selection.splice(index, 1);
        if (state.primary === id) state.primary = state.selection[0] || null;
      } else if (state.selection.length < MAX_SELECTION) {
        state.selection.push(id);
        state.primary = id;
      }
      return state.selection;
    }

    function clearSelection() {
      state.selection = [];
      state.primary = null;
    }

    // 右键地面：成组散开成小方阵，近战压前、远程退后，避免全部叠在同一个点。
    function commandMove(x, y) {
      const units = selectedAllies();
      if (!["prep", "battle"].includes(state.phase) || !Number.isFinite(x) || !Number.isFinite(y) || !units.length) return false;
      const cx = clamp(x, 0.04, 0.96);
      const cy = clamp(y, 0.1, 0.92);
      const cols = Math.min(3, units.length);
      const rows = Math.ceil(units.length / cols);
      units.forEach((actor, index) => {
        const unit = definitions[actor.type];
        const col = index % cols;
        const row = Math.floor(index / cols);
        const bias = unit.reach < 0.2 ? 0.024 : -0.032;
        const tx = clamp(cx + (col - (cols - 1) / 2) * 0.062 + bias, 0.04, 0.96);
        const ty = clamp(cy + (row - (rows - 1) / 2) * 0.075, 0.1, 0.92);
        if (state.phase === "prep") {
          // 备战阶段没有战斗循环，直接落位，并记进 layout 供后续重排时还原。
          actor.x = tx;
          actor.y = ty;
          actor.order = null;
          state.layout[actor.id] = { x: tx, y: ty };
        } else {
          actor.order = { type: "move", x: tx, y: ty };
        }
      });
      return true;
    }

    function commandAttack(targetId) {
      const target = actorById(targetId);
      if (state.phase !== "battle" || !target || target.hp <= 0 || target.team === "ally") return false;
      const units = selectedAllies();
      if (!units.length) return false;
      units.forEach(actor => { actor.order = { type: "attack", target: targetId }; });
      return true;
    }

    // 停止 = 立刻停在原地待命：不再追击，只打进入射程的敌人，直到收到新指令。
    function commandStop() {
      const units = selectedAllies();
      if (!units.length) return false;
      units.forEach(actor => { actor.order = { type: "stop" }; });
      return true;
    }

    // 撤退 = 朝己方半场后撤一段并停下，用来把残血单位从战线里拉出来。
    function commandRetreat() {
      const units = selectedAllies();
      if (!units.length) return false;
      const cx = units.reduce((sum, actor) => sum + actor.x, 0) / units.length;
      const cy = units.reduce((sum, actor) => sum + actor.y, 0) / units.length;
      return commandMove(clamp(cx - 0.16, 0.06, 0.9), cy);
    }

    function price(index) {
      const offer = state.offers[index];
      return offer ? offer.cost : Infinity;
    }

    function buy(index) {
      const offer = state.offers[index];
      if (!offer || offer.sold || state.phase !== "prep" || state.gold < offer.cost) return false;
      state.gold -= offer.cost;
      offer.sold = true;
      if (offer.kind === "troop") addUnits(offer.type, offer.count);
      else if (offer.kind === "tech") state.tech[offer.id] = (state.tech[offer.id] || 0) + 1;
      else if (offer.kind === "supply") {
        for (const unit of state.roster) {
          const stats = statsOf(unit);
          unit.hp = Math.min(stats.maxHp, unit.hp + Math.round(stats.maxHp * 0.35));
          unit.mana = Math.min(stats.maxMana, unit.mana + 40);
        }
      }
      deploy();
      return true;
    }

    function start() {
      if (state.phase !== "prep" || !state.roster.length) return false;
      deploy();
      state.effects = [];
      state.phase = "battle";
      state.elapsed = 0;
      state.result = null;
      frostTimer = 5;
      remainder = 0;
      battleCount = preview().count;
      return true;
    }

    function next() {
      if (state.phase !== "result") return false;
      state.wave++;
      state.phase = "prep";
      state.elapsed = 0;
      state.result = null;
      state.effects = [];
      refreshOffers();
      deploy();
      return true;
    }

    function settle(leaks) {
      const kills = battleCount - leaks.length;
      const damage = leaks.reduce((sum, unit) => sum + (unit.type === "warlord" ? 30 : unit.type === "brute" ? 9 : 5), 0);
      state.fortHp = Math.max(0, state.fortHp - damage);
      const reward = state.fortHp > 0 ? preview().reward : 0;
      state.gold += reward;
      syncRoster();
      state.result = {
        wave: state.wave, victory: !leaks.length, kills, leaks: leaks.length,
        damage, reward, survivors: state.roster.length
      };
      state.phase = state.fortHp <= 0 ? "lost" : state.wave === state.maxWaves ? "won" : "result";
      state.actors.forEach(actor => { actor.order = null; actor.buffs = []; });
    }

    function effect(type, source, target) {
      const life = type === "frost" ? 0.65 : 0.3;
      state.effects.push({ type, x: source.x, y: source.y, tx: target.x, ty: target.y, life, maxLife: life });
    }

    function spend(actor, amount) {
      if (actor.mana < amount) return false;
      actor.mana -= amount;
      return true;
    }

    function applyBuff(actor, template) {
      const found = actor.buffs.find(buff => buff.id === template.id);
      if (found) found.remaining = template.duration;
      else actor.buffs.push({ ...template, remaining: template.duration });
    }

    function tryCastSkill(actor, allies, foes, unit) {
      const skill = unit.skill;
      if (actor.skillCooldown > 0 || actor.mana < skill.cost) return;

      // 各技能等待能产生实际作用的时机。号令需要敌人近身，但光环可覆盖更远的友军。
      const inRange = ally => ally.hp > 0 && distance(actor, ally) <= skill.radius;
      const recipients = skill.selfBuff ? [actor] : allies.filter(inRange);
      if (skill.heal && !recipients.some(ally => ally.hp < ally.maxHp)) return;
      if (skill.onMeleeContact && !foes.some(foe => foe.hp > 0 && distance(actor, foe) <= unit.reach)) return;
      if (skill.damage) {
        const targets = foes.filter(inRange);
        if (!targets.length) return;
        for (const target of targets) {
          hurt(target, skill.damage);
          effect("frost", actor, target);
          if (skill.stun) target.stunned = Math.max(target.stunned || 0, skill.stun);
        }
      }
      actor.mana -= skill.cost;
      actor.skillCooldown = skill.cooldown;
      actor.attackFlash = 0.26;
      state.effects.push({ type: "bless", x: actor.x, y: actor.y, tx: actor.x, ty: actor.y, radius: skill.radius, life: 0.9, maxLife: 0.9 });
      for (const ally of recipients) {
        if (skill.heal && ally.hp < ally.maxHp) {
          ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * skill.heal));
          effect("heal", ally, ally);
        }
        applyBuff(ally, skill.buff);
      }
    }

    function hurt(target, amount) {
      // 每段伤害先取整，再扣基础护甲与临时护甲，最后至少造成 1 点。
      // 若已达到最低伤害，盾墙无需再消耗法力。
      let damage = Math.round(amount) - armorOf(target);
      if (damage > 1 && target.type === "guard" && spend(target, TALENT_COST.guard)) damage -= 3;
      target.hp = Math.max(0, target.hp - Math.max(1, damage));
      target.hitFlash = 0.18;
    }

    function distance(a, b) {
      return Math.hypot(a.x - b.x, (a.y - b.y) * fieldAspect);
    }

    // 所有移动都走这里：恒定速度 = speed / 1000，
    // 也就是面板上写 270，就真的是每秒走 0.27 个战场宽度。
    function travel(actor, tx, ty, dt, unit, keep) {
      const dx = tx - actor.x;
      const dy = (ty - actor.y) * fieldAspect;
      const length = Math.hypot(dx, dy);
      if (length <= keep) return true;
      const step = Math.min(length - keep, Math.max(0, unit.speed / 1000) * (1 - buffValue(actor, "slow")) * dt);
      actor.x = clamp(actor.x + (dx / length) * step, 0.03, 0.97);
      actor.y = clamp(actor.y + (dy / length) * step / fieldAspect, 0.07, 0.93);
      return length - step <= keep;
    }

    function act(actor, allies, foes, dt) {
      if (actor.hp <= 0) return;
      const unit = definitions[actor.type];
      // 眩晕阻断行动，但倒计时继续推进。
      if (actor.stunned > 0) { actor.stunned = Math.max(0, actor.stunned - dt); return; }
      actor.cooldown -= dt;

      // 普攻和主动技各有独立冷却；主动技可以在移动中触发。
      if (unit.skill) tryCastSkill(actor, allies, foes, unit);

      // 移动指令期间一律不交战（war3 的"移动"就是走到点，路上不还手）。
      // 到达后转入原地待命：否则 AI 会立刻把单位拉回战线，玩家摆的阵型等于白摆。
      if (actor.order && actor.order.type === "move") {
        if (travel(actor, actor.order.x, actor.order.y, dt, unit, 0.008)) actor.order = { type: "stop" };
        return;
      }

      if (actor.type === "priest") {
        actor.healTimer -= dt;
        if (actor.healTimer <= 0) {
          const injured = allies.filter(other => other.hp > 0 && other.hp < other.maxHp && distance(actor, other) <= 0.42);
          injured.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
          if (injured.length && actor.mana >= TALENT_COST.priest) {
            const patient = injured[0];
            actor.mana -= TALENT_COST.priest;
            patient.hp = Math.min(patient.maxHp, patient.hp + 18);
            effect("heal", actor, patient);
            actor.attackFlash = 0.2;
            actor.healTimer = 3;
            return;
          }
        }
      }

      const order = actor.order;
      const anchored = order && order.type === "stop";
      let target = null;
      let closest = Infinity;
      if (order && order.type === "attack") {
        const found = foes.find(foe => foe.id === order.target && foe.hp > 0);
        if (found) {
          target = found;
          closest = distance(actor, found);
        } else {
          actor.order = null;
        }
      }
      if (!target) {
        for (const foe of foes) {
          if (foe.hp <= 0) continue;
          const gap = distance(actor, foe);
          if (gap < closest) { closest = gap; target = foe; }
        }
      }
      if (!target) return;
      if (closest > unit.reach) {
        if (anchored) return;
        // 手动集火与自动追击共用路径和速度，保持相同射程停步规则。
        travel(actor, target.x, target.y, dt, unit, unit.reach * 0.92);
        return;
      }
      if (actor.cooldown > 0) return;
      actor.cooldown = unit.delay;
      actor.attackFlash = 0.26;
      actor.strikes++;
      let amount = attackOf(actor) * (0.92 + random() * 0.16);
      if (actor.type === "knight" && actor.strikes === 1 && spend(actor, TALENT_COST.knight)) amount *= 2;
      if (actor.type === "gunner" && (target.type === "brute" || target.type === "warlord") && spend(actor, TALENT_COST.gunner)) amount *= 1.5;
      const projectile = { archer: "arrow", mage: "bolt", shaman: "bolt", priest: "bolt", gunner: "shell", mortar: "shell", sorceress: "bolt", archmage: "bolt", sister: "holy" };
      effect(projectile[actor.type] || "strike", actor, target);
      hurt(target, amount);
      // 命中才扣天赋法力；同名减速只刷新持续时间，不重复叠加。
      if (unit.slow && target.hp > 0 && spend(actor, 12)) applyBuff(target, { id: "slow", name: "减速术", duration: 3, slow: unit.slow, detail: "移动速度 -" + Math.round(unit.slow * 100) + "%" });
      if (actor.type === "breaker" && target.hp > 0 && target.mana > 0 && spend(actor, 8)) {
        const burned = Math.min(15, target.mana);
        target.mana -= burned;
        hurt(target, burned);
      }
      if (unit.splash) {
        for (const other of foes) {
          if (other !== target && other.hp > 0 && distance(other, target) <= 0.14) hurt(other, amount * unit.splash);
        }
      }
      // 修女靠攻击攒法力：每命中一次 +5，配合自身 2/s 的回蓝才有机会在战斗中放出赐福。
      if (unit.manaGain && actor.maxMana > 0) actor.mana = Math.min(actor.maxMana, actor.mana + unit.manaGain);
      if (actor.type === "archer" && actor.strikes % 3 === 0 && target.hp > 0 && spend(actor, TALENT_COST.archer)) {
        effect("arrow", {x: actor.x, y: actor.y + 0.018}, target);
        hurt(target, amount * 0.7);
      }
      if (actor.type === "mage" && actor.mana >= TALENT_COST.mage) {
        const nearby = foes.filter(other => other !== target && other.hp > 0 && distance(other, target) <= 0.13);
        if (nearby.length && spend(actor, TALENT_COST.mage)) {
          for (const other of nearby) hurt(other, amount * 0.5);
        }
      }
    }

    function battleStep(dt) {
      state.elapsed += dt;
      for (const spark of state.effects) spark.life -= dt;
      state.effects = state.effects.filter(spark => spark.life > 0);
      const allies = [], foes = [];
      const ration = state.tech.ration || 0;
      for (const actor of state.actors) {
        actor.hitFlash = Math.max(0, actor.hitFlash - dt);
        actor.attackFlash = Math.max(0, actor.attackFlash - dt);
        if (actor.buffs.length) {
          for (const buff of actor.buffs) buff.remaining -= dt;
          actor.buffs = actor.buffs.filter(buff => buff.remaining > 0);
        }
        if (actor.hp > 0) {
          // 移动与眩晕只限制行动；经过的战斗时间仍正常抵扣主动技能冷却。
          actor.skillCooldown = Math.max(0, actor.skillCooldown - dt);
          // 修女自己写的是 2/s，比常规的 3/s 慢，军粮科技照样叠加。
          const regen = (definitions[actor.type].manaRegen ?? MANA_REGEN) + (actor.team === "ally" ? ration : 0);
          if (actor.maxMana > 0) actor.mana = Math.min(actor.maxMana, actor.mana + regen * dt);
          (actor.team === "ally" ? allies : foes).push(actor);
        }
      }
      if (!foes.length || !allies.length || state.elapsed >= 65) { settle(foes); return; }
      if (state.tech.blizzard) {
        frostTimer -= dt;
        if (frostTimer <= 0) {
          for (const target of foes) {
            hurt(target, 7 * state.tech.blizzard);
            effect("frost", {x: target.x + 0.025, y: target.y - 0.1}, target);
          }
          frostTimer += 5;
        }
      }
      for (const actor of allies) act(actor, allies, foes, dt);
      for (const actor of foes) act(actor, foes, allies, dt);
    }

    function tick(seconds) {
      if (state.phase !== "battle" || !Number.isFinite(seconds) || seconds <= 0) return;
      remainder += seconds;
      const step = 1 / 30;
      while (remainder + 1e-10 >= step && state.phase === "battle") {
        remainder -= step;
        battleStep(step);
      }
    }

    for (const [type, count] of STARTING) addUnits(type, count);
    refreshOffers();
    deploy();
    return {
      state, preview, price, buy, rerollShop, start, tick, next, statsOf, attackOf, armorOf, setFieldAspect,
      setSelection, toggleSelection, clearSelection,
      commandMove, commandAttack, commandStop, commandRetreat
    };
  }

  global.FrostGame = {
    create, units, elites, enemies, champion, definitions, talents, techs, waves, MAX_SELECTION, REROLL_COST
  };
})(typeof window === "undefined" ? globalThis : window);
