(function (global) {
  "use strict";

  const assetRoot = new URL("art/", document.currentScript.src);
  const spriteOrder = [
    "guard", "archer", "priest", "mage", "knight", "gunner",
    "champion", "raider", "wolf", "shaman", "brute", "warlord"
  ];
  const sizeFactor = { sorceress: 1.12, breaker: 1.18, mortar: 1.38, paladin: 1.3, archmage: 1.25, mountainking: 1.35, embermage: 1.22, frostguard: 1.24, stormlancer: 1.3, grunt: 1.16, bloodshaman: 1.18, knight: 1.34, gunner: 1.05, champion: 1.25, wolf: 1.13, brute: 1.29, warlord: 1.48 };
  // 所有友军兵种都有独立的全身模型（旧单位从图集裁出，尺寸同为 144 格）。
  // 图集只留给敌方单位用，作为兜底路径。
  const modelTypes = ["guard", "archer", "priest", "mage", "knight", "gunner",
    "sorceress", "breaker", "mortar", "paladin", "archmage", "mountainking",
    "embermage", "frostguard", "stormlancer", "militia-captain", "grunt", "bloodshaman"];
  // 复用已有造型：sister 用牧师，民兵用铁卫步兵。
  const spriteAlias = { sister: "priest", militia: "guard" };
  // 低矮兵种在 144px 格子里只占下半部分，血条和点选热区都要按这个比例上抬。
  const topGap = { sorceress: 0.060, breaker: 0.035, mortar: 0.209, paladin: 0.045, archmage: 0.035, mountainking: 0.134, embermage: 0.050, frostguard: 0.050, stormlancer: 0.050, grunt: 0.048, bloodshaman: 0.048, wolf: 0.34, gunner: 0.2, knight: 0.08, brute: 0.17, "militia-captain": 0.045 };
  const spriteCell = 144;
  const ALLY_RING = "#6dff9c";
  const FOE_RING = "#ff6b5e";

  function loadImage(name) {
    const image = new Image();
    image.src = new URL(name, assetRoot).href;
    return image;
  }

  function mount(canvas) {
    const ctx = canvas.getContext("2d");
    const terrain = loadImage("frost-pass.webp");
    const sprites = loadImage("field-units.webp");
    // 每种独立模型只加载一次，渲染循环复用 Image，避免每帧重复创建和解码。
    const models = Object.fromEntries(modelTypes.map(type => [type, loadImage(type + "-model.png")]));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let state = { actors: [], effects: [], phase: "prep", selection: [], primary: null };
    let width = 0;
    let height = 0;
    let baseSize = 32;
    let frameId;
    let live = true;
    let hoverId = null;
    let dragRect = null;
    const pings = [];
    // 每帧重建的 buff 图标命中盒，供鼠标悬停查 buff 说明用。
    let buffHits = [];

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      baseSize = Math.max(18, Math.min(55, height * 0.14, width * 0.048));
    }

    function atmosphere(time) {
      const count = Math.max(16, Math.floor(width / 24));
      for (let i = 0; i < count; i++) {
        const z = ((i * 137) % 61) / 61;
        const x = ((i * 153.7 + time * (5 + z * 8)) % (width + 32)) - 16;
        const y = ((i * 59.3 + time * (9 + z * 16)) % (height + 12)) - 6;
        const radius = 0.7 + 0.9 * z;
        ctx.fillStyle = "rgba(232,246,255," + (0.28 + z * 0.53) + ")";
        ctx.fillRect(x, y, radius, radius * 1.4);
      }
    }

    // 屏幕几何：绘制与点选共用同一套换算，避免"看到的位置"和"点得到的位置"错开。
    function geometryOf(actor) {
      const depth = 0.88 + 0.16 * actor.y;
      const size = baseSize * (sizeFactor[actor.type] || 1) * depth;
      return { x: actor.x * width, ground: actor.y * height, size };
    }

    function drawRing(x, ground, size, color, strength, primary) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = strength;
      ctx.lineWidth = primary ? 1.9 : 1.2;
      ctx.beginPath();
      ctx.ellipse(x, ground - 1, size * 0.43, size * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = strength * 0.42;
      ctx.fillStyle = color;
      ctx.fill();
      if (primary) {
        ctx.globalAlpha = strength * 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x, ground - 1, size * 0.31, size * 0.115, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function rounded(x, y, w, h, r) {
      const k = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + k, y);
      ctx.arcTo(x + w, y, x + w, y + h, k);
      ctx.arcTo(x + w, y + h, x, y + h, k);
      ctx.arcTo(x, y + h, x, y, k);
      ctx.arcTo(x, y, x + w, y, k);
      ctx.closePath();
    }

    // buff 图标：深色底 + 金边 + 图标，底部一条随时间缩短的进度条。
    // 图标按 buff.icon 区分（灼烧=火苗、霜铠=盾、减速=雪花、增益=十字），一眼能看出挂了什么。
    function drawBuffIcon(x, y, s, buff) {
      ctx.save();
      ctx.fillStyle = "rgba(9,15,22,0.88)";
      rounded(x, y, s, s, 2.5);
      ctx.fill();
      ctx.strokeStyle = "#d8ba7d";
      ctx.lineWidth = 1;
      rounded(x + 0.5, y + 0.5, s - 1, s - 1, 2);
      ctx.stroke();
      const cx = x + s / 2, cy = y + s / 2 - 0.5;
      const kind = buff.icon || "bless";
      if (kind === "burn") {
        ctx.fillStyle = "#ffb066";
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.26);
        ctx.quadraticCurveTo(cx + s * 0.24, cy - s * 0.02, cx, cy + s * 0.26);
        ctx.quadraticCurveTo(cx - s * 0.24, cy - s * 0.02, cx, cy - s * 0.26);
        ctx.fill();
      } else if (kind === "shield") {
        ctx.strokeStyle = "#bfe4ff";
        ctx.lineWidth = Math.max(1, s * 0.11);
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.26);
        ctx.lineTo(cx + s * 0.21, cy - s * 0.13);
        ctx.lineTo(cx + s * 0.21, cy + s * 0.06);
        ctx.quadraticCurveTo(cx, cy + s * 0.29, cx - s * 0.21, cy + s * 0.06);
        ctx.lineTo(cx - s * 0.21, cy - s * 0.13);
        ctx.closePath();
        ctx.stroke();
      } else if (kind === "slow") {
        ctx.strokeStyle = "#a8d8ff";
        ctx.lineWidth = Math.max(1, s * 0.1);
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (Math.PI / 3) * i;
          ctx.moveTo(cx - Math.cos(a) * s * 0.24, cy - Math.sin(a) * s * 0.24);
          ctx.lineTo(cx + Math.cos(a) * s * 0.24, cy + Math.sin(a) * s * 0.24);
        }
        ctx.stroke();
      } else if (kind === "haste") {
        // 两个向右的箭头，和 slow 的雪花形成"加速 / 减速"的语义对照。
        ctx.strokeStyle = "#ff9a6a";
        ctx.lineWidth = Math.max(1, s * 0.1);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let i = 0; i < 2; i++) {
          const ox = cx - s * 0.12 + i * s * 0.24;
          ctx.beginPath();
          ctx.moveTo(ox - s * 0.07, cy - s * 0.17);
          ctx.lineTo(ox + s * 0.07, cy);
          ctx.lineTo(ox - s * 0.07, cy + s * 0.17);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = "#ffe7b3";
        ctx.lineWidth = Math.max(1, s * 0.13);
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.24);
        ctx.lineTo(cx, cy + s * 0.24);
        ctx.moveTo(cx - s * 0.24, cy);
        ctx.lineTo(cx + s * 0.24, cy);
        ctx.stroke();
      }
      const ratio = Math.max(0, Math.min(1, buff.remaining / (buff.duration || 1)));
      ctx.fillStyle = "#e4c181";
      ctx.fillRect(x + 1.5, y + s - 2.4, Math.max(0, (s - 3) * ratio), 1.4);
      ctx.restore();
    }

    function drawActor(actor, index, time) {
      // 造型解析优先级：数据里的 sprite（敌军复用现有造型）→ spriteAlias → 自己的 type。
      const key = actor.sprite || spriteAlias[actor.type] || actor.type;
      const cell = spriteOrder.indexOf(key);
      // 修女这类复用造型的兵种通过 spriteAlias 取同一个模型文件，
      // 否则 models[sister] 是 undefined，会掉进图集兜底、显示成别的单位。
      const model = models[key];
      // 独立模型采用整图绘制，原有角色继续裁切旧图集，两种资源共用坐标和选择逻辑。
      const image = model || sprites;
      if (actor.hp <= 0 || !image.naturalWidth || (!model && cell < 0)) return;
      const allied = actor.team === "ally";
      const direction = allied ? 1 : -1;
      const { x, ground, size } = geometryOf(actor);
      const phase = index * 2.21 + time * (state.phase === "battle" ? 8 : 2.2);
      const sway = reduced.matches ? 0 : Math.sin(phase) * size * 0.021;
      const lunge = Math.min(1, actor.attackFlash / 0.23);
      const spriteX = x + lunge * size * 0.12 * direction;
      const spriteY = ground + sway - size;
      const selected = state.selection.includes(actor.id);
      const primary = state.primary === actor.id;

      // 绘制顺序固定为：地面阴影 → 精英光环 → 选中圈 → 模型 → 血条/护盾 → buff 图标。
      // 越靠后的层越贴近"界面"，因此血条永远压在地形和模型之上。
      ctx.fillStyle = "rgba(12,21,41,0.37)";
      ctx.beginPath();
      ctx.ellipse(x - 1, ground - 1, size * 0.37, size * 0.083, -0.08, 0, Math.PI * 2);
      ctx.fill();
      const elite = actor.elite || !!global.FrostGame.definitions[actor.type]?.elite || actor.type === "champion";
      if (elite || actor.type === "warlord") {
        ctx.strokeStyle = allied ? "#e9cb76" : "#f38c66";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      if (elite) {
        // 精英脚下保留金色辉光，便于从混战中的普通部队里快速识别。
        const glow = ctx.createRadialGradient(x, ground - size * 0.4, size * 0.05, x, ground - size * 0.4, size * 0.62);
        glow.addColorStop(0, "rgba(255,222,150,0.3)");
        glow.addColorStop(1, "rgba(255,222,150,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, ground - size * 0.4, size * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
      if (selected) drawRing(x, ground, size, allied ? ALLY_RING : FOE_RING, 0.92, primary);
      else if (hoverId === actor.id) drawRing(x, ground, size, allied ? ALLY_RING : FOE_RING, 0.4, false);

      ctx.save();
      if (actor.hitFlash > 0.09) ctx.filter = "brightness(1.6)";
      if (model) {
        ctx.drawImage(model, spriteX - size / 2, spriteY, size, size);
      } else {
        ctx.drawImage(sprites, (cell % 6) * spriteCell, Math.floor(cell / 6) * spriteCell,
          spriteCell, spriteCell, spriteX - size / 2, spriteY, size, size);
      }
      ctx.restore();
      const bar = Math.max(13, size * 0.53);
      const gap = topGap[actor.type] || 0.055;
      const barX = Math.round(x - bar / 2);
      // 血条底边锚在模型头顶上方固定位置；有法力的单位要把蓝条挂在血条下面，
      // 所以整块往上抬 3px（而不是往下长），否则蓝条会压住模型头部。
      // maxMana 为 0 的兵种（如迫击炮）没有蓝条，保持原来的位置和高度。
      const hasMana = (actor.maxMana || 0) > 0;
      const barBottom = Math.round(spriteY + size * gap - 4) + 2;
      const barY = hasMana ? barBottom - 5 : barBottom - 2;
      ctx.fillStyle = "#111b28";
      ctx.fillRect(barX - 1, barY - 1, Math.ceil(bar) + 2, hasMana ? 6 : 4);
      ctx.fillStyle = "#42383a";
      ctx.fillRect(barX, barY, bar, 2);
      ctx.fillStyle = allied ? "#70e3d2" : "#ff8874";
      const hpWidth = bar * Math.max(0, actor.hp / actor.maxHp);
      ctx.fillRect(barX, barY, hpWidth, 2);
      // 护盾画成血条右侧的浅蓝色段，长度按"护盾值 / 最大生命"折算，和血量共用一条轨道。
      let shield = 0;
      for (const buff of actor.buffs || []) if (buff.absorb > 0) shield += buff.absorb;
      if (shield > 0) {
        ctx.fillStyle = "#cfe8ff";
        ctx.fillRect(barX + hpWidth, barY, Math.min(bar - hpWidth, bar * (shield / actor.maxHp)), 2);
      }
      // 蓝条：底色比血条更暗，避免抢走血条的视觉权重；法力为 0 时只剩空槽，能看出"蓝打干了"。
      if (hasMana) {
        const manaY = barY + 3;
        ctx.fillStyle = "#1b2b40";
        ctx.fillRect(barX, manaY, bar, 2);
        ctx.fillStyle = "#6fa8f5";
        ctx.fillRect(barX, manaY, bar * Math.max(0, Math.min(1, actor.mana / actor.maxMana)), 2);
      }
      if (primary) {
        ctx.strokeStyle = "#f4e2b4";
        ctx.lineWidth = 1;
        ctx.strokeRect(barX - 1.5, barY - 1.5, Math.ceil(bar) + 3, hasMana ? 7 : 5);
      }
      // buff 图标挂在血条正上方，同时登记命中盒给 tooltip 用。
      const buffs = actor.buffs || [];
      if (buffs.length) {
        const side = Math.max(9, Math.round(size * 0.24));
        const gapI = 2;
        const total = buffs.length * side + (buffs.length - 1) * gapI;
        const bx = Math.round(x - total / 2);
        const by = Math.max(1, Math.round(barY - side - 3));
        buffs.forEach((buff, slot) => {
          const ix = bx + slot * (side + gapI);
          drawBuffIcon(ix, by, side, buff);
          buffHits.push({ x: ix, y: by, w: side, h: side, id: actor.id, name: actor.name, buff });
        });
      }
    }

    function drawEffect(fx) {
      const t = Math.min(1, Math.max(0, 1 - fx.life / fx.maxLife));
      if (fx.type === "bless") {
        // 贴地的金色扩散环，半径就是技能范围（0.5 = 500）。
        const r = (fx.radius || 0.5) * width * (0.18 + 0.82 * t);
        ctx.save();
        ctx.strokeStyle = "#ffe6ac";
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(fx.x * width, fx.y * height, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = (1 - t) * 0.4;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(fx.x * width, fx.y * height, r * 0.8, r * 0.36, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (fx.type === "shield") {
        // 霜铠生效：贴着身体的一圈冷色扩散环，表示护盾刚刚被重新套上。
        const cx = fx.x * width;
        const cy = fx.y * height - baseSize * 0.45;
        const r = baseSize * (0.28 + 0.42 * t);
        ctx.save();
        ctx.strokeStyle = "#bfe4ff";
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return;
      }
      const x = fx.x * width;
      const y = fx.y * height - baseSize * 0.47;
      const tx = fx.tx * width;
      const ty = fx.ty * height - baseSize * 0.46;
      const dx = tx - x;
      const dy = ty - y;
      const size = baseSize / 40;
      ctx.save();
      ctx.lineCap = "round";
      if (fx.type === "strike") {
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = "#fff2be";
        ctx.lineWidth = 2.4 * size;
        ctx.beginPath();
        ctx.moveTo(tx - 9 * size, ty + 6 * size);
        ctx.quadraticCurveTo(tx, ty + 2 * size, tx + 9 * size, ty - 8 * size);
        ctx.stroke();
      } else if (fx.type === "heal") {
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = "#b1ffba";
        ctx.lineWidth = size * 2.2;
        const h = ty - 9 * size * t;
        ctx.beginPath();
        ctx.moveTo(tx - 4 * size, h);
        ctx.lineTo(tx + 4 * size, h);
        ctx.moveTo(tx, h - 4 * size);
        ctx.lineTo(tx, h + 4 * size);
        ctx.stroke();
      } else if (fx.type === "chain") {
        // 连锁闪电：两段目标之间的折线电弧，抖动幅度随时间衰减。
        ctx.globalAlpha = (1 - t) * 0.95;
        ctx.strokeStyle = "#cbe8ff";
        ctx.lineWidth = 1.8 * size;
        ctx.shadowColor = "#9fd4ff";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        const steps = 4;
        for (let i = 0; i <= steps; i++) {
          const k = i / steps;
          const jitter = i === 0 || i === steps ? 0 : (i % 2 ? 1 : -1) * 5 * size * (1 - t * 0.5);
          const px = x + dx * k + jitter * 0.5;
          const py = y + dy * k + jitter;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else {
        const arc = fx.type === "arrow" ? Math.sin(t * Math.PI) * baseSize * 0.45 : 0;
        const px = x + dx * t;
        const py = y + dy * t - arc;
        const shade = { arrow: "#ffda8c", bolt: "#91ecff", shell: "#ffd589", frost: "#e0fcff", holy: "#ffe6ac", fire: "#ffb066", javelin: "#a8e0ff" }[fx.type] || "#e0fcff";
        const angle = Math.atan2(dy - (fx.type === "arrow" ? Math.cos(t * Math.PI) * baseSize * 0.45 * Math.PI : 0), dx);
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.strokeStyle = shade;
        ctx.lineWidth = (fx.type === "frost" ? 3.2 : 1.7) * size;
        ctx.shadowColor = shade;
        ctx.shadowBlur = fx.type === "arrow" ? 1 : 7;
        ctx.beginPath();
        ctx.moveTo(-8 * size, 0);
        ctx.lineTo(2 * size, 0);
        ctx.stroke();
        ctx.fillStyle = "#fffbea";
        ctx.fillRect(0, -size, 3 * size, 2 * size);
      }
      ctx.restore();
    }

    // 指令落点：贴地的两圈扩散涟漪，绿=移动、红=集火。
    function drawPing(ping, now) {
      const age = (now - ping.born) / 1000;
      if (age > 0.78) return;
      const t = Math.min(1, age / 0.78);
      const x = ping.x * width;
      const y = ping.y * height;
      const rgb = ping.team === "ally" ? "109,255,156" : "255,107,94";
      ctx.save();
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 2; i++) {
        const k = Math.max(0, t - i * 0.18);
        if (k <= 0) continue;
        const r = baseSize * (0.1 + 0.72 * k);
        ctx.strokeStyle = "rgba(" + rgb + "," + (1 - k) * 0.9 + ")";
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.36, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(" + rgb + "," + Math.max(0, 0.55 - t * 0.55) + ")";
      ctx.beginPath();
      ctx.ellipse(x, y, baseSize * 0.12, baseSize * 0.045, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function drawDrag() {
      if (!dragRect) return;
      const x = Math.min(dragRect.x0, dragRect.x1);
      const y = Math.min(dragRect.y0, dragRect.y1);
      const w = Math.abs(dragRect.x1 - dragRect.x0);
      const h = Math.abs(dragRect.y1 - dragRect.y0);
      ctx.save();
      ctx.fillStyle = "rgba(109,255,156,0.09)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(140,255,180,0.92)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w, h);
      ctx.restore();
    }

    function render(now) {
      if (!live) return;
      const time = reduced.matches ? 0 : now / 1000;
      buffHits = [];
      if (terrain.naturalWidth) {
        const cropped = Math.min(0.085, Math.max(0, (3 - width / height) * 0.06));
        const inset = terrain.naturalWidth * cropped;
        ctx.drawImage(terrain, inset, 0, terrain.naturalWidth - 2 * inset, terrain.naturalHeight, 0, 0, width, height);
      } else {
        ctx.fillStyle = "#233c4c";
        ctx.fillRect(0, 0, width, height);
      }
      while (pings.length && (now - pings[0].born) / 1000 > 0.78) pings.shift();
      pings.forEach(ping => drawPing(ping, now));
      const actors = [...state.actors].sort((a, b) => a.y - b.y);
      actors.forEach((actor, index) => drawActor(actor, index, time));
      state.effects.forEach(drawEffect);
      atmosphere(time);
      drawDrag();
      frameId = requestAnimationFrame(render);
    }

    // 点选热区：取角色身体的包围盒（按兵种上抬顶部），再挑离点击点最近的一个。
    function pick(px, py) {
      let best = null;
      let bestGap = Infinity;
      for (const actor of state.actors) {
        if (actor.hp <= 0) continue;
        const { x, ground, size } = geometryOf(actor);
        const half = size * 0.44;
        const top = ground - size * (1 - (topGap[actor.type] || 0.055)) - 4;
        if (px < x - half || px > x + half || py < top || py > ground + 6) continue;
        const gap = Math.hypot(px - x, py - (top + ground) / 2);
        if (gap < bestGap) { bestGap = gap; best = actor; }
      }
      return best ? { id: best.id, team: best.team, type: best.type } : null;
    }

    function pickBox(rect) {
      const x0 = Math.min(rect.x0, rect.x1);
      const x1 = Math.max(rect.x0, rect.x1);
      const y0 = Math.min(rect.y0, rect.y1);
      const y1 = Math.max(rect.y0, rect.y1);
      const ids = [];
      for (const actor of state.actors) {
        if (actor.hp <= 0 || actor.team !== "ally") continue;
        const { x, ground, size } = geometryOf(actor);
        const cy = ground - size * 0.45;
        if (x >= x0 && x <= x1 && cy >= y0 && cy <= y1) ids.push(actor.id);
      }
      return ids;
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    frameId = requestAnimationFrame(render);
    return {
      update(nextState) { state = nextState; },
      pick,
      pickBox,
      setHover(id) { hoverId = id; },
      setDrag(rect) { dragRect = rect; },
      ping(x, y, team) { pings.push({ x, y, team, born: performance.now() }); },
      buffAt(px, py) {
        for (const hit of buffHits) {
          if (px >= hit.x && px <= hit.x + hit.w && py >= hit.y && py <= hit.y + hit.h) return hit;
        }
        return null;
      },
      fieldPoint(px, py) {
        return { x: Math.min(1, Math.max(0, px / width)), y: Math.min(1, Math.max(0, py / height)) };
      },
      destroy() {
        live = false;
        observer.disconnect();
        cancelAnimationFrame(frameId);
      }
    };
  }

  global.FrostBattlefield = { mount, spriteOrder, spriteAlias, modelTypes };
})(window);
