(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const paths = {
    flag: '<path d="M5 21V4m0 1c5-4 9 3 15-1l-1 10c-6 4-10-3-14 0"/>',
    book: '<path d="M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>',
    mute: '<path d="M4 9h4l5-5v16l-5-5H4zM17 9l5 6m0-6-5 6"/>',
    volume: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    reset: '<path d="M4 4v6h6M4.4 10a8 8 0 1 1 1.8 8"/>',
    coins: '<ellipse cx="9" cy="6" rx="6" ry="2.6"/><path d="M3 6v4c0 3.2 12 3.2 12 0V6M3 10v4c0 1.5 2.4 2.4 5 2.6"/><ellipse cx="15.5" cy="14" rx="5.5" ry="2.5"/><path d="M10 14v4c0 3.2 11 3.2 11 0v-4"/>',
    castle: '<path d="M3 5h3v3h3V5h2v3h3V5h3v3h2V5h2v8l-2 1 1 6H4l1-6-2-1zM10 20v-4a2 2 0 0 1 4 0v4"/>',
    map: '<path d="m2.5 6 6-3 7 3 6-3v15l-6 3-7-3-6 3zM8.5 3v15m7-12v15"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.4 5.6L8 16l2.4-5.6z"/>',
    spark: '<path d="m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z"/>',
    target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
    swords: '<path d="M3 3l4 1 11 12-2 2L4 7zM21 3l-4 1-4 5m-4 4-3 3 2 2 3-3M3 16l5 5m-2-3-3 3m18-5-5 5m2-3 3 3"/>',
    shop: '<path d="M3 10 5 4h14l2 6M3 10c0 3 4 3 4.5 0 .5 3 4 3 4.5 0 .5 3 4 3 4.5 0 .5 3 4.5 3 4.5 0ZM5 13v7h14v-7m-9 7v-5h4v5"/>',
    fast: '<path d="m3 6 8 6-8 6zm10 0 8 6-8 6z"/>',
    check: '<path d="m5 12 4.4 4.4L19 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    star: '<path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7L12 18l-6.2 3.4 1.2-7-5.1-5 7-1z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 10v6m0-9v.1"/>',
    close: '<path d="m6 6 12 12m0-12L6 18"/>',
    shield: '<path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z"/><path d="m8 12 3 3 5-6"/>',
    heart: '<path d="M2.5 9c0-5.5 7-7 9.5-2.2C14.7 2 21.5 3.5 21.5 9c0 3.8-5.4 8.4-9.5 12C7.8 17.4 2.5 12.8 2.5 9z"/>',
    crown: '<path d="m2 6 5.5 4.5L12 3l4.5 7.5L22 6l-2.5 11h-15zM5 21h14"/>',
    snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3m-6 16 3-3 3 3M4 10l4-1-1-4m13 9-4 1 1 4M7 19l1-4-4-1M17 5l-1 4 4 1"/>',
    skull: '<path d="M5 15a9 9 0 1 1 14 0l-2 1v4H7v-4z"/><path d="m10.5 15 1.5-2 1.5 2M10 20v-2m4 2v-2"/><circle cx="8.5" cy="10.5" r="1.3"/><circle cx="15.5" cy="10.5" r="1.3"/>',
    bow: '<path d="M4 20C13 20 21 12 20 4L4 20Zm2-2 12-12m-3 0h3v3M4 20l-2 2"/>',
    cross: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    horse: '<path d="m8 3 1 4-5 7 4 2 4-4c2 3-5 5-4 9h12c0-6 0-12-6-16l-2-2v4z"/>',
    bullet: '<path d="m4 15 8 6 6-9c2-3 2-6 2-9-3 1-6 2-8 5zM6 12l8 6"/>',
    spinner: '<path d="M12 3v4m9 5h-4m-5 9v-4m-9-5h4M5.6 5.6l2.8 2.8m10 10-2.8-2.8m2.8-10-2.8 2.8m-10 10 2.8-2.8"/>',
    move: '<path d="M5 5l7 7-7 7M13 5l7 7-7 7"/>',
    stop: '<circle cx="12" cy="12" r="9"/><path d="M9 9h6v6H9z"/>',
    back: '<path d="M20 12H5m0 0 5-5m-5 5 5 5"/>',
    anchor: '<path d="M12 7v14m0 0c-4.4 0-7-2.4-7-6m7 6c4.4 0 7-2.4 7-6M12 7a2.6 2.6 0 1 0 0-5.2A2.6 2.6 0 0 0 12 7Z"/>',
    bless: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5v11M6.5 12h11"/>',
    flame: '<path d="M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3.4 2-4.6.4 1.6 1 2.4 2 2.8-.2-2.6.2-5 1-7.2z"/>',
    bolt: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
    axe: '<path d="M4 20 14 9"/><path d="M13 4c3-1 6 0 7 3s-2 6-5 5l-4-4z"/>',
    totem: '<path d="M12 21V8"/><path d="M9 8V6a3 3 0 0 1 6 0v2z"/><path d="M8.5 13h7M10 17h4"/>'
  };
  function icon(name) {
    return '<svg aria-hidden="true" class="svg-icon" viewBox="0 0 24 24">' + (paths[name] || paths.spark) + '</svg>';
  }
  document.querySelectorAll("[data-icon]").forEach(el => { el.outerHTML = icon(el.dataset.icon); });
  const roles = {
    guard: "shield", archer: "bow", priest: "cross", mage: "snow", knight: "horse", gunner: "bullet",
    sorceress: "spark", breaker: "shield", mortar: "bullet", paladin: "cross", archmage: "snow", mountainking: "swords",
    embermage: "flame", frostguard: "shield", stormlancer: "bolt",
    grunt: "axe", bloodshaman: "totem",
    champion: "crown", sister: "bless", raider: "swords", wolf: "fast", shaman: "snow", brute: "shield", warlord: "crown"
  };
  const techIcons = { steel: "swords", doctrine: "castle", blizzard: "snow", ration: "heart" };
  const talentIcons = {treasury:"coins", vigor:"heart", fury:"swords"};
  const phaseNames = {augment:"选择天赋", node:"路线事件", prep:"备战阶段", battle:"交战中", result:"战斗结算", won:"战役胜利", lost:"要塞失守"};
  const teamNames = {ally:"联盟守军", enemy:"入侵敌军"};
  const commands = [
    { id: "move", label: "移动", key: "M", icon: "move" },
    { id: "attack", label: "攻击", key: "A", icon: "swords" },
    { id: "stop", label: "停止", key: "S", icon: "stop" },
    { id: "retreat", label: "撤退", key: "R", icon: "back" }
  ];
  let speed = 1, audioEnabled = false, audio = null, toastTimer;
  let mode = "select", consoleKey = "", noticeAt = 0;
  let game = newCampaign();
  const field = FrostBattlefield.mount($("battlefield"));
  // 使用实际画布比例计算世界距离，窗口缩放后纵向和横向移动仍遵循同一移速。
  new ResizeObserver(entries => {
    const rect = entries[0].contentRect;
    if (rect.width > 0) game.setFieldAspect(rect.height / rect.width);
  }).observe($("battlefield"));
  const canvas = $("battlefield");
  function newCampaign() {
    const campaign = FrostGame.create();
    const rect = $("battlefield").getBoundingClientRect();
    if (rect.width > 0) campaign.setFieldAspect(rect.height / rect.width);
    return campaign;
  }
  function sound(type) {
    if (!audioEnabled) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    if (audio.state === "suspended") audio.resume().catch(() => {});
    const notes = {pick:[392], buy:[520,740], start:[262,392,523], end:[392,494,587], lose:[349,277,220]};
    (notes[type] || notes.pick).forEach((freq, i) => {
      const osc = audio.createOscillator(), gain = audio.createGain(), time = audio.currentTime + i * 0.095;
      osc.type = "triangle"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001,time); gain.gain.exponentialRampToValueAtTime(0.075,time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001,time + 0.2);
      osc.connect(gain); gain.connect(audio.destination); osc.start(time); osc.stop(time + 0.22);
    });
  }
  function toast(message) {
    clearTimeout(toastTimer); $("toast").textContent = message; $("toast").classList.add("show");
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2200);
  }
  // 右键空点、未选兵时最容易误触，加个节流避免刷屏。
  function notify(message) {
    const now = performance.now();
    if (now - noticeAt < 1600) return;
    noticeAt = now;
    toast(message);
  }
  // 所有单位统一用同一张全身模型图当头像，不再单独出半身照或立绘。
  // 容器在 CSS 里用 background-size:contain，保证小方块里全身完整、不被裁掉头脚。
  // 敌方单位没有独立模型文件，仍从图集裁切，避免 404。
  function portraitStyle(unit) {
    const type = (FrostBattlefield.spriteAlias || {})[unit.type] || unit.type;
    if ((FrostBattlefield.modelTypes || []).includes(type)) {
      return "background-image:url('art/" + type + "-model.png')";
    }
    const cell = FrostBattlefield.spriteOrder.indexOf(type);
    // 后台新增的兵种还没注册模型时不要硬裁图集，否则会显示成别人的造型。
    if (cell < 0) return "";
    return "background-image:url('art/field-units.webp');background-size:600% 200%;background-position:" +
      ((cell % 6) * 20) + "% " + (Math.floor(cell / 6) * 100) + "%";
  }
  // 名册里的每个单位都是独立个体，血量各自保留，所以卡片显示的是个人血量而不是兵种满血。
  // 有法力上限的兵种（法师、牧师、精英等）在血条下方多挂一条蓝条，迫击炮这类 maxMana 为 0 的不画。
  function rosterCard(unit) {
    const def = FrostGame.definitions[unit.type];
    const stats = game.statsOf(unit);
    const ratio = Math.max(0, Math.min(1, unit.hp / stats.maxHp));
    const hasMana = stats.maxMana > 0;
    const manaRatio = hasMana ? Math.max(0, Math.min(1, unit.mana / stats.maxMana)) : 0;
    return '<button class="rm' + (def.elite ? " elite" : "") + '" data-uid="' + unit.uid + '" title="' + def.name + ' · 生命 ' + Math.round(unit.hp) + ' / ' + stats.maxHp +
      ' · '+identity(def)+' · 法力 ' + Math.round(unit.mana) + ' / ' + stats.maxMana + '">' +
      '<span class="rm-face" style="' + portraitStyle(unit) + '"></span>' +
      '<span class="rm-copy"><b>' + def.name + '</b><small>'+identity(def)+'</small>' +
        '<span class="rm-bar"><i class="' + (ratio < 0.35 ? "low" : "") + '" style="width:' + (ratio * 100) + '%"></i></span>' +
        (hasMana ? '<span class="rm-bar mana"><i style="width:' + (manaRatio * 100) + '%"></i></span>' : '') +
        '<span class="rm-num">' + Math.round(unit.hp) + ' / ' + stats.maxHp + '</span>' +
      '</span></button>';
  }
  function gearQuality(id) {
    return FrostGame.equipmentQualities.find((quality) => quality.id === id);
  }
  function drawArmory() {
    const state = game.state;
    const previous = $("gear-owner").value;
    $("gear-owner").innerHTML = state.roster
      .map(
        (unit) =>
          '<option value="' +
          unit.uid +
          '">' +
          FrostGame.definitions[unit.type].name +
          " · " +
          unit.uid +
          "</option>",
      )
      .join("");
    if (state.roster.some((unit) => unit.uid === previous)) $("gear-owner").value = previous;
    $("gear-owner").disabled = state.phase !== "prep";
    $("armory").innerHTML =
      state.inventory
        .map((copy) => {
          const item = FrostGame.equipment.find((item) => item.id === copy.type);
          const quality = gearQuality(item.quality);
          const owner = state.roster.find((unit) => unit.uid === copy.owner);
          const label = owner ? FrostGame.definitions[owner.type].name + " · " + owner.uid : "仓库";
          return (
            '<article class="gear-card" style="--quality:' +
            quality.color +
            '"><header>' +
            icon(item.icon) +
            "<div><small>" +
            quality.name +
            " · " +
            item.type +
            "</small><h3>" +
            item.name +
            "</h3></div></header><p>" +
            item.description +
            "</p><small>当前归属 · " +
            label +
            '</small><div class="gear-actions"><button data-equip="' +
            copy.uid +
            '" ' +
            (state.phase !== "prep" || !state.roster.length ? "disabled" : "") +
            ">穿戴给所选单位</button>" +
            (owner
              ? '<button data-unequip="' +
                copy.uid +
                '" ' +
                (state.phase !== "prep" ? "disabled" : "") +
                ">卸下</button>"
              : "") +
            "</div></article>"
          );
        })
        .join("") || '<p class="empty-roster">战斗掉落与商店购买的装备会收进这里。</p>';
  }

  function offerCard(offer) {
    const s = game.state;
    const affordable = s.gold >= offer.cost;
    let iconName = "shop", title = "", meta = "", text = "";
    if (offer.kind === "equipment") {
      const item = FrostGame.equipment.find(item => item.id === offer.type);
      iconName=item.icon; title=item.name; meta=gearQuality(item.quality).name+"装备 · "+item.type; text=item.description;
    } else if (offer.kind === "troop") {
      const def = FrostGame.definitions[offer.type];
      iconName = def.icon || roles[offer.type] || "swords";
      title = def.name;
      meta = (def.elite ? "精英兵种" : "普通兵种") + " · 招募 " + offer.count + " 名";
      text = identity(def) + " · " + def.role + " · 基础生命 " + def.hp + " · 攻击 " + def.attack + " · 护甲 " + (def.armor ?? 0) + " · 移动 " + def.speed + "。" + def.talent + "：" + def.description;
    } else if (offer.kind === "tech") {
      const tech = FrostGame.techs.find(item => item.id === offer.id);
      const level = s.tech[offer.id] || 0;
      iconName = tech.icon || techIcons[offer.id] || "swords";
      title = tech.name;
      meta = tech.category + " · " + level + " / " + tech.max;
      text = tech.description;
    } else {
      iconName = "heart";
      title = "战地补给";
      meta = "补给 · 即时生效";
      text = "全体友军回复 35% 最大生命，法力 +40。";
    }
    const label = offer.sold ? "已售出" : !affordable ? offer.cost + " 金币 · 金币不足" :
      offer.kind === "equipment" ? "购买 · " + offer.cost + " 金币" : offer.kind === "troop" ? "招募 · " + offer.cost + " 金币" : offer.kind === "tech" ? "升级 · " + offer.cost + " 金币" : "补给 · " + offer.cost + " 金币";
    const quality = offer.kind === "equipment" ? gearQuality(FrostGame.equipment.find(item => item.id === offer.type).quality) : null;
    const qualityStyle = quality ? ' style="--quality:' + quality.color + '"' : "";
    return '<article class="item' + (quality ? ' equipment-offer' : '') + '"' + qualityStyle + '><header>' + icon(iconName) + '<div><small>' + meta + '</small><h3>' + title + '</h3></div></header>' +
      '<p>' + text + '</p><button class="buy" data-offer="' + offer.index + '" ' +
      (offer.sold || !affordable || s.phase !== "prep" ? "disabled" : "") + '>' + label + '</button></article>';
  }
  // 名册和商店现在同时可见，所以这里只负责刷新两块共用的统计信息和底部提示，
  // 不再做标签页显隐切换；具体内容由 render() 分别写进 #units 和 #store。
  function drawPanel() {
    const s = game.state;
    $("deploy-info").innerHTML = '存活 <strong>' + s.roster.length + '</strong> 个单位' +
      (s.fallen ? '<span class="fallen">阵亡 ' + s.fallen + '</span>' : '') +
      '<span class="sep"></span>' + icon("coins") + '可用金币 <strong>' + s.gold + '</strong>';
    $("hint-text").textContent = s.phase === "battle" ?
      "左键点选或拖拽框选单位，右键移动／攻击。战斗仍会自动进行，指令会覆盖 AI 的默认行为。" :
      "阵亡的单位不会回来，血量和法力也不会自动回满。战前可在下方商店补充兵力或买补给；每回合免费刷新一次，备战时可花 10 金币再刷。";
  }
  function actorOf(id) {
    return game.state.actors.find(actor => actor.id === id) || null;
  }
  function alliedSelected() {
    return game.state.selection.some(id => {
      const actor = actorOf(id);
      return actor && actor.team === "ally" && actor.hp > 0;
    });
  }
  function orderLabel(actor) {
    if (actor.order) return { move: "移动中", attack: "集火", stop: "原地待命", retreat: "撤退" }[actor.order.type] || "待命";
    if (actor.team !== "ally") return "交战";
    return game.state.phase === "battle" ? "自动交战" : "待命";
  }
  function consoleEmpty() {
    return '<div class="console-empty"><b>' + icon("target") + '未选中单位</b>' +
      '<span><kbd>左键</kbd> 点选 · <kbd>拖拽</kbd> 框选 · <kbd>右键</kbd> 移动／攻击</span>' +
      '<span class="console-tip">选中后可在这里查看属性并下达指令</span></div>';
  }
  // 单位面板结构：左侧头像格、中间名称+血蓝+属性+buff、右侧指令卡与被动。
  // 内容全部由当前 actors 现算，不做缓存；重建与否由 drawConsole 的 key 决定。
  function consoleHTML() {
    const s = game.state;
    const picked = s.selection.map(actorOf).filter(Boolean);
    if (!picked.length) return consoleEmpty();
    const primary = picked.find(actor => actor.id === s.primary) || picked[0];
    const unit = FrostGame.definitions[primary.type];
    const allied = primary.team === "ally";
    const solo = picked.length === 1;
    const ratio = Math.max(0, Math.min(1, primary.hp / primary.maxHp));
    const manaRatio = primary.maxMana > 0 ? Math.max(0, Math.min(1, primary.mana / primary.maxMana)) : 0;
    const tiles = picked.map(actor => {
      const sub = Math.max(0, Math.min(1, actor.hp / actor.maxHp));
      const cls = ["pt"];
      if (solo) cls.push("solo");
      if (actor.id === primary.id) cls.push("primary");
      if (actor.hp <= 0) cls.push("dead");
      return '<button class="' + cls.join(" ") + '" data-actor="' + actor.id + '" title="' + actor.name +
        ' · ' + Math.max(0, Math.round(actor.hp)) + " / " + actor.maxHp + '" style="' + portraitStyle(actor) + '">' +
        '<b class="pt-bar" style="width:' + (sub * 100) + '%"></b></button>';
    }).join("");
    const attackNow = Math.round(game.attackOf(primary));
    const armorNow = game.armorOf(primary);
    const attackBuffed = game.attackOf(primary) > primary.attack;
    const rows = [
      ["攻击", attackNow, "当前单次普攻伤害，含生效中的攻击加成", attackBuffed],
      ["护甲", armorNow, "每点护甲使每段伤害减少 1，单段至少造成 1 点伤害", armorNow > primary.armor],
      ["攻速", game.attackInterval(primary).toFixed(2) + "s", "两次攻击之间的实际间隔，含羁绊与天赋", game.attackInterval(primary) < unit.delay],
      ["射程", unit.reach < 0.2 ? "近战" : Math.round(unit.reach * 1000),
        unit.reach < 0.2 ? "需要贴身才能攻击" : "攻击距离，1000 相当于一个战场宽度", false],
      ["移动", Math.round(game.speedOf(primary)), "实际移动速度，含羁绊与天赋", game.speedOf(primary) > unit.speed]
    ];
    rows.push(["指令", orderLabel(primary), "当前执行中的指令", false]);
    const wornGear=game.gearFor(primary.id);
    if(wornGear.length) rows.push(["装备",wornGear.length+" / "+FrostGame.equipmentConfig.slots,wornGear.map(item=>item.name+" · "+item.description).join("\n"),false]);
    const stats = rows.map(([label, value, tip, up]) =>
      '<span title="' + tip + '"><i>' + label + '</i><b' + (up ? ' class="up"' : '') + '>' + value + '</b></span>').join("");
    const buffs = primary.buffs || [];
    const buffRow = buffs.length ? '<div class="c-buffs">' + buffs.map(buff =>
      '<span class="buff-chip" title="' + buff.name + '：' + buff.detail + '">' + icon(buff.icon || "bless") +
      buff.name + '<b>' + Math.ceil(buff.remaining) + 's</b></span>').join("") + '</div>' : "";
    const buttons = commands.map(command => {
      const locked = !allied || (s.phase !== "battle" && (command.id === "attack" || command.id === "retreat"));
      const armed = allied && mode === command.id;
      const hint = !allied ? "无法指挥敌方单位" : locked ? "备战阶段只能调整站位" : "";
      return '<button class="cmd' + (armed ? " armed" : "") + '" data-cmd="' + command.id + '"' + (locked ? " disabled" : "") +
        ' title="' + command.label + " (" + command.key + ")" + (hint ? " · " + hint : "") + '">' +
        '<span class="cmd-key">' + command.key + '</span>' + icon(command.icon) + '<em>' + command.label + '</em></button>';
    }).join("");
    // 兵种特性已经统一成技能：面板把技能库里分配到的条目汇总进"技能"提示。
    const assignedSkills = (Array.isArray(unit.skills) ? unit.skills : [])
      .map(id => (FrostGame.skills || []).find(skill => skill.id === id)).filter(Boolean);
    const skillTip = assignedSkills.length
      ? assignedSkills.map(skill => skill.name + "：" + (skill.description || "")).join(" ")
      : (unit.talent || "无") + "：" + (unit.description || "");
    const passives = [
      { icon: "spark", label: "技能", tip: skillTip },
      { icon: allied ? "shield" : "skull", label: "兵种", tip: identity(unit)+" · "+(unit.role || teamNames[primary.team]) + " · 生命 " + primary.maxHp + " · 攻击 " + Math.round(primary.attack) }
    ].map(item => '<div class="cmd passive" title="' + item.tip + '">' + icon(item.icon) + '<em>' + item.label + '</em></div>').join("");
    // 技能在数据里是技能库 id，统一通过引擎解析，后台换绑技能后这里跟着变。
    const skill = FrostGame.skillOf(primary.type);
    return '<div class="console-portraits">' + tiles + '</div>' +
      '<div class="console-body">' +
        '<div class="c-title"><h3>' + primary.name + '</h3>' +
          '<span class="c-tag' + (allied ? "" : " foe") + '">' + (unit.elite ? "精英 · " : "") + (unit.role || teamNames[primary.team]) + '</span>' +
          (solo ? "" : '<span class="c-count">已选 ' + picked.length + ' 个单位</span>') +
        '</div>' +
        '<div class="c-bars">' +
          '<div class="c-hp"><b data-hp-bar class="' + (allied ? "" : "foe") + '" style="width:' + (ratio * 100) + '%"></b>' +
            '<em data-hp-text>' + Math.max(0, Math.round(primary.hp)) + " / " + primary.maxHp + '</em></div>' +
          (primary.maxMana > 0 ? '<div class="c-mp" title="' + (skill ?
            skill.name + ' · 消耗 ' + skill.cost + ' 法力 · 冷却 ' + skill.cooldown + ' 秒。' + unit.description :
            "法力：技能触发时消耗，战斗中缓慢回复") + '"><b style="width:' + (manaRatio * 100) + '%"></b>' +
            '<em>' + Math.round(primary.mana) + " / " + primary.maxMana + '</em></div>' : '') +
        '</div>' +
        '<div class="c-stats">' + stats + '</div>' + buffRow +
      '</div>' +
      '<div class="console-cmds">' + buttons + passives + '</div>';
  }
  // 每帧都会调用：只在"看得见的变化"（选中、血量档位、指令、阶段）发生时才重建 DOM。
  function drawConsole(force) {
    const s = game.state;
    const total = s.selection.reduce((sum, id) => {
      const actor = actorOf(id);
      return sum + (actor ? Math.max(0, actor.hp / actor.maxHp) + actor.mana / 1000 : 0);
    }, 0);
    const primary = s.primary ? actorOf(s.primary) : null;
    // buff 的剩余秒数也要进 key，否则增益挂上/到期时面板的攻击、防御不会刷新。
    const buffSig = s.selection.map(id => {
      const actor = actorOf(id);
      return actor && actor.buffs ? actor.buffs.map(buff => buff.id + Math.ceil(buff.remaining)).join("+") : "";
    }).join(",");
    const key = [s.selection.join(","), s.primary || "", Math.round(total * 24), s.phase, mode,
      primary && primary.order ? primary.order.type : "-", buffSig].join("|");
    if (!force && key === consoleKey) return;
    consoleKey = key;
    $("console").innerHTML = consoleHTML();
  }
  function runCommand(id) {
    if (id === "stop") {
      if (game.commandStop()) toast("已原地待命：不再追击，只打进入射程的敌人。");
    } else if (id === "retreat") {
      if (game.commandRetreat()) toast("已后撤，正在脱离战线。");
    } else if (id === "move" || id === "attack") {
      if (!alliedSelected()) { notify("先选中己方单位再下达指令。"); return; }
      mode = mode === id ? "select" : id;
      toast(mode === "move" ? "点击战场指定移动目的地。" : "点击一个敌军作为集火目标。");
    }
    drawConsole(true);
  }
  function issueMove(point) {
    const spot = field.fieldPoint(point.x, point.y);
    if (!game.commandMove(spot.x, spot.y)) return false;
    field.ping(spot.x, spot.y, "ally");
    sound("pick");
    drawConsole(true);
    return true;
  }
  function issueAttack(target) {
    if (!game.commandAttack(target.id)) return false;
    const actor = actorOf(target.id);
    if (actor) field.ping(actor.x, actor.y, "enemy");
    sound("pick");
    drawConsole(true);
    return true;
  }
  // 全量重绘资源栏、名册、商店和结算层。这些都是几十个节点的小结构，
  // 直接重建比写 diff 更省心；战场画面不走这里，交给 field.update 增量绘制。
  function effectText(effect) {
    const names = {
      hp: "生命",
      attack: "攻击",
      armor: "护甲",
      haste: "攻速",
      speed: "移速",
      manaRegen: "每秒回蓝",
      healing: "治疗效果",
    };
    return Object.entries(effect)
      .map(
        ([key, value]) =>
          (names[key] || key) +
          " +" +
          (["armor", "manaRegen"].includes(key) ? value : Math.round(value * 100) + "%"),
      )
      .join(" · ");
  }
  function identity(unit) {
    return [unit.profession, unit.faction]
      .map((id) => FrostGame.bonds.find((bond) => bond.id === id)?.name || id || "未分类")
      .join(" · ");
  }
  function routeText(route) {
    if (!route.count) return "功能节点 · " + route.description;
    return (
      route.enemies.map((e) => e.name + " ×" + e.count).join(" / ") +
      " · 奖励 " +
      (route.reward + game.state.talents.reduce((n, t) => n + (t.effect.gold || 0), 0)) +
      " 金币"
    );
  }
  function drawRoutes() {
    const s = game.state;
    $("route-total").textContent = " / " + s.maxWaves;
    $("route-status").textContent = s.phase === "result" ? "选择分支，规划成长" : "每 5 步军团攻坚";
    $("route-history").innerHTML = s.routeHistory
      .map(
        (route, index) =>
          '<span class="route-node ' +
          (route.stronghold ? "stronghold " : "") +
          (index === s.routeHistory.length - 1 ? "current" : "") +
          '">' +
          route.depth +
          " · " +
          route.name +
          "</span>",
      )
      .join('<span class="route-link" aria-hidden="true">—</span>');
    $("route-choices").hidden = s.phase !== "result";
    $("route-choices").innerHTML = s.routeChoices
      .map(
        (route) =>
          '<button class="route-choice" data-route="' +
          route.id +
          '"><strong>第 ' +
          route.depth +
          " 步 · " +
          route.name +
          "</strong><span>" +
          route.description +
          "</span><small>" +
          routeText(route) +
          "</small></button>",
      )
      .join("");
  }

  function drawGrowth() {
    const s = game.state,
      augment = s.phase === "augment",
      node = s.phase === "node";
    $("growth-panel").hidden = !augment && !node;
    $("growth-title").textContent = augment ? "随机天赋 · 三选一" : s.route.name;
    $("growth-help").textContent = augment
      ? "选择一项本局永久生效的天赋。已有天赋会叠加，选择后继续远征。"
      : s.route.description + " 每个节点仅可选择一项。";
    const choices = augment ? s.augmentChoices : s.route.options || [];
    $("growth-choices").innerHTML = choices
      .map(
        (option) =>
          '<button class="growth-choice" ' +
          (!augment && !game.canResolveNode(option.id) ? "disabled " : "") +
          "data-" +
          (augment ? "augment" : "node") +
          '="' +
          option.id +
          '"><strong>' +
          (option.name || option.label) +
          "</strong><span>" +
          option.description +
          "</span>" +
          (option.type ? "<span>" + identity(FrostGame.definitions[option.type]) + "</span>" : "") +
          (option.price ? "<small>支付 " + option.price + " 金币</small>" : "") +
          (option.fortCost ? "<small>支付 " + option.fortCost + " 要塞耐久 · 耐久需大于代价</small>" : "") +
          "</button>",
      )
      .join("");
    const html = (team) =>
      (s.bonds[team] || [])
        .map((bond) => {
          const next = bond.tiers.find((tier) => tier.count > bond.count);
          return (
            '<span class="bond-chip ' +
            (bond.active ? "active" : "") +
            '" title="' +
            bond.tiers.map((tier) => tier.count + "种：" + effectText(tier.effect)).join(" / ") +
            '"><b>' +
            bond.name +
            " " +
            bond.count +
            (next ? " / " + next.count : " · 满档") +
            "</b><small>" +
            (bond.active ? effectText(bond.effect) : "未激活") +
            "</small></span>"
          );
        })
        .join("") || '<span class="bond-empty">暂无羁绊</span>';
    $("bond-list").innerHTML = html("ally");
    $("enemy-bonds").innerHTML = html("enemy");
    const active = new Set(game.activeRoster().map((unit) => unit.uid)),
      hasCap = s.talents.some((t) => t.effect.eliteCap);
    $("elite-roster").hidden = !hasCap;
    $("elite-roster").innerHTML =
      "<span>征召令 · 精英出战名额有限，先撤下再换入</span>" +
      s.roster
        .filter((unit) => FrostGame.definitions[unit.type].elite)
        .map(
          (unit) =>
            '<button data-reserve="' +
            unit.uid +
            '" ' +
            (s.phase !== "prep" ? "disabled " : "") +
            'aria-pressed="' +
            active.has(unit.uid) +
            '">' +
            FrostGame.definitions[unit.type].name +
            " · " +
            (active.has(unit.uid) ? "出战" : "预备") +
            "</button>",
        )
        .join("");
    $("chosen-talents").innerHTML = s.talents
      .map(
        (t) =>
          '<details class="talent-detail"><summary>' +
          t.name +
          "</summary><p>" +
          t.description +
          "</p></details>",
      )
      .join("");
  }

  function render() {
    const s = game.state, wave = game.preview(), n = String(s.wave).padStart(2,"0");
    drawRoutes(); drawGrowth(); drawArmory();
    $("wave").textContent = n; $("wave-tag").textContent = n; $("gold").textContent = s.gold; $("hp").textContent = s.fortHp;
    $("phase").innerHTML = "<b></b>"+phaseNames[s.phase]; $("phase").classList.toggle("fighting",s.phase === "battle" || s.phase === "lost");
    $("talent-icon").innerHTML = icon(s.talent?.icon || "spark");
    $("talent-name").textContent = s.talent?.name || "等待选择"; $("talent-desc").textContent = s.talent?.description || "开局随机三选一，攻坚后再次选择。";
    $("enemy-name").textContent = wave.name; $("enemy-desc").textContent = wave.description; $("enemy-count").textContent = wave.count ? wave.count+" 敌军" : "功能节点";
    $("enemy-roster").innerHTML = wave.enemies.map(e=>'<span class="enemy-chip">'+icon("skull")+e.name+' ×'+e.count+'</span>').join("");
    $("units").innerHTML = s.roster.map(rosterCard).join("") || '<p class="empty-roster">名册已空。去军需商店招募部队，否则这一波无人可派。</p>';
    $("store").innerHTML = s.offers.map(offerCard).join("");
    $("reroll-shop").innerHTML = icon("reset") + "刷新商店 · " + FrostGame.REROLL_COST + " 金币";
    $("reroll-shop").disabled = s.phase !== "prep" || s.gold < FrostGame.REROLL_COST;
    $("shop-status").textContent = "第 " + s.wave + " 回合 · 累计刷新 " + s.shopRefreshes + " 次";
    const actions = {augment:["spark","请在上方选择天赋"],node:["compass","请在上方处理节点"],prep:["swords",s.roster.length ? "开始战斗" : "没有可用部队"], battle:["spinner","自动交战中"],result:["flag","选择下一条路线"],won:["reset","再启战役"],lost:["reset","重新挑战"]};
    $("primary").innerHTML = icon(actions[s.phase][0])+actions[s.phase][1];
    $("primary").disabled = ["battle","augment","node"].includes(s.phase) || (s.phase === "prep" && !game.activeRoster().length);
    const result = s.result;
    $("outcome").hidden = !result;
    if (result) {
      const title = result.node ? result.message : s.phase === "won" ? "北境守住了" : s.phase === "lost" ? "要塞失守" : result.victory ? "敌军已击退" : "防线遭到突破";
      $("outcome").innerHTML = icon(s.phase === "lost" ? "skull" : "shield")+'<h3>'+title+'</h3><p>'+(result.node?'节点处理完毕，可选择下一条路线。':'击败 '+result.kills+' 敌军 · 金币 +'+result.reward)+'</p>'+
        (result.damage ? '<p>漏敌 '+result.leaks+' · 要塞耐久 −'+result.damage+'</p>' : "")+
        '<p>存活 '+result.survivors+' 个单位 · 阵亡 '+s.fallen+'</p>'+
        (result.loot?.length?'<p>获得装备 · '+result.loot.map(id=>FrostGame.equipment.find(item=>item.id===id).name).join('、')+'</p>':'')+
        (result.equipmentGold?'<p>装备额外金币 +'+result.equipmentGold+'</p>':'');
    }
    field.update(s); drawPanel(); drawConsole();
  }
  function openDialog(title, html) {
    $("dialog-title").textContent = title; $("dialog-body").innerHTML = html; $("dialog").setAttribute("aria-labelledby","dialog-title"); $("dialog").showModal();
  }
  function restart() {
    clearTimeout(toastTimer); $("toast").classList.remove("show"); $("toast").textContent = "";
    game = newCampaign(); setSpeed(1); mode = "select"; render(); drawConsole(true);
  }
  function setSpeed(value) {
    speed = value; $("speed").querySelector("strong").textContent = speed+"×"; $("speed").setAttribute("aria-label","切换战斗速度，当前 "+speed+" 倍");
  }
  $("units").addEventListener("click",e=>{
    const card = e.target.closest("[data-uid]");
    if (!card) return;
    game.setSelection([card.dataset.uid], card.dataset.uid);
    sound("pick");
    drawConsole(true);
  });
  $("armory").addEventListener("click", event => {
    const equipButton = event.target.closest("[data-equip]");
    const unequipButton = event.target.closest("[data-unequip]");
    if (equipButton) {
      if (!game.equip(equipButton.dataset.equip,$("gear-owner").value)) toast("穿戴失败，请检查阶段、装备数量或同名装备。");
      render();
    } else if (unequipButton) {
      game.unequip(unequipButton.dataset.unequip); render();
    }
  });
  $("store").addEventListener("click",e=>{
    const btn = e.target.closest("[data-offer]");
    if (!btn) return;
    const index = Number(btn.dataset.offer);
    const offer = game.state.offers[index];
    if (!offer || !game.buy(index)) { notify("金币不足，或这件已经售出。"); return; }
    const label = offer.kind === "equipment" ? "装备已收进仓库。" : offer.kind === "troop" ? FrostGame.definitions[offer.type].name + " 已加入名册。" :
      offer.kind === "tech" ? "科技已升级。" : "补给已发放。";
    sound("buy"); render(); toast(label);
  });
  $("growth-choices").addEventListener("click", event => {
    const button=event.target.closest("[data-augment],[data-node]");
    if(!button) return;
    const ok=button.dataset.augment?game.chooseAugment(button.dataset.augment):game.resolveNode(button.dataset.node);
    if(ok) { sound("pick"); render(); }
  });
  $("elite-roster").addEventListener("click", event => {
    const button=event.target.closest("[data-reserve]");
    if(button && !game.toggleReserve(button.dataset.reserve)) toast("请先撤下一名精英再换入。");
    render();
  });
  $("route-choices").addEventListener("click", event => {
    const button = event.target.closest("[data-route]");
    if (!button || !game.next(button.dataset.route)) return;
    sound("pick"); render();
  });
  $("primary").addEventListener("click",()=>{
    if (game.state.phase === "prep") { if (game.start()) sound("start"); }
    else if (game.state.phase === "result") $("route-choices").scrollIntoView({ behavior: "smooth", block: "center" });
    else if (["won","lost"].includes(game.state.phase)) restart();
    render();
  });
  $("console").addEventListener("click",event=>{
    const tile = event.target.closest("[data-actor]");
    if (tile) {
      game.setSelection([tile.dataset.actor], tile.dataset.actor);
      sound("pick");
      drawConsole(true);
      return;
    }
    const command = event.target.closest("[data-cmd]");
    if (command) runCommand(command.dataset.cmd);
  });
  $("reroll-shop").onclick = () => {
    if (!game.rerollShop()) return;
    sound("buy");
    render();
    toast("商店已刷新，消耗 " + FrostGame.REROLL_COST + " 金币。");
  };
  $("campaign-nav").onclick = ()=>{ window.scrollTo({top:0,behavior:"smooth"}); };
  $("speed").onclick = ()=>setSpeed(speed === 1 ? 2 : 1);
  $("sound").onclick = ()=>{
    audioEnabled = !audioEnabled; $("sound").innerHTML = icon(audioEnabled?"volume":"mute");
    $("sound").title = audioEnabled ? "关闭音效" : "开启音效"; $("sound").setAttribute("aria-label",$("sound").title); sound("pick");
  };
  $("guide").onclick = ()=>openDialog("作战手册",
    '<h3>守住霜牙隘口</h3><p>你会带着一次随机天赋三选一、60 金币、5 名普通部队和精英兵种战争修女开始战役。开局与第 5、10 步攻坚后各选择一项天赋。羁绊按不同兵种计数，双方独立生效，效果仅给予对应职业或阵营。营地、军营和事件可恢复或交易，危险战斗奖励更高。远征共 15 步，战斗结束后从三条随机路线中选择下一步。第 5、10、15 步是大量敌军与精英组成的攻坚关。怪物强度随深度提高，完成第 15 步且要塞尚存即可获胜。</p>'+
    '<h3>阵亡与补给</h3><p>每个单位都是独立个体：阵亡就永久移除（包括精英兵种），战斗结束后不会复活，血量和法力也不会自动回满。想保住老兵，就得在商店里买补给，或者用牧师的法力续航。</p>'+
    '<h3>商店与科技</h3><p>每回合进入备战时免费刷新一次，备战时可花费 10 金币再次刷新。每批固定提供 3 种随机兵种，另有最多 2 件科技或补给。普通与精英兵种均可重复招募。部队直接进名册，下一波就能上场；科技是永久增益，等级越高越贵。补给只在你有伤亡或残血时才会出现。</p>'+
    '<h3>护甲与法力</h3><p>每次伤害先取整，再扣除目标护甲，单段至少造成 1 点伤害。法力在战斗中恢复，并在各波之间保留。精英主动技能满足目标、法力和冷却条件时自动释放。</p>'+
    '<h3>人族精英兵种</h3>'+[...FrostGame.elites, FrostGame.champion].map(elite=>{
      const skill = FrostGame.skillOf(elite.id);
      return '<p class="manual-unit"><b>'+elite.name+'</b> <small>'+elite.role+' · 精英兵种</small><br>'+
      '<span class="manual-stats">生命 '+elite.hp+' · 攻击 '+elite.attack+' · 护甲 '+(elite.armor ?? 0)+' · 攻击间隔 '+elite.delay.toFixed(2)+'s · 射程 '+Math.round(elite.reach*1000)+' · 移动 '+elite.speed+' · 法力 '+elite.maxMana+'</span><br>'+
      (skill ? skill.name+'（'+skill.cost+' 法力，冷却 '+skill.cooldown+' 秒）· ' : '')+elite.description+'</p>';
    }).join("")+
    '<p>战争修女每次命中额外获得法力。悬停在战场上的增益图标，可查看效果与剩余时间。</p>'+
    '<h3>战场指挥</h3><p>左键点选单位，按住左键拖拽可框选多个单位；右键点地面让选中单位走过去，右键点敌军让它们集火。面板右侧的移动／攻击／停止／撤退也能下达同样指令，快捷键为 M／A／S／R，Esc 取消选中。移动途中单位不会还手；停止会让单位原地待命，只打进入射程的敌人，直到你下达新指令；撤退则把选中单位拉回己方半场。</p>'+
    '<h3>兵种天赋</h3>'+FrostGame.units.filter(u=>!u.summonOnly).map(u=>'<p class="manual-unit"><b>'+u.name+'</b> <small>'+u.role+' · '+u.cost+' 金币</small><br>'+
      '<span class="manual-stats">生命 '+u.hp+' · 攻击 '+u.attack+' · 护甲 '+(u.armor ?? 0)+' · 攻击间隔 '+u.delay.toFixed(2)+'s · 移动 '+u.speed+' · 法力 '+u.maxMana+' · 射程 '+Math.round(u.reach*1000)+'</span><br>'+
      u.talent+' · '+u.description+'</p>').join(""));
  $("reset").onclick = ()=>{
    openDialog("重新开始战役？",'<p>当前波次、名册和已购科技将清空，并重新获得一项随机天赋。</p><div class="dialog-actions"><button id="cancel-reset">继续当前战役</button><button id="confirm-reset" class="confirm">重新开始</button></div>');
    $("cancel-reset").onclick = ()=>$("dialog").close();
    $("confirm-reset").onclick = ()=>{ $("dialog").close(); restart(); };
  };
  $("close-dialog").onclick = ()=>$("dialog").close();
  $("dialog").addEventListener("click",e=>{ if(e.target === $("dialog") && !e.target.matches(":hover")) $("dialog").close(); });

  // ---- 战场输入：左键选择 / 拖拽框选，右键移动或集火 ----
  let pointer = null, drag = null;
  function pointOf(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function hoverCursor(hit) {
    if (mode !== "select") return "crosshair";
    if (!hit) return "default";
    return hit.team === "ally" ? "pointer" : "crosshair";
  }
  // ---- buff 图标悬停提示：图标位置每帧由战场重新登记，这里只管把说明贴到鼠标旁边 ----
  const tipEl = $("buff-tip");
  let tipPoint = null, tipKey = "", tipW = 0, tipH = 0;
  function paintTip(hit, point) {
    const buff = hit.buff;
    const key = hit.id + "|" + buff.id + "|" + Math.ceil(buff.remaining);
    tipEl.hidden = false;
    if (key !== tipKey) {
      tipKey = key;
      tipEl.innerHTML = '<b>' + buff.name + '</b><span>' + buff.detail + '</span><em>剩余 ' +
        Math.max(0, buff.remaining).toFixed(1) + ' 秒 · 施加于 ' + hit.name + '</em>';
      tipW = tipEl.offsetWidth;
      tipH = tipEl.offsetHeight;
    }
    let x = point.cx + 14, y = point.cy - tipH - 12;
    if (x + tipW > window.innerWidth - 8) x = point.cx - tipW - 14;
    if (y < 8) y = point.cy + 18;
    tipEl.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
  }
  function hideTip() {
    if (tipEl.hidden) return;
    tipEl.hidden = true;
    tipKey = "";
  }
  function syncTip() {
    if (!tipPoint) { hideTip(); return; }
    const rect = canvas.getBoundingClientRect();
    const hit = field.buffAt(tipPoint.cx - rect.left, tipPoint.cy - rect.top);
    if (!hit) { hideTip(); return; }
    paintTip(hit, tipPoint);
  }
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    hideTip();
    const point = pointOf(event);
    pointer = { x: point.x, y: point.y, id: event.pointerId, moved: false, mouse: event.pointerType !== "touch" };
    try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* 个别浏览器不支持指针捕获 */ }
  });
  canvas.addEventListener("pointermove", event => {
    const point = pointOf(event);
    if (pointer && pointer.id === event.pointerId) {
      if (pointer.mouse && !pointer.moved && Math.hypot(point.x - pointer.x, point.y - pointer.y) > 6) pointer.moved = true;
      if (pointer.moved) {
        drag = { x0: pointer.x, y0: pointer.y, x1: point.x, y1: point.y };
        field.setDrag(drag);
      }
      return;
    }
    tipPoint = { cx: event.clientX, cy: event.clientY };
    const buffHit = field.buffAt(point.x, point.y);
    if (buffHit) {
      paintTip(buffHit, tipPoint);
      field.setHover(null);
      canvas.style.cursor = "help";
      return;
    }
    hideTip();
    const hit = field.pick(point.x, point.y);
    field.setHover(hit ? hit.id : null);
    canvas.style.cursor = hoverCursor(hit);
  });
  canvas.addEventListener("pointerup", event => {
    if (event.button !== 0 || !pointer) return;
    const point = pointOf(event);
    const box = pointer.moved ? drag : null;
    pointer = null;
    drag = null;
    field.setDrag(null);
    if (mode === "move") {
      mode = "select";
      issueMove(point);
      drawConsole(true);
      return;
    }
    if (mode === "attack") {
      mode = "select";
      const hit = field.pick(point.x, point.y);
      if (hit && hit.team === "enemy") issueAttack(hit);
      else notify("请选择一个敌方单位作为集火目标。");
      drawConsole(true);
      return;
    }
    if (box) {
      const ids = field.pickBox(box);
      if (ids.length) { game.setSelection(ids); sound("pick"); }
      else game.clearSelection();
      drawConsole(true);
      return;
    }
    const hit = field.pick(point.x, point.y);
    if (!hit) {
      if (!event.shiftKey) game.clearSelection();
    } else if (event.shiftKey) {
      game.toggleSelection(hit.id);
      sound("pick");
    } else {
      game.setSelection([hit.id], hit.id);
      sound("pick");
    }
    drawConsole(true);
  });
  canvas.addEventListener("pointerleave", () => {
    tipPoint = null;
    hideTip();
    if (!pointer) { field.setHover(null); canvas.style.cursor = mode === "select" ? "default" : "crosshair"; }
  });
  canvas.addEventListener("contextmenu", event => {
    event.preventDefault();
    // 右键始终执行智能指令，同时退出快捷键进入的瞄准模式。
    mode = "select";
    drawConsole(true);
    if (!alliedSelected()) { notify("先选中己方单位再下达指令。"); return; }
    const point = pointOf(event);
    const hit = field.pick(point.x, point.y);
    if (hit && hit.team === "enemy") issueAttack(hit);
    else issueMove(point);
  });
  window.addEventListener("keydown", event => {
    if ($("dialog").open || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select")) return;
    const key = event.key.toLowerCase();
    if (key === "escape") {
      mode = "select"; game.clearSelection(); drawConsole(true);
      return;
    }
    if (!["m", "a", "s", "r"].includes(key) || !alliedSelected()) return;
    event.preventDefault();
    runCommand({ m: "move", a: "attack", s: "stop", r: "retreat" }[key]);
  });

  let previous = 0;
  // 主循环：只在战斗阶段推进模拟，页面隐藏或对话框打开时暂停，
  // 单帧时间差封顶 0.12 秒，避免切回标签页时一次性补算出几十秒。
  function frame(time) {
    if (game.state.phase === "battle" && !$("dialog").open && !document.hidden) {
      game.tick(Math.min((time-previous)/1000,0.12)*speed);
      if (game.state.phase !== "battle") { sound(game.state.phase === "lost" ? "lose" : "end"); render(); }
      else { field.update(game.state); drawConsole(); }
    }
    if (tipPoint) syncTip();
    previous = time; requestAnimationFrame(frame);
  }
  render();
  requestAnimationFrame(frame);
  // 只读快照，方便在控制台核对战场状态（不参与游戏逻辑）。
  window.frostwatch = { get state() { return game.state; }, get field() { return field; } };
})();
