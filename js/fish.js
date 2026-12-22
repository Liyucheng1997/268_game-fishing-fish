// ===================== 鱼：放样成形，水墨设色 =====================
// 局部坐标：头朝 +Z，背朝 +Y，体长为 1。每个物种一份几何 + 一张手绘贴图，每尾鱼一份材质。
'use strict';

const Fish = (() => {
  const V3 = THREE.Vector3;
  const cache = {};
  const PI = Math.PI;

  // ---------- 体形 ----------
  function thick(S, u) {
    let t;
    if (u < S.m) t = Math.pow(Math.sin(PI / 2 * u / S.m), S.a);
    else t = Math.pow(Math.max(0, Math.cos(PI / 2 * (u - S.m) / (1 - S.m))), S.b);
    const p = S.ped * Math.pow(u, 4);
    return Math.sqrt(t * t + p * p);
  }
  function surf(S, u, th) {
    const t = thick(S, u);
    const h = S.H * t * 0.5, w = S.W * Math.pow(t, 0.85) * 0.5 * (1 - 0.35 * U.smooth(0.75, 1, u));
    const cy = Math.cos(th), sx = Math.sin(th), up = cy >= 0;
    const n = up ? 2.05 : 2.4;
    const ey = Math.sign(cy) * Math.pow(Math.abs(cy), 2 / n) * (up ? 1 : 0.95), ex = Math.sign(sx) * Math.pow(Math.abs(sx), 2 / n);
    let yc = S.H * (0.05 * Math.sin(PI * u) - 0.05 * Math.pow(1 - u, 5));
    if (S.jaw) yc += S.H * 0.22 * Math.pow(1 - u, 9);
    return new V3(ex * w, yc + ey * h, 0.5 - u * S.body);
  }

  // ---------- 网格拼装 ----------
  class Mesher {
    constructor() { this.p = []; this.uv = []; this.k = []; this.i = []; this.n = []; }
    get count() { return this.p.length / 3; }
    v(p, u, v, part, ex = 0, n = null) { this.p.push(p.x, p.y, p.z); this.uv.push(u, v); this.k.push(part, ex); this.n.push(n ? n.x : 0, n ? n.y : 0, n ? n.z : 0); return this.count - 1; }
    // 从行列网格生成
    grid(rows, cols, fn, part, close) {
      const s = this.count;
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const q = fn(i / rows, j / cols); this.v(q.p, q.u, q.v, part, q.ex || 0); }
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const a = s + i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
        this.i.push(a, c, b, b, c, d);
      }
      this.fixNormals(s, this.count, rows, cols, close);
    }
    fixNormals(s, e, rows, cols, close) {
      const g = new THREE.BufferGeometry(), sub = this.p.slice(s * 3, e * 3), idx = [];
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(sub, 3)); g.setIndex(idx); g.computeVertexNormals();
      const n = g.attributes.normal.array;
      if (close) for (let i = 0; i <= rows; i++) {
        const a = i * (cols + 1) * 3, b = a + cols * 3;
        for (let k = 0; k < 3; k++) { const m = n[a + k] + n[b + k]; n[a + k] = n[b + k] = m; }
      }
      for (let i = 0; i < n.length; i++) this.n[s * 3 + i] = n[i];
    }
    add(geo, part, ex = 0, uvfn) {
      const s = this.count, P = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        const uv = uvfn ? uvfn(i, P) : [T ? T.getX(i) : 0, T ? T.getY(i) : 0];
        this.v(new V3().fromBufferAttribute(P, i), uv[0], uv[1], part, ex, new V3().fromBufferAttribute(N, i));
      }
      if (geo.index) for (const i of geo.index.array) this.i.push(s + i); else for (let i = 0; i < P.count; i++) this.i.push(s + i);
    }
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 2));
      g.setIndex(this.i);
      g.boundingSphere = new THREE.Sphere(new V3(), 1.2);
      return g;
    }
  }

  // 鳍：base/tip 曲线间的面。part 1 = 奇鳍，2 = 偶鳍（会扇动，ex = 左右）
  function fin(M, n, base, tip, part, ex = 0, rows = 7, curve = 0) {
    M.grid(n, rows, (s, t) => {
      const a = base(s), b = tip(s), p = a.clone().lerp(b, t);
      if (curve) p.y -= Math.sin(t * PI * 0.5) * curve * t;
      return { p, u: s, v: t, ex };
    }, part);
  }

  function buildFish(sp) {
    const S = sp.s, M = new Mesher();
    // 躯干
    M.grid(56, 36, (a, b) => { const u = 0.5 - 0.5 * Math.cos(PI * a); return { p: surf(S, u, b * PI * 2), u, v: b }; }, 0, true);
    // 尾鳍
    const top = surf(S, 1, 0), bot = surf(S, 1, PI), zT = top.z + 0.02;
    const [tt, tl, ts] = S.tail;
    const tailTip = s => {
      const e = Math.abs(2 * s - 1); let y = U.lerp(ts, -ts, s), l;
      if (tt === 'round') l = tl * (0.72 + 0.28 * Math.sin(PI * s));
      else if (tt === 'fork') { l = tl * (0.6 + 0.4 * Math.pow(e, 1.5)); y *= 0.94 + 0.06 * (1 - e); }
      else if (tt === 'fancy') l = tl * (0.62 + 0.38 * Math.pow(e, 0.8) + 0.05 * Math.sin(s * PI * 5));
      else if (tt === 'lyre') { l = tl * (0.36 + 0.64 * Math.pow(e, 1.7)); y *= 0.75 + 0.25 * e; }
      else if (tt === 'hetero') { if (s < 0.5) { const q = 1 - s * 2; y = ts * 1.25 * q; l = tl * (0.35 + 0.8 * Math.pow(q, 0.8)); } else { const q = (s - 0.5) * 2; y = -ts * 0.7 * q; l = tl * (0.35 + 0.25 * Math.sin(PI * q * 0.8)); } }
      else l = tl;
      return new V3(0, y, zT - l);
    };
    if (tt === 'whale') { // 鲲的尾是横的
      fin(M, 22, s => new V3(U.lerp(-0.02, 0.02, s), (top.y + bot.y) / 2, zT), s => { const x = U.lerp(-ts, ts, s), e = Math.abs(2 * s - 1); return new V3(x, (top.y + bot.y) / 2, zT - tl * (0.55 + 0.45 * Math.sin(e * PI * 0.62)) + tl * 0.25 * Math.pow(e, 4)); }, 1);
    } else {
      fin(M, 24, s => new V3(0, U.lerp(top.y * 0.92, bot.y * 0.92, s), zT), tailTip, 1, 0, 9);
      if (tt === 'fancy') [0.3, -0.3].forEach(k => fin(M, 18, s => new V3(0, U.lerp(top.y * 0.9, bot.y * 0.9, s), zT), s => { const p = tailTip(s); p.x = k * p.y * 1.0 + k * 0.12; p.y *= 0.92; p.z += 0.03; return p; }, 1, 0, 8));
    }
    // 背鳍
    if (S.dor) {
      const [a, b, h, k] = S.dor;
      const n = k === 'spiny' ? 30 : 18;
      fin(M, n, s => { const p = surf(S, U.lerp(a, b, s), 0); p.y -= 0.008; p.x = 0; return p; }, s => {
        const p = surf(S, U.lerp(a, b, s), 0); p.x = 0; let q;
        if (k === 'long') q = h * U.smooth(0, 0.1, s) * (0.75 + 0.45 * s) * (1 - Math.pow(s, 9) * 0.3);
        else if (k === 'spiny') { q = s < 0.58 ? h * (0.55 + 0.45 * Math.sin(PI * (s / 0.58) * 0.8 + 0.3)) * (0.72 + 0.28 * Math.abs(Math.cos(s * n * PI / 3))) : h * 0.95 * Math.sin(PI * (0.35 + (s - 0.58) / 0.42 * 0.5)); }
        else q = h * Math.pow(1 - s * 0.82, 0.9) * (0.35 + 0.65 * U.smooth(0, 0.16, s));
        p.y += q; p.z -= q * (k === 'long' ? 0.55 : 0.6) + (k === 'long' ? 0.05 * s : 0); return p;
      }, 1, 0, 6);
      if (k === 'spiny') for (let i = 0; i < 9; i++) { // 硬棘
        const s = i / 9 * 0.55 + 0.02, p = surf(S, U.lerp(a, b, s), 0), q = h * (0.6 + 0.45 * Math.sin(PI * (s / 0.58) * 0.8 + 0.3));
        const g = new THREE.ConeGeometry(0.0045, q, 5); g.translate(0, q / 2, 0); g.rotateX(-0.5); g.translate(0, p.y - 0.005, p.z); M.add(g, 4);
      }
    }
    if (S.adi) fin(M, 6, s => { const p = surf(S, U.lerp(0.74, 0.79, s), 0); p.x = 0; p.y -= 0.004; return p; }, s => { const p = surf(S, U.lerp(0.74, 0.79, s), 0); p.x = 0; p.y += 0.032; p.z -= 0.03 + 0.012 * s; return p; }, 1, 0, 4);
    // 臀鳍
    if (S.anal) {
      const [a, b, h, k] = S.anal;
      fin(M, 16, s => { const p = surf(S, U.lerp(a, b, s), PI); p.x = 0; p.y += 0.006; return p; }, s => {
        const p = surf(S, U.lerp(a, b, s), PI); p.x = 0;
        const q = k === 'long' ? h * U.smooth(0, 0.12, s) * (0.8 + 0.35 * s) : h * Math.pow(1 - s * 0.8, 0.9) * (0.4 + 0.6 * U.smooth(0, 0.15, s));
        p.y -= q; p.z -= q * 0.55; return p;
      }, 1, 0, 5);
    }
    // 胸鳍、腹鳍
    const wing = S.wing || 0;
    [1, -1].forEach(d => {
      const pu = wing === 2 ? 0.26 : 0.225, pl = S.pec;
      fin(M, wing ? 26 : 12, s => { const p = surf(S, pu + s * (wing ? 0.12 : 0.045), PI * (wing ? 0.5 : 0.62)); p.x *= d * 0.97; return p; }, s => {
        const p = surf(S, pu, PI * (wing ? 0.5 : 0.62)); p.x *= d;
        if (wing) { // 鸟翼 / 鹏翼
          const l = pl * (0.42 + 0.58 * Math.pow(1 - s, 0.55)) * (1 + 0.035 * Math.sin(s * PI * 13));
          const ang = U.lerp(0.02, 1.25, s);
          return p.add(new V3(d * Math.cos(ang) * l, (wing === 1 ? 0.1 : -0.02) * (1 - s), -Math.sin(ang) * l * 0.9));
        }
        const ang = U.lerp(0.35, 1.45, s), l = pl * (0.62 + 0.38 * Math.sin(PI * (0.2 + s * 0.6)));
        return p.add(new V3(d * Math.cos(ang) * l * 0.85, -Math.cos(ang) * l * 0.45, -Math.sin(ang) * l));
      }, 2, d, 7);
      if (!wing || wing === 1) fin(M, 8, s => { const p = surf(S, 0.44 + s * 0.04, PI * 0.8); p.x *= d; return p; }, s => {
        const p = surf(S, 0.44, PI * 0.8); p.x *= d; const ang = U.lerp(0.5, 1.4, s), l = Math.min(0.12, pl) * 0.85;
        return p.add(new V3(d * Math.cos(ang) * l * 0.5, -Math.cos(ang) * l * 0.75, -Math.sin(ang) * l));
      }, 2, d * 0.5, 5);
    });
    // 眼：part 3，uv.v = 极距
    [1, -1].forEach(d => {
      const [u, th, r] = S.eye, p = surf(S, u, th * PI); p.x *= d;
      const g = new THREE.SphereGeometry(r, 22, 14); g.rotateX(PI / 2); g.scale(1, 1, 0.6);
      const nrm = new V3(d * 1, 0.18, 0.18).normalize();
      const pos = g.attributes.position, uv = [];
      for (let i = 0; i < pos.count; i++) uv.push([pos.getX(i) / r * 0.5 + 0.5, pos.getY(i) / r * 0.5 + 0.5]);
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), nrm);
      g.applyQuaternion(q); g.translate(p.x - nrm.x * r * 0.2, p.y, p.z);
      M.add(g, 3, d, i => uv[i]);
    });
    // 须、吻、骨板
    const tube = (pts, r, part = 4) => M.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 5), part);
    const mouth = surf(S, 0.012, PI * 0.55);
    const barb = (len, spread, droop, back, r, y = 0) => [1, -1].forEach(d => {
      const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new V3(d * (Math.abs(mouth.x) + spread * len * t), mouth.y + y - droop * len * t * t + Math.sin(t * 4) * len * 0.05, mouth.z - 0.005 - back * len * t)); }
      tube(pts, r);
    });
    if (S.beard === 1) { barb(0.06, 0.5, 0.7, 0.6, .0028); barb(0.035, 0.4, 0.9, 0.5, .0022, -.004); }
    if (S.beard === 2) { barb(0.07, 0.6, 0.6, 0.4, .0024); barb(0.055, 0.4, 0.9, 0.3, .0022, -.005); barb(0.055, 0.8, 0.2, 0.4, .0022, .005); }
    if (S.beard === 3) { barb(0.4, 0.55, 0.35, 0.75, .004, .008); barb(0.1, 0.3, 1, 0.2, .0026, -.012); }
    if (S.beard === 4) { barb(0.34, 0.45, 0.2, 0.8, .0035, .004); barb(0.12, 0.5, 0.8, 0.4, .0028, -.006); }
    if (S.beard === 6) barb(0.05, 0.05, 1, 0.1, .003, -.012);
    if (S.snout) {
      const L = S.snout === 1 ? 0.115 : 0.1, g = new THREE.SphereGeometry(1, 18, 12);
      g.scale(S.snout === 1 ? 0.034 : 0.04, S.snout === 1 ? 0.024 : 0.02, L); g.translate(0, mouth.y + (S.snout === 1 ? 0.012 : 0), 0.475); M.add(g, 0, 0, (i, P) => [0.05, 0.3 - P.getY(i) * 4 + mouth.y * 4]);
      if (S.beard === 5) [-.018, -.006, .006, .018].forEach(x => tube([new V3(x, mouth.y - .004, .53), new V3(x * 1.2, mouth.y - .025, .525), new V3(x * 1.3, mouth.y - .05, .51)], .0022));
    }
    if (S.scute) for (let i = 0; i < 12; i++) {
      const u = 0.24 + i * 0.045;
      [[0, .022], [PI * .42, .014], [-PI * .42, .014]].forEach(([th, r]) => {
        const p = surf(S, u, th), n = new V3(Math.sin(th), Math.cos(th), -0.5).normalize();
        const g = new THREE.ConeGeometry(r, r * 1.5, 4); g.scale(0.55, 1, 1.35); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), n)); g.translate(p.x, p.y, p.z); M.add(g, 5);
      });
    }
    return M.build();
  }

  function buildCrab() {
    const M = new Mesher();
    const shell = new THREE.SphereGeometry(1, 40, 24); shell.scale(0.25, 0.11, 0.2);
    const P = shell.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (z > 0.05) P.setX(i, x * (1 - (z - 0.05) * 0.5)); if (P.getY(i) < 0) P.setY(i, P.getY(i) * 0.6); }
    shell.computeVertexNormals();
    M.add(shell, 0, 0, (i, p) => [0.5 + p.getX(i) * 1.8, p.getY(i) > 0 ? 0.5 + p.getZ(i) * 2.2 : 0.02]);
    const seg = (a, b, r0, r1, ex) => {
      const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 9, 3);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(.5); g.translate(m.x, m.y, m.z); M.add(g, 6, ex, () => [0.5, 0.5]);
    };
    [1, -1].forEach(d => {
      for (let i = 0; i < 4; i++) {
        const z = 0.07 - i * 0.065, ex = d * (i + 1), a = new V3(d * .2, 0, z), dir = 0.55 - i * 0.42;
        const b = new V3(d * (.36), .09, z + dir * .13), c = new V3(d * (.47), -.0, z + dir * .24), e = new V3(d * .52, -.1, z + dir * .3);
        seg(a, b, .024, .018, ex); seg(b, c, .018, .013, ex); seg(c, e, .012, .002, ex);
      }
      const a = new V3(d * .17, 0, .13), b = new V3(d * .3, .03, .23), c = new V3(d * .24, .03, .33);
      seg(a, b, .03, .034, 0); seg(b, c, .034, .04, 0);
      const palm = new THREE.SphereGeometry(1, 16, 12); palm.scale(.055, .045, .08); palm.rotateY(-d * .5); palm.translate(d * .215, .03, .37); M.add(palm, 7, 0, () => [.5, .5]);
      [[.03, .1], [-.022, .09]].forEach(([ox, l]) => { const g = new THREE.ConeGeometry(.018, l, 8); g.rotateX(PI / 2); g.rotateY(-d * (.45 + ox * 6)); g.translate(d * .185 + ox * d, .035, .46); M.add(g, 6, 0, () => [.5, .5]); });
      const st = new THREE.CylinderGeometry(.007, .007, .05, 6); st.translate(d * .06, .06, .185); M.add(st, 4);
      const ey = new THREE.SphereGeometry(.015, 12, 8); ey.translate(d * .06, .09, .187); M.add(ey, 4);
    });
    return M.build();
  }

  // ---------- 贴图：每一尾都是画出来的 ----------
  // u: 吻 0 → 尾柄 1；v: 背 0/1，腹 0.5
  function paint(sp, hue = 0, seed = 1) {
    const W = 1024, H = 512, [cv, c] = Brush.canvas(W, H), r = U.rng(seed * 977 + sp.id.charCodeAt(0) * 31 + sp.id.length);
    let v = sp.v, S = sp.s;
    if (hue) { const h = HUES[hue]; const cc = new THREE.Color(h.c); v = Object.assign({}, v, { back: '#' + cc.clone().multiplyScalar(hue === 5 ? .94 : .62).getHexString(), side: '#' + cc.clone().lerp(new THREE.Color('#fff'), hue === 1 ? .32 : .42).getHexString(), fin: h.c, belly: null }); }
    const belly = v.belly || '#fdfaf2';
    c.fillStyle = belly; c.fillRect(0, 0, W, H);
    // 背深腹白的渲染
    const back = new THREE.Color(v.back), side = new THREE.Color(v.side), bel = new THREE.Color(belly);
    for (let y = 0; y < H; y++) {
      const d = Math.abs(y / H - .5) * 2;
      const k = bel.clone().lerp(side, U.smooth(.12, .5, d)).lerp(back, U.smooth(.52, .92, d));
      c.fillStyle = k.getStyle(); c.fillRect(0, y, W, 1);
    }
    if (sp.crab) {
      c.fillStyle = v.back; c.fillRect(0, 0, W, H); c.fillStyle = belly; c.fillRect(0, 0, W, 40);
      for (let i = 0; i < 60; i++) Brush.wash(c, r() * W, 60 + r() * (H - 60), 20 + r() * 60, 12 + r() * 30, r() < .5 ? '#20281f' : '#8a8f62', .22, { seed: r() * 99 });
      [[512, 300], [380, 260], [644, 260], [430, 400], [594, 400]].forEach(p => Brush.wash(c, p[0], p[1], 46, 26, '#14180f', .5, { seed: r() * 99 }));
      return Brush.texture(cv);
    }
    const both = fn => { fn(y => y, 1); fn(y => H - y, -1); }; // 左右两侧镜像
    // 水墨晕：背脊浓淡不匀
    for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * 90; both(f => Brush.glow(c, x, f(y), 60 + r() * 90, 26 + r() * 26, v.back, .32)); }
    const has = p => v.pat.includes(p);
    const ink = '#15181b';
    // 鳞：一排排半弧
    if (S.sc) {
      const n = S.sc * 1.55, cw = W * .78 / n, rows = Math.round(n * .62), rh = H / 2 / rows, soft = has('scale') ? .5 : has('scale2') ? .13 : .2;
      both((f, sg) => {
        for (let j = 1; j < rows; j++) for (let i = 0; i < n; i++) {
          const x = W * .235 + (i + (j % 2) * .5) * cw, y = j * rh, d = 1 - j / rows;
          if (x > W * .985) continue;
          c.globalAlpha = soft * (.25 + d * .95) * (.65 + r() * .5); c.strokeStyle = ink; c.lineWidth = 1.1 + d * 1.5;
          c.beginPath(); c.ellipse(x, f(y), cw * .62, rh * .64, 0, -PI * .42, PI * .42); c.stroke();
          if (has('scale') && d > .25) { c.globalAlpha = .16 * d; c.fillStyle = v.back; c.beginPath(); c.ellipse(x + cw * .1, f(y), cw * .42, rh * .45, 0, 0, 7); c.fill(); }
        }
      });
    }
    // 花纹
    both((f, sg) => {
      const B = (x0, y0, x1, y1, w, col, a, dry = .1, bend = 0) => Brush.stroke(c, [[x0, f(y0)], [(x0 + x1) / 2 + bend, f((y0 + y1) / 2)], [x1, f(y1)]], { w, ink: col, a, dry, pf: 'leaf', seed: r() * 999, jit: .3 });
      if (has('line')) { for (let i = 0; i < 74; i++) { const u = i / 73; c.globalAlpha = .6; c.fillStyle = ink; c.beginPath(); c.ellipse(W * (.24 + u * .74), f(H * (.29 + .02 * Math.sin(u * 3) - .05 * (1 - u) ** 4)), 3.6, 1.7, 0, 0, 7); c.fill(); } }
      if (has('bars')) for (let i = 0; i < 9; i++) { const x = W * (.27 + i * .077); B(x, H * .06, x - 14, H * .4, 34 + r() * 14, i % 2 ? v.pc2 : v.pc, .62, .22, 14); }
      if (has('blotch')) { for (let i = 0; i < 26; i++) Brush.wash(c, W * (.2 + r() * .76), f(H * (.05 + Math.pow(r(), 1.3) * .32)), 20 + r() * 44, 14 + r() * 26, v.pc, .62, { seed: r() * 99, rough: .7 }); for (let i = 0; i < 70; i++) Brush.dot(c, W * (.18 + r() * .8), f(H * r() * .38), 3 + r() * 7, r() * 7, v.pc, .6); }
      if (has('maskline')) B(4, H * .27, W * .3, H * .07, 22, v.pc, .85, .1, 0);
      if (has('blotch2')) for (let j = 0; j < 5; j++) for (let i = 0; i < 24; i++) Brush.dot(c, W * (.2 + i / 24 * .78) + r() * 14, f(H * (.07 + j * .06) + r() * 10), 9 + r() * 8, r() * .4, '#e9ecc8', .8, .42);
      if (has('pufferspot')) { for (let i = 0; i < 150; i++) { const d = r() * .27; Brush.dot(c, W * (.05 + r() * .9), f(H * d), 3 + r() * 6, r() * 7, i % 3 ? '#f6f3dc' : v.pc, .75, .8); } Brush.wash(c, W * .36, f(H * .235), 44, 34, '#14170f', .95, { rough: .2 }); B(W * .1, H * .3, W * .95, H * .29, 16, '#e0b14c', .55, .2); }
      if (has('dots')) for (let i = 0; i < 230; i++) Brush.dot(c, W * (.03 + r() * .95), f(H * Math.pow(r(), 1.2) * .36), 2 + r() * 5, r() * 7, v.pc, .65, .7);
      if (has('blackdots')) for (let i = 0; i < 46; i++) Brush.dot(c, W * (.24 + r() * .7), f(H * Math.pow(r(), 1.4) * .27), 4 + r() * 5, r() * 7, v.pc, .85, .75);
      if (has('mottle')) for (let i = 0; i < 44; i++) Brush.wash(c, W * r(), f(H * Math.pow(r(), 1.2) * .34), 18 + r() * 50, 10 + r() * 24, v.pc, .42, { seed: r() * 99, rough: .8 });
      if (has('snake')) { for (let i = 0; i < 13; i++) { const x = W * (.2 + i * .062); Brush.wash(c, x, f(H * .22), 30, 24, v.pc, .85, { seed: r() * 99, rough: .8 }); Brush.wash(c, x + 24, f(H * .345), 20, 18, v.pc, .75, { seed: r() * 99, rough: .8 }); Brush.wash(c, x + 8, f(H * .06), 26, 26, v.pc, .8, { seed: r() * 99, rough: .8 }); } B(W * .04, H * .22, W * .24, H * .2, 12, v.pc, .9); B(W * .05, H * .3, W * .24, H * .34, 12, v.pc, .85); }
      if (has('wavebar')) for (let i = 0; i < 11; i++) { const x = W * (.26 + i * .064); B(x, H * .04, x + 26, H * .36, 17, v.pc, .55, .3, -26); }
      if (has('reddots')) for (let i = 0; i < 42; i++) { const x = W * (.22 + r() * .74), y = f(H * (.2 + r() * .15)); Brush.dot(c, x, y, 8, 0, '#f3e4d0', .7, .8); Brush.dot(c, x, y, 5, 0, v.pc2, .95, .8); }
      if (has('crossdots')) for (let i = 0; i < 150; i++) { const x = W * (.1 + r() * .87), y = f(H * r() * .36), q = 4 + r() * 5; c.globalAlpha = .7; c.strokeStyle = v.pc; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - q, y - q * .6); c.lineTo(x + q, y + q * .6); c.moveTo(x - q, y + q * .6); c.lineTo(x + q, y - q * .6); c.stroke(); }
      if (has('ghost')) { for (let i = 0; i < 30; i++) Brush.dot(c, W * (.25 + i / 30 * .72), f(H * .4), 3, 0, '#5a6a72', .7, .7); B(W * .1, H * .24, W * .98, H * .24, 5, '#9fb0b8', .6); }
      if (has('stars')) for (let i = 0; i < 420; i++) { const d = Math.pow(r(), 1.5) * .42; Brush.dot(c, W * (.04 + r() * .94), f(H * d), .8 + Math.pow(r(), 5) * 5, 0, v.pc, .85, .9); }
      if (has('grooves')) for (let i = 0; i < 12; i++) B(W * .02, H * (.36 + i * .012), W * (.42 - i * .01), H * (.37 + i * .012), 4, '#0c1016', .6);
    });
    if (has('koi')) { // 锦鲤：大块朱砂，跨过背脊
      const n = 3 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const x = W * (.1 + (i + .3 + r() * .4) / n * .85), off = (r() - .5) * 90;
        [0, H].forEach(yy => { Brush.wash(c, x, yy + (yy ? off : off) * (yy ? 1 : 1) - (yy ? 0 : 0), 56 + r() * 56, 96 + r() * 54, v.pc, .97, { seed: seed * 7 + i * 5.7, rough: .75, layers: 3 }); });
      }
      if (r() < .55) for (let i = 0; i < 7; i++) { const x = W * (.2 + r() * .75), y = r() * 110; Brush.wash(c, x, r() < .5 ? y : H - y, 12 + r() * 26, 10 + r() * 20, ink, .9, { rough: .8 }); }
    }
    // 头：鳃盖、口裂
    if (v.head && !hue) { const g = c.createLinearGradient(0, 0, W * .26, 0); g.addColorStop(0, v.head); g.addColorStop(.8, v.head); g.addColorStop(1, 'rgba(251,250,244,0)'); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, W * .26, H); }
    if (v.lip) { c.globalAlpha = .9; c.fillStyle = v.lip; c.fillRect(0, 0, W * .02, H); Brush.glow(c, W * .02, H * .5, 40, 200, v.lip, .7); }
    if (!has('grooves')) both(f => {
      const gx = W * (S.H > .3 ? .245 : .225);
      Brush.stroke(c, [[gx - 26, f(H * .1)], [gx + 8, f(H * .24)], [gx - 4, f(H * .36)], [gx - 50, f(H * .46)]], { w: 9, ink, a: .75, dry: .22, pf: 'taper', seed: r() * 99 });
      Brush.stroke(c, [[gx - 60, f(H * .18)], [gx - 44, f(H * .27)], [gx - 62, f(H * .36)]], { w: 5, ink, a: .4, dry: .3, seed: r() * 99 });
      Brush.stroke(c, [[0, f(H * .33)], [W * .03, f(H * .345)], [W * .06, f(H * .37)]], { w: 6, ink, a: .75, dry: 0, pf: 'tail', seed: 4 });
      Brush.glow(c, W * .06, f(H * .12), 120, 60, ink, has('koi') || hue === 5 ? .08 : .3);
    });
    return Brush.texture(cv);
  }

  // ---------- 材质 ----------
  const vert = `
  attribute vec2 aK; varying vec2 vUv; varying vec2 vK; varying vec3 vN, vV, vP; varying float vY;
  uniform float uT, uAmp, uWave, uBend, uFlap, uPuff, uCrab, uRipple;
  void main(){
    vec3 p=position, n=normal; vUv=uv; vK=aK; float u=clamp(.5-p.z,0.,1.4);
    if(uCrab>.5){
      if(aK.x>5.5&&aK.x<6.5&&aK.y!=0.){ float i=abs(aK.y); float ph=uT*1.6+i*2.1; float o=clamp((abs(p.x)-.2)*4.,0.,1.3); p.z+=sin(ph)*.05*o*uAmp*12.; p.y+=max(0.,cos(ph))*.05*o*uAmp*12.; }
    } else {
      p.xy*=1.+uPuff*exp(-pow((u-.42)*3.2,2.))*step(aK.x,.5);
      if(aK.x>1.5&&aK.x<2.5){ float o=uv.y*uv.y; float f=sin(uT*(.45)+sign(aK.y)*.4)*uFlap; p.y+=f*o*abs(position.x)*1.6; p.z-=abs(f)*o*.03; }
      if(aK.x>.5&&aK.x<1.5){ p.x+=sin(uT*1.1-uv.y*2.6-u*5.+uv.x*2.)*uv.y*uv.y*.02*(uAmp*10.+.4); }
      float env=mix(.12,1.,smoothstep(.1,1.05,u))*(.25+u*.9);
      float a=uAmp*env, k=6.2*uWave;
      float x=a*sin(k*u-uT), dx=a*k*cos(k*u-uT);
      x+=uBend*u*u*.55; dx+=uBend*u*1.1;
      p.x+=x; n=normalize(vec3(n.x,n.y,n.z+n.x*dx));
    }
    vec4 w=modelMatrix*vec4(p,1.);
    if(uRipple>0.){ w.x+=sin(w.z*3.1+uT*.23)*.03*uRipple; w.z+=sin(w.x*2.7+uT*.19)*.03*uRipple; }
    vP=position; vN=normalize(mat3(modelMatrix)*n); vV=normalize(cameraPosition-w.xyz);
    vY=w.y; gl_Position=projectionMatrix*viewMatrix*w;
  }`;
  const frag = `
  precision highp float;
  varying vec2 vUv; varying vec2 vK; varying vec3 vN,vV,vP; varying float vY; uniform float uClip;
  uniform sampler2D uMap; uniform vec3 uFin,uBack,uShade,uGlow; uniform float uWet,uAlpha,uDraw,uGlowK,uRays,uGhost,uCrab,uInk;
  ${GLSL.noise}
  void main(){
    if(uClip>.5&&vY<0.) discard;
    float part=floor(vK.x+.5); vec3 ink=vec3(.075,.085,.1);
    vec3 N=normalize(vN); float nv=abs(dot(N,normalize(vV))); float rim=1.-nv;
    float gr=fbm3(vP.zy*42.+vP.x*9.), gb=vn(vP.zy*9.+3.);
    vec3 c; float a=1.;
    if(part<.5){
      c=texture2D(uMap,vUv).rgb;
      c*=mix(vec3(1.),mix(uBack,vec3(1.),.35),smoothstep(-.1,.95,N.y)*.45);          // 背上再罩一层
      float edge=smoothstep(.62,.93,rim+(gr-.5)*.42);
      c=mix(c,ink,edge*(.62+.3*gb));
      c*=.93+.14*gr;
      a=mix(1.,.42+.58*rim,uGhost);
    } else if(part<2.5){                                                             // 鳍：一条条鳍线，边缘破碎
      float rays=uRays*(part>1.5?.7:1.); float x=vUv.x*rays; float ray=abs(fract(x)-.5)*2.; float w=mix(.32,.12,vUv.y);
      float ln=smoothstep(1.-w-.25,1.-w+.08,ray)*(.55+.45*h11(floor(x+.5)));
      float torn=1.-smoothstep(.0,.12,vUv.y-(.9+.1*vn(vec2(x*.9,3.))-.16*pow(vn(vec2(x*2.3,9.)),2.)));
      c=mix(uFin,uFin*uFin,.35*(1.-vUv.y)); c=mix(c,ink,ln*.72);
      c=mix(c,ink,.45*smoothstep(.72,.97,vUv.y)*vn(vec2(x,1.)));
      a=torn*mix(.86,.36+.5*ln,smoothstep(0.,.9,vUv.y)); a*=smoothstep(0.,.02,vUv.x)*smoothstep(1.,.98,vUv.x)*.25+.75;
      a*=mix(1.,.55,uGhost);
    } else if(part<3.5){                                                             // 眼：八大山人式，黑点顶着上眼眶
      vec2 q=(vUv-.5)*2.; float d=length(q); float pu=length(q-vec2(0.,.2));
      c=mix(vec3(.98,.96,.88),mix(uBack,vec3(.85,.66,.3),.5),smoothstep(.45,.75,d)*.55);
      c=mix(ink*.5,c,smoothstep(.46,.54,pu)); c=mix(c,vec3(1.),smoothstep(.15,.09,length(q-vec2(.16,.38))));
      c=mix(c,ink,smoothstep(.76,.9,d+(gr-.5)*.1));
    } else if(part<4.5){ c=ink*1.3; }
    else if(part<5.5){ c=mix(vec3(.93,.92,.85),ink,smoothstep(.35,.85,rim)); }
    else { c=mix(texture2D(uMap,vec2(.3,.5)).rgb,vec3(.86,.83,.7),.35); if(part>6.5) c=mix(c,ink,smoothstep(.35,.7,gr)*.75); c=mix(c,ink,smoothstep(.38,.8,rim+(gr-.5)*.6)); c*=.72+.5*gb; }
    if(part<.5&&uCrab>.5){ c=mix(c,ink,.0); }
    // 以墨稿起，再设色
    c=mix(c,vec3(lum(c))*mix(vec3(1.),vec3(.96,.98,1.03),.6),uInk);
    // 水下：没骨墨影
    vec3 sh=mix(uShade,c,.30); c=mix(c,sh,uWet);
    float soft=mix(1.,smoothstep(1.02,.55,rim+(gr-.5)*.3),uWet*step(part,.5));
    a*=mix(1.,soft*(part>.5&&part<2.5?.6:1.),uWet)*uAlpha;
    c+=uGlow*uGlowK*(.25+rim*.9);
    // 逐笔画出
    if(uDraw<1.){ float t=(.62-vP.z)/1.35+(fbm3(vP.zy*7.)-.5)*.34+(part>.5?.09:0.); float e=uDraw*1.45-.15; a*=smoothstep(e+.02,e-.05,t); c=mix(ink,c,smoothstep(e-.02,e-.3,t)); }
    if(a<.012) discard;
    gl_FragColor=vec4(c*a,a);
  }`;

  function make(id, o = {}) {
    const sp = fishById(id), key = id;
    if (!cache[key]) cache[key] = { geo: sp.crab ? buildCrab() : buildFish(sp), tex: {} };
    const C = cache[key], hue = o.hue || 0, seed = (id === 'koi' ? (o.seed || 1) % 12 + 1 : 1), tk = hue + ':' + seed;
    if (!C.tex[tk]) C.tex[tk] = paint(sp, hue, seed);
    const fin = new THREE.Color(hue ? HUES[hue].c : sp.v.fin), back = new THREE.Color(hue ? HUES[hue].c : sp.v.back);
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, side: THREE.DoubleSide, depthWrite: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uT: { value: Math.random() * 9 }, uAmp: { value: .06 }, uWave: { value: sp.s.wave || 1 }, uBend: { value: 0 }, uFlap: { value: .5 }, uPuff: { value: 0 }, uCrab: { value: sp.crab ? 1 : 0 }, uRipple: { value: 0 },
        uMap: { value: C.tex[tk] }, uFin: { value: fin }, uBack: { value: back }, uShade: { value: new THREE.Color('#2a3a42') }, uGlow: { value: new THREE.Color(sp.v.glow || '#000') },
        uWet: { value: 0 }, uAlpha: { value: 1 }, uDraw: { value: 1 }, uGlowK: { value: 0 }, uRays: { value: sp.s.wing ? 26 : 13 }, uGhost: { value: sp.v.pat.includes('ghost') ? .8 : 0 }, uInk: { value: 0 }, uClip: { value: 0 },
      },
    });
    const m = new THREE.Mesh(C.geo, mat); m.frustumCulled = false; m.userData.sp = sp;
    m.u = {}; for (const k in mat.uniforms) Object.defineProperty(m.u, k.slice(1).toLowerCase(), { get: () => mat.uniforms[k].value, set: x => { mat.uniforms[k].value = x; } });
    return m;
  }
  return { make, paint };
})();
