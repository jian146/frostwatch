/* 霜境防线 · 数值后台
 *
 * 技术选型：React 18（本地 UMD）+ htm 模板标签，无打包、无网络依赖，直接双击 admin/index.html 即可用。
 * 数据流：window.FrostData（game-data.js）→ 后台编辑 → 保存到 localStorage(frostwatch:data:v1)
 *         → engine.js 启动时优先读取该覆盖 → 刷新游戏页面即生效。
 * 需要把改动固化进仓库时，点「导出 game-data.js」覆盖项目根目录里的同名文件。
 */
(function () {
  "use strict";

  const { useState, useEffect, useMemo, useRef } = React;
  const html = htm.bind(React.createElement);
  const KEY = "frostwatch:data:v1";
  const clone = value => JSON.parse(JSON.stringify(value));

  // 与 app.js 的 SVG 图标表保持一致，后台里选什么，游戏里就显示什么。
  const ICONS = ["shield", "bow", "cross", "snow", "horse", "bullet", "spark", "flame", "bolt", "axe", "totem",
    "swords", "crown", "bless", "heart", "coins", "castle", "star", "skull", "target", "map", "compass",
    "info", "flag", "fast", "anchor", "reset", "stop", "move", "back", "shop"];
  const PROJECTILES = ["strike", "arrow", "bolt", "shell", "holy", "fire", "javelin", "chain", "frost", "heal"];
  const BUFF_ICONS = ["bless", "shield", "burn", "slow", "haste"];

  // 技能类型：active 是主动施法，其余是被动机制（受击/普攻时触发）。
  // params 里的数值既可以是固定值，也可以写成 { stat, mult, add } 引用单位实时属性。
  const STAT_OPTIONS = [
    ["armor", "护甲 armor"], ["attack", "攻击 attack"], ["hp", "当前生命 hp"], ["maxHp", "最大生命 maxHp"],
    ["mana", "当前法力 mana"], ["maxMana", "最大法力 maxMana"], ["delay", "攻击间隔 delay"],
    ["reach", "射程 reach"], ["speed", "移速 speed"], ["cost", "造价 cost"]
  ];
  const STAT_LABELS = Object.fromEntries(STAT_OPTIONS);
  const SKILL_KINDS = {
    active: {
      label: "主动技能", short: "主动", defaultName: "新技能", defaults: {},
      hint: "满足法力与冷却条件时自动释放，效果字段在技能顶层。"
    },
    block: {
      label: "受击减伤", short: "减伤", defaultName: "盾墙", defaults: { cost: 6, reduce: { stat: "armor" } },
      fields: [["reduce", "抵挡值", "stat"]], hint: "抵挡值可以引用护甲，护甲被增益时减伤会同步变高。"
    },
    volley: {
      label: "连珠箭", short: "连珠箭", defaultName: "连珠箭", defaults: { cost: 8, every: 3, ratio: 0.7 },
      fields: [["every", "每 N 次攻击", 1], ["ratio", "追加伤害比例", 0.05]]
    },
    heal: {
      label: "主动治疗", short: "治疗", defaultName: "圣愈", defaults: { cost: 20, amount: 34, interval: 3, radius: 0.42 },
      fields: [["amount", "每次治疗量", "stat"], ["interval", "施法间隔（秒）", 0.5], ["radius", "治疗半径（宽度）", 0.01]]
    },
    splash: {
      label: "溅射", short: "溅射", defaultName: "溅射", defaults: { cost: 0, ratio: 0.5, radius: 0.14 },
      fields: [["ratio", "溅射比例", 0.05], ["radius", "溅射半径（宽度）", 0.01]]
    },
    charge: {
      label: "冲锋", short: "冲锋", defaultName: "冲锋", defaults: { cost: 18, mult: 2 },
      fields: [["mult", "冲锋伤害倍率", 0.1], ["cooldown", "冲锋间隔（秒，0 = 每场首次）", 0.5]],
      hint: "带间隔时周期性冲锋；间隔为 0 时只在本场第一次攻击触发。"
    },
    pierce: {
      label: "穿甲", short: "穿甲", defaultName: "穿甲", defaults: { cost: 9, mult: 1.5, types: [] },
      fields: [["mult", "对指定兵种的伤害倍率", 0.1]], enemyTypes: true
    },
    sunder: {
      label: "破甲", short: "破甲", defaultName: "破甲", defaults: { cost: 9, mult: 1.2, ignore: 0.5 },
      fields: [["mult", "伤害倍率", 0.05], ["ignore", "无视护甲比例（0~1）", 0.05]],
      hint: "按目标当前护甲的比例无视护甲，只作用于本次主目标伤害。"
    },
    synergy: {
      label: "协战", short: "协战", defaultName: "协战", defaults: { type: "", attack: 2 },
      fields: [["type", "统计兵种 type", "unit"], ["attack", "每个单位的攻击加成", 1]],
      hint: "按场上存活的同兵种数量提高自身攻击，包含自己；数值写死，不引用攻击属性。"
    },
    slow: {
      label: "减速", short: "减速", defaultName: "减速术", defaults: { cost: 12, ratio: 0.4, attackSlow: 0.25, duration: 3 },
      fields: [["ratio", "移动减速比例", 0.05], ["attackSlow", "攻击减速比例（0~0.8）", 0.05], ["duration", "持续（秒）", 0.5]]
    },
    feedback: {
      label: "魔法反馈", short: "反法", defaultName: "魔法反馈", defaults: { cost: 8, drain: 15 },
      fields: [["drain", "摧毁法力上限", 1]]
    },
    burn: {
      label: "灼烧", short: "灼烧", defaultName: "灼烧", defaults: { cost: 10, dps: 3.5, duration: 3 },
      fields: [["dps", "每秒伤害（无视护甲）", 0.5], ["duration", "持续（秒）", 0.5]]
    },
    guardian: {
      label: "霜铠护盾", short: "护盾", defaultName: "霜铠", defaults: { cost: 20, absorb: 57, cooldown: 12 },
      fields: [["absorb", "可吸收伤害", "stat"], ["cooldown", "冷却（秒）", 1]]
    },
    chain: {
      label: "连锁闪电", short: "连锁", defaultName: "连锁闪电", defaults: { cost: 14, jumps: 2, decay: 0.4, radius: 0.18 },
      fields: [["jumps", "弹射跳数", 1], ["decay", "每跳衰减", 0.05], ["radius", "弹射半径（宽度）", 0.01]]
    }
  };
  const SKILL_KIND_KEYS = Object.keys(SKILL_KINDS);
  const TRAIT_KIND_KEYS = SKILL_KIND_KEYS.filter(kind => kind !== "active");

  const SKILL_FLAGS = { selfBuff: "只作用于自己", onMeleeContact: "敌人近身才放", requireCombat: "附近有敌人才放" };


  // Hash 路由同时兼容 file:// 与静态服务器，页面和详情身份以 URL 为准。
  const ADMIN_PAGES = [
    "overview",
    "units",
    "elites",
    "champion",
    "enemies",
    "skills",
    "talents",
    "techs",
    "route",
    "global",
    "growth",
    "professions",
    "bonds",
    "equipment",
    "json",
  ];
  function readRoute() {
    const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
    return {
      page: ADMIN_PAGES.includes(path) ? path : "overview",
      item: new URLSearchParams(query).get("item"),
    };
  }
  function navigateRoute(page, item = null, replace = false) {
    const hash = "#/" + page + (item ? "?item=" + encodeURIComponent(item) : "");
    if (location.hash === hash) return;
    if (replace) {
      history.replaceState(null, "", hash);
      window.dispatchEvent(new Event("hashchange"));
    } else {
      location.hash = hash;
    }
  }

  // 通用详情选择器保存 id，避免排序改变索引后指向别的条目。
  // 新增条目等待数据提交后再写 URL；编辑 id 时替换当前历史项，保持详情不中断。
  function useRoutedIndex(list) {
    const [, refresh] = useState(0);
    const [pending, setPending] = useState(null);
    const previous = useRef(null);
    const route = readRoute();
    let index = route.item ? list.findIndex((item) => item.id === route.item) : -1;
    if (
      index < 0 &&
      route.item &&
      previous.current?.item === route.item &&
      previous.current.page === route.page &&
      list[previous.current.index]
    )
      index = previous.current.index;
    useEffect(() => {
      const changed = () => {
        previous.current = null;
        refresh((value) => value + 1);
      };
      window.addEventListener("hashchange", changed);
      return () => window.removeEventListener("hashchange", changed);
    }, []);
    useEffect(() => {
      if (pending !== null && list[pending]) {
        navigateRoute(route.page, list[pending].id);
        setPending(null);
      } else if (index >= 0 && route.item !== list[index].id) {
        navigateRoute(route.page, list[index].id, true);
      }
      previous.current = { page: route.page, item: route.item, index };
    });
    return [
      index,
      (value) => {
        if (value < 0) navigateRoute(route.page);
        else if (list[value]) navigateRoute(route.page, list[value].id);
        else setPending(value);
      },
    ];
  }

  // ---------------- 数据工具 ----------------
  function normalize(raw) {
    const base = window.FrostData || {};
    const merged = Object.assign(clone(base), clone(raw || {}));
    merged.config = Object.assign({}, base.config, (raw || {}).config);
    merged.shop = Object.assign({}, base.shop, (raw || {}).shop);
    merged.route = Object.assign({}, base.route, (raw || {}).route);
    if (base.talentCost || (raw && raw.talentCost)) merged.talentCost = Object.assign({}, base.talentCost, raw && raw.talentCost);
    merged.skills = clone((raw && Array.isArray(raw.skills) ? raw.skills : base.skills) || []);
    for(const key of ["units","elites","enemies"]) merged[key]=(merged[key]||[]).map(unit=>Object.assign({},(base[key]||[]).find(item=>item.id===unit.id),unit));
    merged.champion=Object.assign({},base.champion,merged.champion);
    if((raw?.version||1)<2) merged.talents=[...(merged.talents||[]),...(base.talents||[]).filter(item=>!(merged.talents||[]).some(old=>old.id===item.id))];
    merged.version=3;
    // 技能库去重：同一个 id 已有条目时自动加后缀，避免迁移出来的技能互相覆盖。
    const ensureSkill = skill => {
      const baseId = skill.id || "skill";
      let unique = baseId;
      let suffix = 2;
      while (merged.skills.some(item => item.id === unique)) unique = baseId + "-" + suffix++;
      merged.skills.push(Object.assign(clone(skill), { id: unique }));
      return unique;
    };
    // 旧版数据把技能和机制内联在兵种上：
    // skill 字符串 / 对象 → 技能库条目；block / volley / ... → 按 kind 生成具名技能。
    const owners = [...(merged.units || []), ...(merged.elites || []), merged.champion].filter(Boolean);
    for (const owner of owners) {
      const ids = Array.isArray(owner.skills) ? owner.skills.slice() : [];
      if (owner.skill) {
        if (typeof owner.skill === "object") ids.push(ensureSkill(Object.assign({ kind: "active" }, owner.skill)));
        else ids.push(owner.skill);
        delete owner.skill;
      }
      for (const kind of TRAIT_KIND_KEYS) {
        if (owner[kind] === undefined) continue;
        const legacy = owner[kind];
        let params;
        if (typeof legacy === "number") params = kind === "slow" ? { ratio: legacy, duration: 3 } : { reduce: legacy };
        else params = clone(legacy);
        // 旧版触发耗蓝在 talentCost 里，迁移时写进技能的 params。
        if (!Number.isFinite(params.cost)) params.cost = (merged.talentCost || {})[owner.id] || 0;
        ids.push(ensureSkill({
          id: owner.id + "-" + kind, name: SKILL_KINDS[kind].defaultName, kind,
          description: owner.talent && owner.description ? owner.description : "", params
        }));
        delete owner[kind];
      }
      if (ids.length) owner.skills = [...new Set(ids)];
      else delete owner.skills;
    }
    return merged;
  }

  function setPath(root, path, value) {
    const copy = clone(root);
    let node = copy;
    for (let i = 0; i < path.length - 1; i += 1) node = node[path[i]];
    node[path[path.length - 1]] = value;
    return copy;
  }

  function removePath(root, path) {
    const copy = clone(root);
    let node = copy;
    for (let i = 0; i < path.length - 1; i += 1) node = node[path[i]];
    delete node[path[path.length - 1]];
    return copy;
  }

  function serialize(data) {
    return "/* 霜境防线 · 全部可调策划数据\n" +
      " * 由 admin 后台导出，可直接覆盖项目根目录的 game-data.js。\n" +
      " * 字段名与 engine.js 的读取逻辑一一对应，请不要随意改名。\n" +
      " */\n" +
      "(function (global) {\n  \"use strict\";\n\n  global.FrostData = " +
      JSON.stringify(data, null, 2) + ";\n})(typeof window === \"undefined\" ? globalThis : window);\n";
  }

  function parseData(text) {
    try { return JSON.parse(text); } catch (error) { /* 继续尝试取出对象字面量 */ }
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1));
    throw new Error("不是有效的 JSON，也不是后台导出的 game-data.js");
  }

  function readOverride() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  // 复制文本：优先使用 Clipboard API；file:// 或旧浏览器回退到隐藏 textarea。
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }
  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (error) { ok = false; }
      area.remove();
      if (ok) resolve();
      else reject(new Error("当前浏览器不允许复制"));
    });
  }

  // 校验只拦“会让游戏崩掉或明显串味”的问题，数值平衡交给策划自己判断。
  function validate(data) {
    const issues = [];
    if (!data.champion || !data.champion.id) issues.push("缺少首领模板 champion，engine.js 启动时会读不到定义。");
    const all = [...(data.units || []), data.champion, ...(data.elites || []), ...(data.enemies || [])].filter(Boolean);
    const skills = data.skills || [];
    const skillById = new Map(skills.map(skill => [skill.id, skill]));
    const skillSeen = new Map();
    for (const skill of skills) {
      const name = skill.name || skill.id || "未命名技能";
      const kind = skill.kind || "active";
      const meta = SKILL_KINDS[kind];
      if (!/^[a-z][a-z0-9_-]*$/.test(skill.id || "")) issues.push("技能「" + name + "」的 id 只能用小写字母、数字、短横线或下划线，且以字母开头。");
      skillSeen.set(skill.id, (skillSeen.get(skill.id) || 0) + 1);
      if (!meta) {
        issues.push("技能「" + name + "」的 kind 是 " + kind + "，引擎只认 " + SKILL_KIND_KEYS.join(" / ") + "。");
        continue;
      }
      if (kind === "active") {
        if (!Number.isFinite(skill.cost) || !Number.isFinite(skill.cooldown)) issues.push("技能「" + name + "」的耗蓝与冷却必须是数字。");
        if (skill.summon && !all.some(item => item.id === skill.summon.type)) {
          issues.push("技能「" + name + "」的召唤兵种 " + (skill.summon.type || "（未选择）") + " 不在兵种库里。");
        }
      } else {
        if (!skill.params || typeof skill.params !== "object") {
          issues.push("技能「" + name + "」缺少 params 参数对象。");
          continue;
        }
        // 协战是被动光环，没有"触发"这一步，不要求写 params.cost。
        if (kind !== "synergy" && !Number.isFinite(skill.params.cost)) issues.push("技能「" + name + "」的 params.cost 必须是数字（可以是 0）。");
        for (const [key, , step] of meta.fields || []) {
          // 兵种引用字段存的是 id 字符串，不能走数字/属性引用校验。
          if (step === "unit") {
            if (skill.params[key] && !all.some(item => item.id === skill.params[key])) {
              issues.push("技能「" + name + "」的 " + key + " 引用了不存在的兵种 " + skill.params[key] + "。");
            }
            continue;
          }
          const value = skill.params[key];
          if (value && typeof value === "object") {
            if (!STAT_LABELS[value.stat]) issues.push("技能「" + name + "」的 " + key + " 引用了未知属性 " + value.stat + "。");
            for (const part of ["mult", "add"]) {
              if (value[part] !== undefined && !Number.isFinite(value[part])) issues.push("技能「" + name + "」的 " + key + "." + part + " 必须是数字。");
            }
          } else if (!Number.isFinite(value)) {
            issues.push("技能「" + name + "」的 " + key + " 必须是数字或属性引用。");
          }
        }
      }
    }
    for (const [id, count] of skillSeen) if (count > 1) issues.push("技能 id「" + id + "」重复 " + count + " 次。");
    const seen = new Map();
    for (const item of all) {
      const name = item.name || item.id || "未命名";
      if (!/^[a-z][a-z0-9_-]*$/.test(item.id || "")) issues.push(name + "：id 只能用小写字母、数字、短横线或下划线，且以字母开头。");
      seen.set(item.id, (seen.get(item.id) || 0) + 1);
      if (!item.name) issues.push("id " + item.id + " 缺少名称。");
      for (const key of ["hp", "attack", "delay", "speed", "reach"]) {
        if (!Number.isFinite(item[key])) issues.push(name + "：" + key + " 必须是数字。");
      }
      if (Number.isFinite(item.delay) && item.delay <= 0) issues.push(name + "：攻击间隔必须大于 0。");
      // 兵种的 skills 数组引用技能库；主动技额外要求至少有一种效果。
      const assigned = Array.isArray(item.skills) ? item.skills : [];
      const kinds = [];
      for (const id of assigned) {
        const skill = skillById.get(id);
        if (!skill) { issues.push(name + "：关联的技能「" + id + "」不在技能库里。"); continue; }
        const kind = skill.kind || "active";
        if (kinds.includes(kind)) issues.push(name + "：同一类技能（" + (SKILL_KINDS[kind] || { label: kind }).label + "）挂了多个，只有最后一个生效。");
        kinds.push(kind);
      }
      const active = assigned.map(id => skillById.get(id)).find(skill => skill && (skill.kind || "active") === "active");
      if (active && !active.buff && !active.heal && !active.damage && !active.summon) {
        issues.push(name + "：主动技能「" + (active.name || active.id) + "」既没有治疗、伤害，也没有 buff，释放后没有任何效果。");
      }
    }
    for (const [id, count] of seen) if (count > 1) issues.push("兵种 id「" + id + "」重复 " + count + " 次，游戏里会互相覆盖。");
    const gearIds = new Set();
    for (const item of data.equipment || []) {
      if (!item.id || gearIds.has(item.id)) issues.push("装备 ID 缺失或重复："+item.id);
      gearIds.add(item.id);
      if (!(data.equipmentQualities||[]).some(quality=>quality.id===item.quality)) issues.push(item.name+"的品质无效。");
      if (!Number.isFinite(item.cost)||item.cost<0) issues.push(item.name+"的价格无效。");
      for (const [key,value] of Object.entries(item.effect||{})) if (!Number.isFinite(value)) issues.push(item.name+"的词条 "+key+" 必须是数字。");
    }
    for (const id of data.equipmentConfig?.starting||[]) if (!gearIds.has(id)) issues.push("开局装备引用不存在的 ID："+id);
    const enemyIds = new Set((data.enemies || []).map(item => item.id));
    for (const theme of data.routeThemes || []) {
      if (!theme.types || !theme.types.length) issues.push("路线主题「" + theme.name + "」没有配置敌军类型。");
      else for (const type of theme.types) if (!enemyIds.has(type)) issues.push("路线主题「" + theme.name + "」引用了不存在的敌军 " + type + "。");
    }
    for (const entry of (data.config && data.config.starting) || []) {
      if (!all.some(item => item.id === entry[0])) issues.push("开局部队引用了不存在的兵种 " + entry[0] + "。");
    }
    for (const tech of data.techs || []) {
      if (!tech.effect || !Object.keys(tech.effect).length) issues.push("科技「" + tech.name + "」没有配置 effect，升级后不会产生任何效果。");
      if (!["steel", "doctrine", "blizzard", "ration"].includes(tech.id)) {
        issues.push("科技「" + tech.name + "」的 id 是 " + tech.id + "，engine.js 只按 steel / doctrine / blizzard / ration 读取科技效果，请改回这四个 id 之一。");
      }
    }
    for(const unit of all) for(const [field,kind] of [["profession","职业"],["faction","阵营"]]) {
      if(!(data.bonds||[]).some(bond=>bond.id===unit[field] && bond.kind===kind)) issues.push(unit.name+"缺少有效"+kind+"羁绊。");
    }
    return issues;
  }

  // ---------------- 基础控件 ----------------
  function NumberField({ value, onChange, step = 1, min = 0, placeholder }) {
    const [text, setText] = useState(value === undefined || value === null ? "" : String(value));
    useEffect(() => {
      if (Number(text) !== value) setText(value === undefined || value === null ? "" : String(value));
    }, [value]);
    return html`<input type="number" value=${text} step=${step} min=${min} placeholder=${placeholder || ""}
      onChange=${event => {
        const next = event.target.value;
        setText(next);
        const parsed = Number(next);
        if (next !== "" && Number.isFinite(parsed)) onChange(parsed);
      }}
      onBlur=${() => setText(value === undefined || value === null ? "" : String(value))} />`;
  }

  function Field({ label, hint, children }) {
    return html`<label className="field"><span>${label}</span>${children}${hint ? html`<em>${hint}</em>` : null}</label>`;
  }

  function OptionalNumber({ label, value, onChange, step = 1 }) {
    if (value === undefined || value === null) {
      return html`<div className="field"><span>${label}</span>
        <div className="row"><button className="clear" title="添加该字段" onClick=${() => onChange(0)}>＋</button><em>未设置（走默认值）</em></div>
      </div>`;
    }
    return html`<div className="field"><span>${label}</span>
      <div className="row">
        <${NumberField} value=${value} onChange=${onChange} step=${step} />
        <button className="clear" title="移除该字段" onClick=${() => onChange(undefined)}>×</button>
      </div>
    </div>`;
  }

  function Select({ value, onChange, options }) {
    return html`<select value=${value || ""} onChange=${e => onChange(e.target.value)}>
      ${options.map(option => html`<option key=${option.value} value=${option.value}>${option.label}</option>`)}
    </select>`;
  }

  // 单位造型：优先读 art/<id>-model.png；敌方单位没有独立模型，退回旧图集的格子。
  const SPRITE_ORDER = ["guard", "archer", "priest", "mage", "knight", "gunner", "champion", "raider", "wolf", "shaman", "brute", "warlord"];
  const SPRITE_ALIAS = { sister: "priest", militia: "guard" };

  function UnitArt({ id, sprite, big }) {
    const [broken, setBroken] = useState(false);
    useEffect(() => { setBroken(false); }, [id]);
    const modelId = sprite || SPRITE_ALIAS[id] || id;
    const cell = SPRITE_ORDER.indexOf(modelId);
    const cls = "art" + (big ? " big" : "");
    if (!broken) {
      return html`<img className=${cls} src=${"../art/" + modelId + "-model.png"} alt=${id || "模型"} title=${id}
        onError=${() => setBroken(true)} />`;
    }
    if (cell >= 0) {
      return html`<div className=${cls + " atlas"} title=${(id || "") + "（来自 field-units.webp 图集）"}
        style=${{ backgroundImage: "url('../art/field-units.webp')", backgroundPosition: ((cell % 6) * 20) + "% " + (Math.floor(cell / 6) * 100) + "%" }}></div>`;
    }
    return html`<div className=${cls + " placeholder"} title=${id}>${(id || "?").slice(0, 2).toUpperCase()}</div>`;
  }

  // ---------------- 技能 / buff ----------------
  function BuffEditor({ buff, path, update, remove }) {
    const set = (key, value) => update([...path, key], value);
    return html`<div className="subcard">
      <div className="subcard-head"><h4>附加增益 buff</h4>
        <span className="badge">buff</span>
        <button className="clear" title="移除 buff" onClick=${() => remove(path)}>×</button>
      </div>
      <div className="grid c4">
        <${Field} label="id"><input value=${buff.id || ""} onChange=${e => set("id", e.target.value)} /><//>
        <${Field} label="名称 name"><input value=${buff.name || ""} onChange=${e => set("name", e.target.value)} /><//>
        <${Field} label="图标 icon"><${Select} value=${buff.icon || "bless"} onChange=${v => set("icon", v)} options=${BUFF_ICONS.map(v => ({ value: v, label: v }))} /><//>
        <${Field} label="持续 duration（秒）"><${NumberField} value=${buff.duration || 0} onChange=${v => set("duration", v)} step=${0.5} /><//>
        <${Field} label="攻击加成 attack（0.12 = 12%）"><${NumberField} value=${buff.attack || 0} onChange=${v => set("attack", v)} step=${0.01} /><//>
        <${Field} label="防御加成 armor"><${NumberField} value=${buff.armor || 0} onChange=${v => set("armor", v)} /><//>
        <${Field} label="攻速加成 haste（0.25 = 25%）"><${NumberField} value=${buff.haste || 0} onChange=${v => set("haste", v)} step=${0.01} /><//>
        <${Field} label="护盾吸收 absorb"><${NumberField} value=${buff.absorb || 0} onChange=${v => set("absorb", v)} /><//>
      </div>
      <div className="grid c2" style=${{ marginTop: "8px" }}>
        <${Field} label="悬浮说明 detail"><input value=${buff.detail || ""} onChange=${e => set("detail", e.target.value)} /><//>
      </div>
    </div>`;
  }

  // 数值字段：固定值或引用单位实时属性。
  function StatValue({ value, step = 1, onChange }) {
    const isRef = !!value && typeof value === "object";
    return html`<div className="stat-value">
      <div className="chips">
        <span className=${"chip" + (isRef ? "" : " on")} onClick=${() => { if (isRef) onChange(0); }}>固定值</span>
        <span className=${"chip" + (isRef ? " on" : "")} onClick=${() => { if (!isRef) onChange({ stat: "armor", mult: 1, add: 0 }); }}>引用属性</span>
      </div>
      ${isRef
        ? html`<div className="grid c3" style=${{ marginTop: "6px" }}>
            <${Field} label="属性 stat">
              <${Select} value=${value.stat || "armor"} onChange=${v => onChange(Object.assign({}, value, { stat: v }))}
                options=${STAT_OPTIONS.map(([id, label]) => ({ value: id, label }))} />
            <//>
            <${Field} label="倍率 mult"><${NumberField} value=${value.mult ?? 1} step=${0.05} onChange=${v => onChange(Object.assign({}, value, { mult: v }))} /><//>
            <${Field} label="常数 add"><${NumberField} value=${value.add ?? 0} step=${step} onChange=${v => onChange(Object.assign({}, value, { add: v }))} /><//>
          </div>`
        : html`<${NumberField} value=${typeof value === "number" ? value : 0} step=${step} onChange=${onChange} />`}
    </div>`;
  }

  // 把技能参数转成一句可读摘要，单位详情和技能库表格共用。
  function valueText(value) {
    if (value && typeof value === "object") {
      const mult = value.mult ?? 1;
      const add = value.add ?? 0;
      return (STAT_LABELS[value.stat] || value.stat || "?") +
        (mult !== 1 ? " ×" + mult : "") + (add ? (add > 0 ? " +" + add : " " + add) : "");
    }
    return String(value ?? 0);
  }

  // 召唤 / 协战这类技能要引用兵种，统一从友军兵种库里取，不包含敌军。
  const alliesOf = data => [...(data.units || []), ...(data.elites || []), data.champion].filter(Boolean);

  function skillSummary(skill) {
    if (!skill) return "技能库中找不到这个技能";
    const kind = skill.kind || "active";
    if (kind === "active") {
      const parts = [];
      if (skill.heal) parts.push("治疗 " + Math.round(skill.heal * 100) + "%");
      if (skill.damage) parts.push("伤害 " + skill.damage);
      if (skill.buff) parts.push("增益 " + skill.buff.name);
      if (skill.summon) parts.push("召唤 " + (skill.summon.type || "未选"));
      return parts.join(" · ") || "无直接效果";
    }
    const p = skill.params || {};
    switch (kind) {
      case "block": return "抵挡 " + valueText(p.reduce) + " · 耗蓝 " + (p.cost ?? 0);
      case "volley": return "每 " + p.every + " 次攻击追加 " + Math.round((p.ratio || 0) * 100) + "% · 耗蓝 " + (p.cost ?? 0);
      case "heal": return "治疗 " + valueText(p.amount) + " · 每 " + p.interval + " 秒 · 半径 " + p.radius + " · 耗蓝 " + (p.cost ?? 0);
      case "splash": return "溅射 " + Math.round((p.ratio || 0) * 100) + "% · 半径 " + p.radius + " · 耗蓝 " + (p.cost ?? 0);
      case "charge": return (p.cooldown > 0 ? "每 " + p.cooldown + " 秒" : "每场首次") + " ×" + p.mult + " · 耗蓝 " + (p.cost ?? 0);
      case "pierce": return "对 " + ((p.types || []).join("/") || "未选") + " ×" + p.mult + " · 耗蓝 " + (p.cost ?? 0);
      case "sunder": return "无视 " + Math.round((p.ignore || 0) * 100) + "% 护甲 ×" + p.mult + " · 耗蓝 " + (p.cost ?? 0);
      case "synergy": return "每名 " + (p.type || "未选") + " 攻击 +" + p.attack;
      case "slow": return "移速 -" + Math.round((p.ratio || 0) * 100) + "%" +
        (p.attackSlow ? " · 攻速 -" + Math.round(p.attackSlow * 100) + "%" : "") +
        " · " + p.duration + " 秒 · 耗蓝 " + (p.cost ?? 0);
      case "feedback": return "摧毁 " + valueText(p.drain) + " 法力 · 耗蓝 " + (p.cost ?? 0);
      case "burn": return "每秒 " + valueText(p.dps) + " · " + p.duration + " 秒 · 耗蓝 " + (p.cost ?? 0);
      case "guardian": return "吸收 " + valueText(p.absorb) + " · 冷却 " + p.cooldown + " 秒 · 耗蓝 " + (p.cost ?? 0);
      case "chain": return "弹射 " + p.jumps + " 跳 · 衰减 " + Math.round((p.decay || 0) * 100) + "% · 耗蓝 " + (p.cost ?? 0);
      default: return "未知类型";
    }
  }

  function SkillEditor({ skill, path, update, remove, enemies, allies }) {
    const kind = SKILL_KINDS[skill.kind] ? skill.kind : "active";
    const meta = SKILL_KINDS[kind];
    const set = (key, value) => update([...path, key], value);
    const params = skill.params || {};
    // 整块替换 params，兼容旧数据里暂时没有 params 的条目，避免直接下钻路径时抛错。
    const setParam = (key, value) => update([...path, "params"], Object.assign({}, params, { [key]: value }));
    // 切换类型时重置参数，避免把上一类技能的字段带过去。
    const changeKind = nextKind => {
      const next = clone(skill);
      next.kind = nextKind;
      if (nextKind === "active") {
        delete next.params;
        if (!Number.isFinite(next.cost)) next.cost = 40;
        if (!Number.isFinite(next.cooldown)) next.cooldown = 8;
        if (!Number.isFinite(next.radius)) next.radius = 0.3;
      } else {
        next.params = clone(SKILL_KINDS[nextKind].defaults);
        for (const key of ["radius", "heal", "damage", "stun", "buff", "selfBuff", "onMeleeContact", "requireCombat", "summon"]) delete next[key];
      }
      update(path, next);
    };
    return html`<div>
      <div className="grid c4">
        <${Field} label="技能名 name"><input value=${skill.name || ""} onChange=${e => set("name", e.target.value)} /><//>
        <${Field} label="技能 id"><input value=${skill.id || ""} onChange=${e => set("id", e.target.value)} /><//>
        <${Field} label="类型 kind" hint=${meta.hint}>
          <${Select} value=${kind} onChange=${changeKind} options=${SKILL_KIND_KEYS.map(key => ({ value: key, label: SKILL_KINDS[key].label }))} />
        <//>
        <${Field} label="图标 icon"><${Select} value=${skill.icon || "bless"} onChange=${v => set("icon", v)} options=${BUFF_ICONS.map(v => ({ value: v, label: v }))} /><//>
      </div>
      ${kind === "active"
        ? html`<div className="grid c4" style=${{ marginTop: "8px" }}>
            <${Field} label="耗蓝 cost"><${NumberField} value=${skill.cost ?? 0} onChange=${v => set("cost", v)} /><//>
            <${Field} label="冷却 cooldown（秒）"><${NumberField} value=${skill.cooldown ?? 0} onChange=${v => set("cooldown", v)} step=${0.5} /><//>
            <${Field} label="半径 radius（1 = 一个宽度）"><${NumberField} value=${skill.radius ?? 0} onChange=${v => set("radius", v)} step=${0.01} /><//>
            <${Field} label="治疗比例 heal（0.1 = 10%）"><${NumberField} value=${skill.heal ?? 0} onChange=${v => set("heal", v)} step=${0.01} /><//>
            <${Field} label="伤害 damage"><${NumberField} value=${skill.damage ?? 0} onChange=${v => set("damage", v)} /><//>
            <${Field} label="眩晕 stun（秒）"><${NumberField} value=${skill.stun ?? 0} onChange=${v => set("stun", v)} step=${0.5} /><//>
          </div>`
        : html`<div className="grid c4" style=${{ marginTop: "8px" }}>
            ${kind === "synergy" ? null : html`<${Field} label="触发耗蓝 cost" hint="每次触发扣的法力，0 表示免费">
              <${NumberField} value=${params.cost ?? 0} onChange=${v => setParam("cost", v)} />
            <//>`}
            ${(meta.fields || []).map(([key, label, step]) => step === "stat"
              ? html`<div className="field" key=${key}>
                  <span>${label}</span>
                  <${StatValue} value=${params[key]} step=${1} onChange=${v => setParam(key, v)} />
                </div>`
              : step === "unit"
              ? html`<${Field} key=${key} label=${label} hint="统计场上存活的该兵种数量">
                  <${Select} value=${params[key] || ""} onChange=${v => setParam(key, v)}
                    options=${[{ value: "", label: "未选择" }, ...(allies || []).map(item => ({ value: item.id, label: item.name + " · " + item.id }))]} />
                <//>`
              : html`<${Field} key=${key} label=${label}>
                  <${NumberField} value=${params[key] ?? 0} step=${step} onChange=${v => setParam(key, v)} />
                <//>`)}
          </div>`}
      ${kind !== "active" && meta.enemyTypes
        ? html`<div className="chips" style=${{ marginTop: "8px" }}>
            <span className="badge">生效敌人</span>
            ${(enemies || []).map(enemy => html`<span key=${enemy.id} className=${"chip" + ((params.types || []).includes(enemy.id) ? " on" : "")}
              onClick=${() => {
                const types = params.types || [];
                setParam("types", types.includes(enemy.id) ? types.filter(t => t !== enemy.id) : [...types, enemy.id]);
              }}>${enemy.id}</span>`)}
          </div>`
        : null}
      <div className="grid c2" style=${{ marginTop: "8px" }}>
        <${Field} label="技能说明 description"><textarea rows="2" value=${skill.description || ""} onChange=${e => set("description", e.target.value)} /><//>
      </div>
      ${kind === "active" ? html`<div>
        <div className="chips" style=${{ marginTop: "8px" }}>
          ${Object.keys(SKILL_FLAGS).map(key => html`
            <span key=${key} className=${"chip" + (skill[key] ? " on" : "")} onClick=${() => set(key, !skill[key])}>${SKILL_FLAGS[key]}</span>`)}
        </div>
        ${skill.buff
          ? html`<${BuffEditor} buff=${skill.buff} path=${[...path, "buff"]} update=${update} remove=${remove} />`
          : html`<div className="chips" style=${{ marginTop: "8px" }}>
              <span className="chip" onClick=${() => update([...path, "buff"], { id: "buff", name: "增益", icon: "bless", duration: 4, attack: 0.1, detail: "攻击 +10%" })}>＋ 添加增益 buff</span>
            </div>`}
        ${skill.summon
          ? html`<div className="grid c4" style=${{ marginTop: "8px" }}>
              <${Field} label="召唤兵种 summon.type" hint="召唤物会同时写进名册，存活就带到下一波">
                <${Select} value=${skill.summon.type || ""} onChange=${v => set("summon", Object.assign({}, skill.summon, { type: v }))}
                  options=${[{ value: "", label: "未选择" }, ...(allies || []).map(item => ({ value: item.id, label: item.name + " · " + item.id }))]} />
              <//>
              <div className="field"><span>召唤</span>
                <div className="row"><button className="clear" onClick=${() => remove([...path, "summon"])}>移除召唤</button></div>
              </div>
            </div>`
          : html`<div className="chips" style=${{ marginTop: "8px" }}>
              <span className="chip" onClick=${() => update([...path, "summon"], { type: "" })}>＋ 添加召唤单位</span>
            </div>`}
      </div>` : null}
    </div>`;
  }

  // ---------------- 兵种 / 敌人卡片 ----------------
  function UnitCard({ item, path, data, update, remove, kind, onRemoved }) {
    const set = (key, value) => update([...path, key], value);
    const dps = item.delay > 0 ? item.attack / item.delay : 0;
    const skillList = data.skills || [];
    // 已分配技能按 ids 展开；技能库里找不到的 id 也保留下来，方便在这里解除。
    const assigned = (Array.isArray(item.skills) ? item.skills : []).map(id => ({ id, skill: skillList.find(skill => skill.id === id) || null }));
    const setSkills = ids => {
      if (ids.length) set("skills", ids);
      else remove([...path, "skills"]);
    };
    const optional = (key, label, step = 1) => html`
      <${OptionalNumber} key=${key} label=${label} step=${step} value=${item[key]} onChange=${v => set(key, v)} />`;
    return html`<article className="panel unit-card">
      <div className="grid c2">${[["profession","职业"],["faction","阵营"]].map(([key,label])=>html`<${Field} key=${key} label=${label}><${Select} value=${item[key]||""} onChange=${v=>set(key,v)} options=${(data.bonds||[]).filter(bond=>bond.kind===label).map(bond=>({value:bond.id,label:bond.name}))} /><//>`)}</div>
      <div className="unit-head">
        <div className="art-box">
          <${UnitArt} id=${item.id} sprite=${item.sprite} big />
          <small>${kind === "enemy" ? "field-units.webp 图集" : (SPRITE_ALIAS[item.id] || item.id) + "-model.png"}</small>
        </div>
        <div className="unit-title">
          <input value=${item.name || ""} aria-label="名称" onChange=${e => set("name", e.target.value)} />
          <div className="ids">
            <span>ID</span>
            <input value=${item.id || ""} aria-label="ID" onChange=${e => set("id", e.target.value.trim())} />
            ${item.elite ? html`<span className="badge gold">精英</span>` : null}
            <span className=${"chip" + (item.summonOnly ? " on" : "")} title="勾选后不进随机招募池，只能由召唤技能生成"
              onClick=${() => set("summonOnly", !item.summonOnly)}>召唤物</span>
            <span className="badge">${item.role || "未填职业"}</span>
          </div>
        </div>
        <div className="dps"><b>${dps.toFixed(2)}</b>伤害 / 秒（无科技）</div>
        <div className="unit-actions">
          ${kind === "champion" ? null : html`<button onClick=${() => {
            const listPath = path.slice(0, -1);
            const list = data[listPath[0]].slice();
            const copy = clone(item);
            copy.id = item.id + "-copy";
            copy.name = item.name + " 副本";
            update(listPath, [...list, copy]);
          }}>复制</button>`}
          ${kind === "champion" ? null : html`<button className="danger" onClick=${() => {
            const listPath = path.slice(0, -1);
            update(listPath, data[listPath[0]].filter((entry, index) => index !== path[path.length - 1]));
            if (onRemoved) onRemoved();
          }}>删除</button>`}
        </div>
      </div>

      <div className="grid c4" style=${{ marginTop: "12px" }}>
        <${Field} label="生命 hp"><${NumberField} value=${item.hp} onChange=${v => set("hp", v)} /><//>
        <${Field} label="攻击 attack"><${NumberField} value=${item.attack} onChange=${v => set("attack", v)} step=${0.5} /><//>
        <${Field} label="护甲 armor"><${NumberField} value=${item.armor ?? 0} onChange=${v => set("armor", v)} /><//>
        <${Field} label="攻击间隔 delay（秒）"><${NumberField} value=${item.delay} onChange=${v => set("delay", v)} step=${0.05} /><//>
        <${Field} label="射程 reach（1 = 一个战场宽度）"><${NumberField} value=${item.reach} onChange=${v => set("reach", v)} step=${0.01} /><//>
        <${Field} label="移速 speed（1000 = 每秒一宽）"><${NumberField} value=${item.speed} onChange=${v => set("speed", v)} step=${5} /><//>
        <${Field} label="造价 cost"><${NumberField} value=${item.cost ?? 0} onChange=${v => set("cost", v)} /><//>
        <${Field} label="法力上限 maxMana"><${NumberField} value=${item.maxMana ?? 0} onChange=${v => set("maxMana", v)} /><//>
        ${optional("startMana", "初始法力 startMana")}
        ${optional("manaRegen", "每秒回蓝 manaRegen", 0.5)}
        ${optional("manaGain", "命中回蓝 manaGain")}
        ${kind === "enemy" ? optional("leakDamage", "漏敌扣耐久 leakDamage") : null}
        <${Field} label="职业图标 icon">
          <${Select} value=${item.icon || "swords"} onChange=${v => set("icon", v)} options=${ICONS.map(v => ({ value: v, label: v }))} />
        <//>
        <${Field} label="弹道特效 projectile">
          <${Select} value=${item.projectile || "strike"} onChange=${v => set("projectile", v)} options=${PROJECTILES.map(v => ({ value: v, label: v }))} />
        <//>
        ${kind === "enemy" ? html`<${Field} label="复用造型 sprite" hint="留空按 id 找；新版敌军复用旧图集造型">
          <${Select} value=${item.sprite || ""} onChange=${v => (v ? set("sprite", v) : remove([...path, "sprite"]))}
            options=${[{ value: "", label: "未设置" }, ...["raider", "wolf", "shaman", "brute", "warlord"].map(v => ({ value: v, label: v }))]} />
        <//>` : null}
      </div>

      <div className="grid c2" style=${{ marginTop: "10px" }}>
        <${Field} label="职业定位 role"><input value=${item.role || ""} onChange=${e => set("role", e.target.value)} /><//>
        <${Field} label="天赋名 talent"><input value=${item.talent || ""} onChange=${e => set("talent", e.target.value)} /><//>
        <${Field} label="描述 description"><textarea rows="2" value=${item.description || ""} onChange=${e => set("description", e.target.value)} /><//>
      </div>

      <div className="mech-title">技能（统一在技能库维护）</div>
      <div className="subcard">
        <div className="subcard-head">
          <h4>已分配技能</h4>
          <span className="badge">${assigned.length}</span>
        </div>
        ${assigned.length
          ? html`<div className="skill-list">
              ${assigned.map(entry => html`<div className="skill-row" key=${entry.id}>
                <div className="skill-row-main">
                  <b>${entry.skill ? entry.skill.name : entry.id}</b>
                  <code>${entry.id}</code>
                  ${entry.skill ? html`<span className="badge">${(SKILL_KINDS[entry.skill.kind || "active"] || { label: entry.skill.kind }).label}</span>` : html`<span className="badge red">技能库缺失</span>`}
                </div>
                <small>${skillSummary(entry.skill)}</small>
                <button className="clear" title="解除关联" onClick=${() => setSkills(assigned.filter(other => other.id !== entry.id).map(other => other.id))}>×</button>
              </div>`)}
            </div>`
          : html`<p className="lead" style=${{ margin: "0 0 8px" }}>还没有分配技能。机制类技能（盾墙、连珠箭等）也在技能库中，关联后引擎按 kind 自动结算。</p>`}
        <div className="grid c2">
          <${Field} label="关联技能" hint="一个单位可以挂多个技能，同一类只有最后一个生效">
            <select value="" onChange=${e => {
              const id = e.target.value;
              if (id) setSkills([...(item.skills || []), id]);
            }}>
              <option value="">＋ 从技能库选择</option>
              ${skillList.filter(skill => !(item.skills || []).includes(skill.id)).map(skill => html`
                <option key=${skill.id} value=${skill.id}>${skill.name}（${(SKILL_KINDS[skill.kind || "active"] || {}).label || "技能"}）</option>`)}
            </select>
          <//>
          <div className="skill-brief">技能的数值、类型与属性引用都在「技能库」页修改，这里只负责分配。</div>
        </div>
      </div>
    </article>`;
  }

  // ---------------- 技能详情弹窗 ----------------
  // 表格里的技能 tag 点开这个弹窗，可以直接改技能；也可以跳到技能库查看上下文。
  function SkillDetailModal({ skill, path, data, update, remove, onClose, onEdit }) {
    const owners = [...(data.units || []), ...(data.elites || []), data.champion].filter(Boolean)
      .filter(owner => Array.isArray(owner.skills) && owner.skills.includes(skill.id))
      .map(owner => owner.name || owner.id);
    return html`<div className="modal-mask" onClick=${onClose}>
      <div className="modal modal-edit" onClick=${event => event.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-title">
            <h3>${skill.name || "未命名技能"}</h3>
            <code>${skill.id}</code>
            <span className="badge">${(SKILL_KINDS[skill.kind || "active"] || { label: skill.kind }).label}</span>
          </div>
          <button className="clear" title="关闭" onClick=${onClose}>×</button>
        </div>
        <${SkillEditor} skill=${skill} path=${path} update=${update} remove=${remove} enemies=${data.enemies || []} allies=${alliesOf(data)} />
        <div className="modal-foot">
          <span className="modal-linked">关联单位：${owners.length ? owners.join("、") : "无"}</span>
          <div className="chips">
            <button onClick=${onClose}>关闭</button>
            <button className="primary" onClick=${() => onEdit(skill.id)}>到技能库编辑</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  // ---------------- 各页 ----------------
  function UnitsPage({ data, update, remove, kind, onOpenSkill }) {
    const listPath = [kind === "champion" ? "champion" : kind === "elite" ? "elites" : kind === "enemy" ? "enemies" : "units"];
    const list = kind === "champion" ? [data.champion] : data[listPath[0]] || [];
    const [open, setOpen] = useRoutedIndex(list);
    // 弹窗记技能库索引而不是对象，这样在弹窗里改 id / 参数时展示的是最新数据。
    const [skillModal, setSkillModal] = useState(-1);
    const [copiedName, setCopiedName] = useState("");
    useEffect(() => { setSkillModal(-1); }, [kind]);
    const title = kind === "enemy" ? "敌军" : kind === "elite" ? "精英兵种" : kind === "champion" ? "首领模板" : "普通兵种";
    const add = () => {
      const base = { id: "new-unit", name: "新兵种", role: "自定义定位", talent: "新天赋", description: "描述", hp: 100, attack: 10, armor: 0, reach: 0.07, speed: 300, delay: 1.5, maxMana: 0, cost: 40, icon: "swords", projectile: "strike" };
      const list2 = list.slice();
      let id = base.id;
      let index = 2;
      while (list2.some(item => item.id === id)) id = base.id + "-" + index++;
      update(listPath, [...list2, Object.assign(clone(base), { id, name: "新兵种 " + index })]);
      setOpen(list2.length);
    };
    const [query, setQuery] = useState("");
    const [roleFilter, setRoleFilter] = useState("");
    const [costMin, setCostMin] = useState("");
    const [costMax, setCostMax] = useState("");
    const roles = [...new Set(list.map(entry => entry.role).filter(Boolean))];
    const skillList = data.skills || [];
    // 职业与阵营都来自 bonds（按 kind 区分），表格里直接改，改完即写回对应兵种字段。
    const bondOptions = label => (data.bonds || []).filter(bond => bond.kind === label);
    const fieldPath = (index, key) => kind === "champion" ? ["champion", key] : [listPath[0], index, key];
    // 首领是单个对象，路径与列表不同；其余分类按 [列表, 行号] 定位。
    const skillPath = index => kind === "champion" ? ["champion", "skills"] : [listPath[0], index, "skills"];
    const skillsOf = entry => (Array.isArray(entry.skills) ? entry.skills : [])
      .map(id => skillList.find(skill => skill.id === id)).filter(Boolean);
    // 名称按包含匹配（同时匹配 id），定位精确匹配，造价按闭区间过滤；敌军这一列是漏敌耐久。
    const filtered = useMemo(() => list
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => {
        const keyword = query.trim().toLowerCase();
        if (keyword && !(entry.name || "").toLowerCase().includes(keyword) && !(entry.id || "").toLowerCase().includes(keyword)) return false;
        if (roleFilter && entry.role !== roleFilter) return false;
        const cost = kind === "enemy" ? (entry.leakDamage ?? 5) : (entry.cost ?? 0);
        if (costMin !== "" && cost < Number(costMin)) return false;
        if (costMax !== "" && cost > Number(costMax)) return false;
        return true;
      }), [list, query, roleFilter, costMin, costMax, kind]);
    const resetFilters = () => { setQuery(""); setRoleFilter(""); setCostMin(""); setCostMax(""); };
    const item = open >= 0 ? list[open] : null;

    if (item) {
      return html`<div>
        <div className="detail-bar">
          <button onClick=${() => setOpen(-1)}>← 返回列表</button>
          <strong>${item.name}</strong>
          <code>${item.id}</code>
          ${item.elite ? html`<span className="badge gold">精英</span>` : null}
        </div>
        <${UnitCard} item=${item} kind=${kind === "champion" ? "champion" : kind === "enemy" ? "enemy" : item.elite ? "elite" : "unit"}
          path=${kind === "champion" ? ["champion"] : [listPath[0], open]}
          data=${data} update=${update} remove=${remove} onRemoved=${() => setOpen(-1)} />
      </div>`;
    }

    return html`<div>
      ${kind === "elite" ? html`<div className="banner">精英兵种与普通兵种共用随机招募池，可以重复招募。战争修女是开局自带单位。</div>` : null}
      ${kind === "champion" ? html`<div className="banner">凛冬统领是独立模板，目前不进随机招募池，只用于图鉴/作战手册展示。</div>` : null}
      ${kind === "unit" ? html`<div className="banner warn">新增兵种除了数值，还要补 <code>art/&lt;id&gt;-model.png</code> 全身模型，并在 <code>battlefield.js</code> 的 <code>modelTypes</code> 里注册，否则战场上会退回旧图集兜底。</div>` : null}
      <div className="panel">
        <h2>${title} <span className="badge">${list.length}</span></h2>
        <p className="lead">表格展示常用数值，点任意一行（或「详情」）查看大图并编辑全部字段。</p>
        <div className="filters">
          <${Field} label="名称模糊查询">
            <input value=${query} placeholder="输入名称或 ID" onChange=${e => setQuery(e.target.value)} />
          <//>
          <${Field} label="定位">
            <select value=${roleFilter} onChange=${e => setRoleFilter(e.target.value)}>
              <option value="">全部定位</option>
              ${roles.map(value => html`<option key=${value} value=${value}>${value}</option>`)}
            </select>
          <//>
          <${Field} label=${kind === "enemy" ? "漏敌耐久下限" : "造价下限"}>
            <input type="number" min="0" value=${costMin} placeholder="不限" onChange=${e => setCostMin(e.target.value)} />
          <//>
          <${Field} label=${kind === "enemy" ? "漏敌耐久上限" : "造价上限"}>
            <input type="number" min="0" value=${costMax} placeholder="不限" onChange=${e => setCostMax(e.target.value)} />
          <//>
          <button onClick=${resetFilters}>清空筛选</button>
          <span className="badge">${filtered.length} / ${list.length}</span>
        </div>
        ${kind === "champion" ? null : html`<button className="primary" style=${{ marginTop: "10px" }} onClick=${add}>＋ 新增</button>`}
      </div>
      <div className="panel" style=${{ padding: 0 }}>
        <div className="table-wrap">
          <table className="models">
            <thead><tr>
              <th>模型</th><th>名称 / ID</th><th>定位</th><th>职业</th><th>阵营</th>
              <th className="num">生命</th><th className="num">攻击</th><th className="num">护甲</th>
              <th className="num">攻击速度</th><th className="num">每秒伤害</th><th className="num">射程</th>
              <th className="num">${kind === "enemy" ? "漏敌耐久" : "造价"}</th>
              <th>技能</th><th></th>
            </tr></thead>
            <tbody>
              ${filtered.map(({ entry, index }) => html`<tr key=${(entry.id || "row") + index} className="clickable" onClick=${() => setOpen(index)}>
                <td><${UnitArt} id=${entry.id} /></td>
                <td>
                  <div className="cell-title">
                    ${entry.name || "未命名"}${entry.elite ? html`<span className="badge gold">精英</span>` : null}
                    <button className=${"copy-name" + (copiedName === entry.name ? " done" : "")}
                      title=${copiedName === entry.name ? "已复制" : "复制名称"}
                      onClick=${event => {
                        event.stopPropagation();
                        copyText(entry.name || entry.id || "").then(() => {
                          setCopiedName(entry.name);
                          setTimeout(() => setCopiedName(""), 1200);
                        }).catch(() => {});
                      }}>
                      ${copiedName === entry.name
                        ? html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.4 4.4L19 7" /></svg>`
                        : html`<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></svg>`}
                    </button>
                  </div>
                  <code>${entry.id}</code>
                </td>
                <td>${entry.role || "-"}</td>
                <td onClick=${event => event.stopPropagation()}>
                  <select className="bond-select" value=${entry.profession || ""}
                    onChange=${event => update(fieldPath(index, "profession"), event.target.value)}>
                    <option value="">未设置</option>
                    ${bondOptions("职业").map(bond => html`<option key=${bond.id} value=${bond.id}>${bond.name}</option>`)}
                  </select>
                </td>
                <td onClick=${event => event.stopPropagation()}>
                  <select className="bond-select" value=${entry.faction || ""}
                    onChange=${event => update(fieldPath(index, "faction"), event.target.value)}>
                    <option value="">未设置</option>
                    ${bondOptions("阵营").map(bond => html`<option key=${bond.id} value=${bond.id}>${bond.name}</option>`)}
                  </select>
                </td>
                <td className="num">${entry.hp}</td>
                <td className="num">${entry.attack}</td>
                <td className="num">${entry.armor ?? 0}</td>
                <td className="num" title=${"攻击间隔 " + entry.delay + " 秒"}>${entry.delay > 0 ? (1 / entry.delay).toFixed(2) : "-"} 次/秒</td>
                <td className="num">${entry.delay > 0 ? (entry.attack / entry.delay).toFixed(2) : "-"}</td>
                <td className="num">${entry.reach}</td>
                <td className="num">${kind === "enemy" ? (entry.leakDamage ?? 5) : (entry.cost ?? "-")}</td>
                <td onClick=${event => event.stopPropagation()}>
                  <div className="chips">
                    ${skillsOf(entry).length
                      ? skillsOf(entry).map(skill => html`
                          <span key=${skill.id} className="badge skill-tag" title="点击查看并编辑技能"
                            onClick=${event => {
                              event.stopPropagation();
                              setSkillModal(skillList.findIndex(entry => entry.id === skill.id));
                            }}>
                            ${skill.name} · ${(SKILL_KINDS[skill.kind || "active"] || { short: "?" }).short}
                            <button className="tag-x" title="取消关联" onClick=${event => {
                              event.stopPropagation();
                              update(skillPath(index), (entry.skills || []).filter(id => id !== skill.id));
                            }}>×</button>
                          </span>`)
                      : html`<span className="badge">无</span>`}
                  </div>
                  <select className="skill-select" value="" onChange=${event => {
                    const id = event.target.value;
                    if (!id) return;
                    update(skillPath(index), [...(entry.skills || []), id]);
                  }}>
                    <option value="">＋ 关联技能</option>
                    ${skillList.filter(skill => !(entry.skills || []).includes(skill.id)).map(skill => html`
                      <option key=${skill.id} value=${skill.id}>${skill.name}（${(SKILL_KINDS[skill.kind || "active"] || {}).label || "技能"}）</option>`)}
                  </select>
                </td>
                <td className="row-actions"><button onClick=${event => { event.stopPropagation(); setOpen(index); }}>详情</button></td>
              </tr>`)}
            </tbody>
          </table>
        </div>
        ${filtered.length ? null : html`<div className="banner warn" style=${{ margin: "12px" }}>${list.length ? "没有符合筛选条件的记录，试试清空筛选。" : "这个分类还没有数据，点上面的「新增」加一个。"}</div>`}
      </div>
      ${skillModal >= 0 && skillList[skillModal] ? html`<${SkillDetailModal} skill=${skillList[skillModal]} path=${["skills", skillModal]}
        data=${data} update=${update} remove=${remove}
        onClose=${() => setSkillModal(-1)}
        onEdit=${id => { setSkillModal(-1); if (onOpenSkill) onOpenSkill(id); }} />` : null}
    </div>`;
  }

  // ---------------- 技能库 ----------------
  function SkillsPage({ data, update, remove, focusSkill }) {
    const list = data.skills || [];
    // 从兵种表格的弹窗跳过来时直接打开对应技能详情。
    const focusIndex = focusSkill ? list.findIndex(entry => entry.id === focusSkill) : -1;
    const [open, setOpen] = useRoutedIndex(list);
    const owners = [...(data.units || []), ...(data.elites || []), data.champion].filter(Boolean);
    const skill = open >= 0 ? list[open] : null;
    const linkedOwners = id => owners.filter(owner => Array.isArray(owner.skills) && owner.skills.includes(id));
    const add = () => {
      const base = {
        id: "new-skill", name: "新技能", kind: "active", icon: "bless", cost: 40, cooldown: 6, radius: 0.3, heal: 0.1,
        description: "技能说明", buff: { id: "new-buff", name: "增益", icon: "bless", duration: 4, attack: 0.1, detail: "攻击 +10%" }
      };
      let id = base.id;
      let index = 2;
      while (list.some(item => item.id === id)) id = base.id + "-" + index++;
      update(["skills"], [...list, Object.assign(clone(base), { id, name: "新技能 " + index })]);
      setOpen(list.length);
    };
    // 删除技能时同步清掉兵种上的引用，避免留下悬空关联。
    const removeSkill = index => {
      const removed = list[index];
      if (!removed) return;
      const next = clone(data);
      next.skills = next.skills.filter((item, i) => i !== index);
      for (const owner of [...(next.units || []), ...(next.elites || []), next.champion]) {
        if (!owner) continue;
        if (Array.isArray(owner.skills)) owner.skills = owner.skills.filter(id => id !== removed.id);
        if (owner.skills && !owner.skills.length) delete owner.skills;
      }
      update(null, next);
      setOpen(-1);
    };

    if (skill) {
      const linked = linkedOwners(skill.id).map(owner => owner.name || owner.id);
      return html`<div>
        <div className="detail-bar">
          <button onClick=${() => setOpen(-1)}>← 返回列表</button>
          <strong>${skill.name}</strong><code>${skill.id}</code>
          <button className="danger" style=${{ marginLeft: "auto" }} onClick=${() => removeSkill(open)}>删除技能</button>
        </div>
        <article className="panel unit-card">
          <${SkillEditor} skill=${skill} path=${["skills", open]} update=${update} remove=${remove} enemies=${data.enemies || []} allies=${alliesOf(data)} />
        </article>
        <div className="panel">
          <h2>关联单位 <span className="badge">${linked.length}</span></h2>
          <p className="lead">${linked.length ? linked.join("、") : "还没有单位关联这个技能，到兵种表格的「技能」列里选一下即可。"}</p>
        </div>
      </div>`;
    }

    return html`<div>
      <div className="panel">
        <h2>技能库 <span className="badge">${list.length}</span></h2>
        <p className="lead">主动技与被动机制统一在这里维护：kind 决定结算方式，params 里的数值可以引用单位属性（例如盾墙的抵挡值取护甲）。兵种表格的「技能」列负责分配，一个技能可以被多个兵种复用。</p>
        <button className="primary" onClick=${add}>＋ 新增技能</button>
      </div>
      <div className="panel" style=${{ padding: 0 }}>
        <div className="table-wrap">
          <table className="models">
            <thead><tr>
              <th>名称 / ID</th><th>类型</th><th>图标</th><th className="num">耗蓝</th><th className="num">冷却</th>
              <th>效果</th><th>关联单位</th><th></th>
            </tr></thead>
            <tbody>
              ${list.map((entry, index) => {
                const kind = entry.kind || "active";
                const meta = SKILL_KINDS[kind] || { label: kind, short: kind };
                const linked = linkedOwners(entry.id).map(owner => owner.name || owner.id);
                return html`<tr key=${(entry.id || "skill") + index} className="clickable" onClick=${() => setOpen(index)}>
                  <td><div className="cell-title">${entry.name || "未命名"}</div><code>${entry.id}</code></td>
                  <td><span className="badge">${meta.label}</span></td>
                  <td><span className="badge">${entry.icon || "bless"}</span></td>
                  <td className="num">${kind === "active" ? (entry.cost ?? 0) : (entry.params ? entry.params.cost ?? 0 : "-")}</td>
                  <td className="num">${kind === "active" ? (entry.cooldown ?? 0) + "s" : "-"}</td>
                  <td>${skillSummary(entry)}</td>
                  <td>${linked.length ? linked.join("、") : "-"}</td>
                  <td className="row-actions"><button onClick=${event => { event.stopPropagation(); setOpen(index); }}>详情</button></td>
                </tr>`;
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function EffectEditor({ effect, path, update, keys }) {
    return html`<div className="grid c4">
      ${keys.map(([key, label, step]) => html`
        <${Field} key=${key} label=${label}>
          <${NumberField} value=${effect ? effect[key] : 0} min=${-1000} step=${step} onChange=${v => update([...path, key], v)} />
        <//>`)}
    </div>`;
  }

  function TalentsPage({ data, update }) {
    const list = data.talents || [];
    const [open, setOpen] = useRoutedIndex(list);
    const talent = open >= 0 ? list[open] : null;
    const summary = effect => {
      if (!effect) return "无效果";
      const parts = [];
      if (Number.isFinite(effect.gold)) parts.push("金币 +" + effect.gold);
      if (Number.isFinite(effect.hp)) parts.push("生命 +" + Math.round(effect.hp * 100) + "%");
      if (Number.isFinite(effect.attack)) parts.push("攻击 +" + Math.round(effect.attack * 100) + "%");
      return Object.entries(effect).map(([key,value])=>key+" "+value).join("，") || "无效果";
    };

    if (talent) {
      return html`<div>
        <div className="detail-bar">
          <button onClick=${() => setOpen(-1)}>← 返回列表</button>
          <strong>${talent.name}</strong><code>${talent.id}</code>
        </div>
        <article className="panel unit-card">
          <div className="grid c3">
            <${Field} label="名称 name"><input value=${talent.name || ""} onChange=${e => update(["talents", open, "name"], e.target.value)} /><//>
            <${Field} label="id"><input value=${talent.id || ""} onChange=${e => update(["talents", open, "id"], e.target.value.trim())} /><//>
            <${Field} label="图标 icon"><${Select} value=${talent.icon || "spark"} onChange=${v => update(["talents", open, "icon"], v)} options=${ICONS.map(v => ({ value: v, label: v }))} /><//>
          </div>
          <div className="grid c2" style=${{ marginTop: "8px" }}>
            <${Field} label="描述 description"><textarea rows="2" value=${talent.description || ""} onChange=${e => update(["talents", open, "description"], e.target.value)} /><//>
          </div>
          <div className="mech-title">效果 effect</div>
          <${EffectEditor} effect=${talent.effect} path=${["talents", open, "effect"]} update=${update}
            keys=${[["gold","战斗金币",1],["hp","生命比例",0.01],["attack","攻击比例",0.01],["armor","护甲",1],["haste","攻速比例",0.01],["speed","移速比例",0.01],["mana","法力上限",1],["startMana","额外初始法力",1],["manaRegen","每秒回蓝",0.1],["healing","治疗比例",0.01],["postHeal","战后治疗比例",0.01],["postMana","战后回蓝",1],["discount","招募折扣",0.01],["meleeHp","近战生命比例",0.01],["meleeArmor","近战护甲",1],["meleeSpeed","近战移速比例",0.01],["rangedSpeed","远程移速比例",0.01],["skirmish","游击伤害比例",0.01],["summonHp","召唤生命比例",0.01],["summonAttack","召唤攻击比例",0.01],["eliteCap","精英上限（0不限）",1]]} />
        </article>
      </div>`;
    }

    return html`<div>
      <div className="panel">
        <h2>指挥官天赋 <span className="badge">${list.length}</span></h2>
        <p className="lead">开局与第 5、10 步后随机三选一。effect 可填负值，比例 0.1 代表 10%。</p>
      </div>
      <div className="panel" style=${{ padding: 0 }}>
        <div className="table-wrap">
          <table className="models">
            <thead><tr><th>名称 / ID</th><th>图标</th><th>效果</th><th>描述</th><th></th></tr></thead>
            <tbody>
              ${list.map((entry, index) => html`<tr key=${(entry.id || "talent") + index} className="clickable" onClick=${() => setOpen(index)}>
                <td><div className="cell-title">${entry.name || "未命名"}</div><code>${entry.id}</code></td>
                <td><span className="badge">${entry.icon || "spark"}</span></td>
                <td>${summary(entry.effect)}</td>
                <td className="desc">${entry.description || "-"}</td>
                <td className="row-actions"><button onClick=${event => { event.stopPropagation(); setOpen(index); }}>详情</button></td>
              </tr>`)}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function TechsPage({ data, update }) {
    const list = data.techs || [];
    const [open, setOpen] = useRoutedIndex(list);
    const tech = open >= 0 ? list[open] : null;
    const summary = effect => {
      if (!effect) return "无效果";
      const parts = [];
      if (Number.isFinite(effect.attack)) parts.push("攻击 +" + Math.round(effect.attack * 100) + "%");
      if (Number.isFinite(effect.hp)) parts.push("生命 +" + Math.round(effect.hp * 100) + "%");
      if (Number.isFinite(effect.damage)) parts.push("每跳 " + effect.damage + " 伤害");
      if (Number.isFinite(effect.interval)) parts.push("每 " + effect.interval + " 秒");
      if (Number.isFinite(effect.manaRegen)) parts.push("回蓝 +" + effect.manaRegen);
      return parts.join("，") || "无效果";
    };

    if (tech) {
      return html`<div>
        <div className="detail-bar">
          <button onClick=${() => setOpen(-1)}>← 返回列表</button>
          <strong>${tech.name}</strong><code>${tech.id}</code>
        </div>
        <article className="panel unit-card">
          <div className="grid c4">
            <${Field} label="名称 name"><input value=${tech.name || ""} onChange=${e => update(["techs", open, "name"], e.target.value)} /><//>
            <${Field} label="id"><input value=${tech.id || ""} onChange=${e => update(["techs", open, "id"], e.target.value.trim())} /><//>
            <${Field} label="分类 category"><input value=${tech.category || ""} onChange=${e => update(["techs", open, "category"], e.target.value)} /><//>
            <${Field} label="初始价格 cost"><${NumberField} value=${tech.cost ?? 0} onChange=${v => update(["techs", open, "cost"], v)} /><//>
            <${Field} label="等级上限 max"><${NumberField} value=${tech.max ?? 1} onChange=${v => update(["techs", open, "max"], v)} /><//>
            <${Field} label="图标 icon"><${Select} value=${tech.icon || "swords"} onChange=${v => update(["techs", open, "icon"], v)} options=${ICONS.map(v => ({ value: v, label: v }))} /><//>
          </div>
          <div className="grid c2" style=${{ marginTop: "8px" }}>
            <${Field} label="描述 description"><textarea rows="2" value=${tech.description || ""} onChange=${e => update(["techs", open, "description"], e.target.value)} /><//>
          </div>
          <div className="mech-title">每级效果 effect</div>
          <${EffectEditor} effect=${tech.effect} path=${["techs", open, "effect"]} update=${update}
            keys=${[["attack", "攻击加成 attack", 0.01], ["hp", "生命加成 hp", 0.01], ["damage", "每跳伤害 damage", 1], ["interval", "触发间隔 interval（秒）", 0.5], ["manaRegen", "回蓝加成 manaRegen", 0.5]]} />
        </article>
      </div>`;
    }

    return html`<div>
      <div className="panel">
        <h2>商店科技 <span className="badge">${list.length}</span></h2>
        <p className="lead">effect 里的数值都是「每级」增量。价格 = cost + 已购等级 × 商店的 techPriceStep。</p>
      </div>
      <div className="panel" style=${{ padding: 0 }}>
        <div className="table-wrap">
          <table className="models">
            <thead><tr>
              <th>名称 / ID</th><th>分类</th><th className="num">初始价格</th><th className="num">等级上限</th>
              <th>每级效果</th><th>描述</th><th></th>
            </tr></thead>
            <tbody>
              ${list.map((entry, index) => html`<tr key=${(entry.id || "tech") + index} className="clickable" onClick=${() => setOpen(index)}>
                <td><div className="cell-title">${entry.name || "未命名"}</div><code>${entry.id}</code></td>
                <td>${entry.category || "-"}</td>
                <td className="num">${entry.cost ?? 0}</td>
                <td className="num">${entry.max ?? 1}</td>
                <td>${summary(entry.effect)}</td>
                <td className="desc">${entry.description || "-"}</td>
                <td className="row-actions"><button onClick=${event => { event.stopPropagation(); setOpen(index); }}>详情</button></td>
              </tr>`)}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function RoutePage({ data, update }) {
    const route = data.route || {};
    const set = key => value => update(["route", key], value);
    const themes = data.routeThemes || [];
    const [openTheme, setOpenTheme] = useRoutedIndex(themes);
    const theme = openTheme >= 0 ? themes[openTheme] : null;
    const steps = (data.config && data.config.routeSteps) || 15;
    const rows = useMemo(() => {
      const list = [];
      for (let depth = 1; depth <= steps; depth += 1) {
        const stronghold = route.strongholdEvery > 0 && depth % route.strongholdEvery === 0;
        const base = (stronghold ? route.strongholdBase : route.normalBase) + Math.floor(depth * (stronghold ? route.strongholdPerDepth : route.normalPerDepth));
        list.push({
          depth, stronghold,
          min: base, max: base + Math.max(1, route.randomExtra) - 1,
          elite: stronghold ? Math.ceil(base * route.strongholdEliteShare) : (depth >= route.eliteFromDepth ? 1 : 0),
          scale: 1 + (depth - 1) * route.hpPerDepth,
          reward: route.rewardBase + depth * route.rewardPerDepth + (stronghold ? route.strongholdReward : 0)
        });
      }
      return list;
    }, [route.strongholdEvery, route.normalBase, route.normalPerDepth, route.strongholdBase, route.strongholdPerDepth,
        route.randomExtra, route.strongholdEliteShare, route.eliteFromDepth, route.hpPerDepth,
        route.rewardBase, route.rewardPerDepth, route.strongholdReward, steps]);

    const enemyIds = (data.enemies || []).map(enemy => enemy.id);
    return html`<div>
      <div className="panel">
        <h2>关卡生成规则</h2>
        <p className="lead">每条路线的节点在生成时按这套公式抽怪。改完这里再刷新游戏，新一局就会按新规则出怪。</p>
        <div className="grid c4">
          <${Field} label="攻坚间隔 strongholdEvery" hint="每逢第 N 步是攻坚节点"><${NumberField} value=${route.strongholdEvery ?? 5} onChange=${set("strongholdEvery")} /><//>
          <${Field} label="普通基础兵力 normalBase"><${NumberField} value=${route.normalBase ?? 3} onChange=${set("normalBase")} /><//>
          <${Field} label="普通每深度增量 normalPerDepth"><${NumberField} value=${route.normalPerDepth ?? 0.55} onChange=${set("normalPerDepth")} step=${0.05} /><//>
          <${Field} label="攻坚基础兵力 strongholdBase"><${NumberField} value=${route.strongholdBase ?? 8} onChange=${set("strongholdBase")} /><//>
          <${Field} label="攻坚每深度增量 strongholdPerDepth"><${NumberField} value=${route.strongholdPerDepth ?? 0.9} onChange=${set("strongholdPerDepth")} step=${0.05} /><//>
          <${Field} label="随机额外兵力 randomExtra" hint="实际范围 0 ~ randomExtra-1"><${NumberField} value=${route.randomExtra ?? 3} onChange=${set("randomExtra")} /><//>
          <${Field} label="精英起始深度 eliteFromDepth"><${NumberField} value=${route.eliteFromDepth ?? 3} onChange=${set("eliteFromDepth")} /><//>
          <${Field} label="普通节点精英概率 eliteChance"><${NumberField} value=${route.eliteChance ?? 0.35} onChange=${set("eliteChance")} step=${0.05} /><//>
          <${Field} label="攻坚精英占比 strongholdEliteShare"><${NumberField} value=${route.strongholdEliteShare ?? 0.25} onChange=${set("strongholdEliteShare")} step=${0.05} /><//>
          <${Field} label="每深度强度 hpPerDepth"><${NumberField} value=${route.hpPerDepth ?? 0.06} onChange=${set("hpPerDepth")} step=${0.01} /><//>
          <${Field} label="精英生命倍率 eliteHp"><${NumberField} value=${route.eliteHp ?? 1.65} onChange=${set("eliteHp")} step=${0.05} /><//>
          <${Field} label="精英攻击倍率 eliteAttack"><${NumberField} value=${route.eliteAttack ?? 1.2} onChange=${set("eliteAttack")} step=${0.05} /><//>
          <${Field} label="精英额外护甲 eliteArmor"><${NumberField} value=${route.eliteArmor ?? 1} onChange=${set("eliteArmor")} /><//>
          <${Field} label="基础奖励 rewardBase"><${NumberField} value=${route.rewardBase ?? 55} onChange=${set("rewardBase")} /><//>
          <${Field} label="每深度奖励 rewardPerDepth"><${NumberField} value=${route.rewardPerDepth ?? 15} onChange=${set("rewardPerDepth")} /><//>
          <${Field} label="攻坚额外奖励 strongholdReward"><${NumberField} value=${route.strongholdReward ?? 35} onChange=${set("strongholdReward")} /><//>
        </div>
      </div>

      <div className="panel">
        <h2>按当前公式估算的关卡</h2>
        <table>
          <thead><tr><th>步数</th><th>类型</th><th className="num">敌人数</th><th className="num">精英</th><th className="num">强度系数</th><th className="num">奖励金币</th></tr></thead>
          <tbody>
            ${rows.map(row => html`<tr key=${row.depth} className=${row.stronghold ? "stronghold" : ""}>
              <td>第 ${row.depth} 步</td>
              <td>${row.stronghold ? "攻坚" : "普通"}</td>
              <td className="num">${row.min}${row.max > row.min ? " ~ " + row.max : ""}</td>
              <td className="num">${row.elite ? row.elite + (row.stronghold ? "" : "（随机）") : "-"}</td>
              <td className="num">×${row.scale.toFixed(2)}</td>
              <td className="num">${row.reward}</td>
            </tr>`)}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>路线主题 <span className="badge">${themes.length}</span></h2>
        <p className="lead">每次结算从主题里随机抽 3 条。types 是这条路的敌军池，前几名会优先铺满；点一行进入详情编辑。</p>
      </div>
      ${theme ? html`<div>
        <div className="detail-bar">
          <button onClick=${() => setOpenTheme(-1)}>← 返回列表</button>
          <strong>${theme.name}</strong><code>${theme.id}</code>
        </div>
        <article className="panel unit-card">
          <div className="grid c2">
            <${Field} label="名称 name"><input value=${theme.name || ""} onChange=${e => update(["routeThemes", openTheme, "name"], e.target.value)} /><//>
            <${Field} label="id"><input value=${theme.id || ""} onChange=${e => update(["routeThemes", openTheme, "id"], e.target.value.trim())} /><//>
          </div>
          <div className="grid c2" style=${{ marginTop: "8px" }}>
            <${Field} label="描述 description"><textarea rows="2" value=${theme.description || ""} onChange=${e => update(["routeThemes", openTheme, "description"], e.target.value)} /><//>
          </div>
          <div className="mech-title">敌军兵种池</div>
          <div className="chips">
            ${enemyIds.map(id => html`<span key=${id} className=${"chip" + ((theme.types || []).includes(id) ? " on" : "")}
              onClick=${() => update(["routeThemes", openTheme, "types"],
                (theme.types || []).includes(id) ? (theme.types || []).filter(t => t !== id) : [...(theme.types || []), id])}>${id}</span>`)}
          </div>
        </article>
      </div>` : html`<div className="panel" style=${{ padding: 0 }}>
        <div className="table-wrap">
          <table className="models">
            <thead><tr><th>名称 / ID</th><th>敌军兵种池</th><th>描述</th><th></th></tr></thead>
            <tbody>
              ${themes.map((entry, index) => html`<tr key=${(entry.id || "theme") + index} className="clickable" onClick=${() => setOpenTheme(index)}>
                <td><div className="cell-title">${entry.name || "未命名"}</div><code>${entry.id}</code></td>
                <td><div className="chips">${(entry.types || []).map(id => html`<span key=${id} className="badge">${id}</span>`)}</div></td>
                <td className="desc">${entry.description || "-"}</td>
                <td className="row-actions"><button onClick=${event => { event.stopPropagation(); setOpenTheme(index); }}>详情</button></td>
              </tr>`)}
            </tbody>
          </table>
        </div>
      </div>`}
    </div>`;
  }

  function GlobalPage({ data, update }) {
    const config = data.config || {};
    const shop = data.shop || {};
    const setConfig = key => value => update(["config", key], value);
    const setShop = key => value => update(["shop", key], value);
    const allyIds = [...(data.units || []), ...(data.elites || []), data.champion].filter(Boolean).map(item => item.id);
    const starting = config.starting || [];
    return html`<div>
      <div className="panel">
        <h2>全局规则 config</h2>
        <div className="grid c4">
          <${Field} label="远征总步数 routeSteps"><${NumberField} value=${config.routeSteps} onChange=${setConfig("routeSteps")} /><//>
          <${Field} label="刷新商店价格 rerollCost"><${NumberField} value=${config.rerollCost} onChange=${setConfig("rerollCost")} /><//>
          <${Field} label="同时选中上限 maxSelection"><${NumberField} value=${config.maxSelection} onChange=${setConfig("maxSelection")} /><//>
          <${Field} label="默认每秒回蓝 manaRegen"><${NumberField} value=${config.manaRegen} onChange=${setConfig("manaRegen")} step=${0.5} /><//>
          <${Field} label="开局金币 startGold"><${NumberField} value=${config.startGold} onChange=${setConfig("startGold")} /><//>
          <${Field} label="要塞初始耐久 fortHp"><${NumberField} value=${config.fortHp} onChange=${setConfig("fortHp")} /><//>
          <${Field} label="单场战斗上限 battleLimit（秒）"><${NumberField} value=${config.battleLimit} onChange=${setConfig("battleLimit")} /><//>
          <${Field} label="每轮可选路线数 branchCount"><${NumberField} value=${config.branchCount} onChange=${setConfig("branchCount")} /><//>
        </div>
      </div>

      <div className="panel">
        <h2>军需商店 shop</h2>
        <div className="grid c4">
          <${Field} label="兵种货位 troopSlots"><${NumberField} value=${shop.troopSlots} onChange=${setShop("troopSlots")} /><//>
          <${Field} label="科技/补给货位 supportSlots"><${NumberField} value=${shop.supportSlots} onChange=${setShop("supportSlots")} /><//>
          <${Field} label="科技涨价步长 techPriceStep"><${NumberField} value=${shop.techPriceStep} onChange=${setShop("techPriceStep")} /><//>
          <${Field} label="补给价格 supplyCost"><${NumberField} value=${shop.supplyCost} onChange=${setShop("supplyCost")} /><//>
          <${Field} label="补给回血比例 supplyHeal"><${NumberField} value=${shop.supplyHeal} onChange=${setShop("supplyHeal")} step=${0.05} /><//>
          <${Field} label="补给回蓝 supplyMana"><${NumberField} value=${shop.supplyMana} onChange=${setShop("supplyMana")} /><//>
        </div>
      </div>

      <div className="panel">
        <h2>开局部队 starting</h2>
        <p className="lead">只能填友军兵种 id。这里配错会在下方校验里报出来。</p>
        ${starting.map((entry, index) => html`<div className="grid c3" key=${index} style=${{ marginBottom: "8px" }}>
          <${Field} label=${"第 " + (index + 1) + " 项兵种"}>
            <${Select} value=${entry[0]} onChange=${v => update(["config", "starting", index, 0], v)}
              options=${allyIds.map(id => ({ value: id, label: id }))} />
          <//>
          <${Field} label="数量">
            <div className="row">
              <${NumberField} value=${entry[1]} onChange=${v => update(["config", "starting", index, 1], v)} />
              <button className="clear" title="移除" onClick=${() => update(["config", "starting"], starting.filter((item, i) => i !== index))}>×</button>
            </div>
          <//>
        </div>`)}
        <button onClick=${() => update(["config", "starting"], [...starting, [allyIds[0] || "guard", 1]])}>＋ 添加开局部队</button>
      </div>

      <div className="panel">
        <h2>旧版天赋耗蓝 talentCost</h2>
        <p className="lead">仅用于兼容旧存档：机制技能的耗蓝已经写进技能库的 params.cost，新数据不需要在这里配置。</p>
        <div className="grid c4">
          ${allyIds.map(id => html`<${Field} key=${id} label=${id}>
            <${OptionalNumber} value=${(data.talentCost || {})[id]} onChange=${v => update(["talentCost", id], v)} />
          <//>`)}
        </div>
      </div>
    </div>`;
  }


  function GrowthPage({ data, update }) {
    const p = data.progression || {};
    const fields = [
      ["augmentChoices", "天赋候选数"],
      ["campHeal", "营地治疗比例"],
      ["campMana", "营地回蓝比例"],
      ["campRepair", "营地修复耐久"],
      ["barracksDiscount", "军营价格倍率"],
      ["eventFortCost", "事件耐久代价"],
      ["eventGoldCost", "事件金币代价"],
      ["dangerScale", "危险属性倍率"],
      ["dangerReward", "危险奖励倍率"],
    ];
    return html`<div>
      <section className="panel">
        <h2>成长节点规则</h2>
        <div className="grid c3">
          ${fields.map(([key, label]) => html`<${Field} key=${key} label=${label}><${NumberField} value=${p[key]} step=${0.05} onChange=${(v) => update(["progression", key], v)} /><//>`)}
          <${Field} label="天赋选择深度，逗号分隔，0 为开局"
            ><input
              value=${(p.augmentDepths || []).join(",")}
              onChange=${(e) => update(["progression", "augmentDepths"], e.target.value.split(",").map(Number).filter(Number.isFinite))}
          /><//>
        </div>
        <h3>节点随机权重</h3>
        <div className="grid c3">
          ${["battle", "camp", "barracks", "danger", "event"].map((key) => html`<${Field} key=${key} label=${key}><${NumberField} value=${p.nodeWeights?.[key]} onChange=${(v) => update(["progression", "nodeWeights", key], v)} /><//>`)}
        </div>
      </section>
    </div>`;
  }


  const BOND_EFFECT_FIELDS = [
    ["hp", "生命比例", 0.01],
    ["attack", "攻击比例", 0.01],
    ["armor", "护甲", 1],
    ["haste", "攻速比例", 0.01],
    ["speed", "移速比例", 0.01],
    ["manaRegen", "每秒回蓝", 0.1],
    ["healing", "治疗比例", 0.01],
  ];
  function bondEffectText(effect) {
    return (
      Object.entries(effect || {})
        .filter(([, value]) => value !== 0)
        .map(([key, value]) => {
          const field = BOND_EFFECT_FIELDS.find((entry) => entry[0] === key);
          const amount = ["armor", "manaRegen"].includes(key) ? value : Math.round(value * 100) + "%";
          return (field?.[1] || key) + " " + (value > 0 ? "+" : "") + amount;
        })
        .join(" · ") || "无增益"
    );
  }

  function BondsPage({ data, update, kind }) {
    const list = (data.bonds || []).filter((bond) => bond.kind === kind);
    const [open, setOpen] = useRoutedIndex(list);
    const [query, setQuery] = useState("");
    const [error, setError] = useState("");
    const bond = list[open];
    const field = kind === "职业" ? "profession" : "faction";
    const title = kind === "职业" ? "职业管理" : "阵营羁绊";
    const owners = [...data.units, ...data.elites, data.champion, ...data.enemies].filter(Boolean);
    const linked = (id) => owners.filter((unit) => unit[field] === id);
    const add = () => {
      const base = kind === "职业" ? "new-profession" : "new-faction";
      let id = base,
        suffix = 2;
      while ((data.bonds || []).some((item) => item.id === id)) id = base + "-" + suffix++;
      update(
        ["bonds"],
        [...(data.bonds || []), { id, name: "新" + kind, kind, tiers: [{ count: 2, effect: { hp: 0.1 } }] }],
      );
      setOpen(list.length);
    };
    if (bond) {
      const index = data.bonds.indexOf(bond);
      const set = (key, value) => update(["bonds", index, key], value);
      const rename = (raw) => {
        const id = raw.trim();
        if (id === bond.id) return;
        if (!/^[a-z][a-z0-9_-]*$/.test(id) || data.bonds.some((item) => item !== bond && item.id === id)) {
          setError("ID 需以小写字母开头，且不能与现有职业或羁绊重复。");
          return;
        }
        // ID 是兵种关联键，改名时原子更新全部引用，避免保存后出现孤立职业或失效羁绊。
        const next = { ...data, bonds: data.bonds.map((item) => (item === bond ? { ...item, id } : item)) };
        const renameUnit = (unit) => (unit[field] === bond.id ? { ...unit, [field]: id } : unit);
        for (const key of ["units", "elites", "enemies"]) next[key] = data[key].map(renameUnit);
        next.champion = renameUnit(data.champion);
        update(null, next);
        navigateRoute(readRoute().page, id, true);
        setError("");
      };
      return html`<div>
        <div className="detail-bar">
          <button onClick=${() => setOpen(-1)}>返回表格</button><strong>${bond.name}</strong
          ><code>${bond.id}</code>
        </div>
        <section className="panel">
          ${error ? html`<div className="banner bad">${error}</div>` : null}
          <div className="grid c2">
            <${Field} label="名称"
              ><input type="text" value=${bond.name} onChange=${(e) => set("name", e.target.value)}
            /><//>
            <${Field} label="ID（离开输入框时更新关联单位）"
              ><input type="text" key=${bond.id} defaultValue=${bond.id} onBlur=${(e) => rename(e.target.value)}
            /><//>
          </div>
          <h3>档位效果</h3>
          ${bond.tiers.map(
            (tier, j) =>
              html`<div className="bond-tier" key=${j}>
                <div className="chips">
                  <${Field} label="不同兵种数量门槛"
                    ><${NumberField}
                      min=${1}
                      value=${tier.count}
                      onChange=${(v) => update(["bonds", index, "tiers", j, "count"], v)}
                  /><//>
                  <button
                    disabled=${bond.tiers.length <= 1}
                    onClick=${() =>
                      set(
                        "tiers",
                        bond.tiers.filter((_, i) => i !== j),
                      )}
                  >
                    删除档位
                  </button>
                </div>
                <${EffectEditor}
                  effect=${tier.effect}
                  path=${["bonds", index, "tiers", j, "effect"]}
                  update=${update}
                  keys=${BOND_EFFECT_FIELDS}
                />
              </div>`,
          )}
          <button
            onClick=${() => set("tiers", [...bond.tiers, { count: Math.max(...bond.tiers.map((t) => t.count)) + 1, effect: { hp: 0.1 } }])}
          >
            新增档位
          </button>
        </section>
        <section className="panel">
          <h2>关联单位（${linked(bond.id).length}）</h2>
          <div className="chips">
            ${linked(bond.id).map((unit) => html`<span className="badge" key=${unit.id}>${unit.name} · ${unit.id}</span>`)}
          </div>
        </section>
        <section className="panel">
          <button
            className="danger"
            disabled=${linked(bond.id).length > 0}
            title="有单位关联时，请先在单位详情中更换职业或阵营"
            onClick=${() => {
              if (!linked(bond.id).length) {
                update(
                  ["bonds"],
                  data.bonds.filter((item) => item !== bond),
                );
                setOpen(-1);
              }
            }}
          >
            删除此${kind}
          </button>
        </section>
      </div>`;
    }
    const filtered = list
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => (entry.name + " " + entry.id).toLowerCase().includes(query.toLowerCase()));
    return html`<div>
      <section className="panel">
        <h2>${title} <span className="badge">${list.length}</span></h2>
        <div className="filters">
          <${Field} label="搜索名称或 ID"
            ><input type="text" value=${query} onChange=${(e) => setQuery(e.target.value)} /><//
          ><button onClick=${add}>新增${kind}</button>
        </div>
      </section>
      <section className="panel table-wrap">
        <table className="models bonds-table">
          <thead>
            <tr>
              <th>名称</th>
              <th>ID</th>
              <th>激活门槛</th>
              <th>档位效果</th>
              <th>关联单位</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(
              ({ entry, index }) =>
                html`<tr key=${entry.id} className="clickable" onClick=${() => setOpen(index)}>
                  <td><div className="cell-title">${entry.name}</div></td>
                  <td><code>${entry.id}</code></td>
                  <td>${entry.tiers.map((t) => t.count).join(" / ")}</td>
                  <td className="desc">
                    ${entry.tiers.map((t) => html`<div key=${t.count}>${t.count} 种 · ${bondEffectText(t.effect)}</div>`)}
                  </td>
                  <td>${linked(entry.id).length}</td>
                  <td className="row-actions">
                    <button
                      onClick=${(e) => {
                        e.stopPropagation();
                        setOpen(index);
                      }}
                    >
                      详情
                    </button>
                  </td>
                </tr>`,
            )}${
              filtered.length
                ? null
                : html`<tr>
                    <td colspan="6">没有匹配的条目</td>
                  </tr>`
            }
          </tbody>
        </table>
      </section>
    </div>`;
  }


  const GEAR_FIELDS = [
    ["attack", "固定攻击", 1],
    ["attackRatio", "攻击比例", 0.01],
    ["hp", "固定生命", 1],
    ["hpRatio", "生命比例", 0.01],
    ["armor", "护甲", 0.1],
    ["mana", "法力上限", 1],
    ["haste", "攻速比例", 0.01],
    ["speed", "移速比例", 0.01],
    ["regen", "每秒回血", 0.1],
    ["manaRegen", "每秒回蓝", 0.1],
    ["manaOnHit", "命中回蓝", 0.1],
    ["healing", "治疗比例", 0.01],
    ["shield", "开场护盾", 1],
    ["crit", "暴击概率", 0.01],
    ["armorIgnore", "无视护甲比例", 0.01],
    ["lifesteal", "生命窃取比例", 0.01],
    ["thorns", "普攻反伤", 1],
    ["cooldownRate", "冷却计时加速", 0.01],
    ["splash", "普攻溅射比例", 0.01],
    ["slow", "命中减速比例", 0.01],
    ["killHeal", "击杀回血比例", 0.01],
  ];
  // 表格和详情共用 Hash 定位，机制参数保持数据驱动；编辑后仍走统一保存与校验流程。
  function EquipmentPage({ data, update }) {
    const e = React.createElement;
    const list = data.equipment || [],
      qualities = data.equipmentQualities || [];
    const [open, setOpen] = useRoutedIndex(list);
    const [query, setQuery] = useState("");
    const [quality, setQuality] = useState("");
    const [type, setType] = useState("");
    const item = list[open],
      qualityOf = (id) => qualities.find((q) => q.id === id);
    const field = (label, child, key = label) => e(Field, { label, key }, child);
    const input = (value, onChange) =>
      e("input", { type: "text", value, onChange: (event) => onChange(event.target.value) });
    const select = (value, options, onChange) => e(Select, { value, options, onChange });
    const options = (values) => values.map((value) => ({ value, label: value }));
    if (item) {
      const set = (key, value) => update(["equipment", open, key], value);
      return e(
        "div",
        null,
        e(
          "div",
          { className: "detail-bar" },
          e("button", { onClick: () => setOpen(-1) }, "返回装备表格"),
          e("strong", { style: { color: qualityOf(item.quality)?.color } }, item.name),
          e("code", null, item.id),
        ),
        e(
          "section",
          { className: "panel" },
          e(
            "div",
            { className: "grid c3" },
            field(
              "装备名称",
              input(item.name, (v) => set("name", v)),
            ),
            field(
              "ID",
              input(item.id, (v) => set("id", v)),
            ),
            field(
              "品质",
              select(
                item.quality,
                qualities.map((q) => ({ value: q.id, label: q.name })),
                (v) => set("quality", v),
              ),
            ),
            field(
              "类型",
              select(item.type, options(["武器", "防具", "饰品"]), (v) => set("type", v)),
            ),
            field("价格", e(NumberField, { value: item.cost, onChange: (v) => set("cost", v) })),
            field(
              "图标",
              select(item.icon, options(ICONS), (v) => set("icon", v)),
            ),
          ),
          field(
            "效果描述",
            e("textarea", {
              value: item.description,
              onChange: (event) => set("description", event.target.value),
            }),
          ),
          e("h3", null, "基础装备词条"),
          e(EffectEditor, {
            effect: item.effect,
            path: ["equipment", open, "effect"],
            update,
            keys: GEAR_FIELDS,
          }),
          item.mechanic &&
            e(
              "div",
              null,
              e("h3", null, "机制 · " + item.mechanic.id),
              e(
                "div",
                { className: "grid c3" },
                Object.entries(item.mechanic.params).map(([key, value]) =>
                  field(
                    key,
                    typeof value === "number"
                      ? e(NumberField, {
                          value,
                          step: 0.01,
                          onChange: (v) => update(["equipment", open, "mechanic", "params", key], v),
                        })
                      : input(value, (v) => update(["equipment", open, "mechanic", "params", key], v)),
                  ),
                ),
              ),
            ),
        ),
      );
    }
    const filtered = list
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item }) =>
          (!quality || item.quality === quality) &&
          (!type || item.type === type) &&
          (item.name + " " + item.id + " " + item.description).toLowerCase().includes(query.toLowerCase()),
      );
    return e(
      "div",
      null,
      e(
        "section",
        { className: "panel" },
        e("h2", null, "装备库 · " + list.length + " 件"),
        e(
          "div",
          { className: "filters" },
          field("搜索名称、ID 或效果", input(query, setQuery)),
          field(
            "品质",
            select(
              quality,
              [{ value: "", label: "全部品质" }, ...qualities.map((q) => ({ value: q.id, label: q.name }))],
              setQuality,
            ),
          ),
          field(
            "类型",
            select(type, [{ value: "", label: "全部类型" }, ...options(["武器", "防具", "饰品"])], setType),
          ),
        ),
      ),
      e(
        "section",
        { className: "panel table-wrap" },
        e(
          "table",
          { className: "models" },
          e(
            "thead",
            null,
            e(
              "tr",
              null,
              ["装备", "品质", "类型", "效果", "金币", "机制", "操作"].map((label) =>
                e("th", { key: label }, label),
              ),
            ),
          ),
          e(
            "tbody",
            null,
            filtered.map(({ item, index }) =>
              e(
                "tr",
                { key: item.id, className: "clickable", onClick: () => setOpen(index) },
                e(
                  "td",
                  null,
                  e(
                    "div",
                    { className: "cell-title", style: { color: qualityOf(item.quality)?.color } },
                    item.name,
                  ),
                  e("code", null, item.id),
                ),
                e("td", null, qualityOf(item.quality)?.name),
                e("td", null, item.type),
                e("td", { className: "desc" }, item.description),
                e("td", null, item.cost),
                e("td", null, item.mechanic?.id || "常规"),
                e(
                  "td",
                  { className: "row-actions" },
                  e(
                    "button",
                    {
                      onClick: (event) => {
                        event.stopPropagation();
                        setOpen(index);
                      },
                    },
                    "详情",
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
      e(
        "section",
        { className: "panel" },
        e("h2", null, "获取与穿戴规则"),
        e(
          "div",
          { className: "grid c3" },
          [
            ["slots", "单位装备槽"],
            ["shopSlots", "商店装备货位"],
            ["dropChance", "普通战斗掉落概率"],
          ].map(([key, label]) =>
            field(
              label,
              e(NumberField, {
                value: data.equipmentConfig?.[key],
                step: key === "dropChance" ? 0.05 : 1,
                onChange: (v) => update(["equipmentConfig", key], v),
              }),
            ),
          ),
        ),
        e("h3", null, "品质出现规则"),
        e(
          "div",
          { className: "grid c3" },
          qualities.map((q, index) =>
            e(
              "div",
              { key: q.id },
              e("b", { style: { color: q.color } }, q.name),
              [
                ["minDepth", "最低路线深度"],
                ["weight", "相对抽取权重"],
              ].map(([key, label]) =>
                field(
                  label,
                  e(NumberField, {
                    value: q[key],
                    step: 0.1,
                    onChange: (v) => update(["equipmentQualities", index, key], v),
                  }),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  function JsonPage({ data, update }) {
    const [text, setText] = useState(JSON.stringify(data, null, 2));
    const [error, setError] = useState("");
    useEffect(() => { setText(JSON.stringify(data, null, 2)); }, [data]);
    return html`<div className="panel">
      <h2>原始 JSON</h2>
      <p className="lead">适合批量替换。点「应用到编辑器」后还要点顶部「保存并同步」才会写进游戏。</p>
      ${error ? html`<div className="banner bad">${error}</div>` : null}
      <textarea className="json-area" spellCheck="false" value=${text} onChange=${e => setText(e.target.value)}></textarea>
      <div className="chips" style=${{ marginTop: "10px" }}>
        <button onClick=${() => {
          try {
            const parsed = parseData(text);
            update(null, normalize(parsed));
            setError("");
          } catch (err) {
            setError("解析失败：" + err.message);
          }
        }}>应用到编辑器</button>
        <button onClick=${() => { setText(JSON.stringify(data, null, 2)); setError(""); }}>还原显示</button>
      </div>
    </div>`;
  }

  function OverviewPage({ data, issues, overrideOn, dirty, shared, save, exportFile, resetOverride, revert, importFile }) {
    const counts = [
      ["普通兵种", (data.units || []).length],
      ["精英兵种", (data.elites || []).length],
      ["敌军", (data.enemies || []).length],
      ["技能", (data.skills || []).length],
      ["科技", (data.techs || []).length],
      ["路线主题", (data.routeThemes || []).length],
      ["远征步数", (data.config && data.config.routeSteps) || 0]
    ];
    return html`<div>
      <div className="panel">
        <h2>数据同步</h2>
        <p className="lead">
          当前生效来源：<b>${overrideOn ? "本浏览器的后台保存（localStorage 覆盖）" : "game-data.js 文件"}</b>
          ${dirty ? html`<span className="badge gold" style=${{ marginLeft: "8px" }}>有未保存修改</span>` : html`<span className="badge green" style=${{ marginLeft: "8px" }}>已同步</span>`}
        </p>
        ${shared ? null : html`<div className="banner bad">你现在是通过 ${location.protocol}// 打开的页面。游戏是双击 index.html 用 file:// 打开的，两者不共享 localStorage。请同样用双击方式打开 admin/index.html，或者用「导出 game-data.js」覆盖项目文件。</div>`}
        <div className="chips">
          <button className="primary" onClick=${save} disabled=${!dirty}>保存并同步</button>
          <button onClick=${revert} disabled=${!dirty}>撤销未保存修改</button>
          <button onClick=${exportFile}>导出 game-data.js</button>
          <button onClick=${resetOverride} disabled=${!overrideOn}>清除本地覆盖（回到文件数据）</button>
          <label className="chip" style=${{ padding: "7px 12px" }}>
            导入 JSON / game-data.js
            <input type="file" accept=".js,.json" style=${{ display: "none" }} onChange=${importFile} />
          </label>
        </div>
        <p className="lead" style=${{ marginTop: "12px", marginBottom: 0 }}>
          保存后回到游戏页面按 F5 刷新即可看到新数值。要让改动进入仓库、换台机器也能用，点「导出 game-data.js」覆盖项目根目录的同名文件。
          注意：只要本浏览器里还留着本地覆盖，它就优先于文件；以后手动改过 game-data.js，请先点「清除本地覆盖」，否则看到的是旧数据。
          如果刷新后数值没变，说明当前浏览器没有共享 file:// 的本地存储，请改用「导出 game-data.js」覆盖文件。
        </p>
      </div>

      <div className="kpis" style=${{ marginBottom: "16px" }}>
        ${counts.map(([label, value]) => html`<div className="kpi" key=${label}><b>${value}</b><span>${label}</span></div>`)}
      </div>

      <div className="panel">
        <h2>数据校验 ${issues.length ? html`<span className="badge red">${issues.length} 个问题</span>` : html`<span className="badge green">通过</span>`}</h2>
        ${issues.length
          ? html`<div className="banner bad"><ul>${issues.map((issue, index) => html`<li key=${index}>${issue}</li>`)}</ul></div>`
          : html`<div className="banner">字段引用完整，id 没有重复，可以放心保存。</div>`}
      </div>

      <div className="panel">
        <h2>上手顺序</h2>
        <ol style=${{ margin: 0, paddingLeft: "20px", color: "#b9c8d8" }}>
          <li>左栏选分类，列表里点任意一行（或「详情」）进入详情页，再改数值；详情页左侧是单位大图。兵种详情底部的「技能」区负责从技能库分配技能，机制数值在「技能库」页里维护。</li>
          <li>点顶部「保存并同步」，回游戏刷新页面。</li>
          <li>满意后点「导出 game-data.js」，把下载的文件覆盖到项目根目录，改动就固化进仓库了。</li>
        </ol>
      </div>
    </div>`;
  }

  // ---------------- 应用外壳 ----------------
  function App() {
    const initial = useMemo(() => {
      const override = readOverride();
      const source = override || window.FrostData || {};
      return { data: normalize(source), override: !!override };
    }, []);
    const [data, setData] = useState(initial.data);
    const [savedJson, setSavedJson] = useState(() => JSON.stringify(initial.data));
    const [overrideOn, setOverrideOn] = useState(initial.override);
    const [route, setRoute] = useState(readRoute);
    const tab = route.page;
    const setTab = (page, item = null) => {
      navigateRoute(page, item);
      setRoute(readRoute());
    };
    useEffect(() => {
      const changed = () => {
        const page = location.hash.replace(/^#\/?/, "").split("?")[0];
        if (!ADMIN_PAGES.includes(page)) {
          navigateRoute("overview", null, true);
          return;
        }
        setRoute(readRoute());
      };
      window.addEventListener("hashchange", changed);
      changed();
      return () => window.removeEventListener("hashchange", changed);
    }, []);
    const [skillFocus, setSkillFocus] = useState(null);
    const [toast, setToast] = useState("");
    const timer = useRef(null);

    const notify = message => {
      setToast(message);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast(""), 2600);
    };

    const dirty = JSON.stringify(data) !== savedJson;
    const issues = useMemo(() => validate(data), [data]);
    const shared = location.protocol === "file:";

    const update = (path, value) => {
      if (!path) { setData(value); return; }
      setData(prev => setPath(prev, path, value));
    };
    const remove = path => setData(prev => removePath(prev, path));

    const save = () => {
      if (issues.length) { notify("还有 " + issues.length + " 个校验问题，先修正再保存"); return; }
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
      } catch (error) {
        notify("写入 localStorage 失败：" + error.message);
        return;
      }
      setSavedJson(JSON.stringify(data));
      setOverrideOn(true);
      notify("已保存，回到游戏刷新页面即可生效");
    };

    const revert = () => {
      setData(JSON.parse(savedJson));
      notify("已撤销到上次保存的状态");
    };

    const exportFile = () => {
      const blob = new Blob([serialize(data)], { type: "text/javascript;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "game-data.js";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("已下载 game-data.js，覆盖项目根目录同名文件即可固化");
    };

    const resetOverride = () => {
      try { localStorage.removeItem(KEY); } catch (error) { /* 忽略 */ }
      const file = normalize(window.FrostData || {});
      setData(file);
      setSavedJson(JSON.stringify(file));
      setOverrideOn(false);
      notify("已清除本地覆盖，游戏回到 game-data.js 里的数值");
    };

    const importFile = event => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseData(String(reader.result));
          setData(normalize(parsed));
          notify("已载入 " + file.name + "，确认后点「保存并同步」");
        } catch (error) {
          notify("解析失败：" + error.message);
        }
        event.target.value = "";
      };
      reader.readAsText(file, "utf-8");
    };

    const tabs = [
      { id: "overview", label: "总览与同步" },
      { id: "units", label: "普通兵种", count: (data.units || []).length },
      { id: "elites", label: "精英兵种", count: (data.elites || []).length },
      { id: "champion", label: "首领模板", count: 1 },
      { id: "enemies", label: "敌军", count: (data.enemies || []).length },
      { id: "skills", label: "技能库", count: (data.skills || []).length },
      { id: "talents", label: "指挥官天赋", count: (data.talents || []).length },
      { id: "techs", label: "商店科技", count: (data.techs || []).length },
      { id: "route", label: "关卡与路线", count: (data.routeThemes || []).length },
      { id: "global", label: "全局与商店" },
      { id: "growth", label: "成长节点" },
      { id: "professions", label: "职业管理", count: (data.bonds || []).filter(bond => bond.kind === "职业").length },
      { id: "bonds", label: "阵营羁绊", count: (data.bonds || []).filter(bond => bond.kind === "阵营").length },
      { id: "equipment", label: "装备库", count: (data.equipment || []).length },
      { id: "json", label: "原始 JSON" }
    ];
    const current = tabs.find(item => item.id === tab) || tabs[0];

    return html`<div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <svg viewBox="0 0 46 54" aria-hidden="true">
            <path fill="#182a3c" stroke="#d4b77d" strokeWidth="1.8" d="m23 2 19 7-2 25c-3 7-10 13-17 18C16 47 9 41 6 34L4 9z" />
            <path fill="#f1ddb3" d="m23 10 3 5-2 14h4v3h-4v6l-1 4-1-4v-6h-4v-3h4l-2-14z" />
          </svg>
          <div><strong>数值后台</strong><span>FROSTWATCH</span></div>
        </div>
        <nav className="nav">
          ${tabs.map(item => html`<button key=${item.id} className=${tab === item.id ? "active" : ""}
            onClick=${() => { setSkillFocus(null); setTab(item.id); }}>
            ${item.label}${item.count !== undefined ? html`<small>${item.count}</small>` : null}
          </button>`)}
        </nav>
        <div className="sidebar-foot">
          <span><span className=${"dot " + (issues.length ? "error" : dirty ? "dirty" : "on")}></span>${issues.length ? issues.length + " 个校验问题" : dirty ? "有未保存修改" : "数据已同步"}</span>
          <a href="../index.html">→ 打开游戏</a>
          <span>数据文件：game-data.js</span>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <h1>${current.label}</h1>
          <span className="badge">${overrideOn ? "本地覆盖生效" : "文件数据"}</span>
          <div className="spacer"></div>
          <button onClick=${revert} disabled=${!dirty}>撤销</button>
          <button onClick=${exportFile}>导出</button>
          <button className="primary" onClick=${save} disabled=${!dirty || issues.length > 0}>保存并同步</button>
        </header>

        ${tab === "overview" ? html`<${OverviewPage}
          data=${data} issues=${issues} overrideOn=${overrideOn} dirty=${dirty} shared=${shared}
          save=${save} exportFile=${exportFile} resetOverride=${resetOverride} revert=${revert} importFile=${importFile} />` : null}
        ${tab === "units" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="unit" onOpenSkill=${id => { setSkillFocus(id); setTab("skills", id); }} />` : null}
        ${tab === "elites" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="elite" onOpenSkill=${id => { setSkillFocus(id); setTab("skills", id); }} />` : null}
        ${tab === "champion" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="champion" onOpenSkill=${id => { setSkillFocus(id); setTab("skills", id); }} />` : null}
        ${tab === "enemies" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="enemy" onOpenSkill=${id => { setSkillFocus(id); setTab("skills", id); }} />` : null}
        ${tab === "skills" ? html`<${SkillsPage} data=${data} update=${update} remove=${remove} focusSkill=${skillFocus} />` : null}
        ${tab === "talents" ? html`<${TalentsPage} data=${data} update=${update} />` : null}
        ${tab === "techs" ? html`<${TechsPage} data=${data} update=${update} />` : null}
        ${tab === "route" ? html`<${RoutePage} data=${data} update=${update} />` : null}
        ${tab === "global" ? html`<${GlobalPage} data=${data} update=${update} />` : null}
        ${tab === "growth" ? html`<${GrowthPage} data=${data} update=${update} />` : null}
        ${tab === "professions" ? html`<${BondsPage} key="professions" data=${data} update=${update} kind="职业" />` : null}
        ${tab === "bonds" ? html`<${BondsPage} key="bonds" data=${data} update=${update} kind="阵营" />` : null}
        ${tab === "equipment" ? html`<${EquipmentPage} data=${data} update=${update} />` : null}
        ${tab === "json" ? html`<${JsonPage} data=${data} update=${update} />` : null}
      </div>

      ${toast ? html`<div className="toast">${toast}</div>` : null}
    </div>`;
  }

  if (!window.FrostData) {
    document.getElementById("root").innerHTML =
      '<div style="padding:40px;font-family:sans-serif;color:#ffb8b2">没有读到 game-data.js：请确认 admin 和 game-data.js 的相对位置没变，并且是通过本地文件或静态服务器打开 admin/index.html。</div>';
    return;
  }
  ReactDOM.createRoot(document.getElementById("root")).render(html`<${App} />`);
})();
