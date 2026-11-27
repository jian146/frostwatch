(function (global) {
  "use strict";

  const assetRoot = new URL("art/", document.currentScript.src);
  const spriteOrder = [
    "guard", "archer", "priest", "mage", "knight", "gunner",
    "champion", "raider", "wolf", "shaman", "brute", "warlord"
  ];
  const sizeFactor = { sorceress: 1.12, breaker: 1.18, mortar: 1.38, paladin: 1.3, archmage: 1.25, mountainking: 1.35, knight: 1.34, gunner: 1.05, champion: 1.25, wolf: 1.13, brute: 1.29, warlord: 1.48 };
  // 新增人族拥有独立的透明模型；旧图集仅供原有角色使用，修女仍沿用牧师造型。
  const modelTypes = ["sorceress", "breaker", "mortar", "paladin", "archmage", "mountainking"];
  const spriteAlias = { sister: "priest" };
  // 低矮兵种在 144px 格子里只占下半部分，血条和点选热区都要按这个比例上抬。
  const topGap = { sorceress: 0.060, breaker: 0.035, mortar: 0.209, paladin: 0.045, archmage: 0.035, mountainking: 0.134, wolf: 0.34, gunner: 0.2, knight: 0.08, brute: 0.17 };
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

    // buff 图标：深色底 + 金边 + 十字，底部一条随时间缩短的金色进度条。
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
      ctx.strokeStyle = "#ffe7b3";
      ctx.lineWidth = Math.max(1, s * 0.13);
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.24);
      ctx.lineTo(cx, cy + s * 0.24);
      ctx.moveTo(cx - s * 0.24, cy);
      ctx.lineTo(cx + s * 0.24, cy);
      ctx.stroke();
      const ratio = Math.max(0, Math.min(1, buff.remaining / (buff.duration || 1)));
      ctx.fillStyle = "#e4c181";
      ctx.fillRect(x + 1.5, y + s - 2.4, Math.max(0, (s - 3) * ratio), 1.4);
      ctx.restore();
    }

    function drawActor(actor, index, time) {
      const cell = spriteOrder.indexOf(spriteAlias[actor.type] || actor.type);
      const model = models[actor.type];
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

      ctx.fillStyle = "rgba(12,21,41,0.37)";
      ctx.beginPath();
      ctx.ellipse(x - 1, ground - 1, size * 0.37, size * 0.083, -0.08, 0, Math.PI * 2);
      ctx.fill();
      const elite = !!global.FrostGame.definitions[actor.type]?.elite || actor.type === "champion";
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
      const barY = Math.round(spriteY + size * gap - 4);
      ctx.fillStyle = "#111b28";
      ctx.fillRect(barX - 1, barY - 1, Math.ceil(bar) + 2, 4);
      ctx.fillStyle = "#42383a";
      ctx.fillRect(barX, barY, bar, 2);
      ctx.fillStyle = allied ? "#70e3d2" : "#ff8874";
      ctx.fillRect(barX, barY, bar * Math.max(0, actor.hp / actor.maxHp), 2);
      if (primary) {
        ctx.strokeStyle = "#f4e2b4";
        ctx.lineWidth = 1;
        ctx.strokeRect(barX - 1.5, barY - 1.5, Math.ceil(bar) + 3, 5);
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
      } else {
        const arc = fx.type === "arrow" ? Math.sin(t * Math.PI) * baseSize * 0.45 : 0;
        const px = x + dx * t;
        const py = y + dy * t - arc;
        const shade = { arrow: "#ffda8c", bolt: "#91ecff", shell: "#ffd589", frost: "#e0fcff", holy: "#ffe6ac" }[fx.type] || "#e0fcff";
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

  global.FrostBattlefield = { mount, spriteOrder, spriteAlias };
})(window);
