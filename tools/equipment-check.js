"use strict";
const assert = require("node:assert/strict");
require("../engine.js");
const F = globalThis.FrostGame;
assert.equal(F.equipment.length, 110);
assert.equal(F.equipment.filter(item => item.mechanic).length, 10);
assert.equal(new Set(F.equipment.map(item => item.id)).size, 110);
assert.equal(new Set(F.equipment.map(item => item.name)).size, 110);
assert.equal(new Set(F.equipment.filter(item => !item.mechanic).map(item => JSON.stringify(item.effect))).size, 100);

function scene(id, type = "guard") {
  const game = F.create({ seed: 28 });
  game.chooseAugment(game.state.augmentChoices[0].id);
  const def = F.definitions[type];
  game.state.roster = [{ uid: "tester", type, hp: 10000, mana: 10000 }];
  game.state.inventory = [{ uid: "test-gear", type: id, owner: null }];
  assert(game.equip("test-gear", "tester"));
  assert(game.start());
  const owner = game.state.actors.find(actor => actor.id === "tester");
  owner.x = 0.5; owner.y = 0.6; owner.cooldown = 0;
  const foes = game.state.actors.filter(actor => actor.team === "enemy");
  for (const foe of foes) {
    foe.x = 0.52; foe.y = 0.6; foe.hp = foe.maxHp = 10000; foe.attack = 0; foe.cooldown = 100;
  }
  return { game, owner, foes, def };
}

for (const item of F.equipment) {
  const { game } = scene(item.id);
  game.tick(1);
  assert(game.state.actors.every(actor => Number.isFinite(actor.hp) && Number.isFinite(actor.attack) && Number.isFinite(actor.mana)));
}
{
  const { game, owner } = scene("red-phoenix");
  owner.buffs.push({ id: "test-dot", dot: 100000, remaining: 2, duration: 2 });
  game.tick(1 / 30);
  assert(owner.gearState.phoenixUsed);
  assert(owner.hp > 0);
  game.tick(1 / 30);
  assert.equal(owner.hp, 0);
}
{
  const { game, owner } = scene("red-blood");
  game.tick(1 / 30);
  assert(owner.buffs.some(buff => buff.id === "blood-shield" && buff.absorb > 0));
}
{
  const { game, owner, foes } = scene("red-thunder");
  owner.strikes = 3;
  game.tick(1 / 30);
  assert(foes.slice(1).some(actor => actor.hp < 10000));
  assert(game.state.effects.some(effect => effect.type === "chain"));
}
{
  const { game, owner } = scene("red-hourglass", "paladin");
  owner.gearState.casts = 2;
  owner.hp -= 5;
  owner.mana = 100;
  game.tick(1 / 30);
  assert.equal(owner.gearState.casts, 3);
  assert(owner.skillCooldown <= 4.01);
  assert(owner.mana > 74 && owner.mana < 76);
}
{
  const { game, owner } = scene("red-manashield", "paladin");
  owner.hp -= 5;
  game.tick(1 / 30);
  assert(owner.buffs.some(buff => buff.id === "mana-shield" && buff.absorb > 0));
}
{
  const { game, owner, foes } = scene("red-oath");
  owner.x = 0.31;
  const friend = { ...owner, id: "friend", x: 0.5, hp: 200, maxHp: 200, buffs: [], gearState: {} };
  game.state.actors.push(friend);
  foes.forEach((foe, i) => { foe.hp = i ? 0 : 10000; foe.cooldown = 0; foe.attack = 25; });
  const before = owner.hp;
  game.tick(1 / 30);
  assert(owner.hp < before);
  assert(friend.hp < 200);
}
{
  const { game, owner, foes } = scene("red-bastion");
  foes[0].cooldown = 0;
  foes[0].attack = 20;
  game.tick(1 / 30);
  assert.equal(owner.gearState.bastionStacks, 1);
  assert(owner.buffs.some(buff => buff.id === "bastion"));
}
{
  const { game, foes } = scene("red-summon");
  assert.equal(game.state.roster.length, 1);
  assert.equal(game.state.actors.filter(actor => actor.temporary).length, 2);
  foes.forEach(foe => { foe.hp = 0; });
  game.tick(1 / 30);
  assert.equal(game.state.roster.length, 1);
  assert.equal(game.state.actors.filter(actor => actor.temporary).length, 0);
}
{
  const { game, owner } = scene("red-lonewolf");
  assert(game.attackOf(owner) > owner.attack);
  game.state.actors.push({ ...owner, id: "friend", x: 0.51, buffs: [] });
  assert.equal(game.attackOf(owner), owner.attack);
}
{
  const { game, foes } = scene("red-reaper");
  foes[0].hp = 20; foes[0].maxHp = 100;
  const gold = game.state.gold;
  game.tick(1 / 30);
  assert.equal(foes[0].hp, 0);
  assert.equal(game.state.gold, gold + 3);
}
console.log("PASS 110 unique equipment definitions, all runtime effects finite, all 10 red mechanisms individually triggered");

// 备战入口和装备归属的回归检查，避免用界面禁用代替引擎约束。
{
 const game=F.create({seed:28});game.chooseAugment(game.state.augmentChoices[0].id);const uid=game.state.roster[0].uid;
 game.state.inventory=["white-01","white-06","white-08","white-09","white-01"].map((type,i)=>({uid:"check-"+i,type,owner:null}));
 const hp=game.state.roster[0].hp;
 assert(game.equip("check-0",uid));assert(!game.equip("check-4",uid));
 assert(game.equip("check-1",uid));assert.equal(game.state.roster[0].hp,hp);
 assert(game.equip("check-2",uid));assert(!game.equip("check-3",uid));
 assert(game.unequip("check-1"));assert.equal(game.state.roster[0].hp,hp);assert(game.equip("check-3",uid));
 assert(game.start());assert(!game.equip("check-1",uid));assert(!game.unequip("check-0"));
 game.state.actors.find(a=>a.id===uid).hp=0;game.state.actors.filter(a=>a.team==="enemy").forEach(a=>a.hp=0);game.tick(1/30);
 assert(!game.state.roster.some(a=>a.uid===uid));assert(game.state.inventory.every(a=>a.owner===null));
}
console.log("PASS slot / same-item limits, no equip healing, battle phase restrictions, dead owner returns equipment");
