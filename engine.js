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
    if (!stored || !Array.isArray(stored.units)) return base;
    const merged = Object.assign({}, base, stored);
    // v1 后台覆盖缺少职业/阵营与新天赋，按 id 补齐新字段，保留用户已有数值。
    for (const key of ["units", "elites", "enemies"]) {
      merged[key] = (merged[key] || []).map(unit => Object.assign({}, base[key].find(item => item.id === unit.id), unit));
    }
    if ((stored.version || 1) < 2) {
      merged.talents = [...(stored.talents || []), ...base.talents.filter(item => !(stored.talents || []).some(old => old.id === item.id))];
      merged.champion = Object.assign({}, base.champion, stored.champion);
    }
    return merged;
  }

  const DATA = loadData();
  const units = DATA.units;
  const elites = DATA.elites;
  const champion = DATA.champion;
  const enemies = DATA.enemies;
  const definitions = Object.fromEntries([...units, ...elites, champion, ...enemies].map(unit => [unit.id, unit]));
  // 技能库：兵种的 skills 数组存技能 id，主动技与被动机制都从这里取。
  const skills = DATA.skills || [];
  const skillLibrary = Object.fromEntries(skills.map(skill => [skill.id, skill]));
  const talents = DATA.talents;
  const techs = DATA.techs;
  const routeThemes = DATA.routeThemes;

  // 兜底默认值：后台漏填字段时游戏仍能跑起来，数值与 game-data.js 保持一致。
  const equipment = DATA.equipment || [];
  const equipmentMap = Object.fromEntries(equipment.map(item => [item.id, item]));
  const equipmentQualities = DATA.equipmentQualities || [];
  const GEAR = Object.assign({slots:3,shopSlots:2,dropChance:0.65,starting:[]}, DATA.equipmentConfig);
  const BONDS = DATA.bonds || [];
  const PROGRESSION = Object.assign({}, fileData().progression, DATA.progression);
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

  // 技能按 kind 归类：兵种的 skills 数组可以挂多个技能，同一 kind 只有最后一个生效。
  // 旧版数据把机制写在兵种字段上（block / volley / ...），这里临时包装成虚拟技能，
  // 没有迁移到新结构的老存档也能照常结算。
  const TRAIT_KINDS = ["active", "block", "volley", "heal", "splash", "charge", "pierce", "sunder", "synergy", "slow", "feedback", "burn", "guardian", "chain"];
  const LEGACY_NAMES = {
    block: "盾墙", volley: "连珠箭", heal: "圣愈", splash: "溅射", charge: "冲锋", pierce: "穿甲", sunder: "破甲",
    slow: "减速术", feedback: "魔法反馈", burn: "灼烧", guardian: "霜铠", chain: "连锁闪电"
  };
  function legacyTrait(type, kind) {
    const def = definitions[type];
    const raw = def && def[kind];
    if (raw === undefined || raw === null) return null;
    let params;
    if (typeof raw === "number") params = kind === "slow" ? { ratio: raw, duration: 3 } : { reduce: raw };
    else params = Object.assign({}, raw);
    // 旧版的触发耗蓝不在机制对象里，统一从 talentCost 补；数值 0 表示免费。
    if (!Number.isFinite(params.cost)) params.cost = TALENT_COST[type] || 0;
    return { id: type + "-" + kind, name: LEGACY_NAMES[kind] || kind, kind, params };
  }
  const traitMap = {};
  for (const def of Object.values(definitions)) {
    const map = {};
    for (const item of (Array.isArray(def.skills) ? def.skills : [])) {
      const skill = typeof item === "string" ? skillLibrary[item] : item;
      if (skill) map[skill.kind || "active"] = skill;
    }
    // 旧版单技能字段 skill：字符串是技能库 id，对象是内联主动技。
    if (!map.active && def.skill) {
      const legacy = typeof def.skill === "string" ? skillLibrary[def.skill] : Object.assign({ kind: "active" }, def.skill);
      if (legacy) map.active = legacy;
    }
    for (const kind of TRAIT_KINDS) {
      if (kind === "active" || map[kind]) continue;
      const legacy = legacyTrait(def.id, kind);
      if (legacy) map[kind] = legacy;
    }
    traitMap[def.id] = map;
  }
  function traitOf(type, kind) {
    const map = traitMap[type];
    return (map && map[kind]) || null;
  }
  function skillOf(type) {
    return traitOf(type, "active");
  }
  // 技能触发耗蓝：新数据写在 params.cost 里，旧数据回退到 talentCost。
  function skillCost(type, params) {
    if (params && Number.isFinite(params.cost)) return params.cost;
    return TALENT_COST[type] || 0;
  }

  // 天赋与科技的增益也来自数据文件，查不到就退回改造前的默认值。
  function techNumber(id, key, fallback) {
    const tech = techs.find(item => item.id === id);
    return tech && tech.effect && Number.isFinite(tech.effect[key]) ? tech.effect[key] : fallback;
  }

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function create(options = {}) {
    let seed = Number.isFinite(options.seed) ? options.seed >>> 0 : Math.floor(Math.random() * 4294967296);
    let uidSeed = 0;
    let gearSeed = 0;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const state = {
      phase: "prep", wave: 1, maxWaves: ROUTE_STEPS, gold: CONFIG.startGold, fortHp: CONFIG.fortHp, maxFortHp: CONFIG.fortHp,
      talent: null, talents: [], augmentChoices: [], pendingPhase: "prep", reserves: [], eliteSelection: [], bonds: { ally: [], enemy: [] },
      // roster 是常驻部队：每个单位有自己的血量和法力，打完一波不会回满，阵亡就永久移除。
      roster: [], fallen: 0, tech: Object.fromEntries(techs.map(item => [item.id, 0])),
      offers: [], shopRefreshes: 0, inventory: [], equipmentGold: 0,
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


    // 装备以实例 uid 绑定名册，属性按需聚合，敌军和临时召唤物不会继承持有者的装备。
    function gearFor(uid) {
      return state.inventory
        .filter((item) => item.owner === uid)
        .map((item) => equipmentMap[item.type])
        .filter(Boolean);
    }
    function gearEffect(unit, key) {
      const uid = unit.uid || unit.id;
      return gearFor(uid).reduce((sum, item) => sum + (Number(item.effect?.[key]) || 0), 0);
    }
    function gearMechanic(actor, id) {
      return gearFor(actor.uid || actor.id).find((item) => item.mechanic?.id === id)?.mechanic.params || null;
    }
    function grantEquipment(type) {
      if (!equipmentMap[type]) return false;
      state.inventory.push({ uid: "gear-" + ++gearSeed, type, owner: null });
      return true;
    }
    function rollEquipment(forceQuality) {
      const available = equipmentQualities.filter((quality) => quality.minDepth <= state.wave);
      let quality = available.find((item) => item.id === forceQuality);
      if (!quality) {
        let roll = random() * available.reduce((sum, item) => sum + item.weight, 0);
        quality = available[available.length - 1];
        for (const item of available) {
          roll -= item.weight;
          if (roll < 0) {
            quality = item;
            break;
          }
        }
      }
      const pool = equipment.filter((item) => item.quality === quality?.id);
      return pool.length ? pool[Math.floor(random() * pool.length)] : null;
    }

    function equip(gearUid, ownerUid) {
      if (state.phase !== "prep") return false;
      const item = state.inventory.find((item) => item.uid === gearUid);
      const owner = state.roster.find((unit) => unit.uid === ownerUid);
      if (!item || !owner) return false;
      if (item.owner === ownerUid) return true;
      const worn = state.inventory.filter((item) => item.owner === ownerUid);
      if (worn.length >= GEAR.slots || worn.some((other) => other.type === item.type)) return false;
      item.owner = ownerUid;
      refreshGearStats();
      return true;
    }
    function unequip(gearUid) {
      if (state.phase !== "prep") return false;
      const item = state.inventory.find((item) => item.uid === gearUid);
      if (!item || !item.owner) return false;
      item.owner = null;
      refreshGearStats();
      return true;
    }
    function refreshGearStats() {
      // 换装只改变上限，避免反复拆装生命/法力装备刷恢复；死亡装备在结算后返回仓库。
      for (const unit of state.roster) {
        const stats = statsOf(unit);
        unit.hp = Math.min(unit.hp, stats.maxHp);
        unit.mana = Math.min(unit.mana, stats.maxMana);
      }
      deploy();
    }
    function addGearShield(actor, amount, cap, id, name) {
      const found = actor.buffs.find((buff) => buff.id === id);
      const absorb = Math.min(cap, (found?.absorb || 0) + Math.max(0, amount));
      if (found) {
        found.absorb = absorb;
        found.remaining = 999;
      } else if (absorb > 0)
        applyBuff(actor, { id, name, icon: "shield", duration: 999, absorb, detail: "装备护盾" });
    }
    function healFromGear(actor, amount, overflowCap = 0) {
      if (actor.hp <= 0) return;
      const missing = actor.maxHp - actor.hp;
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.max(0, amount));
      if (overflowCap && amount > missing)
        addGearShield(actor, amount - missing, actor.maxHp * overflowCap, "blood-shield", "血契护盾");
    }
    function preventGearDeath(actor) {
      const phoenix = gearMechanic(actor, "phoenix");
      if (actor.hp <= 0 && phoenix && !actor.gearState?.phoenixUsed) {
        actor.gearState ||= {};
        actor.gearState.phoenixUsed = true;
        actor.hp = Math.max(1, Math.round(actor.maxHp * phoenix.heal));
        effect("heal", actor, actor);
      }
    }
    function loneBonus(actor, key) {
      const params = gearMechanic(actor, "lonewolf");
      if (
        !params ||
        state.actors.some(
          (other) =>
            other !== actor &&
            other.team === actor.team &&
            other.hp > 0 &&
            distance(other, actor) <= params.radius,
        )
      )
        return 0;
      return params[key] || 0;
    }
    function onGearSpend(actor, amount) {
      const params = gearMechanic(actor, "manashield");
      if (params && amount > 0)
        addGearShield(actor, amount * params.ratio, actor.maxHp * params.cap, "mana-shield", "法力洪流");
    }
    function onGearCast(actor, skill) {
      const params = gearMechanic(actor, "hourglass");
      if (!params) return;
      actor.gearState ||= {};
      actor.gearState.casts = (actor.gearState.casts || 0) + 1;
      if (actor.gearState.casts % Math.max(1, Math.floor(params.every)) === 0) {
        actor.mana = Math.min(actor.maxMana, actor.mana + skill.cost * params.refund);
        actor.skillCooldown *= 1 - clamp(params.reduction, 0, 1);
        effect("heal", actor, actor);
      }
    }
    function initializeEquipment() {
      for (const actor of [...state.actors]) {
        actor.gearState = {
          phoenixUsed: false,
          casts: 0,
          bastionStacks: 0,
          bastionReady: 0,
          reaperReady: 0,
          reaperKills: 0,
        };
        const shield = gearEffect(actor, "shield");
        if (shield > 0) addGearShield(actor, shield, shield, "gear-opening", "装备护盾");
        const summon = gearMechanic(actor, "summon");
        if (summon)
          for (let i = 0; i < Math.max(0, Math.floor(summon.count)); i++)
            summonUnit(actor, { type: summon.type, temporary: true });
      }
    }
    // 普攻词条只在主攻击结算后触发一次，额外伤害不递归派生，避免溅射和反伤形成循环。
    function afterGearAttack(actor, target, amount, healthDamage, foes, wasAlive) {
      if (actor.hp <= 0) return;
      const blood = gearMechanic(actor, "blood");
      const leech = clamp(gearEffect(actor, "lifesteal") + (blood?.lifesteal || 0), 0, 0.75);
      healFromGear(actor, healthDamage * leech, blood?.shieldCap || 0);
      actor.mana = Math.min(actor.maxMana, actor.mana + gearEffect(actor, "manaOnHit"));
      const splash = gearEffect(actor, "splash");
      if (splash > 0)
        for (const other of foes)
          if (other !== target && other.hp > 0 && distance(other, target) <= 0.12) hurt(other, amount * splash);
      const slow = gearEffect(actor, "slow");
      if (slow > 0 && target.hp > 0)
        applyBuff(target, {
          id: "gear-slow",
          name: "装备寒霜",
          icon: "slow",
          duration: 2,
          slow: clamp(slow, 0, 0.6),
          detail: "移动减速",
        });
      const thunder = gearMechanic(actor, "thunder");
      if (thunder && actor.strikes % Math.max(1, Math.floor(thunder.every)) === 0) {
        const victims = foes
          .filter((other) => other !== target && other.hp > 0 && distance(other, target) <= thunder.radius)
          .sort((a, b) => distance(a, target) - distance(b, target))
          .slice(0, thunder.targets);
        for (const victim of victims) {
          hurt(victim, attackOf(actor) * thunder.ratio);
          effect("chain", actor, victim);
        }
      }
      const reaper = gearMechanic(actor, "reaper");
      if (
        reaper &&
        target.hp > 0 &&
        target.hp <= target.maxHp * reaper.threshold &&
        state.elapsed >= actor.gearState.reaperReady
      ) {
        actor.gearState.reaperReady = state.elapsed + reaper.cooldown;
        hurt(target, attackOf(actor) * reaper.mult);
        effect("strike", actor, target);
      }
      // 仅主目标从生到死的一次变化算击杀，溅射、雷击与反伤不递归触发装备普攻效果。
      if (wasAlive && target.hp <= 0) {
        healFromGear(actor, actor.maxHp * gearEffect(actor, "killHeal"));
        if (reaper && actor.gearState.reaperKills < reaper.maxKills) {
          actor.gearState.reaperKills++;
          state.gold += reaper.gold;
          state.equipmentGold += reaper.gold;
        }
      }
    }

    function talentBonus(key) {
      return state.talents.reduce((sum, talent) => sum + (Number(talent.effect?.[key]) || 0), 0);
    }

    function activeRoster() {
      const cap = talentBonus("eliteCap");
      return state.roster.filter(
        (unit) =>
          !definitions[unit.type].elite ||
          (cap ? state.eliteSelection.includes(unit.uid) : !state.reserves.includes(unit.uid)),
      );
    }

    function toggleReserve(uid) {
      if (state.phase !== "prep") return false;
      const unit = state.roster.find((item) => item.uid === uid);
      if (!unit || !definitions[unit.type].elite) return false;
      const cap = talentBonus("eliteCap");
      if (cap) {
        // 显式名单避免撤下一名精英后自动补位，玩家可以先撤下再换入。
        if (state.eliteSelection.includes(uid)) {
          state.eliteSelection = state.eliteSelection.filter((id) => id !== uid);
        } else {
          const living = new Set(state.roster.map((item) => item.uid));
          state.eliteSelection = state.eliteSelection.filter((id) => living.has(id));
          if (state.eliteSelection.length >= cap) return false;
          state.eliteSelection.push(uid);
        }
      } else if (state.reserves.includes(uid)) {
        state.reserves = state.reserves.filter((id) => id !== uid);
      } else {
        state.reserves.push(uid);
      }
      deploy();
      return true;
    }

    // 羁绊按不同兵种而非单位个数计数，召唤物不提供计数，避免免费召唤滚出高阶羁绊。
    // 仅取最高已达档位，双方独立计算，并在布阵时快照，战中阵亡不会反复改变最大生命。
    function calculateBonds(types) {
      const unique = [...new Set(types)]
        .map((type) => definitions[type])
        .filter((unit) => unit && !unit.summonOnly);
      return BONDS.map((bond) => {
        const count = unique.filter((unit) => unit.profession === bond.id || unit.faction === bond.id).length;
        const tier = [...bond.tiers]
          .sort((a, b) => a.count - b.count)
          .filter((item) => item.count <= count)
          .pop();
        return { ...bond, count, active: !!tier, effect: tier?.effect || {}, threshold: tier?.count || 0 };
      }).filter((bond) => bond.count > 0);
    }

    function bondBonus(type, team, key) {
      const unit = definitions[type];
      return (state.bonds[team] || [])
        .filter((bond) => bond.id === unit.profession || bond.id === unit.faction)
        .reduce((sum, bond) => sum + (Number(bond.effect[key]) || 0), 0);
    }

    function unitBonus(type, key) {
      const def = definitions[type],
        melee = def.reach < 0.2;
      let value = talentBonus(key);
      if (key === "hp" && melee) value += talentBonus("meleeHp");
      if (key === "armor" && melee) value += talentBonus("meleeArmor");
      if (key === "speed") value += talentBonus(melee ? "meleeSpeed" : "rangedSpeed");
      if (def.summonOnly && key === "hp") value += talentBonus("summonHp");
      if (def.summonOnly && key === "attack") value += talentBonus("summonAttack");
      return value;
    }

    function draftAugments(returnPhase) {
      state.augmentChoices = shuffle(
        talents.filter((talent) => !state.talents.some((chosen) => chosen.id === talent.id)),
      ).slice(0, Math.max(1, Math.floor(PROGRESSION.augmentChoices)));
      if (!state.augmentChoices.length) return;
      state.pendingPhase = returnPhase;
      state.phase = "augment";
    }

    function chooseAugment(id) {
      if (state.phase !== "augment") return false;
      const chosen = state.augmentChoices.find((talent) => talent.id === id);
      if (!chosen) return false;
      state.talents.push(chosen);
      if (chosen.effect.eliteCap)
        state.eliteSelection = state.roster
          .filter((unit) => definitions[unit.type].elite)
          .slice(0, chosen.effect.eliteCap)
          .map((unit) => unit.uid);
      state.talent = chosen;
      state.augmentChoices = [];
      state.phase = state.pendingPhase;
      // 初始商店已经生成，选择折扣天赋后重算未购兵种价格，不重抽库存。
      for (const offer of state.offers) {
        if (offer.kind === "troop" && !offer.sold) offer.cost = troopCostAt(offer.type, state.wave);
      }
      if (state.phase === "prep") {
        deploy();
        if (state.wave === 1 && state.talents.length === 1) {
          for (const unit of state.roster) {
            const stats = statsOf(unit);
            unit.hp = stats.maxHp;
            unit.mana = Math.min(
              stats.maxMana,
              (definitions[unit.type].startMana ?? stats.maxMana) +
                (stats.maxMana ? talentBonus("startMana") : 0),
            );
          }
          deploy();
        }
      }
      return true;
    }

    // 节点在生成时确定全部敌人和奖励，查看预告、切标签或刷新商店不会重新抽怪。
    function makeRoute(depth, theme, parentId, kind = "battle") {
      // 关卡怪物数量与成长全部读 ROUTE：普通节点与攻坚节点各有一套基数 + 每深度增量。
      const stronghold = ROUTE.strongholdEvery > 0 && depth % ROUTE.strongholdEvery === 0;
      if (stronghold) kind = "battle";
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
      const node = {
        id: parentId + "/" + depth + "-" + theme.id, depth, parentId, theme: theme.id,
        kind, stronghold, name: theme.name + (stronghold ? " · 军团攻坚" : ""),
        description: theme.description + (stronghold ? " 大量敌军与精英驻守。" : ""),
        enemies: [...groups.values()], count: total,
        eliteCount: [...groups.values()].filter(group => group.elite).reduce((sum, group) => sum + group.count, 0),
        // 强度与精英倍率在生成节点时快照，战斗中改后台数据不会让同一场敌人前后不一致。
        scale: 1 + (depth - 1) * ROUTE.hpPerDepth,
        eliteScale: { hp: ROUTE.eliteHp, attack: ROUTE.eliteAttack, armor: ROUTE.eliteArmor },
        reward: ROUTE.rewardBase + depth * ROUTE.rewardPerDepth + (stronghold ? ROUTE.strongholdReward : 0)
      };
      if (kind === "danger") {
        node.name = "危险战斗 · " + theme.name;
        node.description += " 敌军更强，金币奖励提高。";
        node.scale *= PROGRESSION.dangerScale;
        node.reward = Math.round(node.reward * PROGRESSION.dangerReward);
      }
      if (["camp","barracks","event"].includes(kind)) {
        node.name = {camp:"雪原营地",barracks:"盟军军营",event:"边境交易"}[kind];
        node.description = {camp:"恢复生命、恢复法力或修复要塞，任选一项。",barracks:"按职业定向招募，享受军营折扣。",event:"付出耐久或金币换取资源，也可以安全离开。"}[kind];
        node.enemies=[]; node.count=0; node.eliteCount=0; node.reward=0;
        node.options = nodeOptions(kind);
      }
      return node;
    }

    function preview() {
      return { ...state.route, reward: state.route.count ? state.route.reward + talentBonus("gold") : 0 };
    }

    function prepareBranches() {
      state.routeChoices = shuffle(routeThemes).slice(0, Math.max(1, CONFIG.branchCount))
        .map((theme,index) => {
          // 保留一条常规战斗路线，其余位置按权重抽取节点类型，攻坚层由 makeRoute 强制改为战斗。
          const weights = Object.entries(PROGRESSION.nodeWeights);
          let roll = random() * weights.reduce((sum,entry) => sum+entry[1],0);
          let kind = "battle";
          for (const [key,weight] of weights) { roll-=weight; if (roll<0) { kind=key; break; } }
          return makeRoute(state.wave + 1, theme, state.route.id, index === 0 ? "battle" : kind);
        });
    }

    // 计算属性只返回上限，升级与新羁绊不会凭空治疗，实际生命在 deploy 时向上限夹取。
    function statsOf(unit) {
      const def = definitions[unit.type],
        doctrine = state.tech.doctrine || 0,
        steel = state.tech.steel || 0;
      return {
        maxHp: Math.max(
          1,
          Math.round(
            (def.hp + gearEffect(unit,"hp")) *
              (1 + gearEffect(unit,"hpRatio") +
                techNumber("doctrine", "hp", 0.2) * doctrine +
                unitBonus(unit.type, "hp") +
                bondBonus(unit.type, "ally", "hp")),
          ),
        ),
        maxMana: Math.max(0,(def.maxMana||0) + (def.maxMana ? talentBonus("mana"):0) + gearEffect(unit,"mana")),
        armor: Math.max(
          0,
          (def.armor || 0) + gearEffect(unit,"armor") + unitBonus(unit.type, "armor") + bondBonus(unit.type, "ally", "armor"),
        ),
        attack: Math.max(
          1,
          (def.attack + gearEffect(unit,"attack")) *
            (1 + gearEffect(unit,"attackRatio") +
              techNumber("doctrine", "attack", 0.05) * doctrine +
              techNumber("steel", "attack", 0.12) * steel +
              unitBonus(unit.type, "attack") +
              bondBonus(unit.type, "ally", "attack")),
        ),
      };
    }

    function troopCostAt(type, depth) {
      return Math.max(
        1,
        Math.round(
          definitions[type].cost * (1 + (depth - 1) * 0.1) * (1 - Math.min(0.5, talentBonus("discount"))),
        ),
      );
    }

    function nodeOptions(kind) {
      if (kind === "camp")
        return [
          {
            id: "heal",
            label: "休养部队",
            description: "全军回复 " + Math.round(PROGRESSION.campHeal * 100) + "% 最大生命。",
          },
          {
            id: "mana",
            label: "冥想恢复",
            description: "全军回复 " + Math.round(PROGRESSION.campMana * 100) + "% 最大法力。",
          },
          { id: "repair", label: "修复要塞", description: "要塞耐久 +" + PROGRESSION.campRepair + "。" },
        ];
      const pool = [...units, ...elites, champion].filter((unit) => !unit.summonOnly);
      if (kind === "barracks") {
        const groups = [
          ["warrior", "战士", ["guardian", "warrior", "cavalry"]],
          ["ranger", "射手", ["ranger", "artillery"]],
          ["mage", "法师", ["mage", "support"]],
        ];
        return [
          ...groups.flatMap(([id, name, jobs]) =>
            shuffle(pool.filter((unit) => jobs.includes(unit.profession)))
              .slice(0, 2)
              .map((unit) => ({
                id: id + "-" + unit.id,
                type: unit.id,
                category: name,
                label: name + " · " + unit.name,
                price: Math.max(
                  1,
                  Math.round(troopCostAt(unit.id, state.wave + 1) * PROGRESSION.barracksDiscount),
                ),
                description:
                  "定向招募 1 名，军营价为当前招募价的 " + Math.round(PROGRESSION.barracksDiscount * 100) + "%。",
              })),
          ),
          { id: "leave", label: "离开军营", description: "保留金币，继续远征。" },
        ];
      }
      const elite = shuffle(pool.filter((unit) => unit.elite))[0];
      return [
        {
          id: "tribute",
          type: elite.id,
          label: "血誓契约 · " + elite.name,
          fortCost: PROGRESSION.eventFortCost,
          description: "失去 " + PROGRESSION.eventFortCost + " 要塞耐久，获得 1 名精英。",
        },
        {
          id: "bargain",
          label: "购买战地补给",
          price: PROGRESSION.eventGoldCost,
          description:
            "全军回复 " + Math.round(SHOP.supplyHeal * 100) + "% 最大生命与 " + SHOP.supplyMana + " 法力。",
        },
        { id: "leave", label: "谨慎离开", description: "安全离开，不支付代价。" },
      ];
    }

    function canResolveNode(id) {
      const option = state.route.options?.find((item) => item.id === id);
      return (
        state.phase === "node" &&
        !!option &&
        state.gold >= (option.price || 0) &&
        state.fortHp > (option.fortCost || 0)
      );
    }

    function resolveNode(id) {
      if (!canResolveNode(id)) return false;
      const option = state.route.options.find((item) => item.id === id);
      state.gold -= option.price || 0;
      state.fortHp -= option.fortCost || 0;
      if (option.type) addUnits(option.type, 1);
      if (id === "repair") state.fortHp = Math.min(state.maxFortHp, state.fortHp + PROGRESSION.campRepair);
      for (const unit of state.roster) {
        const stats = statsOf(unit);
        if (id === "heal" || id === "bargain")
          unit.hp = Math.min(
            stats.maxHp,
            unit.hp + Math.round(stats.maxHp * (id === "heal" ? PROGRESSION.campHeal : SHOP.supplyHeal)),
          );
        if (id === "mana" || id === "bargain")
          unit.mana = Math.min(
            stats.maxMana,
            unit.mana + (id === "mana" ? Math.round(stats.maxMana * PROGRESSION.campMana) : SHOP.supplyMana),
          );
      }
      state.result = {
        wave: state.wave,
        victory: true,
        kills: 0,
        leaks: 0,
        damage: 0,
        reward: 0,
        survivors: state.roster.length,
        node: true,
        message: option.label,
      };
      state.phase = "result";
      prepareBranches();
      deploy();
      return true;
    }

    // buff 只是一串数字增益 + 一段倒计时，所以攻击/防御直接从这里求和，不额外维护状态。
    function buffValue(actor, key) {
      let sum = 0;
      for (const buff of actor.buffs || []) sum += buff[key] || 0;
      return sum;
    }
    function attackOf(actor) {
      const synergy = traitOf(actor.type, "synergy");
      let bonus = 0;
      if (synergy) {
        // 协战按"场上还活着、同阵营、同兵种"的数量给固定攻击加成，包含自己。
        // 用固定数值而不是属性引用，否则 attack 会被自身反复引用而递归。
        const params = synergy.params || {};
        const per = Number(params.attack) || 0;
        if (params.type && per) {
          for (const item of state.actors) {
            if (item.hp > 0 && item.team === actor.team && item.type === params.type) bonus += per;
          }
        }
      }
      return actor.attack * (1 + buffValue(actor, "attack") + loneBonus(actor,"attack")) + bonus;
    }
    function armorOf(actor) {
      return actor.armor + buffValue(actor, "armor") + loneBonus(actor,"armor");
    }
    // 技能参数支持引用单位实时属性：{ stat: "armor" } 直接取当前护甲，
    // 还可以乘倍率再加常数，例如 { stat: "maxHp", mult: 0.3, add: 5 }。
    // 读取的是含临时 buff 的值，所以护甲被增益后，盾墙的抵挡值会同步变高。
    function statValue(actor, unit, stat) {
      switch (stat) {
        case "armor": return armorOf(actor);
        case "attack": return attackOf(actor);
        case "hp": return actor.hp;
        case "maxHp": return actor.maxHp;
        case "mana": return actor.mana;
        case "maxMana": return actor.maxMana;
        case "delay": return unit.delay;
        case "reach": return unit.reach;
        case "speed": return unit.speed;
        case "cost": return unit.cost || 0;
        default: return 0;
      }
    }
    function resolveValue(value, actor, unit) {
      if (value && typeof value === "object") {
        return statValue(actor, unit, value.stat) * (value.mult ?? 1) + (value.add ?? 0);
      }
      return Number(value) || 0;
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
        state.roster.push({ uid: "u" + (++uidSeed), type, hp: stats.maxHp, mana: Math.min(stats.maxMana,(def.startMana ?? stats.maxMana)+(stats.maxMana?talentBonus("startMana"):0)) });
        const cap = talentBonus("eliteCap");
        if (def.elite && cap) {
          const living = new Set(state.roster.map(unit => unit.uid));
          state.eliteSelection = state.eliteSelection.filter(id => living.has(id));
          if (state.eliteSelection.length < cap) state.eliteSelection.push(state.roster[state.roster.length-1].uid);
        }
      }
    }

    function troopCost(type) {
      return troopCostAt(type,state.wave);
    }

    // 固定保留三个随机兵种货位，再提供两个科技/补给货位。
    // 每轮对完整兵种池洗牌，同一批不重复，下一次刷新仍可招募同种精英。
    function refreshOffers() {
      // summonOnly 是召唤物专属兵种（民兵），不进随机招募池，只能由技能生成。
      const pool = [...units, ...elites, champion].filter(unit => !unit.summonOnly);
      const troops = shuffle(pool).slice(0, Math.max(1, SHOP.troopSlots))
        .map(unit => ({ kind: "troop", type: unit.id, count: 1, cost: troopCost(unit.id) }));
      const support = techs.filter(tech => (state.tech[tech.id] || 0) < tech.max)
        .map(tech => ({ kind: "tech", id: tech.id, cost: tech.cost + (state.tech[tech.id] || 0) * SHOP.techPriceStep }));
      if (state.roster.some(unit => unit.hp < statsOf(unit).maxHp || unit.mana < statsOf(unit).maxMana)) {
        support.push({ kind: "supply", cost: SHOP.supplyCost });
      }
      state.offers = [...troops, ...shuffle(support).slice(0, Math.max(0, SHOP.supportSlots))]
        .map((offer, index) => ({ ...offer, index, sold: false }));
      for(let i=0;i<GEAR.shopSlots;i++) {
        const item=rollEquipment();
        if(item) state.offers.push({kind:"equipment",type:item.id,index:state.offers.length,cost:item.cost,sold:false});
      }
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
      state.bonds.ally=calculateBonds(activeRoster().map(unit=>unit.type));
      state.bonds.enemy=calculateBonds(state.route.enemies.map(group=>group.id));
      const allies = activeRoster().map(unit => {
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
      if (["battle","danger"].includes(state.route.kind)) deployEnemies();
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
        const hp = Math.round(unit.hp * waveScale * (unit.encounterElite ? eliteScale.hp : 1)*(1+bondBonus(unit.id,"enemy","hp")));
        // 敌军的法力池也来自兵种数据：巫师带 blue bar，普通近战 maxMana 缺省为 0。
        const mana = unit.startMana ?? (unit.maxMana || 0);
        state.actors.push({
          id: "foe-" + back + "-" + index, team: "enemy", type: unit.id, elite: !!unit.encounterElite, name: (unit.encounterElite ? "精英·" : "") + unit.name,
          // sprite 让敌军复用现有图集/模型里的某套造型；没写就按 type 自己找。
          sprite: unit.sprite || null,
          x: homeX + (index % 2) * 0.016,
          y: 0.45 + 0.4 * ((index % rows) + 0.5) / rows + rank * 0.018,
          hp, maxHp: hp, mana, maxMana: mana,
          attack: unit.attack * waveScale * (unit.encounterElite ? eliteScale.attack : 1)*(1+bondBonus(unit.id,"enemy","attack")), armor: (unit.armor ?? 0) + (unit.encounterElite ? eliteScale.armor : 0)+bondBonus(unit.id,"enemy","armor"), attackFlash: 0, hitFlash: 0,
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
      const living=new Set(state.roster.map(unit=>unit.uid));
      for(const item of state.inventory) if(item.owner && !living.has(item.owner)) item.owner=null;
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
      if (offer.kind === "equipment") grantEquipment(offer.type);
      else if (offer.kind === "troop") addUnits(offer.type, offer.count);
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
      if (state.phase !== "prep" || !activeRoster().length || !["battle","danger"].includes(state.route.kind)) return false;
      deploy();
      state.effects = [];
      state.phase = "battle";
      state.elapsed = 0;
      state.result = null;
      frostTimer = techNumber("blizzard", "interval", 5);
      remainder = 0;
      battleCount = preview().count;
      state.equipmentGold=0;
      initializeEquipment();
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
      state.phase = ["battle","danger"].includes(chosen.kind) ? "prep" : "node";
      state.elapsed = 0;
      state.result = null;
      state.effects = [];
      if(state.phase === "prep") refreshOffers();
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
      state.actors=state.actors.filter(actor=>!actor.temporary);
      // 战后恢复只作用于存活名册，效果按当前上限计算，预备队也保留自己的真实生命。
      for(const unit of state.roster) {
        const stats=statsOf(unit);
        unit.hp=Math.min(stats.maxHp,unit.hp+Math.round(stats.maxHp*talentBonus("postHeal")));
        unit.mana=Math.min(stats.maxMana,unit.mana+talentBonus("postMana"));
      }
      const loot=[];
      if(state.fortHp>0 && (state.route.stronghold || state.route.kind==="danger" || random()<GEAR.dropChance)) {
        const item=rollEquipment(state.route.stronghold && state.wave>=10 ? "red" : null);
        if(item) {grantEquipment(item.id);loot.push(item.id);}
      }
      state.result = {
        loot, equipmentGold:state.equipmentGold,
        wave: state.wave, victory: !leaks.length, kills, leaks: leaks.length,
        damage, reward, survivors: state.roster.length
      };
      state.phase = state.fortHp <= 0 ? "lost" : state.wave === state.maxWaves ? "won" : "result";
      if (state.phase === "result") {
        prepareBranches();
        if(PROGRESSION.augmentDepths.includes(state.wave)) draftAugments("result");
      }
      state.actors.forEach(actor => { actor.order = null; actor.buffs = []; });
    }

    function effect(type, source, target) {
      const life = type === "frost" ? 0.65 : 0.3;
      state.effects.push({ type, x: source.x, y: source.y, tx: target.x, ty: target.y, life, maxLife: life });
    }

    function spend(actor, amount) {
      if (actor.mana < amount) return false;
      actor.mana -= amount;
      onGearSpend(actor,amount);
      return true;
    }

    function applyBuff(actor, template) {
      const found = actor.buffs.find(buff => buff.id === template.id);
      if (found) found.remaining = template.duration;
      else actor.buffs.push({ ...template, remaining: template.duration });
    }

    // 永久召唤：名册是跨波唯一数据源，所以召唤物同时写进 roster 和 actors。
    // 存活时 syncRoster 保留它，下一波 deploy 自动带出；阵亡后随名册一起被移除。
    function summonUnit(owner, config) {
      const type = config && config.type;
      const def = definitions[type];
      if (!def) return null;
      const uid = "u" + (++uidSeed);
      const stats = owner.team === "ally" ? statsOf({ type }) : { maxHp:def.hp, maxMana:def.maxMana||0, attack:def.attack, armor:def.armor||0 };
      if(owner.team === "ally" && !config.temporary) state.roster.push({ uid, type, hp: stats.maxHp, mana: stats.maxMana });
      // 召唤物落在召唤者身后半格，按场上同类数量错开纵向站位，避免全部叠在一个点上。
      const same = state.actors.filter(actor => actor.type === type && actor.team === owner.team).length;
      const slot = (same % 5) - 2;
      const actor = {
        id: uid, team: owner.team, type, name: def.name, temporary: !!config.temporary,
        x: clamp(owner.x - 0.05, 0.03, 0.97), y: clamp(owner.y + slot * 0.06, 0.1, 0.9),
        hp: stats.maxHp, maxHp: stats.maxHp, mana: stats.maxMana, maxMana: stats.maxMana,
        attack: stats.attack, armor: stats.armor, attackFlash: 0, hitFlash: 0,
        cooldown: 0.15, skillCooldown: 0, shieldTimer: 0, healTimer: 0, strikes: 0, order: null, buffs: []
      };
      state.actors.push(actor);
      state.effects.push({ type: "bless", x: actor.x, y: actor.y, tx: actor.x, ty: actor.y, radius: 0.12, life: 0.7, maxLife: 0.7 });
      return actor;
    }

    function tryCastSkill(actor, allies, foes, unit, skill) {
      if (!skill) return;
      if (actor.skillCooldown > 0 || actor.mana < skill.cost) return;

      // 各技能等待能产生实际作用的时机。号令需要敌人近身，但光环可覆盖更远的友军。
      const inRange = ally => ally.hp > 0 && distance(actor, ally) <= skill.radius;
      // 召唤类技能没有可作用的目标，直接把自己当作唯一受益者，避免因附近没友军而放不出来。
      const recipients = skill.selfBuff || skill.summon ? [actor] : allies.filter(inRange);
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
      spend(actor,skill.cost);
      actor.skillCooldown = skill.cooldown;
      onGearCast(actor,skill);
      actor.attackFlash = 0.26;
      state.effects.push({ type: "bless", x: actor.x, y: actor.y, tx: actor.x, ty: actor.y, radius: skill.radius, life: 0.9, maxLife: 0.9 });
      for (const ally of recipients) {
        if (skill.heal && ally.hp < ally.maxHp) {
          ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * skill.heal*(1+bondBonus(actor.type,actor.team,"healing")+(actor.team==="ally"?talentBonus("healing"):0)+gearEffect(actor,"healing"))));
          effect("heal", ally, ally);
        }
        // 只有带 buff 模板的技能才走增益；召唤类主动技没有 buff，不能无条件调用。
        if (skill.buff) applyBuff(ally, skill.buff);
      }
      // 召唤写在扣蓝之后：法力不足时上面的守卫会提前返回，不会出现白嫖单位。
      if (skill.summon) summonUnit(actor, skill.summon);
    }

    // ignore 是本段伤害无视的护甲值（破甲射击用），默认 0 表示完整扣甲。
    function hurt(target, amount, ignore = 0, source = null, redirected = false) {
      if(target.hp<=0) return 0;
      const beforeHp=target.hp;
      // 每段伤害先取整，再扣基础护甲与临时护甲，最后至少造成 1 点。
      // 若已达到最低伤害，盾墙无需再消耗法力。
      let damage = Math.round(amount) - Math.max(0, armorOf(target) - ignore);
      // 盾墙是被动技能：抵挡值可以引用属性（默认取护甲），耗蓝写在技能 params.cost。
      const blockSkill = traitOf(target.type, "block");
      if (blockSkill && damage > 1) {
        const reduce = Math.round(resolveValue(blockSkill.params.reduce, target, definitions[target.type]));
        if (reduce > 0 && spend(target, skillCost(target.type, blockSkill.params))) damage -= reduce;
      }
      damage = Math.max(1, damage);
      // 霜铠先吸收，剩下的才进血量；完全吸收时血量不变，但仍算一次受击。
      if (target.buffs.length) damage = consumeShield(target, damage);
      // 誓约分担在护甲与护盾之后进行，递归标志确保同一段伤害最多转移一次。
      if (!redirected && damage>0) {
        const guardian=state.actors.find(other=>{
          const params=gearMechanic(other,"oath");
          return other!==target && other.team===target.team && other.hp>0 && params && distance(other,target)<=params.radius;
        });
        if(guardian) {
          const share=Math.min(damage,Math.round(damage*clamp(gearMechanic(guardian,"oath").ratio,0,0.8)));
          damage-=share;
          if(share>0) hurt(guardian,share,armorOf(guardian),null,true);
        }
      }
      target.hp = Math.max(0, target.hp - damage);
      const dealt=Math.min(beforeHp,damage);
      preventGearDeath(target);
      if(source && source.hp>0) {
        const bastion=gearMechanic(target,"bastion");
        if(bastion && target.hp>0 && state.elapsed>=(target.gearState?.bastionReady||0)) {
          target.gearState ||= {};
          target.gearState.bastionStacks=Math.min(bastion.stacks,(target.gearState.bastionStacks||0)+1);
          target.gearState.bastionReady=state.elapsed+bastion.cooldown;
          const old=target.buffs.find(buff=>buff.id==="bastion");
          if(old) old.armor=target.gearState.bastionStacks*bastion.armor;
          else applyBuff(target,{id:"bastion",name:"铁血堡垒",icon:"shield",duration:999,armor:target.gearState.bastionStacks*bastion.armor,detail:"受击叠甲"});
        }
        const reflect=gearEffect(target,"thorns");
        if(reflect>0) hurt(source,reflect);
      }
      target.hitFlash = 0.18;
      return dealt;
    }

    function distance(a, b) {
      return Math.hypot(a.x - b.x, (a.y - b.y) * fieldAspect);
    }

    function speedOf(actor) {
      const unit = definitions[actor.type];
      const bonus = (actor.team === "ally" ? unitBonus(actor.type, "speed") : 0) +
        bondBonus(actor.type, actor.team, "speed");
      return Math.max(0, unit.speed) * Math.max(0.1, 1 + bonus + gearEffect(actor,"speed")) * (1 - buffValue(actor, "slow"));
    }

    function attackInterval(actor) {
      const haste = gearEffect(actor,"haste") + buffValue(actor, "haste") + bondBonus(actor.type, actor.team, "haste") +
        (actor.team === "ally" ? talentBonus("haste") : 0);
      return definitions[actor.type].delay / Math.max(0.2, 1 + haste);
    }

    // 所有移动都走这里：恒定速度 = speed / 1000，
    // 也就是面板上写 270，就真的是每秒走 0.27 个战场宽度。
    function travel(actor, tx, ty, dt, unit, keep) {
      const dx = tx - actor.x;
      const dy = (ty - actor.y) * fieldAspect;
      const length = Math.hypot(dx, dy);
      if (length <= keep) return true;
      const step = Math.min(length - keep, speedOf(actor) / 1000 * dt);
      if(actor.team==="ally" && unit.reach>=0.2 && talentBonus("skirmish")) actor.moved=(actor.moved||0)+step;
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

      // 机制型技能按 kind 归类后一次取出，下面的分支只读各自 params，不再看兵种字段。
      const active = traitOf(actor.type, "active");
      const guardian = traitOf(actor.type, "guardian");
      const healSkill = traitOf(actor.type, "heal");
      const charge = traitOf(actor.type, "charge");
      const pierce = traitOf(actor.type, "pierce");
      const sunder = traitOf(actor.type, "sunder");
      const slowSkill = traitOf(actor.type, "slow");
      const feedback = traitOf(actor.type, "feedback");
      const splashSkill = traitOf(actor.type, "splash");
      const burn = traitOf(actor.type, "burn");
      const chainSkill = traitOf(actor.type, "chain");
      const volley = traitOf(actor.type, "volley");

      // 普攻和主动技各有独立冷却；主动技可以在移动中触发。
      if (active) tryCastSkill(actor, allies, foes, unit, active);
      // 周期冲锋按真实时间计时，必须每帧扣减；放到攻击分支里会变成按攻击次数计时。
      if (charge) actor.chargeTimer = Math.max(0, (actor.chargeTimer || 0) - dt);
      // 霜铠：只作用于自己，和普攻/技能互不占用冷却。法力不足时每帧重试，攒够就立刻套上。
      if (guardian) {
        const params = guardian.params;
        actor.shieldTimer = Math.max(0, actor.shieldTimer - dt);
        if (actor.shieldTimer <= 0 && spend(actor, skillCost(actor.type, params))) {
          const absorb = Math.max(1, Math.round(resolveValue(params.absorb, actor, unit)));
          actor.shieldTimer = params.cooldown;
          applyBuff(actor, {
            id: "frostarmor", name: guardian.name, icon: "shield", duration: params.cooldown,
            absorb, detail: "吸收最多 " + absorb + " 点伤害"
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

      // 治疗型技能（牧师的圣愈）：治疗量、间隔与施法半径都写在技能 params 里。
      if (healSkill) {
        const params = healSkill.params;
        actor.healTimer -= dt;
        if (actor.healTimer <= 0) {
          const cost = skillCost(actor.type, params);
          const amount = Math.round(resolveValue(params.amount, actor, unit));
          const injured = allies.filter(other => other.hp > 0 && other.hp < other.maxHp && distance(actor, other) <= (params.radius || 0.42));
          injured.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
          if (injured.length && actor.mana >= cost) {
            const patient = injured[0];
            spend(actor,cost);
            patient.hp = Math.min(patient.maxHp, patient.hp + Math.round(amount*(1+bondBonus(actor.type,actor.team,"healing")+(actor.team==="ally"?talentBonus("healing"):0)+gearEffect(actor,"healing"))));
            effect("heal", actor, patient);
            actor.attackFlash = 0.2;
            actor.healTimer = params.interval || 3;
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
      // 用除法而不是 delay × (1 - haste)，避免 haste 接近 1 时间隔归零、每帧连打；
      // 减速技能会写入负 haste，这里把下限压在 0.2，防止极端叠减后间隔为负。
      actor.cooldown = attackInterval(actor);
      actor.attackFlash = 0.26;
      actor.strikes++;
      let amount = attackOf(actor) * (0.92 + random() * 0.16);
      // 游击战术按实际移动距离或转火触发，内部冷却防止反复点选刷出伤害。
      if(actor.team==="ally" && unit.reach>=0.2 && talentBonus("skirmish")) {
        const switched=actor.lastTarget && actor.lastTarget!==target.id;
        if(state.elapsed>=(actor.skirmishReady||0) && ((actor.moved||0)>=0.1 || switched)) {
          amount*=1+talentBonus("skirmish"); actor.moved=0; actor.skirmishReady=state.elapsed+3;
        }
        actor.lastTarget=target.id;
      }
      // 冲锋：带 cooldown 的是周期性冲锋（银翼骑士），不带的是旧版每场首次冲锋。
      if (charge) {
        const params = charge.params;
        if (Number.isFinite(params.cooldown) && params.cooldown > 0) {
          if ((actor.chargeTimer || 0) <= 0 && spend(actor, skillCost(actor.type, params))) {
            amount *= resolveValue(params.mult, actor, unit);
            actor.chargeTimer = params.cooldown;
          }
        } else if (actor.strikes === 1 && spend(actor, skillCost(actor.type, params))) {
          amount *= resolveValue(params.mult, actor, unit);
        }
      }
      if (pierce && Array.isArray(pierce.params.types) && pierce.params.types.includes(target.type) &&
        spend(actor, skillCost(actor.type, pierce.params))) {
        amount *= resolveValue(pierce.params.mult, actor, unit);
      }
      // 破甲射击：按目标当前护甲的比例无视护甲，只作用于本次主目标伤害。
      let armorIgnore = 0;
      if (sunder && spend(actor, skillCost(actor.type, sunder.params))) {
        const params = sunder.params;
        amount *= resolveValue(params.mult, actor, unit);
        armorIgnore = armorOf(target) * clamp(resolveValue(params.ignore, actor, unit), 0, 1);
      }
      if(random()<clamp(gearEffect(actor,"crit"),0,0.6)) amount*=1.5;
      armorIgnore=Math.min(armorOf(target),armorIgnore+armorOf(target)*clamp(gearEffect(actor,"armorIgnore"),0,0.8));
      effect(unit.projectile || "strike", actor, target);
      const wasAlive=target.hp>0;
      const healthDamage=hurt(target,amount,armorIgnore,actor);
      afterGearAttack(actor,target,amount,healthDamage,foes,wasAlive);
      if(actor.hp<=0) return;
      // 命中才扣法力；同名减速只刷新持续时间，不重复叠加。
      // attackSlow 会写成负 haste，让目标攻击间隔变长。
      if (slowSkill && target.hp > 0) {
        const params = slowSkill.params;
        const ratio = resolveValue(params.ratio, actor, unit);
        const attackSlow = params.attackSlow !== undefined ? clamp(resolveValue(params.attackSlow, actor, unit), 0, 0.8) : 0;
        if (spend(actor, skillCost(actor.type, params))) {
          applyBuff(target, {
            id: "slow", name: slowSkill.name, duration: params.duration, slow: ratio,
            haste: attackSlow > 0 ? -attackSlow : 0,
            detail: "移动速度 -" + Math.round(ratio * 100) + "%" +
              (attackSlow > 0 ? "，攻击速度 -" + Math.round(attackSlow * 100) + "%" : "")
          });
        }
      }
      if (feedback && target.hp > 0 && target.mana > 0 && spend(actor, skillCost(actor.type, feedback.params))) {
        const burned = Math.min(resolveValue(feedback.params.drain, actor, unit), target.mana);
        target.mana -= burned;
        hurt(target, burned);
      }
      if (splashSkill) {
        // 溅射按目标周围半径结算；params.cost 为 0 的（迫击炮）不扣蓝，但要有其他敌人才触发。
        const params = splashSkill.params;
        const splashCost = skillCost(actor.type, params);
        if (!splashCost || actor.mana >= splashCost) {
          const victims = foes.filter(other => other !== target && other.hp > 0 && distance(other, target) <= (params.radius || 0.14));
          if (victims.length && (!splashCost || spend(actor, splashCost))) {
            const part = amount * resolveValue(params.ratio, actor, unit);
            for (const other of victims) hurt(other, part);
          }
        }
      }
      // 灼烧挂在目标身上，由 battleStep 用 buff 的 dot 字段逐帧结算，跳过护甲。
      if (burn && target.hp > 0 && spend(actor, skillCost(actor.type, burn.params))) {
        const params = burn.params;
        const dps = resolveValue(params.dps, actor, unit);
        applyBuff(target, {
          id: "burn", name: burn.name, icon: "burn", duration: params.duration, dot: dps,
          detail: "每秒受到 " + dps + " 点灼烧伤害，无视护甲"
        });
      }
      // 连锁闪电：从主目标起逐跳找最近的未命中敌人，每跳伤害乘 (1 - 衰减)。
      // 附近没有第二个敌人时不扣法力，避免单点阵形下白白空放。
      if (chainSkill) {
        const params = chainSkill.params;
        const decay = resolveValue(params.decay, actor, unit);
        const hit = new Set([target]);
        const jumps = [];
        let from = target;
        for (let i = 0; i < params.jumps; i++) {
          let next = null, best = Infinity;
          for (const other of foes) {
            if (other.hp <= 0 || hit.has(other)) continue;
            const gap = distance(from, other);
            if (gap <= params.radius && gap < best) { best = gap; next = other; }
          }
          if (!next) break;
          hit.add(next);
          jumps.push(next);
          from = next;
        }
        if (jumps.length && spend(actor, skillCost(actor.type, params))) {
          let ratio = 1 - decay;
          let source = target;
          for (const other of jumps) {
            effect("chain", source, other);
            hurt(other, amount * ratio);
            source = other;
            ratio *= 1 - decay;
          }
        }
      }
      // 修女靠攻击攒法力：每命中一次 +5，配合自身 2/s 的回蓝才有机会在战斗中放出赐福。
      if (unit.manaGain && actor.maxMana > 0) actor.mana = Math.min(actor.maxMana, actor.mana + unit.manaGain);
      // 连珠箭：每第 N 次攻击追加一箭，间隔与比例都在技能 params 里。
      if (volley && actor.strikes % volley.params.every === 0 && target.hp > 0 &&
        spend(actor, skillCost(actor.type, volley.params))) {
        effect("arrow", {x: actor.x, y: actor.y + 0.018}, target);
        hurt(target, amount * resolveValue(volley.params.ratio, actor, unit));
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
            preventGearDeath(actor);
            actor.hitFlash = Math.max(actor.hitFlash, 0.09);
          }
          // 到期的 buff 与已经被打空的护盾一起清掉，图标也随之消失。
          actor.buffs = actor.buffs.filter(buff => buff.remaining > 0 && !(buff.absorb !== undefined && buff.absorb <= 0));
        }
        if (actor.hp > 0) {
          // 移动与眩晕只限制行动；经过的战斗时间仍正常抵扣主动技能冷却。
          actor.skillCooldown = Math.max(0, actor.skillCooldown - dt*(1+Math.max(0,gearEffect(actor,"cooldownRate"))));
          // 修女自己写的是 2/s，比常规的 3/s 慢，军粮科技照样叠加。
          const regen = (definitions[actor.type].manaRegen ?? MANA_REGEN) + bondBonus(actor.type,actor.team,"manaRegen") + (actor.team === "ally" ? ration+talentBonus("manaRegen") : 0);
          if(actor.hp>0) healFromGear(actor,gearEffect(actor,"regen")*dt);
          if (actor.maxMana > 0) actor.mana = Math.min(actor.maxMana, actor.mana + (regen+gearEffect(actor,"manaRegen")) * dt);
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
    for(const id of GEAR.starting) grantEquipment(id);
    refreshOffers();
    deploy();
    if (PROGRESSION.augmentDepths.includes(0)) draftAugments("prep");
    return {
      state, preview, price, buy, rerollShop, equip, unequip, gearFor, start, tick, next, chooseAugment, resolveNode, canResolveNode, toggleReserve, activeRoster, statsOf, attackOf, armorOf, speedOf, attackInterval, setFieldAspect,
      setSelection, toggleSelection, clearSelection,
      commandMove, commandAttack, commandStop, commandRetreat
    };
  }

  global.FrostGame = {
    create, units, elites, enemies, champion, definitions, equipment, equipmentQualities, equipmentConfig:GEAR, talents, bonds: BONDS, progression: PROGRESSION, techs, skills, skillOf, ROUTE_STEPS, MAX_SELECTION, REROLL_COST
  };
})(typeof window === "undefined" ? globalThis : window);
