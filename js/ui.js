// ===================== 题跋与界面：竖排、印章、册页 =====================
'use strict';

const UI = (() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  let ink, ic, dpr = 1, tween = null, cine = false, cur = null, place = 'river', biteFx = null, tipT = 0;
  const SHI = '子丑寅卯辰巳午未申酉戌亥';
  const seal = (txt, cls = '') => `<span class="seal ${cls}">${txt}</span>`;
  const found = sea => fishOf(sea).filter(f => Save.book[f.id]).length;
  const colorOf = sea => .18 + .82 * Math.pow(found(sea) / 6, .72);
  const unlocked = sea => { const i = SEASON_IDS.indexOf(sea); return i === 0 || found(SEASON_IDS[i - 1]) >= 3; };

  function init() {
    ink = $('#ink'); ic = ink.getContext('2d'); resize();
    $('#nav').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; Sound.tap(); ({ pond: () => goPond(), book, market, travel, paint: inscribe, sound: () => { const on = Sound.toggle(); b.classList.toggle('off', !on); Save.save(); } })[b.dataset.go](); });
    $('#bait').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b) { setBait(b.dataset.b); $('#bait').classList.remove('open'); } else $('#bait').classList.toggle('open'); });
    $('#nav [data-go=sound]').classList.toggle('off', !Save.sound);
    refresh();
  }
  function resize() { dpr = Math.min(devicePixelRatio || 1, 2); ink.width = innerWidth * dpr; ink.height = innerHeight * dpr; }
  function setBait(id) { if (id !== 'rice' && !(Save.baits[id] > 0)) { say(baitById(id).name + '已用尽，渔市有售'); return; } if (Angling.state === 'wait' || Angling.state === 'bite') { say('收竿之后再换饵'); return; } Save.bait = id; Sound.tap(); refresh(); }

  function refresh() {
    const s = SEASONS[Save.season]; $('#coin').textContent = U.cn(Math.min(9999, Math.floor(Save.coins)));
    $('#bait').innerHTML = `<div class="cur"><i>饵</i><b>${baitById(Save.bait).name}</b>${Save.bait === 'rice' ? '' : `<small>${U.cn(Save.baits[Save.bait] || 0)}</small>`}</div><div class="list">${BAITS.map(b => `<button data-b="${b.id}" class="${b.id === Save.bait ? 'on' : ''} ${b.id !== 'rice' && !Save.baits[b.id] ? 'none' : ''}">${b.name}<small>${b.id === 'rice' ? '不尽' : U.cn(Save.baits[b.id] || 0)}</small></button>`).join('')}</div>`;
    if (place === 'pond') { $('#head h1').textContent = '砚池'; $('#head p').innerHTML = '我家洗砚池头树，<br>朵朵花开淡墨痕。'; $('#head .seal').textContent = '池'; } else { $('#head h1').textContent = s.name; $('#head p').innerHTML = s.poem.join('<br>'); $('#head .seal').textContent = s.seal; }
    $('#nav [data-go=pond] span').textContent = place === 'pond' ? '归舟' : '砚池'; document.body.classList.toggle('at-pond', place === 'pond');
  }
  let lastClock = ''; function clock() { const e = Stage.env, c = SHI[Math.floor(((e.hour + 1) % 24) / 2)] + '时　' + WEATHER_NAME[e.weather]; if (c !== lastClock) { lastClock = c; $('#clock').textContent = c; } const n = e.night > .5 && !Leaf.open; if (document.body.classList.contains('night') !== n) document.body.classList.toggle('night', n); }

  // ---------- 言语 ----------
  let sayT; function say(msg) { const s = $('#say'); s.textContent = msg; s.classList.remove('on'); void s.offsetWidth; s.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => s.classList.remove('on'), 3400); }
  function tip(key, html, times = 2) { const n = Save.tips[key] || 0; if (n >= times) return; Save.tips[key] = n + 1; const t = $('#tip'); t.innerHTML = html; t.classList.add('on'); tipT = 8; }
  function verse(a, b) { const v = $('#verse'); v.innerHTML = `<div>${[...a].map((c, i) => `<i style="animation-delay:${i * .22}s">${c}</i>`).join('')}</div><div>${[...b].map((c, i) => `<i style="animation-delay:${1.3 + i * .2}s">${c}</i>`).join('')}</div>`; v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); }
  function float(txt, nx, ny) { const f = el('div', 'float', txt); f.style.left = (nx * .5 + .5) * 100 + '%'; f.style.top = (-.5 * ny + .5) * 100 + '%'; document.body.append(f); setTimeout(() => f.remove(), 1600); }
  function fight(on) { document.body.classList.toggle('fighting', on); if (!on) $('#tip').classList.remove('on'); }
  function cinema(on) { cine = on; document.body.classList.toggle('cinema', on); if (!on) $('#verse').classList.remove('on'); }
  function bite(p) { biteFx = { t: 0, x: p.x, y: p.y }; }

  // ---------- 转场：洇开 / 褪去 ----------
  function wipe(mid, quick) { if (tween) return; const u = Stage.post.u.uInk; tween = { t: 0, a: quick ? .45 : .8, b: quick ? 1.1 : 2.2, f(dt) { this.t += dt; if (this.t < this.a) u.value = 1 - this.t / this.a; else { if (!this.done) { this.done = 1; u.value = 0; mid && mid(); } const k = (this.t - this.a) / this.b; u.value = U.clamp(k * k * .55 + k * .45); if (k >= 1) { u.value = 1; tween = null; } } } }; }
  function inkIn(sec, cb) { const u = Stage.post.u.uInk; u.value = 0; let q = 0; tween = { f(dt) { q += dt / sec; u.value = U.clamp(q * q * .6 + q * .4); if (q >= 1) { u.value = 1; tween = null; cb && cb(); } } }; }

  // ---------- 册页：起鱼 ----------
  function leaf(info, done) {
    const sp = info.sp, L = $('#leaf'), k = sp.id === 'kun'; document.body.classList.add('reading'); Leaf.show(info); const v = Math.max(1, Math.round(sp.price * (.6 + .8 * (info.k || 0))));
    L.innerHTML = `<div class="name"><h2>${sp.name}</h2>${sp.alias ? `<small>${sp.alias}</small>` : ''}${seal(RANK[sp.rank].seal, 'big')}</div>
      <div class="poem"><p>${sp.line.replace(/[，。；]/g, m => m + '<br>').replace(/<br>$/, '')}</p><small>${sp.from}</small></div>
      <div class="rec">${k ? '<b>不可称量</b>' : `<b>重${U.weight(info.w)}</b>`}${info.isNew ? '<em>初见</em>' : info.rec ? '<em>逾旧录</em>' : ''}</div>
      <div class="note">${sp.note}</div>
      <div class="acts">${k ? '<button data-a="end">合　卷</button>' : `<button data-a="keep">养入砚池</button><button data-a="sell">换酒钱<small>${U.cn(v)}文</small></button><button data-a="free">放归江湖</button>`}</div>`;
    L.className = 'on r' + sp.rank; setTimeout(() => Sound.brush(), 300); setTimeout(() => Sound.brush(), 900); setTimeout(() => { if (L.classList.contains('on')) Sound.seal(); }, 3100); if (info.isNew) Sound.xiao(9, 3, 1.6, .05);
    let used = false; L.onclick = e => { const b = e.target.closest('[data-a]'); if (!b || used) return; const a = b.dataset.a;
      if (a === 'keep') { if (Save.pond.length >= Pond.CAP) { say('砚池已满，先放归几尾吧'); return; } Pond.add(info); say(sp.name + '入了砚池'); Sound.plop(); tip('pond', '点<b>砚池</b>去看它。撒食喂养，它会长大，会生儿育女。', 1); }
      if (a === 'sell') { Save.coins += v; Sound.coin(); say(`换得${U.cn(v)}文，沽酒去`); } if (a === 'free') { Save.yuan += 1 + sp.rank * 2; Sound.plop(); say(['它回头看了你一眼', '圈圈涟漪，算是道谢', '水面一静，又有鱼影围拢过来', '善缘渐厚，珍奇愈近'][Math.min(3, Math.floor(Save.yuan / 6))]); if (Math.random() < .5) Angling.fish.forEach(f => f.shy = 0); }
      used = true; Sound.page(); Save.save(); refresh(); L.className = ''; document.body.classList.remove('reading'); wipe(() => { Leaf.hide(); done(); }, true); };
  }
  function colorIn(p) {
    const s = Save.season, n = found(s); setTimeout(() => { Stage.bloom(p, colorOf(s)); Sound.colorIn(); say(n >= 6 ? '此卷设色，大成。' : `画上又添了一笔颜色　六中得${U.cn(n)}`); }, 500);
    if (n === 3) { const nx = SEASON_IDS[SEASON_IDS.indexOf(s) + 1]; if (nx) setTimeout(() => { say(`时序流转，可往${SEASONS[nx].name}行舟了`); $('#nav [data-go=travel]').classList.add('new'); Sound.bell(); }, 5200); } if (n === 5) setTimeout(() => say(s === 'winter' ? '江上忽然静得出奇……夜深时，再来看看' : '听说此间还有一种灵物，只在传说里'), 5200);
  }

  // ---------- 砚池 ----------
  function goPond(back) {
    if (tween || Angling.state === 'fight' || Angling.state === 'land') { say('鱼还在线上'); return; } if (Angling.state === 'kun') return; closePanel();
    if (place === 'pond') wipe(() => { place = 'river'; Pond.hide(); refresh(); Angling.start(); Stage.setColor(colorOf(Save.season)); }); else { Angling.stop(); wipe(() => { place = 'pond'; Pond.show(); refresh(); Stage.setColor(1); if (!Save.pond.length) say('池中尚空。去钓一尾来养吧。'); else tip('feed', '点水面<b>撒食</b>，点鱼<b>细看</b>，浮起的<b>珠子</b>可换钱。'); }); }
  }
  function pondCard(d) {
    const c = $('#card'); if (!d) { c.classList.remove('on'); return; } const sp = fishById(d.id), v = Pond.value(d), days = Math.max(1, Math.ceil((Date.now() - d.born) / 864e5)); c.dataset.uid = d.uid;
    const mood = d.fed > .7 ? '腹中饱足，悠然自得' : d.fed > .35 ? '不饥不饱，四处闲逛' : '饿了，望着水面出神', g = d.grow >= 1 ? '已长成' : d.grow > .6 ? '半大' : d.grow > .25 ? '尚幼' : '初生';
    c.innerHTML = `<h3 title="点此题名" data-a="name">${d.name || (d.hue ? HUES[d.hue].name + '·' : '') + sp.name}</h3><p>${sp.name}　${g}<br>入池第${U.cn(days)}日</p><p class="mood">${mood}</p><div><button data-a="name">题名</button><button data-a="sell">换钱<small>${U.cn(v)}文</small></button><button data-a="free">放归</button></div>`; c.classList.add('on');
    c.onclick = e => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'name') { const h = c.querySelector('h3'); h.contentEditable = true; h.textContent = d.name; h.focus(); const ok = () => { h.contentEditable = false; d.name = h.textContent.trim().slice(0, 6); Save.save(); pondCard(d); }; h.onblur = ok; h.onkeydown = k => { k.stopPropagation(); if (k.key === 'Enter') { k.preventDefault(); h.blur(); } }; return; } Save.pond.splice(Save.pond.indexOf(d), 1); if (a.dataset.a === 'sell') { Save.coins += v; Sound.coin(); say(`换得${U.cn(v)}文`); } else { Save.yuan += 2 + sp.rank * 2; Sound.plop(); say('去吧，江湖路远'); } Save.save(); Pond.select(null); Pond.sync(); refresh(); };
  }

  // ---------- 卷轴面板 ----------
  function panel(cls, title, html, bind) { if (cur === cls) return closePanel(); if (['fight', 'land', 'kun'].includes(Angling.state)) return; const p = $('#panel'); cur = cls; p.className = 'on ' + cls; p.innerHTML = `<button class="close" aria-label="合上">合</button><h2>${title}</h2><div class="body">${html}</div>`; document.body.classList.add('reading'); Sound.page(); p.querySelector('.close').onclick = () => { Sound.page(); closePanel(); }; bind && bind(p); }
  function closePanel() { if (!cur) return; cur = null; $('#panel').className = ''; if (!Leaf.open) document.body.classList.remove('reading'); }
  function book() {
    const n = FISH.filter(f => Save.book[f.id]).length;
    panel('book', '鱼谱', SEASON_IDS.map(s => `<section><header><b>${SEASONS[s].seal}</b><span>${SEASONS[s].name}</span><small>${found(s) >= 6 ? '全' : found(s) ? '得' + U.cn(found(s)) : '未见'}</small></header>${fishOf(s).map(f => { const b = Save.book[f.id]; return `<article class="${b ? '' : 'un'}" data-f="${f.id}"><div class="pic"></div>${b ? `<h3>${f.name}</h3><p class="line">${f.line}</p><p class="from">${f.from}</p><p class="note">${f.note}</p><footer>${f.id === 'kun' ? '一见' : `得${U.cn(b.n)}尾　最重${U.weight(b.best)}`}</footer>${seal(RANK[f.rank].seal)}` : `<h3>未　识</h3><p class="note">${f.hint}</p>`}</article>`; }).join('')}</section>`).join('') + `<div class="colophon">共识得${U.cn(n)}种<br>抛竿${U.cn(Save.casts)}次<br>起鱼${U.cn(Save.caught)}尾</div>`, p => {
      const q = [...p.querySelectorAll('.pic')]; (function next() { const x = q.shift(); if (!x || cur !== 'book') return; x.style.backgroundImage = `url(${Leaf.thumb(x.parentNode.dataset.f)})`; x.classList.add('in'); setTimeout(next, 16); })(); const b = p.querySelector('.body'); b.onwheel = e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { b.scrollLeft += e.deltaY; e.preventDefault(); } }; const i = SEASON_IDS.indexOf(Save.season); if (i > 0) b.scrollLeft = p.querySelectorAll('section')[i].offsetLeft - 60; });
  }
  function market() {
    const item = (k, i, x, own, on) => `<li class="${own ? 'own' : ''}"><b>${x.name}</b><p>${x.desc}</p>${on ? '<em>用着</em>' : own ? '<em class="dim">已有</em>' : `<button data-k="${k}" data-i="${i}" ${Save.coins < x.cost ? 'class="poor"' : ''}>${U.cn(x.cost)}文${x.pack ? `<small>${U.cn(x.pack)}份</small>` : ''}</button>`}</li>`;
    const html = () => `<div class="col"><h3>竿</h3><ul>${RODS.map((r, i) => item('rod', i, r, i <= Save.rod, i === Save.rod)).join('')}</ul></div><div class="col"><h3>线</h3><ul>${LINES.map((r, i) => item('line', i, r, i <= Save.line, i === Save.line)).join('')}</ul></div><div class="col"><h3>饵</h3><ul>${BAITS.filter(b => b.cost).map(b => item('bait', b.id, b, false)).join('')}</ul></div><div class="col"><h3>砚池清供</h3><ul>${DECOR.map(d => item('decor', d.id, d, Save.decor.includes(d.id))).join('')}</ul></div><div class="purse">囊中${U.cn(Math.min(9999, Math.floor(Save.coins)))}文</div>`;
    panel('market', '渔市', html(), p => { const B = p.querySelector('.body'); B.onclick = e => { const b = e.target.closest('button'); if (!b) return; const { k, i } = b.dataset, x = { rod: RODS[i], line: LINES[i], bait: baitById(i), decor: DECOR.find(d => d.id === i) }[k]; if (Save.coins < x.cost) { say('囊中羞涩'); Sound.escape(); return; } if ((k === 'rod' || k === 'line') && Angling.state === 'fight') return; Save.coins -= x.cost; if (k === 'rod') { Save.rod = +i; Stage.boat.setRod(+i); } if (k === 'line') Save.line = +i; if (k === 'bait') { Save.baits[i] = (Save.baits[i] || 0) + x.pack; if (Save.bait === 'rice') Save.bait = i; } if (k === 'decor') { Save.decor.push(i); say(x.name + '已送到砚池'); } Sound.coin(); Sound.seal(); Save.save(); refresh(); const st = B.scrollTop; B.innerHTML = html(); B.scrollTop = st; }; });
  }
  function travel() {
    $('#nav [data-go=travel]').classList.remove('new');
    panel('travel', '行舟', SEASON_IDS.map(s => { const S = SEASONS[s], ok = unlocked(s); return `<button class="scroll ${ok ? '' : 'lock'} ${s === Save.season ? 'here' : ''}" data-s="${s}" style="--img:url(img/${s}.jpg)"><i></i><b>${S.name}</b><p>${S.poem.join('<br>')}</p><small>${ok ? (s === Save.season ? '舟泊于此' : found(s) >= 6 ? '六种俱全' : `识得${U.cn(found(s))}种`) : `于${SEASONS[SEASON_IDS[S.order - 1]].name}识得三种鱼后可往`}</small>${seal(S.seal)}</button>`; }).join(''), p => p.querySelector('.body').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s; if (b.classList.contains('lock')) { say('时令未至'); return; } if (Angling.state === 'fight') return; if (s === Save.season && place === 'river') return closePanel(); closePanel(); go(s); });
  }
  function go(s) { Angling.stop(); Sound.page(); wipe(() => { place = 'river'; Pond.hide(); Save.season = s; Stage.setSeason(s); Stage.setColor(colorOf(s)); Sound.season(s); Angling.populate(); Angling.start(); Save.save(); refresh(); head(); }); }
  function head() { const h = $('#head'); h.classList.remove('write'); void h.offsetWidth; h.classList.add('write'); }

  // ---------- 题画 ----------
  function inscribe() {
    const cv = Stage.snapshot(), c = cv.getContext('2d'), w = cv.width, h = cv.height, u = h / 900, night = Stage.env.night > .5, s = SEASONS[Save.season], d = new Date(); const col = night ? '#e9dcb8' : '#1b1e21'; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    const lines = place === 'pond' ? ['我家洗砚池头树，', '朵朵花开淡墨痕。'] : s.poem; const x0 = w - 74 * u; lines.forEach((l, i) => { c.font = `${46 * u}px "YG Xing"`; [...l.replace(/[，。]/g, '')].forEach((ch, j) => c.fillText(ch, x0 - i * 62 * u, (84 + j * 52 + i * 18) * u)); });
    const y = d.getFullYear(), gz = '甲乙丙丁戊己庚辛壬癸'[(y - 4) % 10] + '子丑寅卯辰巳午未申酉戌亥'[(y - 4) % 12]; const sig = `${gz}年${U.cn(d.getMonth() + 1)}月${U.cn(d.getDate())}日垂钓于${place === 'pond' ? '砚池' : s.name}`; c.font = `${19 * u}px "YG Kai"`; [...sig].forEach((ch, j) => c.fillText(ch, x0 - 118 * u, (110 + j * 23) * u)); const sy = (110 + sig.length * 23 + 22) * u, sx = x0 - 118 * u, z = 36 * u; c.fillStyle = '#b32f1c'; c.fillRect(sx - z / 2, sy - z / 2, z, z); c.fillStyle = '#f6ecd8'; c.font = `${15 * u}px "YG Kai"`; ['风', '月', '一', '竿'].forEach((ch, i) => c.fillText(ch, sx + (i % 2 ? 0 : 0) + (i < 2 ? -1 : 1) * 8 * u, sy + (i % 2 ? 1 : -1) * 8 * u));
    Sound.seal(); const F = $('#flash'); F.classList.remove('on'); void F.offsetWidth; F.classList.add('on'); cv.toBlob(b => { const a = el('a'); a.href = URL.createObjectURL(b); a.download = `一竿风月-${place === 'pond' ? '砚池' : s.name}-${Date.now() % 1e6}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); say('已题款钤印，存为一幅画'); });
  }
  function ending() {
    const n = FISH.filter(f => Save.book[f.id]).length; setTimeout(() => panel('end', '', `<div class="fin"><h2>一竿风月</h2><p>${n >= FISH.length ? '四卷皆已设色，二十四种鱼尽在谱中。<br>此画，成。' : `识得${U.cn(n)}种，尚有${U.cn(FISH.length - n)}种未入谱。<br>画未竟，江湖仍在。`}</p><p class="q">一竿风月，一蓑烟雨，家在钓台西住。<small>陆游《鹊桥仙》</small></p>${seal('风一<br>月竿', 'big')}</div>`), 7000);
  }

  // ---------- 墨圈：落点与鱼的气力 ----------
  function ring(x, y, rx, ry, from, sweep, w, color, alpha, seed) { ic.strokeStyle = color; ic.lineCap = 'round'; const br = 7; for (let j = 0; j < br; j++) { const q = (j / (br - 1) - .5) * w; ic.lineWidth = w / br * (1 + U.h1(j + seed) * .9); ic.beginPath(); let pen = false; const n = Math.max(4, Math.ceil(sweep * 12)); for (let i = 0; i <= n; i++) { const a = from + sweep * i / n, k = i / n, tp = Math.sin(Math.PI * Math.min(1, .16 + k * .92)), wob = 1 + (U.n1(a * 1.6 + seed) - .5) * .09, dry = U.n1(a * 3 + j * 7 + seed) + (1 - k) * .3 > .34; const px = x + Math.cos(a) * (rx * wob + q * tp), py = y + Math.sin(a) * (ry * wob + q * tp * ry / rx); if (dry) { pen ? ic.lineTo(px, py) : ic.moveTo(px, py); pen = true; } else pen = false; } ic.globalAlpha = alpha * (.5 + .5 * U.h1(j * 3 + seed)); ic.stroke(); } ic.globalAlpha = 1; }
  let ens = 0;
  function draw(dt) {
    ic.setTransform(dpr, 0, 0, dpr, 0, 0); ic.clearRect(0, 0, innerWidth, innerHeight); if (cine || Leaf.open || place === 'pond') return; const st = Angling.state, dark = Stage.env.night > .5 ? '#e8dfc6' : '#1a1d20', T = Stage.S.uTime.value;
    if ((st === 'idle' || st === 'charge') && Angling.aimOk && !document.body.classList.contains('reading') && !document.body.classList.contains('intro')) { const p = Angling.aim, a = Stage.project(p), k = Stage.project(new THREE.Vector3(p.x + 1, 0, p.z)), px = Math.abs(k.x - a.x), fl = .34, r = st === 'charge' ? .14 + Angling.spread : .42 + Math.sin(T * 2) * .03; ring(a.x, a.y, px * r, px * r * fl, T * .3, 5.6, st === 'charge' ? 6 : 3, st === 'charge' && Angling.spread < .3 ? '#b8321f' : dark, st === 'charge' ? .85 : .5, 3); ic.fillStyle = '#b8321f'; ic.globalAlpha = .8; ic.beginPath(); ic.ellipse(a.x, a.y, 3, 2, 0, 0, 7); ic.fill(); ic.globalAlpha = 1; }
    if (st === 'fight' && Angling.foe) { ens = U.damp(ens, 1, 4, dt); const f = Angling.foe, F = Angling.F, a = Stage.project(new THREE.Vector3(f.x, Math.max(0, f.y), f.z)), hot = U.smooth(.62, 1.02, F.T), c = new THREE.Color(dark).lerp(new THREE.Color('#c8331c'), hot), sh = hot * 3 + F.strain * 5, R = U.clamp(46 + f.len * 20, 50, 104) * (1.5 - .5 * ens) * (1 + .05 * hot * Math.sin(T * 40)), sw = Math.PI * 2 * U.clamp(F.stam); ring(a.x + (Math.random() - .5) * sh, a.y + (Math.random() - .5) * sh, R, R * .92, -Math.PI / 2 - .4, Math.max(.05, sw * .97), 9 + 6 * hot, '#' + c.getHexString(), .82 * ens, 9); if (F.strain > .05) ring(a.x, a.y, R * 1.2, R * 1.1, -Math.PI / 2, Math.PI * 2 * F.strain, 3, '#c8331c', .9, 4); } else ens = 0;
    if (biteFx) { biteFx.t += dt; const k = biteFx.t / .9; if (k > 1 || st !== 'bite' && k > .4) biteFx = null; else { ring(biteFx.x, biteFx.y - 14, 22 + 46 * Math.sqrt(k), (22 + 46 * Math.sqrt(k)) * .9, 1, 5.9, 8 * (1 - k) + 1, '#c8331c', 1 - k, 5); } }
  }
  function update(dt) { if (tween) tween.f(dt); clock(); draw(dt); if (tipT > 0) { tipT -= dt; if (tipT <= 0) $('#tip').classList.remove('on'); } }

  // ---------- 开卷 ----------
  function intro() {
    document.body.classList.add('intro'); Stage.post.u.uInk.value = 0; Stage.post.u.uInkAt.value.set(.36, .15, .9); const HOLD = .335, I = $('#intro'), fresh = !Save.caught; let q = 0; tween = { f(dt) { q = Math.min(1, q + dt / 5); Stage.post.u.uInk.value = HOLD * (1 - Math.pow(1 - q, 2)); } };
    if (!fresh) I.querySelector('button').textContent = '续　卷';
    I.querySelector('button').onclick = () => { Sound.init(); Sound.season(Save.season); Sound.drum(.5); Sound.pluck(0, { v: .6, vib: 1 }); Sound.pluck(5, { v: .5, when: .5 }); Sound.pluck(9, { v: .4, when: 1.1, vib: 1 }); I.classList.add('gone'); let k = Stage.post.u.uInk.value; tween = { f(dt) { k += dt * .22 * (.5 + k); Stage.post.u.uInk.value = U.clamp(k); if (k >= 1) { Stage.post.u.uInk.value = 1; Stage.post.u.uInkAt.value.set(.5, .5, .3); tween = null; } } }; setTimeout(() => { document.body.classList.remove('intro'); I.remove(); Angling.start(); head(); tip('cast', '移动鼠标看准鱼影，<b>按住</b>蓄势，墨圈收拢时<b>松开</b>，抛竿。落在鱼近旁，莫砸在它头上。'); }, 2600); };
  }
  return { init, intro, resize, refresh, update, say, tip, verse, float, fight, cinema, bite, leaf, colorIn, pondCard, closePanel, ending, wipe, inkIn, goPond, book, market, travel, inscribe, go, setBait, colorOf, found, unlocked, get place() { return place; }, get busy() { return !!tween || !!cur || Leaf.open || document.body.classList.contains('intro'); }, get panel() { return cur; } };
})();
