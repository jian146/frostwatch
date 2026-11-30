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
    "info", "fast", "anchor", "reset", "stop", "move", "back", "shop"];
  const PROJECTILES = ["strike", "arrow", "bolt", "shell", "holy", "fire", "javelin", "chain", "frost", "heal"];
  const BUFF_ICONS = ["bless", "shield", "burn", "slow", "haste"];

  const MECHANICS = {
    skill: {
      label: "主动技能 skill",
      hint: "满足法力与冷却条件时自动释放；heal 为比例，damage 为固定值。",
      template: {
        name: "新技能", icon: "bless", cost: 50, cooldown: 8, radius: 0.3, heal: 0.1,
        buff: { id: "buff", name: "增益", icon: "bless", duration: 4, attack: 0.1, detail: "攻击 +10%" }
      }
    },
    block: { label: "受击减伤 block", hint: "盾墙：受击时消耗 talentCost 里的法力，直接减少该点数的伤害。", template: 3 },
    volley: { label: "连珠箭 volley", fields: [["every", "每 N 次攻击", 1], ["ratio", "追加伤害比例", 0.05]], template: { every: 3, ratio: 0.7 } },
    heal: { label: "主动治疗 heal", fields: [["amount", "每次治疗量", 1], ["interval", "施法间隔（秒）", 0.5], ["radius", "治疗半径（宽度）", 0.01]], template: { amount: 34, interval: 3, radius: 0.42 } },
    splash: { label: "溅射 splash", fields: [["ratio", "溅射比例", 0.05], ["radius", "溅射半径（宽度）", 0.01], ["cost", "耗蓝（留空则免费）", 1]], template: { ratio: 0.5, radius: 0.14 } },
    charge: { label: "冲锋 charge", fields: [["mult", "首次攻击倍率", 0.1]], template: { mult: 2 } },
    pierce: { label: "穿甲 pierce", fields: [["mult", "对特定敌人的伤害倍率", 0.1]], template: { mult: 1.5, types: [] } },
    slow: { label: "减速 slow", fields: [["ratio", "减速比例", 0.05], ["duration", "持续（秒）", 0.5], ["cost", "耗蓝", 1]], template: { ratio: 0.4, duration: 3, cost: 12 } },
    feedback: { label: "魔法反馈 feedback", fields: [["drain", "摧毁法力上限", 1], ["cost", "耗蓝", 1]], template: { drain: 15, cost: 8 } },
    burn: { label: "灼烧 burn", fields: [["cost", "耗蓝", 1], ["dps", "每秒伤害（无视护甲）", 0.5], ["duration", "持续（秒）", 0.5]], template: { cost: 10, dps: 3.5, duration: 3 } },
    guardian: { label: "霜铠护盾 guardian", fields: [["cost", "耗蓝", 1], ["absorb", "可吸收伤害", 1], ["cooldown", "冷却（秒）", 1]], template: { cost: 20, absorb: 57, cooldown: 12 } },
    chain: { label: "连锁闪电 chain", fields: [["cost", "耗蓝", 1], ["jumps", "弹射跳数", 1], ["decay", "每跳衰减", 0.05], ["radius", "弹射半径（宽度）", 0.01]], template: { cost: 14, jumps: 2, decay: 0.4, radius: 0.18 } }
  };
  const MECHANIC_KEYS = Object.keys(MECHANICS);

  const SKILL_FLAGS = { selfBuff: "只作用于自己", onMeleeContact: "敌人近身才放", requireCombat: "附近有敌人才放" };

  // ---------------- 数据工具 ----------------
  function normalize(raw) {
    const base = window.FrostData || {};
    const merged = Object.assign(clone(base), clone(raw || {}));
    merged.config = Object.assign({}, base.config, (raw || {}).config);
    merged.shop = Object.assign({}, base.shop, (raw || {}).shop);
    merged.route = Object.assign({}, base.route, (raw || {}).route);
    merged.talentCost = Object.assign({}, base.talentCost, (raw || {}).talentCost);
    merged.skills = clone((raw && Array.isArray(raw.skills) ? raw.skills : base.skills) || []);
    // 旧版数据把技能内联在兵种上：统一迁移进技能库，兵种只保留技能 id。
    const owners = [...(merged.units || []), ...(merged.elites || []), merged.champion].filter(Boolean);
    for (const owner of owners) {
      if (!owner.skill || typeof owner.skill !== "object") continue;
      let id = owner.skill.id || owner.id + "-skill";
      let unique = id;
      let suffix = 2;
      while (merged.skills.some(skill => skill.id === unique)) unique = id + "-" + suffix++;
      merged.skills.push(Object.assign(clone(owner.skill), { id: unique }));
      owner.skill = unique;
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
      if (!/^[a-z][a-z0-9_-]*$/.test(skill.id || "")) issues.push("技能「" + name + "」的 id 只能用小写字母、数字、短横线或下划线，且以字母开头。");
      skillSeen.set(skill.id, (skillSeen.get(skill.id) || 0) + 1);
      if (!Number.isFinite(skill.cost) || !Number.isFinite(skill.cooldown)) issues.push("技能「" + name + "」的耗蓝与冷却必须是数字。");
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
      const skill = typeof item.skill === "string" ? skillById.get(item.skill) : item.skill;
      if (item.skill && !skill) issues.push(name + "：关联的技能「" + item.skill + "」不在技能库里。");
      if (skill && !skill.buff && !skill.heal && !skill.damage) {
        issues.push(name + "：关联的技能「" + (skill.name || skill.id) + "」既没有治疗、伤害，也没有 buff，释放后没有任何效果。");
      }
    }
    for (const [id, count] of seen) if (count > 1) issues.push("兵种 id「" + id + "」重复 " + count + " 次，游戏里会互相覆盖。");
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
    for (const talent of data.talents || []) {
      if (!["treasury", "vigor", "fury"].includes(talent.id)) {
        issues.push("天赋「" + talent.name + "」的 id 是 " + talent.id + "，engine.js 只认 treasury / vigor / fury，请改回这三个 id 之一。");
      }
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
  const SPRITE_ALIAS = { sister: "priest" };

  function UnitArt({ id, big }) {
    const [broken, setBroken] = useState(false);
    useEffect(() => { setBroken(false); }, [id]);
    const modelId = SPRITE_ALIAS[id] || id;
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

  function SkillEditor({ skill, path, update, remove }) {
    const set = (key, value) => update([...path, key], value);
    return html`<div>
      <div className="grid c4">
        <${Field} label="技能名 name"><input value=${skill.name || ""} onChange=${e => set("name", e.target.value)} /><//>
        <${Field} label="技能 id（可留空）"><input value=${skill.id || ""} onChange=${e => set("id", e.target.value)} /><//>
        <${Field} label="图标 icon"><${Select} value=${skill.icon || "bless"} onChange=${v => set("icon", v)} options=${BUFF_ICONS.map(v => ({ value: v, label: v }))} /><//>
        <${Field} label="耗蓝 cost"><${NumberField} value=${skill.cost ?? 0} onChange=${v => set("cost", v)} /><//>
        <${Field} label="冷却 cooldown（秒）"><${NumberField} value=${skill.cooldown ?? 0} onChange=${v => set("cooldown", v)} step=${0.5} /><//>
        <${Field} label="半径 radius（1 = 一个宽度）"><${NumberField} value=${skill.radius ?? 0} onChange=${v => set("radius", v)} step=${0.01} /><//>
        <${Field} label="治疗比例 heal（0.1 = 10%）"><${NumberField} value=${skill.heal ?? 0} onChange=${v => set("heal", v)} step=${0.01} /><//>
        <${Field} label="伤害 damage"><${NumberField} value=${skill.damage ?? 0} onChange=${v => set("damage", v)} /><//>
        <${Field} label="眩晕 stun（秒）"><${NumberField} value=${skill.stun ?? 0} onChange=${v => set("stun", v)} step=${0.5} /><//>
      </div>
      <div className="grid c2" style=${{ marginTop: "8px" }}>
        <${Field} label="技能说明 description"><textarea rows="2" value=${skill.description || ""} onChange=${e => set("description", e.target.value)} /><//>
      </div>
      <div className="chips" style=${{ marginTop: "8px" }}>
        ${Object.keys(SKILL_FLAGS).map(key => html`
          <span key=${key} className=${"chip" + (skill[key] ? " on" : "")} onClick=${() => set(key, !skill[key])}>${SKILL_FLAGS[key]}</span>`)}
      </div>
      ${skill.buff
        ? html`<${BuffEditor} buff=${skill.buff} path=${[...path, "buff"]} update=${update} remove=${remove} />`
        : html`<div className="chips" style=${{ marginTop: "8px" }}>
            <span className="chip" onClick=${() => update([...path, "buff"], { id: "buff", name: "增益", icon: "bless", duration: 4, attack: 0.1, detail: "攻击 +10%" })}>＋ 添加增益 buff</span>
          </div>`}
    </div>`;
  }

  // ---------------- 机制 ----------------
  function MechanicCard({ item, name, path, update, remove, data }) {
    const meta = MECHANICS[name];
    const value = item[name];
    const fieldPath = [...path, name];
    const enemyIds = (data.enemies || []).map(enemy => enemy.id);
    const types = (value && value.types) || [];
    return html`<div className="subcard">
      <div className="subcard-head"><h4>${meta.label}</h4>
        ${meta.hint ? html`<span className="badge">${meta.hint}</span>` : null}
        <button className="clear" title="移除该机制" onClick=${() => remove(fieldPath)}>×</button>
      </div>
      ${name === "block"
        ? html`<div className="grid c3">
            <${Field} label="抵挡伤害"><${NumberField} value=${value} onChange=${v => update(fieldPath, v)} /><//>
          </div>`
        : name === "skill"
          ? html`<${SkillEditor} skill=${value} path=${fieldPath} update=${update} remove=${remove} />`
          : html`<div className="grid c4">
              ${(meta.fields || []).map(([key, label, step]) => html`
                <${Field} key=${key} label=${label}>
                  <${NumberField} value=${value[key]} step=${step} onChange=${v => update([...fieldPath, key], v)} />
                <//>`)}
              ${name === "pierce" ? html`<${Field} label="生效敌人（可多选）">
                <div className="chips">
                  ${enemyIds.map(id => html`<span key=${id} className=${"chip" + (types.includes(id) ? " on" : "")}
                    onClick=${() => update([...fieldPath, "types"], types.includes(id) ? types.filter(t => t !== id) : [...types, id])}>${id}</span>`)}
                </div>
              <//>` : null}
            </div>`}
    </div>`;
  }

  // ---------------- 兵种 / 敌人卡片 ----------------
  function UnitCard({ item, path, data, update, remove, kind, onRemoved }) {
    const set = (key, value) => update([...path, key], value);
    const dps = item.delay > 0 ? item.attack / item.delay : 0;
    const skillList = data.skills || [];
    const linkedSkill = skillList.find(skill => skill.id === item.skill) || null;
    const skillBrief = linkedSkill
      ? "耗蓝 " + linkedSkill.cost + " · 冷却 " + linkedSkill.cooldown + " 秒 · 半径 " + linkedSkill.radius +
        (linkedSkill.heal ? " · 治疗 " + Math.round(linkedSkill.heal * 100) + "%" : "") +
        (linkedSkill.damage ? " · 伤害 " + linkedSkill.damage : "") +
        (linkedSkill.buff ? " · 增益 " + linkedSkill.buff.name : "")
      : "";
    const optional = (key, label, step = 1) => html`
      <${OptionalNumber} key=${key} label=${label} step=${step} value=${item[key]} onChange=${v => set(key, v)} />`;
    return html`<article className="panel unit-card">
      <div className="unit-head">
        <div className="art-box">
          <${UnitArt} id=${item.id} big />
          <small>${kind === "enemy" ? "field-units.webp 图集" : (SPRITE_ALIAS[item.id] || item.id) + "-model.png"}</small>
        </div>
        <div className="unit-title">
          <input value=${item.name || ""} aria-label="名称" onChange=${e => set("name", e.target.value)} />
          <div className="ids">
            <span>ID</span>
            <input value=${item.id || ""} aria-label="ID" onChange=${e => set("id", e.target.value.trim())} />
            ${item.elite ? html`<span className="badge gold">精英</span>` : null}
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
      </div>

      <div className="grid c2" style=${{ marginTop: "10px" }}>
        <${Field} label="职业定位 role"><input value=${item.role || ""} onChange=${e => set("role", e.target.value)} /><//>
        <${Field} label="天赋名 talent"><input value=${item.talent || ""} onChange=${e => set("talent", e.target.value)} /><//>
        <${Field} label="描述 description"><textarea rows="2" value=${item.description || ""} onChange=${e => set("description", e.target.value)} /><//>
      </div>

      <div className="mech-title">关联技能</div>
      <div className="subcard">
        <div className="subcard-head">
          <h4>主动技能</h4>
          <span className="badge">${linkedSkill ? linkedSkill.id : "未关联"}</span>
          ${item.skill ? html`<button className="clear" title="解除关联" onClick=${() => remove([...path, "skill"])}>×</button>` : null}
        </div>
        <div className="grid c2">
          <${Field} label="从技能库选择" hint="技能数值统一在「技能库」里维护">
            <select value=${typeof item.skill === "string" ? item.skill : ""} onChange=${e => set("skill", e.target.value || undefined)}>
              <option value="">无技能</option>
              ${skillList.map(skill => html`<option key=${skill.id} value=${skill.id}>${skill.name}（${skill.id}）</option>`)}
            </select>
          <//>
          <div className="skill-brief">${linkedSkill ? skillBrief : (item.skill ? "当前是旧版内联技能，重新选择技能库条目即可迁移。" : "未关联技能：这个单位在战斗中没有主动技。")}</div>
        </div>
      </div>

      <div className="mech-title">机制字段</div>
      ${MECHANIC_KEYS.filter(name => name !== "skill" && item[name] !== undefined).map(name => html`
        <${MechanicCard} key=${name} item=${item} name=${name} path=${path} update=${update} remove=${remove} data=${data} />`)}
      ${item.skill && typeof item.skill === "object" ? html`
        <${MechanicCard} item=${item} name="skill" path=${path} update=${update} remove=${remove} data=${data} />` : null}
      <div className="chips" style=${{ marginTop: "8px" }}>
        ${MECHANIC_KEYS.filter(name => name !== "skill" && item[name] === undefined).map(name => html`
          <span key=${name} className="chip" onClick=${() => set(name, clone(MECHANICS[name].template))}>＋ ${MECHANICS[name].label}</span>`)}
      </div>
    </article>`;
  }

  // ---------------- 各页 ----------------
  function UnitsPage({ data, update, remove, kind }) {
    const listPath = [kind === "champion" ? "champion" : kind === "elite" ? "elites" : kind === "enemy" ? "enemies" : "units"];
    const list = kind === "champion" ? [data.champion] : data[listPath[0]] || [];
    const [open, setOpen] = useState(-1);
    useEffect(() => { setOpen(-1); }, [kind]);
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
        <${UnitCard} item=${item} kind=${kind === "champion" ? "champion" : item.elite ? "elite" : "unit"}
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
              <th>模型</th><th>名称 / ID</th><th>定位</th>
              <th className="num">生命</th><th className="num">攻击</th><th className="num">护甲</th>
              <th className="num">攻击速度</th><th className="num">每秒伤害</th><th className="num">射程</th>
              <th className="num">${kind === "enemy" ? "漏敌耐久" : "造价"}</th>
              <th>技能</th><th>机制</th><th></th>
            </tr></thead>
            <tbody>
              ${filtered.map(({ entry, index }) => html`<tr key=${(entry.id || "row") + index} className="clickable" onClick=${() => setOpen(index)}>
                <td><${UnitArt} id=${entry.id} /></td>
                <td>
                  <div className="cell-title">${entry.name || "未命名"}${entry.elite ? html`<span className="badge gold">精英</span>` : null}</div>
                  <code>${entry.id}</code>
                </td>
                <td>${entry.role || "-"}</td>
                <td className="num">${entry.hp}</td>
                <td className="num">${entry.attack}</td>
                <td className="num">${entry.armor ?? 0}</td>
                <td className="num" title=${"攻击间隔 " + entry.delay + " 秒"}>${entry.delay > 0 ? (1 / entry.delay).toFixed(2) : "-"} 次/秒</td>
                <td className="num">${entry.delay > 0 ? (entry.attack / entry.delay).toFixed(2) : "-"}</td>
                <td className="num">${entry.reach}</td>
                <td className="num">${kind === "enemy" ? (entry.leakDamage ?? 5) : (entry.cost ?? "-")}</td>
                <td onClick=${event => event.stopPropagation()}>
                  <select className="skill-select" value=${typeof entry.skill === "string" ? entry.skill : ""}
                    onChange=${event => update([listPath[0], index, "skill"], event.target.value || undefined)}>
                    <option value="">无</option>
                    ${(data.skills || []).map(skill => html`<option key=${skill.id} value=${skill.id}>${skill.name}</option>`)}
                  </select>
                </td>
                <td>
                  <div className="chips">
                    ${MECHANIC_KEYS.filter(name => name !== "skill" && entry[name] !== undefined).map(name => html`
                      <span key=${name} className="badge">${MECHANICS[name].label.split(" ")[0]}</span>`)}
                  </div>
                </td>
                <td className="row-actions"><button onClick=${event => { event.stopPropagation(); setOpen(index); }}>详情</button></td>
              </tr>`)}
            </tbody>
          </table>
        </div>
        ${filtered.length ? null : html`<div className="banner warn" style=${{ margin: "12px" }}>${list.length ? "没有符合筛选条件的记录，试试清空筛选。" : "这个分类还没有数据，点上面的「新增」加一个。"}</div>`}
      </div>
    </div>`;
  }

  // ---------------- 技能库 ----------------
  function SkillsPage({ data, update, remove }) {
    const list = data.skills || [];
    const [open, setOpen] = useState(-1);
    const owners = [...(data.units || []), ...(data.elites || []), data.champion].filter(Boolean);
    const skill = open >= 0 ? list[open] : null;
    const effectText = entry => {
      const parts = [];
      if (entry.heal) parts.push("治疗 " + Math.round(entry.heal * 100) + "%");
      if (entry.damage) parts.push("伤害 " + entry.damage);
      if (entry.buff) parts.push("增益 " + entry.buff.name);
      return parts.join("，") || "无效果";
    };
    const add = () => {
      const base = {
        id: "new-skill", name: "新技能", icon: "bless", cost: 40, cooldown: 6, radius: 0.3, heal: 0.1,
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
        if (owner && owner.skill === removed.id) delete owner.skill;
      }
      update(null, next);
      setOpen(-1);
    };

    if (skill) {
      const linked = owners.filter(owner => owner.skill === skill.id).map(owner => owner.name || owner.id);
      return html`<div>
        <div className="detail-bar">
          <button onClick=${() => setOpen(-1)}>← 返回列表</button>
          <strong>${skill.name}</strong><code>${skill.id}</code>
          <button className="danger" style=${{ marginLeft: "auto" }} onClick=${() => removeSkill(open)}>删除技能</button>
        </div>
        <article className="panel unit-card">
          <${SkillEditor} skill=${skill} path=${["skills", open]} update=${update} remove=${remove} />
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
        <p className="lead">主动技能统一在这里维护，兵种表格的「技能」列负责关联，一个技能可以被多个兵种复用。</p>
        <button className="primary" onClick=${add}>＋ 新增技能</button>
      </div>
      <div className="panel" style=${{ padding: 0 }}>
        <div className="table-wrap">
          <table className="models">
            <thead><tr>
              <th>名称 / ID</th><th>图标</th><th className="num">耗蓝</th><th className="num">冷却</th>
              <th className="num">半径</th><th>效果</th><th>关联单位</th><th></th>
            </tr></thead>
            <tbody>
              ${list.map((entry, index) => {
                const linked = owners.filter(owner => owner.skill === entry.id).map(owner => owner.name || owner.id);
                return html`<tr key=${(entry.id || "skill") + index} className="clickable" onClick=${() => setOpen(index)}>
                  <td><div className="cell-title">${entry.name || "未命名"}</div><code>${entry.id}</code></td>
                  <td><span className="badge">${entry.icon || "bless"}</span></td>
                  <td className="num">${entry.cost ?? 0}</td>
                  <td className="num">${entry.cooldown ?? 0}s</td>
                  <td className="num">${entry.radius ?? 0}</td>
                  <td>${effectText(entry)}</td>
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
          <${NumberField} value=${effect ? effect[key] : 0} step=${step} onChange=${v => update([...path, key], v)} />
        <//>`)}
    </div>`;
  }

  function TalentsPage({ data, update }) {
    const list = data.talents || [];
    const [open, setOpen] = useState(-1);
    const talent = open >= 0 ? list[open] : null;
    const summary = effect => {
      if (!effect) return "无效果";
      const parts = [];
      if (Number.isFinite(effect.gold)) parts.push("金币 +" + effect.gold);
      if (Number.isFinite(effect.hp)) parts.push("生命 +" + Math.round(effect.hp * 100) + "%");
      if (Number.isFinite(effect.attack)) parts.push("攻击 +" + Math.round(effect.attack * 100) + "%");
      return parts.join("，") || "无效果";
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
            keys=${[["gold", "额外金币 gold", 1], ["hp", "生命加成 hp（0.18 = 18%）", 0.01], ["attack", "攻击加成 attack", 0.01]]} />
        </article>
      </div>`;
    }

    return html`<div>
      <div className="panel">
        <h2>指挥官天赋 <span className="badge">${list.length}</span></h2>
        <p className="lead">开局随机抽一个。effect 里的数值就是实际增益，点一行查看详情。</p>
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
    const [open, setOpen] = useState(-1);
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
    const [openTheme, setOpenTheme] = useState(-1);
    const themes = data.routeThemes || [];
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
        <h2>天赋耗蓝 talentCost</h2>
        <p className="lead">键是兵种 id，值是天赋触发一次消耗的法力。兵种没有列在这里就是 0 消耗。</p>
        <div className="grid c4">
          ${allyIds.map(id => html`<${Field} key=${id} label=${id}>
            <${OptionalNumber} value=${(data.talentCost || {})[id]} onChange=${v => update(["talentCost", id], v)} />
          <//>`)}
        </div>
      </div>
    </div>`;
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
          <li>左栏选分类，列表里点任意一行（或「详情」）进入详情页，再改数值；详情页左侧是单位大图。带 <span className="badge">机制字段</span> 的卡片可以给兵种加/减特殊机制。</li>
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
    const [tab, setTab] = useState("overview");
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
          ${tabs.map(item => html`<button key=${item.id} className=${tab === item.id ? "active" : ""} onClick=${() => setTab(item.id)}>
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
        ${tab === "units" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="unit" />` : null}
        ${tab === "elites" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="elite" />` : null}
        ${tab === "champion" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="champion" />` : null}
        ${tab === "enemies" ? html`<${UnitsPage} data=${data} update=${update} remove=${remove} kind="enemy" />` : null}
        ${tab === "skills" ? html`<${SkillsPage} data=${data} update=${update} remove=${remove} />` : null}
        ${tab === "talents" ? html`<${TalentsPage} data=${data} update=${update} />` : null}
        ${tab === "techs" ? html`<${TechsPage} data=${data} update=${update} />` : null}
        ${tab === "route" ? html`<${RoutePage} data=${data} update=${update} />` : null}
        ${tab === "global" ? html`<${GlobalPage} data=${data} update=${update} />` : null}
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
