// ===================== 笔刷引擎：在画布上以毛笔作画（枯笔、点叶、泼墨、渲染） =====================
'use strict';

const Brush = (() => {
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

  // Catmull-Rom 重采样
  function resample(pts, step) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const n = Math.max(2, Math.ceil(d / step));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = a => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3);
        out.push([f(0), f(1)]);
      }
    }
    out.push(pts[pts.length - 1].slice(0, 2));
    return out;
  }
  const PROFILE = {
    taper: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.6)), 0.7),            // 两头尖
    tail: t => (0.35 + 0.65 * U.smooth(0, 0.08, t)) * Math.pow(1 - t, 0.75),     // 起笔重收笔尖
    leaf: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 1.15),
    flat: t => 0.75 + 0.25 * Math.sin(t * 9),
    trunk: t => 1 - 0.6 * t,
    even: () => 1,
  };

  // 一笔：pts 路径，o = { w 笔宽, ink 颜色, a 浓度, dry 枯度 0~1, pf 粗细曲线, seed, jit 抖动 }
  function stroke(c, pts, o) {
    const w = o.w, seed = o.seed === undefined ? Math.random() * 999 : o.seed;
    const pf = typeof o.pf === 'function' ? o.pf : PROFILE[o.pf || 'taper'];
    const P = resample(pts, Math.max(1.6, w * 0.4));
    const n = P.length; if (n < 2) return;
    const N = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      N.push([-dy / l, dx / l]);
    }
    const jit = o.jit === undefined ? 0.16 : o.jit, dry = o.dry || 0, a = o.a === undefined ? 0.8 : o.a;
    c.save(); c.fillStyle = c.strokeStyle = o.ink || '#16181b'; c.lineCap = 'round'; c.lineJoin = 'round';
    if (dry < 0.55) {
      c.globalAlpha = a * (1 - dry * 0.7);
      c.beginPath();
      for (let s = 0; s < 2; s++) for (let k = 0; k < n; k++) {
        const i = s ? n - 1 - k : k, sg = s ? -1 : 1;
        const hw = w * 0.5 * pf(i / (n - 1)) * (1 + (U.n1(i * 0.7 + seed + s * 50) - 0.5) * 2 * jit);
        const x = P[i][0] + N[i][0] * hw * sg, y = P[i][1] + N[i][1] * hw * sg;
        s === 0 && k === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.closePath(); c.fill();
    }
    if (dry > 0.05 && w > 2.5) {   // 飞白：逐根笔毫
      const br = Math.min(26, Math.max(4, Math.round(w * 0.9)));
      for (let j = 0; j < br; j++) {
        const q = (j + 0.5) / br * 2 - 1, s2 = seed * 3.1 + j * 17.3;
        const load = U.h1(s2), lw = w / br * (0.7 + U.h1(s2 + 1) * 1.1);
        let on = false;
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);
          const g = U.n1(i * 0.22 + s2) * 0.6 + load * 0.4 + (1 - t) * 0.25 * (1 - dry);
          const ok = g > dry * 0.72 && pf(t) * w > 0.8;
          if (ok) {
            const hw = w * 0.5 * pf(t);
            const x = P[i][0] + N[i][0] * hw * q, y = P[i][1] + N[i][1] * hw * q;
            if (!on) { c.beginPath(); c.moveTo(x, y); on = true; } else c.lineTo(x, y);
          }
          if (on && (!ok || i === n - 1)) { c.lineWidth = lw; c.globalAlpha = a * (0.3 + 0.7 * load); c.stroke(); on = false; }
        }
      }
    }
    c.restore();
  }

  // 点：一头尖一头圆的墨点（点苔、点叶）
  function dot(c, x, y, r, ang, ink, a, asp = 0.5) {
    c.save(); c.translate(x, y); c.rotate(ang); c.globalAlpha = a; c.fillStyle = ink;
    c.beginPath(); c.moveTo(-r, 0);
    c.bezierCurveTo(-r * 0.4, -r * asp, r * 0.7, -r * asp * 1.35, r, 0);
    c.bezierCurveTo(r * 0.8, r * asp * 1.1, -r * 0.3, r * asp * 0.8, -r, 0);
    c.fill(); c.restore();
  }

  // 水渍：边缘略深、不规则的一滩淡彩
  function wash(c, x, y, rx, ry, ink, a, o = {}) {
    const seed = o.seed === undefined ? Math.random() * 999 : o.seed, rough = o.rough === undefined ? 0.35 : o.rough, layers = o.layers || 3;
    c.save(); c.fillStyle = ink;
    for (let l = 0; l < layers; l++) {
      const k = 1 - l * 0.13;
      c.globalAlpha = a / layers;
      c.beginPath();
      const n = 44;
      for (let i = 0; i <= n; i++) {
        const t = (i % n) / n * Math.PI * 2;
        const rr = k * (1 + (U.n2(Math.cos(t) * 1.7 + seed + l * 3.3, Math.sin(t) * 1.7 + seed) - 0.5) * 2 * rough + (U.n2(Math.cos(t) * 6 + seed, Math.sin(t) * 6 + l) - 0.5) * rough * 0.5);
        const px = x + Math.cos(t) * rx * rr, py = y + Math.sin(t) * ry * rr;
        i ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.fill();
    }
    c.restore();
  }
  // 柔和晕染
  function glow(c, x, y, rx, ry, ink, a) {
    c.save(); c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    const col = new THREE.Color(ink), s = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
    g.addColorStop(0, `rgba(${s},${a})`); g.addColorStop(0.5, `rgba(${s},${a * 0.5})`); g.addColorStop(1, `rgba(${s},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill(); c.restore();
  }

  // 预乘 alpha 贴图
  function texture(cv, o = {}) {
    const t = new THREE.CanvasTexture(cv);
    t.premultiplyAlpha = true; t.anisotropy = 8; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  // ---------- 树木 ----------
  // 通用分枝：回调在枝梢放叶
  function branch(c, r, x, y, ang, len, w, depth, o, tips) {
    const n = 4, pts = [[x, y]]; let a = ang, px = x, py = y;
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * o.gnarl + (o.lift || 0) * (-Math.PI / 2 - a) * 0.08;
      px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; pts.push([px, py]);
    }
    stroke(c, pts, { w, ink: o.ink, a: o.a || 0.85, dry: w > 8 ? 0.42 : 0.12, pf: t => 1 - 0.42 * t, seed: r() * 999, jit: 0.3 });
    if (w > 9) stroke(c, pts.map(p => [p[0] + w * 0.16, p[1]]), { w: w * 0.5, ink: o.ink, a: 0.5, dry: 0.7, pf: t => 1 - 0.4 * t, seed: r() * 99 });
    if (o.snow && w > 1.6) stroke(c, pts.map(p => [p[0], p[1] - w * 0.42]), { w: w * 0.62, ink: '#ffffff', a: 1, dry: 0, pf: 'taper', seed: r() * 99 });
    if (depth <= 0 || w < 1) { tips.push([px, py, a, w]); return; }
    const kids = o.kids ? o.kids(depth, r) : (r() < 0.55 ? 2 : 3);
    for (let k = 0; k < kids; k++) {
      const sp = o.spread * (0.55 + r() * 0.8) * (k % 2 ? 1 : -1) * (k === 2 ? 0.25 : 1);
      branch(c, r, px, py, a + sp, len * (0.62 + r() * 0.24), w * (0.56 + r() * 0.14), depth - 1, o, tips);
    }
    if (depth > 1) for (let i = 1; i < pts.length; i++) if (r() < 0.45) tips.push([pts[i][0], pts[i][1], a, w * 0.3]);
  }

  return { canvas, stroke, dot, wash, glow, texture, branch, PROFILE, resample };
})();
