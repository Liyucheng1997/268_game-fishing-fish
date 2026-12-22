// ===================== 开卷 =====================
'use strict';

(async function () {
  const q = new URLSearchParams(location.search);
  if (q.has('demo')) Save.frozen = true; else Save.load();          // ?demo 不读不写存档
  try { await Promise.race([Promise.all(['64px "YG Xing"', '24px "YG Kai"', '16px "YG Song"'].map(f => document.fonts.load(f, '一竿风月'))), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  await new Promise(r => setTimeout(r, 60));

  if (q.get('season')) Save.season = q.get('season');
  if (q.get('found')) FISH.filter(f => f.id !== 'kun' && (q.get('found') === 'all' || q.get('found').split(',').includes(f.id) || q.get('found').split(',').includes(f.sea))).forEach(f => Save.book[f.id] = { n: 1 + f.rank, best: f.w[1] * .7, first: Date.now() });
  if (q.get('coins')) Save.coins = +q.get('coins');

  try { Stage.init(document.getElementById('gl')); }
  catch (e) { document.querySelector('#intro p').textContent = '这幅画需要支持 WebGL2 的浏览器才能展开。'; console.error(e); return; }
  Leaf.init(); Pond.init(); UI.init();
  Stage.setSeason(Save.season); Stage.setColor(UI.colorOf(Save.season)); Stage.env.hour = q.get('hour') ? +q.get('hour') : Save.hour;
  if (q.get('wx')) { Stage.rollWeather(q.get('wx')); Stage.env.wT = 1e9; Stage.snap(); }
  if (Save.lastSeen) Pond.elapse((Date.now() - Save.lastSeen) / 1000);
  Angling.populate();

  // ---------- 输入 ----------
  const gl = document.getElementById('gl'), nrm = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  addEventListener('pointermove', e => { const [x, y] = nrm(e); Angling.pointer(x, y); if (Pond.open && e.target === gl) gl.style.cursor = Pond.hover(x, y) ? 'pointer' : 'crosshair'; });
  gl.addEventListener('pointerdown', e => {
    if (e.button) return; const [x, y] = nrm(e); Angling.pointer(x, y); Sound.init();
    if (UI.panel) { UI.closePanel(); return; } if (UI.busy) return;
    if (Pond.open) { Pond.click(x, y); return; }
    Stage.cam && Angling.update(0); Angling.press();
  });
  addEventListener('pointerup', () => Angling.release()); addEventListener('pointercancel', () => Angling.cancel()); addEventListener('blur', () => { if (Angling.state === 'charge') Angling.cancel(); else Angling.release(); });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.repeat || e.target.isContentEditable) return;
    if (e.code === 'Space') { e.preventDefault(); if (!UI.busy && !Pond.open) Angling.press(); }
    else if (e.code === 'Escape') UI.closePanel();
    else if (!UI.busy || UI.panel) { const k = { KeyP: 'goPond', KeyB: 'book', KeyM: 'market', KeyT: 'travel' }[e.code]; if (k) UI[k](); const n = 'Digit1 Digit2 Digit3 Digit4'.split(' ').indexOf(e.code); if (n >= 0) UI.setBait(BAITS[n].id); }
  });
  addEventListener('keyup', e => { if (e.code === 'Space') Angling.release(); });
  addEventListener('resize', () => { Stage.resize(); UI.resize(); Pond.resize(); });
  addEventListener('beforeunload', () => { Save.hour = Stage.env.hour; Save.save(); });

  // ---------- 循环 ----------
  let last = performance.now(), slow = 0, saveT = 0;
  function step(dt) {
    Stage.env.hour = (Stage.env.hour + (q.has('freeze') ? 0 : dt * 24 / 540)) % 24;   // 九分钟一昼夜
    if (!UI.panel) Angling.update(dt); Stage.update(dt); Leaf.update(dt); Pond.update(dt); UI.update(dt);
    Sound.update(dt, Stage.env, Pond.open ? 'pond' : Angling.state === 'fight' ? 'fight' : 'river');
    if ((saveT += dt) > 15) { saveT = 0; Save.hour = Stage.env.hour; Save.save(); }
  }
  function frame(now) {
    requestAnimationFrame(frame); const raw = now - last; last = now; step(Math.min(.05, Math.max(0, raw / 1000))); Stage.render();
    if (raw > 26 && raw < 70 && document.hasFocus()) slow++; else slow = Math.max(0, slow - 2);       // 机器吃力时降低画布精度
    if (slow > 140 && Stage.quality > .5) { Stage.quality = Stage.quality > .8 ? .75 : .5; slow = 0; }
  }
  if (q.has('debug')) window.__step = (sec, fps = 40) => { for (let i = 0; i < sec * fps; i++) step(1 / fps); Stage.render(); return Angling.state; };

  const b = document.querySelector('#intro button'); b.disabled = false; b.textContent = '落　笔'; UI.intro(); window.__ready = performance.now();
  if (q.has('skip')) { b.click(); }
  requestAnimationFrame(t => { last = t; frame(t); });
})();
