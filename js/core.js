// ===================== 地基：数学、噪声、GLSL 片段、存档 =====================
'use strict';

const U = (() => {
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  function rng(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const h1 = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const h2 = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const n1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(h1(i), h1(i + 1), u); };
  const n2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
  };
  const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
  const rand = (a, b) => a + Math.random() * (b - a);
  function weighted(list, wf) {
    const ws = list.map(wf); let s = ws.reduce((a, b) => a + b, 0) * Math.random();
    for (let i = 0; i < list.length; i++) { s -= ws[i]; if (s <= 0) return list[i]; }
    return list[list.length - 1];
  }
  const CN = '〇一二三四五六七八九';
  // 数字转中文（0~9999），用于题款
  function cn(n) {
    n = Math.round(n);
    if (n < 0 || n > 9999) return String(n);
    if (n < 10) return n === 0 ? '零' : CN[n];
    let s = '', units = ['', '十', '百', '千'], d = String(n).split('').map(Number), z = false;
    d.forEach((v, i) => { const u = units[d.length - 1 - i]; if (v) { s += (z ? '零' : '') + CN[v] + u; z = false; } else z = true; });
    return s.replace(/^一十/, '十');
  }
  // 重量写法：斤两
  function weight(kg) {
    const liang = Math.round(kg * 20);
    if (liang < 1) return '数钱重';
    const jin = Math.floor(liang / 10), l = liang % 10;
    if (jin === 0) return cn(l) + '两';
    return cn(jin) + '斤' + (l && jin < 100 ? cn(l) + '两' : '');
  }
  return { clamp, lerp, smooth, damp, angDiff, rng, h1, h2, n1, n2, pick, rand, weighted, cn, weight };
})();

// ---------- 通用 GLSL ----------
const GLSL = {
  noise: `
  float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
  float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
  float fbm3(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
  float lum(vec3 c){ return dot(c,vec3(.3,.56,.14)); }
  `,
};

// ---------- 存档 ----------
const Save = {
  KEY: 'yigan_fengyue_v1',
  coins: 0, yuan: 0,             // 文钱 / 善缘
  rod: 0, line: 0, bait: 'rice',
  baits: { worm: 6 },
  season: 'spring',
  book: {},                      // id -> {n, best, first}
  pond: [],                      // {uid,id,w,grow,hue,name,born,fed}
  decor: [],
  uid: 1,
  hour: 9,
  lastSeen: 0,
  tips: {},
  kun: false,
  sound: true, music: 0.8,
  casts: 0, caught: 0, lost: 0,
  load() {
    try { const d = JSON.parse(localStorage.getItem(this.KEY) || 'null'); if (d) for (const k in d) if (typeof this[k] !== 'function' && k !== 'KEY') this[k] = d[k]; } catch (e) {}
  },
  save() {
    if (this.frozen) return;
    const o = {}; for (const k in this) if (typeof this[k] !== 'function' && k !== 'KEY' && k !== 'frozen') o[k] = this[k];
    o.lastSeen = Date.now();
    try { localStorage.setItem(this.KEY, JSON.stringify(o)); } catch (e) {}
  },
  wipe() { this.frozen = true; try { localStorage.removeItem(this.KEY); } catch (e) {} },
};
