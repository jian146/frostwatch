"use strict";

// 在项目目录运行 node tools/balance-sim.js [种子数] [引擎路径]。
// 指定旧引擎的路径可对同一批种子重放两套数值；不需要浏览器或第三方库。
const path = require("node:path");
const sampleCount = Number(process.argv[2] || 300);
if (!Number.isSafeInteger(sampleCount) || sampleCount < 1) {
  throw new Error("种子数应为正整数");
}
require(process.argv[3] ? path.resolve(process.argv[3]) : "../engine.js");
const strategies = ["不采购", "仅招募", "招募与科技", "尽量招募"];

function purchase(game, strategy) {
  if (strategy === "不采购") return;
  const { offers } = game.state;
  // 两种限购策略每类只买一件；尽量招募则依次买下本批能负担的兵种。
  // 每次购买均走引擎扣款和余额校验，各策略都不刷店或买补给。
  const kinds = strategy === "招募与科技" ? ["troop", "tech"] : ["troop"];
  for (const kind of kinds) {
    const candidates = offers.filter(offer => offer.kind === kind && offer.cost <= game.state.gold);
    candidates.sort((a, b) => a.cost - b.cost);
    for (const offer of candidates) {
      if (!game.buy(offer.index) || strategy !== "尽量招募") break;
    }
  }
}

function simulate(seed, strategy) {
  const game = FrostGame.create({ seed });
  // 固定典型桌面战场宽高比，避免 UI 尺寸变化影响纵向距离、寻敌和范围技能。
  game.setFieldAspect(0.32);
  if (game.state.phase === "augment") game.chooseAugment(game.state.augmentChoices[0].id);
  let waves = 0;
  while (game.state.phase === "prep") {
    purchase(game, strategy);
    if (!game.start()) break;
    game.tick(66); // 超过 65 秒超时线，引擎仍按自己的 1/30 秒步长推演。
    if (!game.state.result) throw new Error("战斗未结算，检查模拟时长");
    waves++;
    if (game.state.phase === "augment") game.chooseAugment(game.state.augmentChoices[0].id);
    // 模拟固定选第一条分支，避免工具绕过玩家选路状态。
    if (!game.next(game.state.routeChoices?.[0]?.id)) break;
  }
  return {
    won: game.state.phase === "won",
    // 全员阵亡且策略不再招到兵时仍处于备战，单独记录，不能算作要塞失守。
    stalled: game.state.phase === "prep",
    fortHp: game.state.fortHp,
    fallen: game.state.fallen,
    waves
  };
}

const rows = strategies.map(strategy => {
  let wins = 0, stalled = 0, fortHp = 0, fallen = 0, waves = 0;
  for (let i = 0; i < sampleCount; i++) {
    // 用奇数乘法将种子分散在整个 uint32 空间，使开局天赋也被取样。
    const seed = Math.imul(i + 1, 0x9e3779b1) >>> 0;
    const run = simulate(seed, strategy);
    wins += Number(run.won);
    stalled += Number(run.stalled);
    fortHp += run.fortHp;
    fallen += run.fallen;
    waves += run.waves;
  }
  return {
    策略: strategy, 局数: sampleCount, 通关: wins, 要塞失守: sampleCount - wins - stalled,
    无兵停局: stalled, 平均完成波数: (waves / sampleCount).toFixed(2),
    平均结束耐久: (fortHp / sampleCount).toFixed(2), 场均累计阵亡: (fallen / sampleCount).toFixed(2)
  };
});
console.table(rows);
