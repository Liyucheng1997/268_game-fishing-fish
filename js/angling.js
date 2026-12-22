// ===================== 垂钓：观影、抛竿、守漂、溜鱼、起鱼，以及鲲 =====================
'use strict';

const Angling = (() => {
  const V3 = THREE.Vector3, PI = Math.PI;
  const ORI = new V3(0.2, 0, -0.6);              // 收线的终点（船头附近）
  let state = 'off', t = 0;                       // off idle charge fly wait bite fight land leaf kun
  let fish = [], foe = null, hold = false, holdT = 0, mx = 0, my = 0, aim = new V3(3, 0, -8), aimOk = false;
  let spread = 1, castTo = new V3(), castFrom = new V3(), floatY = 0, dip = 0, dipV = 0, suitor = null, waitT = 0, spawnT = 0, tapT = 0;
  const F = { T: 0, strain: 0, slack: 0, stam: 1, mode: 'swim', mt: 0, dir: 1, dist: 8, note: 0, noteT: 0, warn: 0, dashT: 0, time: 0 };
  const endP = new V3(), tmp = new V3();
  const st = () => Stage.boat.st;

  // ---------- 水中的鱼 ----------
  function foundAll(sea) { return fishOf(sea).filter(f => f.rank < 3).every(f => Save.book[f.id]); }
  function pool() {
    const e = Stage.env, night = e.night > .5;
    return fishOf(e.season).filter(f => {
      if (f.id === 'kun') return false;
      if (f.rank === 3 && !foundAll(e.season)) return false;
      if (f.time === 'day' && night || f.time === 'night' && !night) return false;
      return true;
    });
  }
  function weightOf(f) {
    let w = [1, .55, .24, .30][f.rank];
    if (f.rank > 0) w *= 1 + Math.min(Save.yuan, 40) * .025;
    if (!Save.book[f.id]) w *= 1.7;
    if (f.wx) w *= Stage.env.weather === f.wx ? 2.4 : f.rank === 3 ? 0 : .7;
    return w;
  }
  function addFish(sp, x, z, o = {}) {
    const k = Math.pow(Math.random(), 1.7), w = U.lerp(sp.w[0], sp.w[1], k), len = U.lerp(sp.len[0], sp.len[1], k) * (sp.rank === 3 ? 1.05 : 1.28);
    const m = Fish.make(sp.id, { seed: 1 + Math.floor(Math.random() * 12) });
    m.layers.set(1); m.renderOrder = -5; m.scale.setScalar(len); m.u.wet = 1; m.u.alpha = 0; m.u.ripple = .45; m.u.amp = .055;
    Stage.scene.add(m);
    const f = Object.assign({ sp, w, k, len, m, x, z, y: 0, h: Math.random() * 7, th: 0, spd: .4, turn: 0, st: 'wander', t: Math.random() * 3, a: 0, ta: .80, life: U.rand(40, 90), seed: Math.random() * 99, pitch: 0, roll: 0, shy: 0 }, o);
    f.th = f.h; fish.push(f); return f;
  }
  function spawn(far = true) {
    const p = pool(); if (!p.length) return;
    const sp = U.weighted(p, f => weightOf(f) / (1 + 1.6 * new Set(fish.filter(o => !o.gone && o.sp === f).map(o => o.lead || o)).size)), side = Math.random() < .5;
    let x, z;
    if (far) { side ? (x = Math.random() < .6 ? U.rand(12, 14) : -9, z = U.rand(-16, -5)) : (x = U.rand(-4, 11), z = -21); }
    else { x = U.rand(-3, 10); z = U.rand(-17, -4); }
    const n = sp.id === 'tiao' || sp.id === 'yin' ? 4 : sp.id === 'taohua' || sp.id === 'dou' ? 2 : 1, h = Math.atan2(3 - x, -9 - z);
    const lead = addFish(sp, x, z, { h, th: h });
    for (let i = 1; i < n; i++) addFish(sp, x + U.rand(-1, 1), z + U.rand(-1, 1), { h, th: h, lead, ox: U.rand(-1, 1), oz: U.rand(-1, 1) });
  }
  function drop(f) { Stage.scene.remove(f.m); f.m.material.dispose(); f.gone = true; }
  function populate() { fish.forEach(drop); fish = []; for (let i = 0; i < 6; i++) spawn(false); }
  function flee(f, from) { f.st = 'flee'; f.t = U.rand(1.5, 2.6); f.th = Math.atan2(f.x - from.x, f.z - from.z) + U.rand(-.5, .5); f.shy = 8; if (suitor === f) suitor = null; }

  function swim(f, dt) {
    f.t -= dt; f.life -= dt; f.shy = Math.max(0, f.shy - dt);
    const crab = f.sp.crab, base = .28 + .28 * f.sp.wild + .1 * f.len; let want = base, tr = 1.4;
    if (f.st === 'wander') {
      if (f.lead && !f.lead.gone && f.lead.st === 'wander') { const L = f.lead; f.th = Math.atan2(L.x + f.ox - f.x, L.z + f.oz - f.z); const d = Math.hypot(L.x + f.ox - f.x, L.z + f.oz - f.z); want = d < .5 ? base * .9 : base * 1.5; if (d < .6) f.th = L.h; }
      else if (f.t <= 0) { f.t = U.rand(2, 5); f.th = f.h + U.rand(-1, 1); if (Math.random() < .25) { f.pause = U.rand(.8, 2.2); } }
      if (f.pause > 0) { f.pause -= dt; want = .05; }
      // 回到水域中央，避开船
      const out = f.x > 10.5 || f.x < -4.5 || f.z < -18 || f.z > -3.6; if (out && f.life > 0) f.th = Math.atan2(U.rand(1, 6) - f.x, -9.5 - f.z);
      if (Math.hypot(f.x + .4, f.z) < 3.4) f.th = Math.atan2(f.x + .4, f.z - .4);
    } else if (f.st === 'flee') { want = 3.2 + f.sp.wild * 1.5; tr = 7; if (f.t <= 0) { f.st = 'wander'; f.t = 1; } }
    else if (f.st === 'seek') {
      const dx = castTo.x - f.x, dz = castTo.z - f.z, d = Math.hypot(dx, dz), stop = .16 + f.len * .5; f.th = Math.atan2(dx, dz); want = U.clamp((d - stop) * 1.1, .05, .95); tr = 3;
      if (d < stop + .07) { f.st = 'nibble'; f.t = U.rand(.5, 1.3); f.n = Math.floor(U.rand(1, 3.4 - f.sp.wild)); }
    } else if (f.st === 'nibble') { want = .02 + .1 * Math.max(0, Math.sin(Stage.S.uTime.value * 2 + f.seed)); f.th = Math.atan2(castTo.x - f.x, castTo.z - f.z); tr = 3; }
    const dh = U.angDiff(f.h, f.th); f.turn = U.damp(f.turn, U.clamp(dh * tr, -3.4, 3.4), 6, dt); f.h += f.turn * dt; f.spd = U.damp(f.spd, want, f.st === 'flee' ? 9 : 2, dt);
    const mh = crab ? f.h + PI / 2 : f.h; f.x += Math.sin(mh) * f.spd * dt; f.z += Math.cos(mh) * f.spd * dt;
    f.a = U.damp(f.a, f.life < 0 && f.st === 'wander' ? 0 : f.ta, 1, dt); if (f.life < 0 && f.a < .03) drop(f);
    pose(f, dt);
  }
  function pose(f, dt) {
    const m = f.m, sp = f.spd / Math.max(.3, f.len); m.position.set(f.x, f.y - .10 - f.len * .1, f.z); m.rotation.set(0, 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = f.h; m.rotation.x = f.pitch; m.rotation.z = f.roll;
    m.u.t += dt * (3 + sp * 7) * (f.sp.s.wave ? .8 : 1); m.u.amp = U.lerp(.035, .10, U.clamp(sp * .55)); m.u.bend = U.damp(m.u.bend, U.clamp(-f.turn * .35, -.8, .8), 6, dt); m.u.flap = .3 + .4 * U.clamp(1 - sp); m.u.alpha = f.a;
  }

  // ---------- 操作 ----------
  function pointer(x, y) { mx = x; my = y; }
  function clampAim(p) {
    const r = RODS[Save.rod].range, dx = p.x + .4, dz = p.z, d = Math.hypot(dx, dz) || 1, k = U.clamp(d, 3.6, r) / d;
    p.x = -.4 + dx * k; p.z = Math.min(dz * k, -2.6); p.x = U.clamp(p.x, -6, 13); return p;
  }
  function press() {
    hold = true; holdT = 0;
    if (state === 'idle' && aimOk) { state = 'charge'; t = 0; Sound.rustle(.5); }
    else if (state === 'bite') hook();
    else if (state === 'wait' && suitor && suitor.st === 'nibble') { UI.say('提早了，鱼一惊而散'); flee(suitor, castTo); twitch(true); suitor = null; }
  }
  function release() {
    if (!hold) return; hold = false;
    if (state === 'charge') cast(); else if (state === 'wait' && holdT < .28) twitch();
  }
  function cancel() { hold = false; if (state === 'charge') state = 'idle'; }

  function cast() {
    const a = Math.random() * 7, r = Math.sqrt(Math.random()) * spread; castTo.copy(aim); castTo.x += Math.cos(a) * r; castTo.z += Math.sin(a) * r; clampAim(castTo);
    state = 'fly'; t = 0; castFrom.copy(Stage.boat.tip); Sound.cast(); Save.casts++;
    if (!Save.tips.cast) { Save.tips.cast = 1; }
  }
  function landFloat() {
    state = 'wait'; waitT = 0; suitor = null; dip = 0; dipV = -2.2; Stage.water.ripple(castTo.x, castTo.z, .55); Stage.splash.emit(castTo.x, castTo.z, .16); Sound.plop();
    fish.forEach(f => { const d = Math.hypot(f.x - castTo.x, f.z - castTo.z); if (d < .75 + f.sp.wild * .35) flee(f, castTo); });
    UI.tip('wait', '静候。轻点一下可逗饵，按住则收线。浮漂<b>猛沉</b>时，点！');
  }
  function likes(f) { const i = f.sp.bait.indexOf(Save.bait); return i === 0 ? 1.35 : i > 0 ? 1 : f.sp.rank === 3 ? 0 : .20; }
  function twitch(quiet) {
    dipV -= 1.1; Stage.water.ripple(castTo.x, castTo.z, .3); Sound.drip(); if (quiet) return;
    fish.forEach(f => { const d = Math.hypot(f.x - castTo.x, f.z - castTo.z); if (f.st === 'wander' && d < 5 && !f.shy) { if (d < 1 && Math.random() < .35) flee(f, castTo); else if (Math.random() < .30 * likes(f)) lure(f); } });
  }
  function lure(f) { if (suitor && !suitor.gone) return; suitor = f; f.st = 'seek'; f.life = 99; f.lead = null; }
  function reelIn() { state = 'idle'; if (suitor) { suitor.st = 'wander'; suitor = null; } Stage.boat.float.visible = false; }

  function takeBait() { if (Save.bait !== 'rice') { Save.baits[Save.bait] = (Save.baits[Save.bait] || 0) - 1; if (Save.baits[Save.bait] <= 0) { const n = baitById(Save.bait).name; delete Save.baits[Save.bait]; Save.bait = 'rice'; UI.say(n + '用尽，换回饭粒'); } UI.refresh(); } }

  function hook() {
    const f = suitor; if (!f) return; foe = f; suitor = null; state = 'fight'; t = 0; f.st = 'fight'; f.ta = .92; takeBait();
    Object.assign(F, { T: .5, strain: 0, slack: 0, stam: 1, mode: 'rush', mt: 1.1, dir: Math.random() < .5 ? 1 : -1, dist: Math.hypot(f.x - ORI.x, f.z - ORI.z), note: 0, noteT: 0, warn: 0, time: 0, ang: Math.atan2(f.x - ORI.x, -(f.z - ORI.z)), jy: 0, jv: 0 });
    F.P = f.sp.pull * (.98 + .42 * f.k); F.S = (RODS[Save.rod].power + LINES[Save.line].hold) / 2; F.load = F.P / F.S; F.stamT = f.sp.stam * (1.25 + .5 * f.k);
    Sound.hook(); Stage.splash.emit(f.x, f.z, .5); Stage.water.ripple(f.x, f.z, .9); Stage.view.kick.set(0, -.08, 0); st().bend = 1.4;
    fish.forEach(o => { if (o !== f && Math.hypot(o.x - f.x, o.z - f.z) < 4) flee(o, f); });
    UI.fight(true); UI.tip('fight', '<b>按住</b>收线，<b>松开</b>放线。线变红就松手；鱼往一边冲，把鼠标移向<b>另一边</b>。墨圈耗尽，它便服了。');
    if (F.load > .85) UI.say('这鱼……力道非同小可');
  }

  // ---------- 溜鱼 ----------
  function nextMode() {
    const s = foe.sp, r = Math.random(), wild = s.wild * (.4 + .6 * F.stam); let m = 'swim';
    if (F.mode === 'rush' || F.mode === 'dive' || F.mode === 'jump') m = Math.random() < .55 ? 'rest' : 'swim';
    else if (r < .28 + wild * .45) m = 'rush'; else if (r < .55 + wild * .3) m = 'swim'; else m = 'rest';
    if (m === 'rush' && F.stam > .15) { if ((s.moves === 'jump' || s.moves === 'fly') && Math.random() < .55) m = 'coil'; else if (s.moves === 'dive' && Math.random() < .55) m = 'dive'; else if (s.moves === 'puff' && Math.random() < .5) m = 'puff'; }
    F.mode = m; F.mt = { swim: U.rand(1.2, 2.4), rush: U.rand(.9, 1.7) * (.7 + .3 * F.stam), rest: U.rand(.9, 2), dive: U.rand(1.4, 2.2), coil: .62, puff: 2.2, jump: 9 }[m];
    if (Math.random() < .55) F.dir *= -1;
    if (m === 'rush') { Sound.surge(foe.len); Stage.splash.emit(foe.x, foe.z, .25 + foe.len * .25); Stage.water.ripple(foe.x, foe.z, .8); }
    if (m === 'coil') { Sound.harmonic(4); UI.tip('jump', '水下一沉——它要跃了。<b>松手</b>，让它跳。', 1); F.warn = 1; }
    if (m === 'dive') UI.tip('dive', '它往深处钻，线绷得最紧，先<b>放一放</b>。', 1);
  }
  function fight(dt) {
    const f = foe, M = F.mode, b = { swim: .72, rush: 1.25, rest: .32, dive: 1.12, coil: .5, puff: .85, jump: .2 }[M] * (.62 + .38 * F.stam);
    F.time += dt; F.mt -= dt; if (F.mt <= 0 && M !== 'jump') { if (M === 'coil') startJump(); else nextMode(); }
    // 侧压：鼠标在鱼的反方向
    const sc = Stage.project(tmp.set(f.x, 0, f.z)), fx = sc.x / Stage.size[0] * 2 - 1, lean = U.clamp((mx - fx) * 1.6, -1, 1), counter = U.clamp(-lean * F.dir, 0, 1);
    const L = F.load; let target = hold ? L * b * 1.32 + .28 : L * b * .46; if (M === 'jump') target = hold ? 1.25 : .12; if (M === 'puff' && hold) target += .1; const maxD = RODS[Save.rod].range + 9; if (F.dist > maxD) target += .5;
    F.T = U.damp(F.T, target, hold ? 5 : 6.5, dt); st().roll = U.damp(st().roll, -.05 * F.T * U.clamp(F.ang), 3, dt);
    F.strain = U.clamp(F.strain + (F.T > 1 ? .22 + (F.T - 1) * 2.4 : F.T > .85 ? .02 : -.45) * dt, 0, 1.01); if (F.strain >= 1) return snap();
    F.slack = F.T < .10 && M !== 'jump' ? F.slack + dt : Math.max(0, F.slack - dt * 2); if (F.slack > 2.6) return lose('线太松，它脱钩了');
    // 体力
    F.stam = U.clamp(F.stam - dt / F.stamT * (.22 + F.T * .85) * (1 + counter * .9) * (M === 'rush' ? 1.35 : 1) + (M === 'rest' && !hold ? dt * .015 : 0));
    // 位置
    const pw = .55 + F.P * 2.1, out = pw * b * (hold ? .32 : 1) * (M === 'rush' ? 1.25 : 1), inn = hold ? (1.35 + RODS[Save.rod].power * .55) * (1.15 - U.clamp(L * b)) * (1 + (1 - F.stam) * .9) : 0;
    F.dist = U.clamp(F.dist + (out - inn) * dt, 2.2, maxD + 2); F.ang += F.dir * (.10 + pw * b * .55) / Math.max(4, F.dist) * (1 - counter * .55) * dt * (M === 'rest' ? .4 : 1);
    if (F.ang > .80) F.dir = -1; if (F.ang < -.42) F.dir = 1; if (counter > .7 && Math.random() < dt * .5) F.dir *= -1;
    const ox = f.x, oz = f.z; f.x = ORI.x + Math.sin(F.ang) * F.dist; f.z = ORI.z - Math.cos(F.ang) * F.dist;
    // 朝向：收得动时头朝人，否则挣向外侧
    const run = M === 'rush' || M === 'dive'; const hx = Math.sin(F.ang) * (run ? .9 : -.4 * (1 - F.stam) - .1) + Math.cos(F.ang) * F.dir * (run ? .8 : 1), hz = -Math.cos(F.ang) * (run ? .9 : -.4 * (1 - F.stam) - .1) + Math.sin(F.ang) * F.dir; f.th = Math.atan2(hx, hz);
    const dh = U.angDiff(f.h, f.th); f.turn = U.damp(f.turn, U.clamp(dh * 5, -6, 6), 8, dt); f.h += f.turn * dt; f.spd = (.5 + pw * b * 1.4) * f.len;
    f.roll = U.damp(f.roll, M === 'rest' ? .5 : Math.sin(t * 7) * .15 * b, 4, dt); f.ta = M === 'dive' ? .5 : .92; f.a = U.damp(f.a, f.ta, 4, dt); f.m.u.puff = U.damp(f.m.u.puff, M === 'puff' ? .75 : 0, 5, dt); f.m.u.wet = U.damp(f.m.u.wet, M === 'dive' ? 1 : .62, 4, dt);
    if (M === 'jump') jump(dt); else { f.y = U.damp(f.y, M === 'dive' ? -.5 : 0, 5, dt); f.pitch = U.damp(f.pitch, M === 'dive' ? .5 : 0, 5, dt); }
    pose(f, dt);
    F.dashT -= dt; if (F.dashT <= 0 && M !== 'jump') { F.dashT = M === 'rush' ? .16 : .5; Stage.water.ripple(f.x - Math.sin(f.h) * f.len * .4, f.z - Math.cos(f.h) * f.len * .4, .25 + .4 * b); if (M === 'rush' || F.stam < .3) Stage.splash.emit(f.x, f.z, .10 + .12 * f.len * b); }
    // 弦音：收线即拨弦
    if (hold && M !== 'jump') { F.noteT -= dt; if (F.noteT <= 0) { F.noteT = U.lerp(.42, .24, U.clamp(F.T)); const up = Math.round((1 - U.clamp((F.dist - 3) / 14)) * 9); Sound.reel(up + (F.note++ % 3 === 2 ? 2 : F.note % 2), .35 + F.T * .5); } }
    Sound.tension(F.T, F.strain); Stage.post.u.uTense.value = U.damp(Stage.post.u.uTense.value, U.smooth(.8, 1.2, F.T) * .5 + F.strain * .8, 6, dt);
    if (F.dist < 3.3) { if (F.stam < .14) return land(); if (M !== 'rush' && M !== 'jump') { F.mode = 'rush'; F.mt = 1.2; F.dist = 3.35; Sound.surge(f.len); Stage.splash.emit(f.x, f.z, .6); } }
    if (F.stam <= .001 && F.mode !== 'jump') { F.mode = 'rest'; F.mt = 1; }
    // 镜头跟着鱼
    const v = Stage.view; v.k = 1.7; v.look.set(U.lerp(Stage.HOME.look.x, f.x, .42), 2.0 - F.T * .3, -10); v.pos.set(1.7 + f.x * .10, 4.6 - .3 * F.T, 10 - F.T * .5); v.fov = 33 - 3.5 * F.T;
    st().yaw = U.damp(st().yaw, F.ang * .9 + lean * .5, 5, dt); st().pitch = U.damp(st().pitch, hold ? 1.0 : .72, 5, dt); st().bend = U.damp(st().bend, F.T * 2.1, 8, dt); st().birdLook = -F.ang;
  }
  function startJump() { F.mode = 'jump'; const fly = foe.sp.moves === 'fly'; foe.jv = (fly ? 4.6 : 3.7) + foe.len * .5; foe.y = .05; Sound.splash(.6 + foe.len * .4); Stage.splash.emit(foe.x, foe.z, .8 + foe.len * .5); Stage.water.ripple(foe.x, foe.z, 1.1); F.jh = hold; if (hold) F.strain += .22; }
  function jump(dt) {
    const f = foe; foe.jv -= (f.sp.moves === 'fly' ? 5.2 : 7.4) * dt; f.y += foe.jv * dt; f.pitch = -Math.atan2(foe.jv, 2.2); f.roll = Math.sin(t * 9) * .8; f.m.u.wet = U.damp(f.m.u.wet, 0, 14, dt); f.m.u.flap = 1.4; f.a = 1; f.spd = 3 * f.len;
    if (f.y < 0 && foe.jv < 0) { f.y = 0; Sound.splash(1); Stage.splash.emit(f.x, f.z, 1 + f.len * .6); Stage.water.ripple(f.x, f.z, 1.2); if (!hold) F.stam -= .13; F.mode = 'rest'; F.mt = 1.1; }
  }
  function endFight() { UI.fight(false); Sound.tension(0, 0); st().roll = 0; }
  function snap() { Sound.snap(); UI.say('弦断了。鱼带着半截线，沉入深处。'); Stage.view.kick.set(.12, .1, 0); Save.lost++; foe.m.u.wet = 1; flee(foe, ORI); foe.y = 0; foe.ta = .5; foe.life = 5; foe.pitch = 0; foe = null; endFight(); backHome(); }
  function lose(msg) { Sound.escape(); UI.say(msg); Save.lost++; foe.m.u.wet = 1; flee(foe, ORI); foe.y = 0; foe.ta = .5; foe.life = 6; foe.pitch = 0; foe = null; endFight(); backHome(); }
  function backHome() { state = 'idle'; t = 0; F.T = 0; const v = Stage.view; v.pos.copy(Stage.HOME.pos); v.look.copy(Stage.HOME.look); v.fov = Stage.HOME.fov; v.k = 1.2; Stage.boat.float.visible = false; Save.save(); }

  // ---------- 起鱼 ----------
  function land() {
    state = 'land'; t = 0; endFight(); const f = foe; f.x0 = f.x; f.z0 = f.z; Sound.land(f.sp.rank); Sound.splash(1.2); Stage.splash.emit(f.x, f.z, 1.3 + f.len * .5); Stage.water.ripple(f.x, f.z, 1.3); f.m.renderOrder = 9; f.m.u.ripple = 0;
    const v = Stage.view; v.k = 2.2; v.pos.set(1.6, 2.6, 8.2); v.look.set(2.2, 1.6, -6); v.fov = 30;
  }
  function landing(dt) {
    const f = foe, k = U.clamp(t / 1.7), e = 1 - Math.pow(1 - k, 1.6); f.x = U.lerp(f.x0, 2.1, e); f.z = U.lerp(f.z0, 1.4, e); f.y = Math.sin(U.clamp(k * 1.1) * PI * .62) * (2.0) + .1; f.pitch = U.lerp(-1.25, -.15, e); f.h = U.lerp(f.h, 1.45, 1 - Math.exp(-5 * dt)); f.roll = Math.sin(t * 11) * .25 * (1 - k); f.spd = 2.4 * f.len; f.turn = Math.sin(t * 13) * 2; f.a = 1; f.m.u.wet = U.damp(f.m.u.wet, 0, 10, dt); pose(f, dt);
    if (Math.random() < dt * 22 && k < .8) Stage.splash.emit(f.x, f.z, .1, .2, f.y);
    st().bend = U.lerp(1.8, .3, k); st().pitch = U.lerp(1, 1.15, k); Stage.post.u.uTense.value *= .9;
    Stage.post.u.uFlash.value = U.smooth(.78, 1, k);
    if (k >= 1) {
      const nw = !Save.book[f.sp.id], b = Save.book[f.sp.id] || (Save.book[f.sp.id] = { n: 0, best: 0, first: Date.now() }), rec = !nw && f.w > b.best * 1.02; b.n++; b.best = Math.max(b.best, f.w); Save.caught++;
      const info = { id: f.sp.id, sp: f.sp, w: f.w, k: f.k, isNew: nw, rec, seed: 1 + Math.floor(Math.random() * 12) }; const p = new V3(f.x0, 0, f.z0); drop(f); fish = fish.filter(o => o !== f); foe = null; state = 'leaf'; Stage.post.u.uTense.value = 0; Save.save();
      UI.leaf(info, () => { Stage.post.u.uFlash.value = 0; backHome(); if (nw) UI.colorIn(p); });
    }
  }

  // ---------- 鲲 ----------
  const K = {};
  function kunReady() { return Stage.env.season === 'winter' && !Save.kun && foundAll('winter') && Stage.env.night > .8; }
  function startKun() {
    state = 'kun'; t = 0; UI.cinema(true); Sound.hush(); suitor = null; const m = Fish.make('kun'); m.layers.set(1); m.renderOrder = -5; m.scale.setScalar(34); m.u.wet = .35; m.u.alpha = 0; m.u.amp = .05; m.u.flap = .35; m.u.glowk = .10; m.rotation.order = 'YXZ'; Stage.scene.add(m); K.m = m; K.step = 0; Stage.env.weather = 'clear'; Stage.env.wT = 999; fish.forEach(f => flee(f, castTo));
  }
  const smooth = U.smooth;
  function kun(dt) {
    const m = K.m, v = Stage.view, hole = Stage.water.u.uHole.value; m.u.t += dt * (t < 19 ? 1.1 : 1.7); Stage.env.hour = 23.5;
    const say = (i, at, a, b) => { if (K.step === i && t > at) { K.step++; UI.verse(a, b); } };
    say(0, 2.2, '北冥有鱼，', '其名为鲲。'); say(1, 10, '鲲之大，', '不知其几千里也。'); say(2, 20.5, '化而为鸟，', '其名为鹏。'); say(3, 28, '怒而飞，', '其翼若垂天之云。');
    if (t < 19) { // 自船下缓缓而过
      const k = t / 19; m.position.set(U.lerp(-30, 9, k), -3.4, U.lerp(24, -58, k)); m.rotation.y = Math.atan2(39, -82); m.rotation.x = 0; m.u.alpha = .78 * smooth(1.5, 5, t) * (1 - smooth(16.5, 19, t)); m.u.glowk = .5; hole.set(m.position.x, m.position.z, 22, .28 * smooth(1, 6, t) * (1 - smooth(16, 19, t))); v.k = .5; v.pos.set(1.5, U.lerp(3.5, 12, smooth(1, 8, t)), 12.5); v.look.set(2, U.lerp(1.7, -3.2, smooth(1, 7, t)) + 5 * smooth(13, 18, t), -10); v.fov = 44; if (Math.random() < dt * 5) Stage.water.ripple(U.rand(-6, 9), U.rand(-14, 0), 1); st().tilt = Math.sin(t * 1.3) * .05 * smooth(2, 5, t); st().roll = Math.sin(t * 1.1) * .06 * smooth(2, 5, t);
      if (!K.moan && t > 4) { K.moan = 1; Sound.whale(); }
    } else { // 破水，化鹏，没入月中
      const q = t - 19, k = U.clamp(q / 15); if (!K.breach) { K.breach = 1; hole.w = 0; Sound.breach(); for (let i = 0; i < 9; i++) Stage.splash.emit(U.rand(-14, 24), -50 + U.rand(-4, 4), 5.5, 1.7); m.renderOrder = -9; m.u.wet = 0; m.u.clip = 1; for (let i = 0; i < 8; i++) Stage.water.ripple(U.rand(-6, 14), U.rand(-22, -4), 1.6); }
      m.position.set(U.lerp(12, 46, smooth(.1, 1, k)), U.lerp(-18, 50, Math.pow(k, .8)), U.lerp(-62, -165, k)); m.rotation.y = U.lerp(2.75, 2.25, k); m.rotation.x = -U.lerp(1.15, .30, smooth(0, .55, k)); m.rotation.z = .55 * smooth(.15, .6, k) + Math.sin(q * .5) * .1; m.u.alpha = smooth(0, .6, q) * (1 - smooth(10.5, 15, q)); m.u.flap = U.lerp(.4, 1.0, smooth(1, 5, q)); m.u.glowk = .12 + .3 * smooth(3, 10, q); m.scale.setScalar(34 * U.lerp(1, 1.5, smooth(1, 6, q)));
      v.k = .7; v.pos.set(1.5, 3.2, 12); v.look.set(4, U.lerp(4, 8.5, smooth(0, 8, q)), -26); v.fov = 46; st().tilt *= .99; st().roll *= .99; if (q < 5 && Math.random() < dt * 8) Stage.splash.emit(U.rand(-10, 20), U.rand(-52, -30), 3, 1.2);
      if (q > 15.5) {
        Stage.scene.remove(m); Save.kun = true; Save.book.kun = { n: 1, best: 0, first: Date.now() }; Save.caught++; UI.cinema(false); state = 'leaf'; st().tilt = st().roll = 0; Stage.post.u.uFlash.value = 1; K.breach = K.moan = 0; Save.save();
        UI.leaf({ id: 'kun', sp: fishById('kun'), w: 0, isNew: true, seed: 1 }, () => { Stage.post.u.uFlash.value = 0; backHome(); UI.colorIn(null); UI.ending(); });
      }
    }
  }

  // ---------- 每帧 ----------
  function update(dt) {
    if (state === 'off') return; t += dt; if (hold) holdT += dt;
    const B = Stage.boat, s = st(), time = Stage.S.uTime.value;
    spawnT -= dt; if (spawnT <= 0 && state !== 'kun') { spawnT = 2.2; const n = fish.filter(f => !f.gone && !f.lead).length; if (n < 6) spawn(true); }
    fish = fish.filter(f => !f.gone); fish.forEach(f => { if (f !== foe) swim(f, dt); });
    if (state === 'idle' || state === 'charge') {
      const p = Stage.pick(mx, my); aimOk = !!p && p.z < 1.5 && p.z > -60; if (p) aim.copy(clampAim(p)); s.yaw = U.damp(s.yaw, Math.atan2(aim.x + .4, -aim.z) * .9, 3, dt); s.bend = U.damp(s.bend, .18, 4, dt); s.birdLook = 0; Stage.post.u.uTense.value *= .95;
      if (state === 'charge') { spread = .12 + 1.5 * Math.abs(Math.cos(Math.min(t, 40) * 1.75)) * (t < .9 ? 1 : .75); s.pitch = U.damp(s.pitch, 1.75, 4, dt); } else s.pitch = U.damp(s.pitch, .62, 3, dt);
      const v = Stage.view; v.k = 1.2; const lookDown = U.clamp((-my - .0) * .7, 0, .6); v.look.set(Stage.HOME.look.x + mx * .9, Stage.HOME.look.y - lookDown * 1.5, -10); endP.copy(B.tip).add(tmp.set(Math.sin(time * 1.3) * .05, -1.0, .1)); B.float.position.copy(endP); B.float.visible = true; B.float.rotation.set(0, 0, 0); B.drawLine(endP, 0, 0, time, Stage.cam);
      return;
    }
    if (state === 'fly') {
      const k = U.clamp(t / .85), e = U.clamp((t - .16) / .69); s.pitch = U.damp(s.pitch, .42, 13, dt); s.yaw = U.damp(s.yaw, Math.atan2(castTo.x + .4, -castTo.z) * .95, 8, dt); s.bend = U.lerp(-1.6, .3, k); endP.lerpVectors(castFrom, castTo, e); endP.y = U.lerp(castFrom.y, .05, e * e) + Math.sin(e * PI) * 1.9; B.float.visible = true; B.float.position.copy(endP); B.float.rotation.z = (1 - e) * 3; B.drawLine(endP, .25 * e, 0, time, Stage.cam); if (k >= 1) landFloat(); return;
    }
    if (state === 'wait' || state === 'bite') {
      waitT += dt; const v = Stage.view; v.k = .8; v.look.set(U.lerp(Stage.HOME.look.x, castTo.x, .35), 2.35, -10); v.pos.set(1.8, 4.9, 10.2); v.fov = 29;
      dipV += (-dip * 90 - dipV * 5) * dt; dip += dipV * dt; let y = dip * .12 + Math.sin(time * 1.9) * .012;
      if (state === 'wait') {
        if (hold && holdT > .42 && !(suitor && suitor.st === 'nibble')) { const d = Math.hypot(castTo.x - ORI.x, castTo.z - ORI.z); castTo.x -= (castTo.x - ORI.x) / d * dt * 3.4; castTo.z -= (castTo.z - ORI.z) / d * dt * 3.4; F.noteT -= dt; if (F.noteT <= 0) { F.noteT = .3; Sound.reel(Math.floor(9 - d), .2); Stage.water.ripple(castTo.x, castTo.z, .2); } if (d < 3) { reelIn(); hold = false; return; } }
        if (!suitor) {
          for (const f of fish) { if (f.st !== 'wander' || f.shy) continue; const d = Math.hypot(f.x - castTo.x, f.z - castTo.z), R = 3.6; if (d < R && Math.random() < dt * .55 * likes(f) * (1.15 - d / R)) { lure(f); break; } }
          if (waitT > 7 && Math.random() < dt * .4) { const c = fish.filter(f => f.st === 'wander' && likes(f) >= 1 && !f.shy).sort((a, b) => Math.hypot(a.x - castTo.x, a.z - castTo.z) - Math.hypot(b.x - castTo.x, b.z - castTo.z))[0]; if (c) lure(c); }
          if (waitT > 5 && kunReady()) return startKun();
        } else if (suitor.gone) suitor = null;
        else if (suitor.st === 'nibble' && suitor.t <= 0) {
          if (suitor.n-- > 0) { suitor.t = U.rand(.55, 1.5); dipV -= U.rand(1.2, 2.2); Stage.water.ripple(castTo.x, castTo.z, .22); Sound.nibble(); }
          else { state = 'bite'; t = 0; F.win = 1.45 - suitor.sp.rank * .16; Sound.bite(); Stage.water.ripple(castTo.x, castTo.z, .8); Stage.splash.emit(castTo.x, castTo.z, .22); UI.bite(Stage.project(castTo)); }
        }
      } else { y = -.34 * U.smooth(0, .12, t) + Math.sin(t * 22) * .03; if (Math.random() < dt * 8) Stage.water.ripple(castTo.x, castTo.z, .4); s.bend = U.damp(s.bend, 1.1, 9, dt); if (suitor) { suitor.h += Math.sin(t * 20) * .05; } if (t > F.win) { state = 'wait'; waitT = 2; Sound.escape(); UI.say('慢了一步，饵被衔走了'); takeBait(); if (suitor) flee(suitor, castTo); suitor = null; } }
      if (state === 'wait') s.bend = U.damp(s.bend, .22, 4, dt); s.pitch = U.damp(s.pitch, .5, 3, dt); s.yaw = U.damp(s.yaw, Math.atan2(castTo.x + .4, -castTo.z) * .92, 3, dt); s.birdLook = -s.yaw * 1.1;
      B.float.position.set(castTo.x, y, castTo.z); B.float.rotation.set(Math.sin(time * 1.2) * .08, 0, Math.sin(time * 1.5) * .1); endP.set(castTo.x, Math.max(.06, y + .3), castTo.z); B.drawLine(endP, state === 'bite' ? .05 : .2, 0, time, Stage.cam); return;
    }
    if (state === 'fight' || state === 'land') {
      B.float.visible = false; if (state === 'fight') fight(dt); else landing(dt);
      const f = foe; if (f) { endP.set(f.x + Math.sin(f.h) * f.len * .5 * Math.cos(f.pitch), f.y - Math.sin(f.pitch) * f.len * .5, f.z + Math.cos(f.h) * f.len * .5 * Math.cos(f.pitch)); if (state === 'fight') { if (f.y <= 0.01) endP.y = 0; B.drawLine(endP, U.clamp(.22 - F.T * .5, 0, .22), U.clamp(F.T), time, Stage.cam); } else B.drawLine(endP, 0, .3 * (1 - t / 1.7), time, Stage.cam); } return;
    }
    if (state === 'kun') { kun(dt); B.float.position.set(castTo.x, Math.sin(time * 2) * .05, castTo.z); endP.set(castTo.x, .1, castTo.z); B.drawLine(endP, .2, 0, time, Stage.cam); }
  }

  return {
    update, pointer, press, release, cancel, populate, F, get state() { return state; }, get foe() { return foe; }, get aim() { return aim; }, get aimOk() { return aimOk; }, get spread() { return spread; }, get fish() { return fish; }, get castTo() { return castTo; },
    start() { state = 'idle'; Stage.boat.setRod(Save.rod); backHome(); }, stop() { if (state === 'fight') endFight(); if (suitor) suitor.st = 'wander'; suitor = null; foe = null; state = 'off'; hold = false; Stage.boat.float.visible = false; },
    // 调试
    debug: { hookNow(id) { const f = addFish(fishById(id), 4, -8); castTo.set(4, 0, -8); suitor = f; state = 'bite'; hook(); return f; }, landNow() { F.stam = 0; F.dist = 3; land(); }, kun() { castTo.set(3, 0, -7); startKun(); }, setHold(v) { hold = v; } },
  };
})();
