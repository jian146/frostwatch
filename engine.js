(function (global) {
  "use strict";

  // ---- 数据层 ----
  // 全部可调数值都在 game-data.js 里，本文件只负责流程与结算。
  // 浏览器优先读取后台管理系统写入 localStorage 的覆盖数据（保存后刷新页面即生效），
  // 没有覆盖时用 game-data.js；Node 直接 require 本文件时没有 localStorage，会自动加载同目录的数据文件。
  const DATA_KEY = "frostwatch:data:v1";

  function fileData() {
    if (global.FrostData) return global.FrostData;
    if (typeof require === "function") {
      require("./game-data.js");
      return globalThis.FrostData;
    }
    return null;
  }

  function loadData() {
    const base = fileData();
    let stored = null;
    try {
      const raw = global.localStorage && global.localStorage.getItem(DATA_KEY);
      stored = raw ? JSON.parse(raw) : null;
    } catch (error) {
      stored = null; // 隐私模式或禁用存储时静默退回文件数据
    }
    if (!base) throw new Error("找不到 game-data.js：请确认它先于 engine.js 加载。");
    // 覆盖数据只顶掉它自己带的字段，缺项继续用文件里的默认值，兼容旧版本后台导出。
    return stored && Array.isArray(stored.units) ? Object.assign({}, base, stored) : base;
  }

  const DATA = loadData();
  const units = DATA.units;
  const elites = DATA.elites;
  const champion = DATA.champion;
  const enemies = DATA.enemies;
  const definitions = Object.fromEntries([...units, ...elites, champion, ...enemies].map(unit => [unit.id, unit]));
  // 技能库：兵种的 skill 字段存技能 id（也兼容旧版内联对象，直接返回对象本身）。
  const skills = DATA.skills || [];
  const skillLibrary = Object.fromEntries(skills.map(skill => [skill.id, skill]));
  function skillOf(type) {
    const def = definitions[type];
    if (!def || !def.skill) return null;
    return typeof def.skill === "string" ? skillLibrary[def.skill] || null : def.skill;
  }
  const talents = DATA.talents;
  const techs = DATA.techs;
  const routeThemes = DATA.routeThemes;

  // 兜底默认值：后台漏填字段时游戏仍能跑起来，数值与 game-data.js 保持一致。
  const CONFIG = Object.assign({
    routeSteps: 15, rerollCost: 10, maxSelection: 12, manaRegen: 3,
    startGold: 60, fortHp: 100, battleLimit: 65, branchCount: 3, starting: []
  }, DATA.config);
  const SHOP = Object.assign({
    troopSlots: 3, supportSlots: 2, techPriceStep: 20, supplyCost: 32, supplyHeal: 0.35, supplyMana: 40
  }, DATA.shop);
  const ROUTE = Object.assign({
    strongholdEvery: 5, normalBase: 3, normalPerDepth: 0.55, strongholdBase: 8, strongholdPerDepth: 0.9,
    randomExtra: 3, eliteFromDepth: 3, eliteChance: 0.35, strongholdEliteShare: 0.25,
    hpPerDepth: 0.06, eliteHp: 1.65, eliteAttack: 1.2, eliteArmor: 1,
    rewardBase: 55, rewardPerDepth: 15, strongholdReward: 35
  }, DATA.route);

  const ROUTE_STEPS = CONFIG.routeSteps;
  const REROLL_COST = CONFIG.rerollCost;
  const MAX_SELECTION = CONFIG.maxSelection;
  const MANA_REGEN = CONFIG.manaRegen;
  const TALENT_COST = DATA.talentCost || {};
  const STARTING = CONFIG.starting;

  // 天赋与科技的增益也来自数据文件，查不到就退回改造前的默认值。
  function talentNumber(id, key, fallback) {
    const talent = talents.find(item => item.id === id);
    return talent && talent.effect && Number.isFinite(talent.effect[key]) ? talent.effect[key] : fallback;
  }
  function techNumber(id, key, fallback) {
    const tech = techs.find(item => item.id === id);
    return tech && tech.effect && Number.isFinite(tech.effect[key]) ? tech.effect[key] : fallback;
  }

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function create(options = {}) {
    let seed = Number.isFinite(options.seed) ? options.seed >>> 0 : Math.floor(Math.random() * 4294967296);
    let uidSeed = 0;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const state = {
      phase: "prep", wave: 1, maxWaves: ROUTE_STEPS, gold: CONFIG.startGold, fortHp: CONFIG.fortHp, maxFortHp: CONFIG.fortHp,
      talent: talents[Math.floor(random() * talents.length)],
      // roster 是常驻部队：每个单位有自己的血量和法力，打完一波不会回满，阵亡就永久移除。
      roster: [], fallen: 0, tech: Object.fromEntries(techs.map(item => [item.id, 0])),
      offers: [], shopRefreshes: 0,
      route: null, routeChoices: [], routeHistory: [],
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

    // 节点在生成时确定全部敌人和奖励，查看预告、切标签或刷新商店不会重新抽怪。
    function makeRoute(depth, theme, parentId) {
      // 关卡怪物数量与成长全部读 ROUTE：普通节点与攻坚节点各有一套基数 + 每深度增量。
      const stronghold = ROUTE.strongholdEvery > 0 && depth % ROUTE.strongholdEvery === 0;
      const total = (stronghold ? ROUTE.strongholdBase : ROUTE.normalBase) +
        Math.floor(depth * (stronghold ? ROUTE.strongholdPerDepth : ROUTE.normalPerDepth)) +
        Math.floor(random() * Math.max(1, ROUTE.randomExtra));
      const groups = new Map();
      for (let i = 0; i < total; i++) {
        const type = i < theme.types.length ? theme.types[i] : theme.types[Math.floor(random() * theme.types.length)];
        // 攻坚节点必定出现精英，普通节点从指定深度开始随机混入少量精英。
        const elite = stronghold ? i < Math.ceil(total * ROUTE.strongholdEliteShare) : depth >= ROUTE.eliteFromDepth && i === 0 && random() < ROUTE.eliteChance;
        const key = type + (elite ? "-elite" : "");
        const group = groups.get(key) || { id: type, elite, name: (elite ? "精英·" : "") + definitions[type].name, count: 0 };
        group.count++; groups.set(key, group);
      }
      return {
        id: parentId + "/" + depth + "-" + theme.id, depth, parentId, theme: theme.id,
        stronghold, name: theme.name + (stronghold ? " · 军团攻坚" : ""),
        description: theme.description + (stronghold ? " 大量敌军与精英驻守。" : ""),
        enemies: [...groups.values()], count: total,
        eliteCount: [...groups.values()].filter(group => group.elite).reduce((sum, group) => sum + group.count, 0),
        // 强度与精英倍率在生成节点时快照，战斗中改后台数据不会让同一场敌人前后不一致。
        scale: 1 + (depth - 1) * ROUTE.hpPerDepth,
        eliteScale: { hp: ROUTE.eliteHp, attack: ROUTE.eliteAttack, armor: ROUTE.eliteArmor },
        reward: ROUTE.rewardBase + depth * ROUTE.rewardPerDepth + (stronghold ? ROUTE.strongholdReward : 0)
      };
    }

    function preview() {
      return { ...state.route, reward: state.route.reward + (state.talent.id === "treasury" ? talentNumber("treasury", "gold", 12) : 0) };
    }

    function prepareBranches() {
      state.routeChoices = shuffle(routeThemes).slice(0, Math.max(1, CONFIG.branchCount))
        .map(theme => makeRoute(state.wave + 1, theme, state.route.id));
    }

    // 上限随科技/天赋浮动，当前值始终是绝对值：科技提升上限不会顺带回血。
    function statsOf(unit) {
      const def = definitions[unit.type];
      const doctrine = state.tech.doctrine || 0;
      const steel = state.tech.steel || 0;
      const vigor = state.talent.id === "vigor" ? talentNumber("vigor", "hp", 0.18) : 0;
      const fury = state.talent.id === "fury" ? talentNumber("fury", "attack", 0.12) : 0;
      return {
        maxHp: Math.round(def.hp * (1 + techNumber("doctrine", "hp", 0.2) * doctrine + vigor)),
        maxMana: def.maxMana || 0,
        armor: def.armor ?? 0,
        attack: def.attack * (1 + techNumber("doctrine", "attack", 0.05) * doctrine + techNumber("steel", "attack", 0.12) * steel + fury)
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
    // 护盾是"会消耗的 buff 数值"：多个来源按加入顺序扣，扣完的 buff 在 battleStep 里被清掉。
    function shieldOf(actor) {
      let sum = 0;
      for (const buff of actor.buffs || []) if (buff.absorb > 0) sum += buff.absorb;
      return sum;
    }
    function consumeShield(actor, damage) {
      let left = damage;
      for (const buff of actor.buffs || []) {
        if (!(buff.absorb > 0) || left <= 0) continue;
        const taken = Math.min(buff.absorb, left);
        buff.absorb -= taken;
        left -= taken;
      }
      return left;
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
      const troops = shuffle([...units, ...elites, champion]).slice(0, Math.max(1, SHOP.troopSlots))
        .map(unit => ({ kind: "troop", type: unit.id, count: 1, cost: troopCost(unit.id) }));
      const support = techs.filter(tech => (state.tech[tech.id] || 0) < tech.max)
        .map(tech => ({ kind: "tech", id: tech.id, cost: tech.cost + (state.tech[tech.id] || 0) * SHOP.techPriceStep }));
      if (state.roster.some(unit => unit.hp < statsOf(unit).maxHp || unit.mana < statsOf(unit).maxMana)) {
        support.push({ kind: "supply", cost: SHOP.supplyCost });
      }
      state.offers = [...troops, ...shuffle(support).slice(0, Math.max(0, SHOP.supportSlots))]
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

    // 开战/购买后都从这里重建战场：名册是唯一数据源，actors 只是本场的运行时副本。
    // 近战压到 0.34、远程退到 0.19，然后用手动摆位（layout）覆盖，避免玩家调好的阵型被重排冲掉。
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
          cooldown: 0.15, skillCooldown: 0, shieldTimer: 0, healTimer: 0, strikes: 0, order: null, buffs: []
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

    // 把一列单位铺成最多 5 行的小方阵：rank 决定往后退几格，slot 决定纵向站位。
    // 同排左右交错 0.014 是为了让密集阵型在斜视角下不互相遮挡。
    function column(group, homeX) {
      const rows = Math.min(5, group.length) || 1;
      group.forEach((actor, index) => {
        const rank = Math.floor(index / rows);
        const slot = index % rows;
        actor.x = homeX - rank * 0.055 + (slot % 2) * 0.014;
        actor.y = 0.45 + 0.4 * (slot + 0.5) / rows + rank * 0.02;
      });
    }

    // 敌军按"近战在前、远程在后"分成两列部署，每列最多 6 行。
    // 血量与攻击随波次线性成长（waveScale），护甲不成长，所以后期前排更依赖破甲类兵种。
    function deployEnemies() {
      const sides = [[], []];
      for (const group of preview().enemies) {
        const unit = definitions[group.id];
        for (let i = 0; i < group.count; i++) sides[unit.reach < 0.2 ? 0 : 1].push({ ...unit, encounterElite: group.elite });
      }
      const waveScale = state.route.scale;
      const eliteScale = state.route.eliteScale || { hp: ROUTE.eliteHp, attack: ROUTE.eliteAttack, armor: ROUTE.eliteArmor };
      sides.forEach((group, back) => group.forEach((unit, index) => {
        const rows = Math.min(6, group.length);
        const rank = Math.floor(index / rows);
        const homeX = 0.74 + back * 0.13 + rank * 0.052;
        const hp = Math.round(unit.hp * waveScale * (unit.encounterElite ? eliteScale.hp : 1));
        // 敌军的法力池也来自兵种数据：巫师带 blue bar，普通近战 maxMana 缺省为 0。
        const mana = unit.startMana ?? (unit.maxMana || 0);
        state.actors.push({
          id: "foe-" + back + "-" + index, team: "enemy", type: unit.id, elite: !!unit.encounterElite, name: (unit.encounterElite ? "精英·" : "") + unit.name,
          x: homeX + (index % 2) * 0.016,
          y: 0.45 + 0.4 * ((index % rows) + 0.5) / rows + rank * 0.018,
          hp, maxHp: hp, mana, maxMana: mana,
          attack: unit.attack * waveScale * (unit.encounterElite ? eliteScale.attack : 1), armor: (unit.armor ?? 0) + (unit.encounterElite ? eliteScale.armor : 0), attackFlash: 0, hitFlash: 0,
          cooldown: 0.15 + (index % 4) * 0.13, skillCooldown: 0, shieldTimer: 0, healTimer: 0, strikes: 0, order: null, buffs: []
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
          unit.hp = Math.min(stats.maxHp, unit.hp + Math.round(stats.maxHp * SHOP.supplyHeal));
          unit.mana = Math.min(stats.maxMana, unit.mana + SHOP.supplyMana);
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
      frostTimer = techNumber("blizzard", "interval", 5);
      remainder = 0;
      battleCount = preview().count;
      return true;
    }

    function next(routeId) {
      if (state.phase !== "result") return false;
      // 只接受当前节点的直接子分支，防止跳层、重复领取奖励或绕过攻坚节点。
      const chosen = state.routeChoices.find(route => route.id === routeId);
      if (!chosen) return false;
      state.route = chosen;
      state.routeHistory.push(chosen);
      state.routeChoices = [];
      state.wave = chosen.depth;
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
      // 漏敌扣血按兵种数据里的 leakDamage 结算，缺省 5 点。
      const damage = leaks.reduce((sum, unit) => {
        const def = definitions[unit.type];
        return sum + (def && Number.isFinite(def.leakDamage) ? def.leakDamage : 5);
      }, 0);
      state.fortHp = Math.max(0, state.fortHp - damage);
      const reward = state.fortHp > 0 ? preview().reward : 0;
      state.gold += reward;
      syncRoster();
      state.result = {
        wave: state.wave, victory: !leaks.length, kills, leaks: leaks.length,
        damage, reward, survivors: state.roster.length
      };
      state.phase = state.fortHp <= 0 ? "lost" : state.wave === state.maxWaves ? "won" : "result";
      if (state.phase === "result") prepareBranches();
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
      const skill = skillOf(actor.type);
      if (!skill) return;
      if (actor.skillCooldown > 0 || actor.mana < skill.cost) return;

      // 各技能等待能产生实际作用的时机。号令需要敌人近身，但光环可覆盖更远的友军。
      const inRange = ally => ally.hp > 0 && distance(actor, ally) <= skill.radius;
      const recipients = skill.selfBuff ? [actor] : allies.filter(inRange);
      if (skill.heal && !recipients.some(ally => ally.hp < ally.maxHp)) return;
      if (skill.onMeleeContact && !foes.some(foe => foe.hp > 0 && distance(actor, foe) <= unit.reach)) return;
      // 纯增益技能（嗜血术）没有治疗或伤害可以做"值不值得放"的判断，
      // 所以要等附近真的出现敌人再放，否则开场就把法力倒在空地上。
      // 判定半径比技能半径略大，让萨满在队友接敌前一步就开始加速。
      if (skill.requireCombat && !foes.some(foe => foe.hp > 0 && distance(actor, foe) <= skill.radius + 0.15)) return;
      if (!recipients.length) return;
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
      // 盾墙：兵种数据里的 block 是抵挡值，耗蓝读 talentCost。
      const block = damage > 1 && definitions[target.type].block;
      if (block && spend(target, TALENT_COST[target.type] || 0)) damage -= block;
      damage = Math.max(1, damage);
      // 霜铠先吸收，剩下的才进血量；完全吸收时血量不变，但仍算一次受击。
      if (target.buffs.length) damage = consumeShield(target, damage);
      target.hp = Math.max(0, target.hp - damage);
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
      // 霜铠：只作用于自己，和普攻/技能互不占用冷却。法力不足时每帧重试，攒够就立刻套上。
      if (unit.guardian) {
        actor.shieldTimer = Math.max(0, actor.shieldTimer - dt);
        if (actor.shieldTimer <= 0 && spend(actor, unit.guardian.cost)) {
          actor.shieldTimer = unit.guardian.cooldown;
          applyBuff(actor, {
            id: "frostarmor", name: "霜铠", icon: "shield", duration: unit.guardian.cooldown,
            absorb: unit.guardian.absorb, detail: "吸收最多 " + unit.guardian.absorb + " 点伤害"
          });
          effect("shield", actor, actor);
        }
      }

      // 移动指令期间一律不交战（war3 的"移动"就是走到点，路上不还手）。
      // 到达后转入原地待命：否则 AI 会立刻把单位拉回战线，玩家摆的阵型等于白摆。
      if (actor.order && actor.order.type === "move") {
        if (travel(actor, actor.order.x, actor.order.y, dt, unit, 0.008)) actor.order = { type: "stop" };
        return;
      }

      // 治疗型兵种（牧师）读 unit.heal：每次治疗量、间隔与施法半径都在数据文件里。
      if (unit.heal) {
        actor.healTimer -= dt;
        if (actor.healTimer <= 0) {
          const heal = unit.heal;
          const cost = TALENT_COST[actor.type] || 0;
          const injured = allies.filter(other => other.hp > 0 && other.hp < other.maxHp && distance(actor, other) <= (heal.radius || 0.42));
          injured.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
          if (injured.length && actor.mana >= cost) {
            const patient = injured[0];
            actor.mana -= cost;
            patient.hp = Math.min(patient.maxHp, patient.hp + heal.amount);
            effect("heal", actor, patient);
            actor.attackFlash = 0.2;
            actor.healTimer = heal.interval || 3;
            return;
          }
        }
      }

      // 寻敌优先级：手动集火 > 最近的敌人。集火目标死了就退回自动寻敌，不会卡住。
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
      // 攻速增益走 buff 的 haste 字段：间隔 = delay / (1 + haste)，+25% 攻速即间隔 ×0.8。
      // 用除法而不是 delay × (1 - haste)，避免 haste 接近 1 时间隔归零、每帧连打。
      actor.cooldown = unit.delay / (1 + buffValue(actor, "haste"));
      actor.attackFlash = 0.26;
      actor.strikes++;
      let amount = attackOf(actor) * (0.92 + random() * 0.16);
      // 兵种天赋的耗蓝统一取 talentCost，效果数值取兵种字段（charge / pierce）。
      const cost = TALENT_COST[actor.type] || 0;
      if (unit.charge && actor.strikes === 1 && spend(actor, cost)) amount *= unit.charge.mult;
      if (unit.pierce && Array.isArray(unit.pierce.types) && unit.pierce.types.includes(target.type) && spend(actor, cost)) amount *= unit.pierce.mult;
      effect(unit.projectile || "strike", actor, target);
      hurt(target, amount);
      // 命中才扣天赋法力；同名减速只刷新持续时间，不重复叠加。
      // slow 支持对象写法（ratio / duration / cost），旧版的纯数字写法按默认值补齐。
      const slow = typeof unit.slow === "number" ? { ratio: unit.slow, duration: 3, cost: 12 } : unit.slow;
      if (slow && target.hp > 0 && spend(actor, slow.cost || 0)) {
        applyBuff(target, { id: "slow", name: "减速术", duration: slow.duration, slow: slow.ratio, detail: "移动速度 -" + Math.round(slow.ratio * 100) + "%" });
      }
      if (unit.feedback && target.hp > 0 && target.mana > 0 && spend(actor, unit.feedback.cost || 0)) {
        const burned = Math.min(unit.feedback.drain, target.mana);
        target.mana -= burned;
        hurt(target, burned);
      }
      if (unit.splash) {
        // 溅射按目标周围半径结算；带 cost 的溅射（寒霜法师）要有命中目标才扣蓝。
        const splash = unit.splash;
        const splashCost = splash.cost ?? (TALENT_COST[actor.type] || 0);
        if (!splashCost || actor.mana >= splashCost) {
          const victims = foes.filter(other => other !== target && other.hp > 0 && distance(other, target) <= (splash.radius || 0.14));
          if (victims.length && (!splashCost || spend(actor, splashCost))) {
            for (const other of victims) hurt(other, amount * splash.ratio);
          }
        }
      }
      // 灼烧挂在目标身上，由 battleStep 用 buff 的 dot 字段逐帧结算，跳过护甲。
      if (unit.burn && target.hp > 0 && spend(actor, unit.burn.cost)) {
        applyBuff(target, {
          id: "burn", name: "灼烧", icon: "burn", duration: unit.burn.duration, dot: unit.burn.dps,
          detail: "每秒受到 " + unit.burn.dps + " 点灼烧伤害，无视护甲"
        });
      }
      // 连锁闪电：从主目标起逐跳找最近的未命中敌人，每跳伤害乘 (1 - 衰减)。
      // 附近没有第二个敌人时不扣法力，避免单点阵形下白白空放。
      if (unit.chain) {
        const chain = unit.chain;
        const hit = new Set([target]);
        const jumps = [];
        let from = target;
        for (let i = 0; i < chain.jumps; i++) {
          let next = null, best = Infinity;
          for (const other of foes) {
            if (other.hp <= 0 || hit.has(other)) continue;
            const gap = distance(from, other);
            if (gap <= chain.radius && gap < best) { best = gap; next = other; }
          }
          if (!next) break;
          hit.add(next);
          jumps.push(next);
          from = next;
        }
        if (jumps.length && spend(actor, chain.cost)) {
          let ratio = 1 - chain.decay;
          let source = target;
          for (const other of jumps) {
            effect("chain", source, other);
            hurt(other, amount * ratio);
            source = other;
            ratio *= 1 - chain.decay;
          }
        }
      }
      // 修女靠攻击攒法力：每命中一次 +5，配合自身 2/s 的回蓝才有机会在战斗中放出赐福。
      if (unit.manaGain && actor.maxMana > 0) actor.mana = Math.min(actor.maxMana, actor.mana + unit.manaGain);
      // 连珠箭：每第 N 次攻击追加一箭，间隔与比例都在数据文件里。
      if (unit.volley && actor.strikes % unit.volley.every === 0 && target.hp > 0 && spend(actor, cost)) {
        effect("arrow", {x: actor.x, y: actor.y + 0.018}, target);
        hurt(target, amount * unit.volley.ratio);
      }
    }

    function battleStep(dt) {
      state.elapsed += dt;
      for (const spark of state.effects) spark.life -= dt;
      state.effects = state.effects.filter(spark => spark.life > 0);
      // 顺序很关键：先结算持续伤害与 buff 倒计时，再按存活情况分桶，
      // 这样被灼烧烧死的单位不会进入 foes 列表，也不会再被当成目标。
      const allies = [], foes = [];
      // 军粮科技每级加的回蓝与暴风雪的伤害/间隔都来自科技数据。
      const ration = (state.tech.ration || 0) * techNumber("ration", "manaRegen", 1);
      for (const actor of state.actors) {
        actor.hitFlash = Math.max(0, actor.hitFlash - dt);
        actor.attackFlash = Math.max(0, actor.attackFlash - dt);
        if (actor.buffs.length) {
          let burn = 0;
          for (const buff of actor.buffs) {
            buff.remaining -= dt;
            if (buff.dot) burn += buff.dot;
          }
          // 灼烧是真实伤害：不经过护甲、盾墙和护盾，直接扣血。
          if (burn > 0 && actor.hp > 0) {
            actor.hp = Math.max(0, actor.hp - burn * dt);
            actor.hitFlash = Math.max(actor.hitFlash, 0.09);
          }
          // 到期的 buff 与已经被打空的护盾一起清掉，图标也随之消失。
          actor.buffs = actor.buffs.filter(buff => buff.remaining > 0 && !(buff.absorb !== undefined && buff.absorb <= 0));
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
      if (!foes.length || !allies.length || state.elapsed >= CONFIG.battleLimit) { settle(foes); return; }
      if (state.tech.blizzard) {
        frostTimer -= dt;
        if (frostTimer <= 0) {
          // 每跳伤害取科技数据里的 damage，只乘等级，不跟随单位攻击成长。
          for (const target of foes) {
            hurt(target, techNumber("blizzard", "damage", 8) * state.tech.blizzard);
            effect("frost", {x: target.x + 0.025, y: target.y - 0.1}, target);
          }
          frostTimer += techNumber("blizzard", "interval", 5);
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

    state.route = makeRoute(1, routeThemes[Math.floor(random() * routeThemes.length)], "root");
    state.routeHistory.push(state.route);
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
    create, units, elites, enemies, champion, definitions, talents, techs, skills, skillOf, ROUTE_STEPS, MAX_SELECTION, REROLL_COST
  };
})(typeof window === "undefined" ? globalThis : window);
