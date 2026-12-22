// ===================== 声音：古琴、洞箫、水与风，全部现场合成 =====================
'use strict';

const Sound = (() => {
  let ac = null, out, dry, wet, music, sfx, amb, on = true, ready = false;
  let season = 'spring', nextPhrase = 3, tenseOsc = null, hushed = 0, deg0 = 4, lastBird = 4, lastBell = 0, lastBub = 0;
  const now = () => ac.currentTime;
  const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const FL = (type, f, q = .7, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  const buf = {};

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = .004; comp.release.value = .3; comp.connect(ac.destination);
    out = G(on ? .9 : 0, comp); dry = G(1, out);
    // 山谷混响：早反射 + 渐暗的尾音
    const n = ac.sampleRate * 4.2, ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, k = .55 * Math.pow(1 - t, 1.5) + .03; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - t, 2.6) * (i < 900 ? i / 900 : 1); } for (let e = 0; e < 7; e++) d[Math.floor(ac.sampleRate * (.03 + Math.random() * .22))] += (Math.random() - .5) * .7; }
    const cv = ac.createConvolver(); cv.buffer = ir; wet = G(1); wet.connect(cv); cv.connect(G(.85, out));
    music = G(Save.music, dry); music.connect(G(.5, wet)); sfx = G(.9, dry); sfx.connect(G(.22, wet)); amb = G(1, dry); amb.connect(G(.12, wet));
    // 噪声
    const mk = (name, sec, fn) => { const b = ac.createBuffer(2, ac.sampleRate * sec, ac.sampleRate); for (let c = 0; c < 2; c++) fn(b.getChannelData(c)); buf[name] = b; };
    mk('white', 3, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    mk('brown', 6, d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } const f = ac.sampleRate * .5; for (let i = 0; i < f; i++) d[i] = d[i] * i / f + d[d.length - f + i] * (1 - i / f); });
    ready = true; beds();
  }

  // ---------- 古琴：Karplus-Strong + 琴体共鸣 ----------
  const strings = {};
  function string(freq, harm) {
    const key = Math.round(freq * 10) + (harm ? 'h' : ''); if (strings[key]) return strings[key];
    const sr = ac.sampleRate, dur = harm ? 3 : 5.2, n = Math.floor(sr * dur), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), bright = harm ? .5 : .5 - Math.min(.10, freq / 9000), P = sr / freq - bright; let N = Math.floor(P), fr = P - N; if (fr < .12) { N--; fr++; } // 小数延迟交给全通滤波
    const line = new Float32Array(N + 2); let lp = 0; // 起拨：指腹 + 指甲
    for (let i = 0; i < N; i++) { const w = Math.random() * 2 - 1; lp += (w - lp) * (harm ? .25 : .34); const x = i / N; line[i] = lp * 1.6 * (.35 + .65 * Math.sin(Math.PI * Math.min(1, x * 2.6))); }
    let s = 0; for (let i = 0; i < N; i++) s += line[i]; s /= N; for (let i = 0; i < N; i++) line[i] -= s;
    const decay = Math.pow(.001, 1 / (freq * (harm ? 2.6 : 5.6))); let p = 0, prev = 0, ap = 0, apx = 0; const C = (1 - fr) / (1 + fr);
    for (let i = 0; i < n; i++) { const a = line[p], y = (a * (1 - bright) + prev * bright) * decay; prev = a; const q = C * y + apx - C * ap; apx = y; ap = q; line[p] = q; p = (p + 1) % N; d[i] = a; }
    if (harm) for (let i = 0; i < n; i++) { const t = i / sr; d[i] = d[i] * .3 + Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 1.9) * .34 + Math.sin(4 * Math.PI * freq * t) * Math.exp(-t * 3.4) * .1; }
    // 琴体：几处木质共鸣
    const res = [[118, .985, .10], [212, .982, .09], [385, .972, .06]]; const o = new Float32Array(n);
    res.forEach(([f, r, g]) => { const w = 2 * Math.PI * f / sr, a1 = -2 * r * Math.cos(w), a2 = r * r; let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const y = d[i] * g - a1 * y1 - a2 * y2; y2 = y1; y1 = y; o[i] += y; } });
    let m = 0; for (let i = 0; i < n; i++) { d[i] = d[i] * .85 + o[i] * .5; m = Math.max(m, Math.abs(d[i])); } const fo = sr * .3; for (let i = 0; i < n; i++) d[i] = d[i] / m * .8 * Math.min(1, i / 40) * Math.min(1, (n - i) / fo);
    return strings[key] = b;
  }
  const hz = deg => { const s = SEASONS[season], k = s.mode.length, o = Math.floor(deg / k); return s.root * .5 * Math.pow(2, o + s.mode[((deg % k) + k) % k] / 12); };
  // deg 音级；o: v 力度, when, slide 自下方几度滑入, vib 吟猱, pan, bus
  function pluck(deg, o = {}) {
    if (!ready || !on) return; const f = hz(deg), base = Math.max(55, f), t = now() + (o.when || 0), src = ac.createBufferSource(); src.buffer = string(base, o.harm);
    const v = (o.v === undefined ? .5 : o.v), g = G(0), lp = FL('lowpass', 900 + v * 5200, .5), pn = ac.createStereoPanner(); pn.pan.value = o.pan === undefined ? U.clamp((deg - 6) * .04, -.4, .4) : o.pan;
    g.gain.setValueAtTime(v, t); if (o.len) g.gain.setTargetAtTime(0, t + o.len, .18);
    if (o.slide) { const r = hz(deg - o.slide) / f; src.playbackRate.setValueAtTime(r, t); src.playbackRate.setValueAtTime(r, t + .10); src.playbackRate.exponentialRampToValueAtTime(1, t + .32); }
    if (o.vib) { const l = ac.createOscillator(), lg = G(0, src.playbackRate); l.frequency.value = 4.2 + Math.random(); lg.gain.setValueAtTime(0, t + .35); lg.gain.linearRampToValueAtTime(.009 * o.vib, t + .8); lg.gain.linearRampToValueAtTime(0, t + 2.4); l.connect(lg); l.start(t); l.stop(t + 2.6); }
    src.connect(lp); lp.connect(g); g.connect(pn); pn.connect(o.bus || music); src.start(t); src.stop(t + 5.2);
  }
  // ---------- 洞箫 ----------
  function xiao(deg, dur, when = 0, v = .1) {
    if (!ready || !on) return; const f = hz(deg), t = now() + when, g = G(0), o1 = ac.createOscillator(), o2 = ac.createOscillator(), o3 = ac.createOscillator(), n = ac.createBufferSource(); n.buffer = buf.white; n.loop = true;
    [o1, o2, o3].forEach((o, i) => { o.frequency.setValueAtTime(f * (i + 1) * .965, t); o.frequency.exponentialRampToValueAtTime(f * (i + 1), t + .16); }); const vib = ac.createOscillator(), vg = G(0); vib.frequency.value = 4.9; vg.gain.setValueAtTime(0, t + dur * .35); vg.gain.linearRampToValueAtTime(f * .009, t + dur * .75); vib.connect(vg); [o1, o2, o3].forEach(o => vg.connect(o.frequency));
    const bp = FL('bandpass', f * 2, 3), ng = G(.55, g); n.connect(bp); bp.connect(ng); o1.connect(G(1, g)); o2.connect(G(.22, g)); o3.connect(G(.07, g));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .7, t + .18); g.gain.linearRampToValueAtTime(v, t + dur * .55); g.gain.linearRampToValueAtTime(0, t + dur); const lp = FL('lowpass', 2300, .4, music); g.connect(lp); [o1, o2, o3, vib, n].forEach(x => { x.start(t); x.stop(t + dur + .05); });
  }

  // ---------- 即兴 ----------
  function phrase(e) {
    const night = e.night > .5, r = Math.random; let t = 0;
    if (r() < .24) { // 箫起一句
      let d = 9 + Math.floor(r() * 4); const n = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const L = 1.1 + r() * 1.9; xiao(d, L, t, .055); t += L * .93; d += U.pick([-2, -1, -1, 1, 2]); d = U.clamp(d, 6, 14); } pluck(deg0 - 5, { v: .28, when: t + .2, vib: 1 }); nextPhrase = t + U.rand(4, 9); return;
    }
    if (r() < .2) { const b = 10 + Math.floor(r() * 3); [0, 2, 4, 5].slice(0, 3 + (r() < .5)).forEach((k, i) => pluck(b + k, { v: .22, when: i * (.34 + r() * .12), harm: true })); nextPhrase = U.rand(6, 11); return; }
    const n = 3 + Math.floor(r() * 5); let d = deg0; if (r() < .6) pluck(d - 5, { v: .34, vib: .6 });
    for (let i = 0; i < n; i++) { const L = U.pick([.42, .42, .84, .63, 1.26]) * (night ? 1.25 : 1), last = i === n - 1; if (last) d = U.pick([0, 5, 5, 3, 8]) + (r() < .3 ? 5 : 0); pluck(d, { v: .22 + r() * .20 + (i === 0 ? .08 : 0), when: t, slide: r() < .22 ? 1 : 0, vib: L > .8 || last ? 1.4 : 0 }); if (r() < .14) pluck(d - 5, { v: .2, when: t + .02 }); t += L * (.94 + r() * .12); d = U.clamp(d + U.pick([-2, -1, -1, 1, 1, 2, 3]), 1, 12); }
    deg0 = U.clamp(d, 3, 9); nextPhrase = t + U.rand(night ? 5 : 3.2, night ? 11 : 8);
  }

  // ---------- 音效元件 ----------
  function noise(dur, v, type, f0, f1, q = .8, when = 0, bus = sfx, att = .004, kind = 'white') { if (!ready || !on) return; const t = now() + when, s = ac.createBufferSource(); s.buffer = buf[kind]; const f = FL(type, f0, q), g = G(0, bus); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0004, t + dur); s.connect(f); f.connect(g); s.start(t, Math.random() * 2); s.stop(t + dur + .05); }
  function tone(f0, f1, dur, v, when = 0, bus = sfx, type = 'sine', att = .003, pan = 0) { if (!ready || !on) return; const t = now() + when, o = ac.createOscillator(), g = G(0), p = ac.createStereoPanner(); p.pan.value = pan; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(g); g.connect(p); p.connect(bus); o.start(t); o.stop(t + dur + .03); }
  // 水泡：频率上扬的短正弦，这是“水”的本相
  const bubble = (f, v, when = 0, bus = sfx, pan = 0) => tone(f, f * (1.5 + Math.random() * .8), .05 + 26 / f, v, when, bus, 'sine', .002, pan);
  function splash(k = 1) { noise(.10 + .1 * k, .22 * k, 'bandpass', 2600, 900, .6); noise(.5 + .35 * k, .20 * k, 'lowpass', 1900, 320, .5, .02); noise(.8 * k, .06 * k, 'highpass', 3000, 5200, .5, .1); for (let i = 0; i < 6 + 9 * k; i++) bubble(260 + Math.random() * 1100, .035 + Math.random() * .05, .05 + Math.random() * .6 * k, sfx, U.rand(-.3, .3)); if (k > .9) tone(120, 48, .3, .22 * k); }

  // ---------- 环境底声 ----------
  const bed = {};
  function beds() { const loop = (name, src, type, f, q) => { const s = ac.createBufferSource(); s.buffer = buf[src]; s.loop = true; const fl = FL(type, f, q), g = G(0, amb); s.connect(fl); fl.connect(g); s.start(0, Math.random() * 3); bed[name] = { g, f: fl }; }; loop('water', 'brown', 'lowpass', 520, .5); loop('wind', 'brown', 'bandpass', 420, .9); loop('rain', 'white', 'bandpass', 4200, .35); loop('rainL', 'brown', 'lowpass', 900, .4); }
  function birds(e, dt) {
    lastBird -= dt; if (lastBird > 0) return; const night = e.night > .5, s = e.season, p = U.rand(-.8, .8), b = amb; lastBird = U.rand(2.5, 8);
    if (e.rain > .4) { if (s === 'summer') frog(p); return; }
    if (s === 'spring' && !night) { const f = U.rand(2300, 3600), n = 2 + Math.floor(Math.random() * 5); for (let i = 0; i < n; i++) { const g = f * U.pick([1, 1.12, .9, 1.3]); tone(g, g * U.pick([1.25, .8, 1.1]), .07 + Math.random() * .08, .014, i * U.rand(.10, .16), b, 'sine', .01, p); } if (Math.random() < .25) { tone(760, 700, .3, .016, .9, b, 'sine', .04, -p); tone(620, 560, .42, .016, 1.32, b, 'sine', .04, -p); } }
    else if (s === 'summer') { if (night) { for (let k = 0; k < 3; k++) frog(U.rand(-.9, .9), U.rand(0, 1.6)); cricket(p); lastBird = U.rand(1, 3); } else if (Math.random() < .5) { const t = now(), o = ac.createOscillator(), a = ac.createOscillator(), g = G(0), ag = G(.004), pn = ac.createStereoPanner(); pn.pan.value = p; o.type = 'sawtooth'; o.frequency.value = 4300; a.frequency.value = 88; a.connect(ag); ag.connect(g.gain); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.005, t + .8); g.gain.linearRampToValueAtTime(.0, t + 3.2); const f = FL('bandpass', 4600, 3); o.connect(f); f.connect(g); g.connect(pn); pn.connect(amb); o.start(t); a.start(t); o.stop(t + 3.2); a.stop(t + 3.2); if (!on) o.stop(); } else frog(p); }
    else if (s === 'autumn') { if (!night && Math.random() < .5) { const n = 3 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) { const w = i * U.rand(.38, .55), f = U.rand(470, 560); tone(f, f * 1.35, .11, .016, w, b, 'triangle', .02, p + i * .06 > 1 ? 1 : p + i * .06 > -1 ? U.clamp(p + i * .06, -1, 1) : -1); tone(f * 1.35, f * .95, .15, .016, w + .11, b, 'triangle', .01, U.clamp(p, -1, 1)); } } else if (night) cricket(p); if (e.hour > 23.2 || e.hour < .9) { if (now() - lastBell > 16) { lastBell = now(); bell(); } } }
    else if (s === 'winter' && Math.random() < .18) noise(.5, .012, 'lowpass', 900, 200, .5, 0, b, .08);
  }
  function frog(p, w = 0) { const f = U.rand(300, 520); for (let i = 0; i < 2 + Math.random() * 2; i++) { const t = now() + w + i * .19, o = ac.createOscillator(), g = G(0), m = ac.createOscillator(), mg = G(.02), pn = ac.createStereoPanner(); pn.pan.value = p; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.25, t + .13); m.type = 'square'; m.frequency.value = 46; m.connect(mg); mg.connect(g.gain); g.gain.setValueAtTime(.02, t); g.gain.setValueAtTime(0, t + .13); const fl = FL('bandpass', f * 2.6, 4); o.connect(fl); fl.connect(g); g.connect(pn); pn.connect(amb); o.start(t); m.start(t); o.stop(t + .13); m.stop(t + .13); } }
  function cricket(p) { const f = U.rand(3900, 4700); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) tone(f, f, .032, .009, k * .5 + i * .045, amb, 'sine', .006, p); }
  // 夜半钟声到客船
  function bell() { const f = 98; [[.5, .10, 9], [1, .11, 7], [1.19, .07, 5.5], [1.5, .045, 4.5], [2, .05, 3.6], [2.74, .03, 2.4], [3.01, .022, 2], [4.2, .014, 1.2]].forEach(([r, v, d]) => { tone(f * r, f * r * .9985, d, v, 0, music, 'sine', .006, -.55); tone(f * r * 1.004, f * r * 1.003, d * .9, v * .5, 0, music, 'sine', .006, -.55); }); noise(.12, .05, 'bandpass', 900, 300, 1, 0, music); }

  function update(dt, e, mode) {
    if (!ready) return; const t = now(), S = (g, v, k = .8) => g.gain.setTargetAtTime(v, t, k), W = mode === 'pond' ? .35 : 1;
    S(bed.water.g, (.11 + .04 * Math.sin(t * .37)) * W); bed.water.f.frequency.setTargetAtTime(430 + 170 * Math.sin(t * .53), t, .6); S(bed.wind.g, (.05 + .24 * Math.pow(U.n1(t * .16), 2)) * (e.season === 'winter' ? 1.5 : 1) * e.wind * W); bed.wind.f.frequency.setTargetAtTime(280 + 520 * U.n1(t * .16), t, .4); S(bed.rain.g, e.rain * .034); S(bed.rainL.g, e.rain * .16);
    lastBub -= dt; if (lastBub < 0) { lastBub = U.rand(.25, 1.5) * (1 - e.rain * .85); const p = U.rand(-.7, .7); for (let i = 0; i < 1 + Math.random() * 3; i++) bubble(U.rand(340, 1300), U.rand(.004, .014), i * U.rand(.05, .12), amb, p); }
    if (hushed > 0) { hushed -= dt; return; } birds(e, dt); nextPhrase -= dt; if (nextPhrase < 0 && mode !== 'fight') phrase(e); if (mode === 'fight') nextPhrase = Math.max(nextPhrase, 2.5);
  }

  const api = {
    init, update, pluck, xiao, bell, debug: { string, hz, get ctx() { return ac; }, get out() { return out; } },
    get on() { return on; }, toggle(v) { on = v === undefined ? !on : v; Save.sound = on; if (ac) out.gain.setTargetAtTime(on ? .9 : 0, now(), .1); return on; },
    season(id) { season = id; nextPhrase = 1.2; for (const k in strings) delete strings[k]; }, hush() { hushed = 40; },
    drip() { bubble(700, .07); bubble(1050, .05, .07); }, plop() { noise(.07, .10, 'bandpass', 1800, 700, .8); bubble(420, .16, .015); bubble(760, .07, .09); bubble(980, .05, .17); },
    nibble() { bubble(560, .10); tone(180, 130, .08, .08); pluck(7, { v: .16, len: .12, harm: true, bus: sfx }); },
    bite() { splash(.35); tone(210, 90, .2, .2); pluck(9, { v: .55, harm: true, bus: sfx }); pluck(12, { v: .5, when: .08, harm: true, bus: sfx }); },
    hook() { splash(.7); pluck(0, { v: .85, bus: sfx }); pluck(5, { v: .7, when: .03, bus: sfx }); drum(.5); }, cast() { noise(.34, .16, 'bandpass', 700, 3600, 1.4, .10, sfx, .12); noise(.5, .03, 'highpass', 5000, 8000, .5, .25, sfx, .1); },
    rustle(v) { noise(.25, .05 * v, 'bandpass', 1500, 2600, .7, 0, sfx, .08); }, reel(d, v) { pluck(d, { v, len: .5, bus: sfx, slide: Math.random() < .12 ? 1 : 0 }); noise(.02, .03, 'highpass', 3500, 5000, 1); },
    surge(l) { noise(.6, .16 + .06 * l, 'lowpass', 1500, 240, .6, 0, sfx, .05); for (let i = 0; i < 8; i++) bubble(U.rand(200, 700), .05, Math.random() * .5); drum(.35 + l * .1); }, splash,
    harmonic(n) { for (let i = 0; i < n; i++) pluck(10 + i, { v: .3, when: i * .07, harm: true, bus: sfx }); }, snap() { tone(1900, 240, .16, .2, 0, sfx, 'triangle'); noise(.1, .3, 'highpass', 2400, 5000, .7); pluck(-3, { v: .8, when: .02, bus: sfx, slide: 3 }); }, escape() { pluck(4, { v: .3, bus: sfx }); pluck(2, { v: .3, when: .28, bus: sfx }); pluck(0, { v: .3, when: .6, vib: 1, bus: sfx }); },
    land(rank) { [0, 2, 4, 5, 7, 9, 10].slice(0, 5 + (rank > 1 ? 2 : 0)).forEach((d, i) => pluck(d + (rank > 2 ? 2 : 0), { v: .5, when: i * .085, bus: sfx })); pluck(-5, { v: .6, when: .1, bus: sfx }); if (rank > 1) bell(); }, seal() { tone(140, 60, .12, .4); noise(.06, .2, 'lowpass', 900, 200); }, brush() { noise(.45, .035, 'bandpass', 2400, 1200, .7, 0, sfx, .12); }, page() { noise(.3, .06, 'bandpass', 3000, 1400, .6, 0, sfx, .08); noise(.16, .04, 'highpass', 4000, 6000, .5, .16); },
    tap() { pluck(U.pick([5, 7, 8]), { v: .18, len: .25, harm: true, bus: sfx }); }, coin() { tone(1960, 1950, .3, .05); tone(2940, 2930, .4, .04, .05); }, feed() { for (let i = 0; i < 5; i++) bubble(U.rand(700, 1500), .05, i * .05 + Math.random() * .05); },
    // 张力：弦被绷紧的啸鸣
    tension(T, s) { if (!ready || !on) return; if (T < .55) { if (tenseOsc) { const o = tenseOsc; o.g.gain.setTargetAtTime(0, now(), .08); setTimeout(() => o.list.forEach(x => { try { x.stop(); } catch (e) { } }), 500); tenseOsc = null; } return; } if (!tenseOsc) { const g = G(0), f = FL('bandpass', 700, 5), a = ac.createOscillator(), b = ac.createOscillator(), l = ac.createOscillator(), lg = G(5); a.type = 'sawtooth'; b.type = 'sawtooth'; l.frequency.value = 17; l.connect(lg); lg.connect(a.frequency); a.connect(f); b.connect(f); f.connect(g); g.connect(sfx); [a, b, l].forEach(x => x.start()); tenseOsc = { g, f, a, b, list: [a, b, l] }; } const q = hz(5) * Math.pow(2, (T - .55) * 1.1 + s * .4), t = now(); tenseOsc.a.frequency.setTargetAtTime(q, t, .05); tenseOsc.b.frequency.setTargetAtTime(q * 1.503, t, .05); tenseOsc.f.frequency.setTargetAtTime(q * 3, t, .05); tenseOsc.g.gain.setTargetAtTime(U.clamp((T - .55) * .11 + s * .05, 0, .11), t, .06); },
    whale() { [[62, 98, 3.4, 0], [98, 55, 4.2, 3.2], [82, 124, 2.6, 7.4], [124, 49, 5, 9.6]].forEach(([a, b, d, w]) => { tone(a, b, d, .22, w, music, 'sine', d * .3); tone(a * 2.01, b * 2, d, .05, w, music, 'triangle', d * .35, -.2); tone(a * 3.02, b * 3, d, .02, w, music, 'sine', d * .4, .3); }); drum(.6, 1); drum(.6, 5); drum(.7, 9); },
    breach() { noise(4.5, .5, 'lowpass', 2600, 160, .4, 0, sfx, .4); noise(3, .14, 'highpass', 2500, 6000, .4, .5, sfx, .5); for (let i = 0; i < 40; i++) bubble(U.rand(120, 700), .06, Math.random() * 3); drum(1); drum(.9, .5); [0, 2, 4, 5, 7, 9, 10, 12, 14, 15].forEach((d, i) => pluck(d, { v: .55, when: 1.6 + i * .26, vib: 1 })); [10, 12, 14, 12, 15].forEach((d, i) => xiao(d, 2.6, 4.5 + i * 2.2, .09)); bell(); hushed = 17; },
    colorIn() { [5, 7, 9, 10, 12, 14].forEach((d, i) => pluck(d, { v: .2, when: i * .16, harm: true })); xiao(12, 3, .5, .04); },
  };
  function drum(v, w = 0) { tone(94, 42, .55, .5 * v, w); noise(.05, .16 * v, 'lowpass', 1100, 200, .6, w); }
  api.drum = drum;
  return api;
})();
