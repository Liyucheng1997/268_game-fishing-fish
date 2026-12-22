// ===================== 舞台：镜头、四季布景、昼夜、天气 =====================
'use strict';

const Stage = (() => {
  const V3 = THREE.Vector3, PI = Math.PI, V = v => ({ value: v });
  let R, scene, cam, mir, rtMain, rtRefl, post, water, boat, lights, set = null, W = 1, H = 1, px = 1, quality = 1;
  const S = { uTime: V(0), uWind: V(.4), uMist: V(.3), uNight: V(0), uSnowy: V(0), uRes: V(new THREE.Vector2()) };
  const env = { hour: 9, night: 0, dusk: 0, weather: 'clear', wT: 60, rain: 0, snow: 0, mist: .3, wind: .4, season: null };
  const HOME = { pos: new V3(1.7, 5.1, 11.2), look: new V3(2.1, 2.25, -10), fov: 34 };
  const view = { pos: HOME.pos.clone(), look: HOME.look.clone(), fov: 36, k: 1.6, kick: new V3() };
  const cur = { pos: HOME.pos.clone(), look: HOME.look.clone(), fov: 36 };
  let sky, drift, splash, fire, moon, glit, lamp, colorNow = .3, wave = null, rainT = 0;
  const hooks = {};

  function init(canvas) {
    R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    R.outputEncoding = THREE.LinearEncoding; R.autoClear = false; R.setClearColor(0xffffff, 1);
    scene = new THREE.Scene(); lights = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(36, 1, .1, 900); cam.layers.enable(1); scene.add(cam);
    mir = new THREE.PerspectiveCamera(36, 1, .1, 900); mir.matrixAutoUpdate = false; // 只看 0 层：倒影里没有水面、画框、飘落物
    post = Post.make(R);
    buildSky();
    water = Water.make(S); water.mesh.layers.set(1); scene.add(water.mesh);
    boat = Boat.make(S); scene.add(boat.root); boat.float.traverse(o => o.layers.set(1)); boat.line.layers.set(1);
    buildLights(); drift = makeDrift(); splash = makeSplash(); resize();
  }

  function resize() {
    W = innerWidth; H = innerHeight; px = Math.min(devicePixelRatio || 1, 2) * quality;
    if (W * H * px * px > 3.7e6) px = Math.sqrt(3.7e6 / (W * H));
    R.setPixelRatio(px); R.setSize(W, H, false);
    const w = Math.round(W * px), h = Math.round(H * px), F = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    [rtMain, rtRefl].forEach(t => t && t.dispose());
    rtMain = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: 4 }, F));
    rtRefl = new THREE.WebGLRenderTarget(w >> 1, h >> 1, F);
    water.u.uRefl.value = rtRefl.texture; S.uRes.value.set(w, h);
    post.u.uRes.value.set(w, h); post.u.uPx.value = Math.max(1, h / 900);
    cam.aspect = W / H; cam.updateProjectionMatrix();
  }

  // ---------- 天 ----------
  function buildSky() {
    const u = { iv: V(new THREE.Matrix4()), uC: V(new THREE.Color()), uTime: S.uTime, uSnow: V(0), uRain: V(0), uDusk: V(0), uMist: S.uMist };
    sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: u,
      vertexShader: `varying vec3 d; uniform mat4 iv; void main(){ vec4 a=iv*vec4(position.xy,1.,1.); vec4 b=iv*vec4(position.xy,-1.,1.); d=a.xyz/a.w-b.xyz/b.w; gl_Position=vec4(position.xy,1.,1.); }`,
      fragmentShader: `precision highp float; varying vec3 d; uniform vec3 uC; uniform float uTime,uSnow,uRain,uDusk,uMist; ${GLSL.noise}
      void main(){
        vec3 n=normalize(d); float y=max(n.y,0.), az=atan(n.x,-n.z);
        float cl=fbm(vec2(az*2.6+uTime*.004,y*9.)), cl2=fbm(vec2(az*6.+4.+uTime*.007,y*22.));
        float w=smoothstep(.02,.42,y+(cl-.5)*.42)*.62; w*=mix(1.,.45,smoothstep(.45,.75,cl2));   // 云 = 留白
        w+=uRain*.30*smoothstep(0.,.5,y+(cl-.4)*.5)*(.6+.8*cl2)+uSnow*(.34+.25*cl);
        vec3 c=mix(vec3(1.),uC,clamp(w,0.,1.));
        c=mix(c,mix(vec3(1.),vec3(.93,.55,.38),.75),uDusk*smoothstep(.34,.0,y+(cl-.5)*.16)*.75*(1.-uMist*.4));
        gl_FragColor=vec4(c,1.);
      }`,
    }));
    sky.frustumCulled = false; sky.renderOrder = -100; scene.add(sky);
    sky.onBeforeRender = (r, s, c) => u.iv.value.copy(c.matrixWorld).multiply(c.projectionMatrixInverse);
  }

  // ---------- 光：叠在纸上的亮 ----------
  const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };
  const BILL = 'varying vec2 v; uniform float s; void main(){ v=uv*2.-1.; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); p.xy+=position.xy*s; gl_Position=projectionMatrix*p; }';
  function sprite(color, size, into) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial(Object.assign({}, ADD, {
      uniforms: { c: V(new THREE.Color(color)), a: V(0), s: V(size) }, vertexShader: BILL,
      fragmentShader: 'precision highp float; varying vec2 v; uniform vec3 c; uniform float a; void main(){ float g=pow(max(0.,1.-length(v)),2.4); gl_FragColor=vec4(c*g*a,1.); }',
    })));
    m.frustumCulled = false; (into || lights).add(m); return m;
  }
  function buildLights() {
    lamp = [sprite('#ff9a3c', 3.4), sprite('#ffc878', .8), sprite('#ff8a30', 2.6)];
    moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial(Object.assign({}, ADD, {
      uniforms: { a: V(0), s: V(90), uTime: S.uTime }, vertexShader: BILL,
      fragmentShader: `precision highp float; varying vec2 v; uniform float a,uTime; ${GLSL.noise}
      void main(){ float d=length(v); float disc=smoothstep(.155,.148,d+(vn(v*24.)-.5)*.006); float mar=fbm(v*9.+3.);
        float halo=exp(-d*4.2)*.42*(.75+.5*fbm3(v*3.+uTime*.02))*smoothstep(1.,.5,d);
        gl_FragColor=vec4((vec3(1.,.97,.86)*disc*(.62-.16*mar)+vec3(.72,.82,.95)*halo)*a,1.); }`,
    })));
    moon.frustumCulled = false; moon.position.set(92, 104, -300); lights.add(moon);
    // 水上月光：碎金
    const gp = new THREE.PlaneGeometry(200, 130); gp.rotateX(-PI / 2);
    glit = new THREE.Mesh(gp, new THREE.ShaderMaterial(Object.assign({}, ADD, {
      uniforms: { a: V(0), uTime: S.uTime, uAz: V(.2) },
      vertexShader: 'varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
      fragmentShader: `precision highp float; varying vec3 w; uniform float a,uTime,uAz; ${GLSL.noise}
      void main(){ vec3 d=w-cameraPosition; float az=atan(d.x,-d.z)-uAz, r=length(d), wd=.05+.35/r, g=exp(-az*az/(wd*wd));
        float n=vn(vec2(w.x*1.4,w.z*5.+uTime*1.1))*vn(vec2(w.x*3.1+uTime*.4,w.z*9.-uTime*.7));
        float s=smoothstep(.26,.42,n+g*.09)*g*smoothstep(3.,9.,r)*smoothstep(90.,30.,r); gl_FragColor=vec4(vec3(1.1,1.02,.85)*s*a*.42,1.); }`,
    })));
    glit.position.set(20, .01, -58); glit.frustumCulled = false; lights.add(glit);
    // 萤火
    const n = 70, p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([U.rand(-14, 18), U.rand(.2, 2.6), U.rand(-20, 3)], i * 3); s[i] = Math.random() * 99; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    fire = new THREE.Points(g, new THREE.ShaderMaterial(Object.assign({}, ADD, {
      uniforms: { uTime: S.uTime, a: V(0), h: V(900) },
      vertexShader: 'attribute float s; varying float k; uniform float uTime,h; void main(){ vec3 p=position+vec3(sin(uTime*.31+s),sin(uTime*.47+s*2.)*.35,cos(uTime*.27+s*3.))*1.3; k=pow(max(0.,sin(uTime*1.1+s*7.)),3.); vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=h*.16/-v.z; }',
      fragmentShader: 'varying float k; uniform float a; void main(){ float d=length(gl_PointCoord-.5)*2.; float g=pow(max(0.,1.-d),3.)+smoothstep(.16,.05,d)*.8; gl_FragColor=vec4(vec3(.80,1.,.42)*g*k*a,1.); }',
    })));
    fire.frustumCulled = false; lights.add(fire);
  }

  // ---------- 飘落物：花瓣、红叶、雪 ----------
  function makeDrift() {
    const N = 420, g = new THREE.PlaneGeometry(1, 1), col = new Float32Array(N * 3);
    g.setAttribute('col', new THREE.InstancedBufferAttribute(col, 3));
    const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { k: V(0) },
      vertexShader: 'attribute vec3 col; varying vec2 v; varying vec3 c; void main(){ v=uv*2.-1.; c=col; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; varying vec3 c; uniform float k; void main(){ float d=k<.5?length(v*vec2(1.,1.7+v.x*.7)):length(v); float a=smoothstep(1.,k<.5?.82:.35,d); if(a<.02) discard; gl_FragColor=vec4(c,a*.92); }',
    }), N);
    m.frustumCulled = false; m.renderOrder = 8; m.layers.set(1); scene.add(m);
    const P = [], o = new THREE.Object3D(); let kind = null;
    for (let i = 0; i < N; i++) P.push({ p: new V3(), r: Math.random() * 9, s: 1, v: Math.random(), rest: 0 });
    const spawn = (a, first) => { a.p.set(U.rand(-15, 19), first ? U.rand(0, 9) : U.rand(6, 10), U.rand(-24, 7.2)); a.rest = 0; };
    return {
      set(k) {
        kind = k; m.material.uniforms.k.value = k === 'snow' ? 1 : 0;
        const pal = { petal: ['#f0b3b8', '#e58c98', '#f7d5d6'], leaf: ['#bf3d22', '#d8692c', '#e09a3d'] }[k] || ['#ffffff'];
        P.forEach((a, i) => { const c = new THREE.Color(U.pick(pal)); col.set([c.r, c.g, c.b], i * 3); a.s = k === 'snow' ? U.rand(.022, .06) : k === 'leaf' ? U.rand(.06, .11) : U.rand(.035, .06); spawn(a, true); });
        g.attributes.col.needsUpdate = true;
      },
      update(dt, t, amount, wind) {
        const want = Math.floor(N * amount), snow = kind === 'snow';
        for (let i = 0; i < N; i++) {
          const a = P[i];
          if (i >= want) { o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); continue; }
          if (a.rest > 0) { a.rest -= dt; a.p.x += dt * .06; if (a.rest <= 0) spawn(a); o.rotation.set(-PI / 2, 0, a.r); }
          else {
            a.p.y -= (snow ? .8 + a.v * .5 : kind === 'leaf' ? .75 + a.v * .3 : .5 + a.v * .3) * dt;
            a.p.x += (wind * (snow ? .9 : 1.5) + Math.sin(t * 1.1 + a.r * 3) * .5) * dt; a.p.z += Math.cos(t * .9 + a.r * 2) * .35 * dt;
            if (a.p.x > 21) a.p.x -= 36;
            if (a.p.y < .02) { if (snow) spawn(a); else { a.p.y = .02; a.rest = U.rand(4, 12); if (Math.random() < .25) water.ripple(a.p.x, a.p.z, .12); } }
            if (snow) o.quaternion.copy(cam.quaternion); else o.rotation.set(t * (.9 + a.v) + a.r, t * .7 + a.r * 2, a.r);
          }
          o.position.copy(a.p); o.scale.setScalar(a.s * (a.rest > 0 ? Math.min(1, a.rest) : 1)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        }
        m.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // ---------- 水花：墨点 ----------
  function makeSplash() {
    const N = 260, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; void main(){ float d=length(v), a=smoothstep(1.,.62,d); if(a<.02) discard; gl_FragColor=vec4(mix(vec3(.16,.20,.23),vec3(.34,.40,.44),smoothstep(.9,.1,length(v-vec2(.25,.3)))),a*.85); }',
    }), N);
    m.frustumCulled = false; m.renderOrder = 7; m.layers.set(1); scene.add(m);
    const P = [], o = new THREE.Object3D(), d = new V3(), iq = new THREE.Quaternion(); let h = 0;
    for (let i = 0; i < N; i++) P.push({ p: new V3(0, -9, 0), v: new V3(), s: 0, l: 0 });
    return {
      emit(x, z, k = 1, up = 1, y = .05) {
        for (let i = 0, n = Math.round(8 + 30 * k); i < n; i++) {
          const a = P[h]; h = (h + 1) % N; const t = Math.random() * 7, r = Math.random();
          a.p.set(x + Math.cos(t) * .15 * k, y, z + Math.sin(t) * .15 * k);
          a.v.set(Math.cos(t) * (.4 + r * 1.5) * k, (1.6 + Math.random() * 3.1) * Math.sqrt(k) * up, Math.sin(t) * (.4 + r * 1.5) * k);
          a.s = (.02 + Math.pow(Math.random(), 3) * .075) * (.6 + .6 * Math.min(k, 3)); a.l = 2 + k * .4;
        }
      },
      update(dt) {
        iq.copy(cam.quaternion).invert();
        for (let i = 0; i < N; i++) {
          const a = P[i];
          if (a.l > 0) {
            a.l -= dt; a.v.y -= 9.2 * dt; a.p.addScaledVector(a.v, dt);
            if (a.p.y < 0) { if (a.s > .045 && Math.random() < .5) water.ripple(a.p.x, a.p.z, .1); a.l = 0; }
            d.copy(a.v).applyQuaternion(iq); o.position.copy(a.p); o.quaternion.copy(cam.quaternion); o.rotateZ(Math.atan2(d.y, d.x) - PI / 2); o.scale.set(a.s, a.s * (1 + a.v.length() * .22), 1);
          } else o.scale.setScalar(0);
          o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        }
        m.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // ---------- 四季布景 ----------
  function buildSeason(id) {
    const s = SEASONS[id], g = new THREE.Group(), P = Scenery.paint, r = n => U.rng(n + s.order * 100);
    const seed = { spring: 3.1, summer: 8.4, autumn: 5.7, winter: 14.2 }[id];
    // [半径, 高, 皴法]
    const M = {
      spring: [[330, 92, 1], [235, 62, 0], [165, 34, 0], [120, 15, 0]], summer: [[330, 78, 0], [235, 48, 0], [165, 28, 0], [120, 14, 0]],
      autumn: [[330, 96, 1], [235, 66, 1], [165, 34, 0], [120, 16, 0]], winter: [[330, 106, 2], [235, 74, 2], [165, 40, 2], [120, 16, 0]],
    }[id];
    M.forEach(([rad, h, st], i) => {
      const w = rad * 2.5;
      const rt = Scenery.bakeMountain(R, { w, h: h * 1.05, seed: seed + i * 3.7, style: st, far: [.95, .62, .3, .12][i], top: s.hills[0], foot: s.hills[1], snow: id === 'winter', gap: [.55, .9, 1, 1][i], px: i < 1 ? 3072 : 4096, py: i > 1 ? 512 : 1024 });
      g.add(Scenery.mountainMesh(rt, rad, w, h * 1.05, S));
    });
    const add = (k, fn, x, z, h, o = {}) => { const m = Scenery.card(S, id + k, fn, Object.assign({ x, z, h }, o)); g.add(m); return m; };
    // 贴近镜头的画框枝叶：fx/fy 为屏幕归一化锚点
    const frame = (k, fn, o) => { const m = Scenery.card(S, id + k, fn, Object.assign({ hang: !o.up, order: 20 }, o)); m.layers.set(1); m.userData.frame = o; g.add(m); };

    if (id === 'spring') {
      add('b1', () => P.bank(r(1)), -27, -34, 7.2, { fog: .22 }); add('b2', () => P.bank(r(2)), 31, -46, 8.5, { fog: .34, flip: 1 });
      add('t2', () => P.peach(r(4)), -31.5, -36, 13.5, { y: 2, sway: .1, flip: 1, fog: .2 }); add('t1', () => P.peach(r(3)), -22, -33, 11.5, { y: 1.7, sway: .1, fog: .1 });
      add('t1', null, 25, -45, 11, { y: 1.8, sway: .1, fog: .3 }); add('w', () => P.willow(r(6)), 35, -46, 16, { y: 1.8, sway: .28, fog: .28 });
      add('pav', () => P.pavilion(r(7)), -14.4, -34, 5.2, { y: 1, fog: .22 });
      add('rd', () => P.reeds(r(8), ['#6f8a4c', '#4f6b3f', '#8fa25c'], '#c8d09a'), 14, -20, 1.9, { sway: .12, fog: .06 }); add('rd', null, -11.5, -13, 1.7, { sway: .12, flip: 1 });
      add('sail', () => P.sail(r(9)), 9, -84, 6.5, { fog: .5 });
      frame('hang', () => P.willowHang(r(10)), { fx: -1.04, fy: 1.08, d: 4.2, h: 1.5, sway: .07 });
    } else if (id === 'summer') {
      add('b1', () => P.bank(r(1)), -30, -48, 8, { fog: .34 }); add('b2', () => P.bank(r(2)), 34, -52, 8, { fog: .38 });
      add('w', () => P.willow(r(3)), -30, -47, 17, { y: 1.8, sway: .3, fog: .28 }); add('w', null, 38, -52, 15, { y: 1.8, sway: .3, flip: 1, fog: .36 });
      add('pav', () => P.pavilion(r(4)), 26, -51, 6, { y: 1.4, fog: .34 });
      [[-15, -27, 4, 0], [-8.5, -31, 3.7, 1], [14.5, -26, 4, 0], [21, -32, 4.4, 1], [4, -42, 3.7, 0], [-21, -34, 4.3, 0], [-10.5, -14.5, 3.2, 1], [12.5, -13, 3, 0]]
        .forEach(([x, z, h, flip], i) => add('ls' + i % 3, () => P.lotusStand(r(20 + i % 3)), x, z, h, { sway: .07, flip, fog: U.clamp((-z - 14) / 75, 0, .3) }));
add('front', () => P.lotusStand(r(31)), 9.6, -7.6, 3.1, { sway: .06 });
    } else if (id === 'autumn') {
      const o = { cols: ['#b88a52', '#a5764a', '#8d8259'], grass: ['#a8823f', '#7a5b30', '#c39a4e'] };
      add('b1', () => P.bank(r(1), o), -30, -42, 8, { fog: .28 }); add('b2', () => P.bank(r(2), o), 34, -40, 8, { fog: .25, flip: 1 });
      add('bridge', () => P.bridge(r(3)), 5.5, -52, 11, { y: -.4, fog: .34 }); add('pagoda', () => P.pagoda(r(4)), -27, -46, 17, { y: 1.6, fog: .36 });
      add('m1', () => P.maple(r(5)), -18, -40, 12, { y: 1.6, sway: .1, fog: .16 }); add('m2', () => P.maple(r(6)), -36, -42, 14, { y: 2, sway: .1, fog: .2 });
      add('m2', null, 29, -39, 13, { y: 2, sway: .1, flip: 1, fog: .14 }); add('m1', null, 39, -40, 11.5, { y: 2, sway: .1, fog: .2 });
      add('rd', () => P.reeds(r(7)), 14.5, -15, 2.7, { sway: .16 }); add('rd', null, -12.5, -15, 2.7, { sway: .16, flip: 1 }); add('rd', null, 20, -24, 3, { sway: .16, flip: 1, fog: .1 });
      frame('hang', () => P.mapleHang(r(8)), { fx: 1.02, fy: 1.05, d: 4.4, h: 2.1, sway: .06, right: 1 });
    } else {
      const o = { snow: true, fill: '#ffffff', cols: ['#dfe5ea', '#cfd8de', '#eef1f3'] };
      add('b1', () => P.bank(r(1), o), -28, -38, 7.5, { fog: .22 }); add('b2', () => P.bank(r(2), o), 35, -46, 8.5, { fog: .34 });
      add('t1', () => P.bare(r(3)), -20, -37, 12, { y: 1.7, sway: .04, fog: .1 }); add('t2', () => P.bare(r(4)), -33, -40, 14, { y: 2, sway: .04, fog: .2, flip: 1 });
      add('pine', () => P.pine(r(5), true), 30, -45, 16, { y: 1.8, sway: .05, fog: .22 }); add('pav', () => P.pavilion(r(6), true), 21.5, -45, 5.6, { y: .9, fog: .28 });
      add('rd', () => P.reeds(r(7), ['#8b8f90', '#6f7477', '#a9a596'], '#eceae2'), 13, -16, 2, { sway: .1, fog: .05 });
      frame('hang', () => P.bareHang(r(8)), { fx: -1.03, fy: 1.06, d: 4.4, h: 2, sway: .02 });
    }
    return g;
  }
  const sets = {};
  function setSeason(id) {
    if (set) scene.remove(set);
    set = sets[id] || (sets[id] = buildSeason(id)); scene.add(set); env.season = id;
    const s = SEASONS[id];
    sky.material.uniforms.uC.value.set(s.sky); water.u.uTint.value.set(s.water); post.u.uPaper.value.set(s.paper);
    water.u.uWave.value = { spring: .9, summer: .55, autumn: 1.15, winter: .8 }[id];
    drift.set({ spring: 'petal', summer: 'none', autumn: 'leaf', winter: 'snow' }[id]);
    S.uSnowy.value = id === 'winter' ? 1 : 0;
    const az = { spring: .25, summer: .12, autumn: .085, winter: .03 }[id]; moon.position.set(Math.sin(az) * 300, 47, -Math.cos(az) * 300); glit.material.uniforms.uAz.value = az;
    rollWeather(); snap();
  }

  // ---------- 天气与昼夜 ----------
  function rollWeather(force) {
    const w = SEASONS[env.season].weather; env.weather = force || U.weighted(Object.keys(w), k => w[k]); env.wT = U.rand(70, 130);
    if (hooks.weather) hooks.weather(env.weather);
  }
  const target = () => ({
    rain: env.weather === 'rain' ? 1 : 0, snow: env.weather === 'snow' ? 1 : env.season === 'winter' ? .25 : 0,
    mist: env.weather === 'mist' ? 1 : env.weather === 'rain' ? .55 : .15, wind: env.weather === 'rain' ? .8 : env.weather === 'mist' ? .15 : .45,
  });
  function snap() { Object.assign(env, target()); }
  function lightAt(h) {
    const n = 1 - U.smooth(4.8, 6.6, h) + U.smooth(18.6, 20.4, h);
    const d = Math.max(U.smooth(4.9, 6.2, h) * (1 - U.smooth(6.6, 8.2, h)) * .75, U.smooth(16.2, 18, h) * (1 - U.smooth(19, 20.3, h)));
    return [U.clamp(n), U.clamp(d)];
  }

  function update(dt) {
    const t = S.uTime.value += dt, pu = post.u, su = sky.material.uniforms;
    [env.night, env.dusk] = lightAt(env.hour);
    env.wT -= dt; if (env.wT < 0) rollWeather();
    const T = target(); for (const k in T) env[k] = U.damp(env[k], T[k], .25, dt);
    const gust = env.wind * (.7 + .6 * U.n1(t * .22));
    S.uWind.value = gust; S.uMist.value = env.mist; S.uNight.value = env.night;
    pu.uTime.value = t; pu.uNight.value = env.night; pu.uDusk.value = env.dusk * .78; pu.uRain.value = env.rain; pu.uWind.value = gust;
    su.uSnow.value = env.season === 'winter' ? .55 + .45 * env.snow : 0; su.uRain.value = env.rain; su.uDusk.value = env.dusk;

    // 镜头：缓动 + 呼吸
    for (const a of ['pos', 'look']) for (const c of ['x', 'y', 'z']) cur[a][c] = U.damp(cur[a][c], view[a][c], view.k, dt);
    cur.fov = U.damp(cur.fov, view.fov, view.k, dt); view.kick.multiplyScalar(Math.exp(-5 * dt));
    cam.position.set(cur.pos.x + Math.sin(t * .21) * .10 + view.kick.x, cur.pos.y + Math.sin(t * .33) * .045 + view.kick.y, cur.pos.z);
    const asp = W / H, fov = asp < 1.2 ? cur.fov * U.lerp(1.55, 1.1, U.clamp((asp - .5) / .7)) : cur.fov;
    if (Math.abs(cam.fov - fov) > .005) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.lookAt(cur.look.x + Math.sin(t * .17) * .06, cur.look.y, cur.look.z); cam.updateMatrixWorld(true);

    // 画框枝叶跟随镜头
    for (const m of set.children) {
      const f = m.userData.frame; if (!f) continue;
      const hh = Math.tan(cam.fov * PI / 360) * f.d, hw = hh * cam.aspect, z = hh / (.3057 * f.d);
      m.position.set(f.fx * hw + (f.right ? -.5 : f.fx < 0 ? .5 : -.31) * f.h * z - Math.sin(t * .21) * .05, f.fy * hh, -f.d).applyMatrix4(cam.matrixWorld);
      m.quaternion.copy(cam.quaternion); m.scale.set(z, z, 1);
    }
    drift.update(dt, t, env.season === 'winter' ? .25 + .75 * env.snow : env.season === 'summer' ? 0 : .10 + .12 * env.wind, gust);
    water.update(dt); splash.update(dt); boat.update(dt, t, gust);
    if (env.rain > .15) { rainT -= dt * env.rain; while (rainT < 0) { rainT += .055; const d = Math.pow(Math.random(), .6); water.ripple(U.rand(-9, 13), 4 - d * 19, U.rand(.05, .2)); } }

    // 灯火与月
    const g = inkGate(), fl = .85 + .15 * U.n1(t * 5), a = (m, v) => { m.material.uniforms.a.value = v * g; m.visible = v * g > .002; };
    boat.lan.getWorldPosition(lamp[0].position); lamp[0].position.y -= .2; lamp[1].position.copy(lamp[0].position); lamp[2].position.copy(lamp[0].position); lamp[2].position.y *= -.75;
    a(lamp[0], env.night * .62 * fl); a(lamp[1], env.night * .8 * fl); a(lamp[2], env.night * .28 * fl);
    const clear = 1 - Math.max(env.rain, env.mist * .72, env.snow * .4); a(moon, env.night * clear); a(glit, env.night * clear);
    a(fire, env.season === 'summer' ? env.night * (1 - env.rain) : 0); fire.material.uniforms.h.value = H * px;

    // 设色
    if (wave) { wave.t += dt; pu.uWave.value.z = wave.t * wave.t * .16 + wave.t * .16; if (pu.uWave.value.z > 3.2) { colorNow = wave.to; wave = null; pu.uWave.value.z = 0; } }
    pu.uColor.value = colorNow; if (!wave) pu.uWave.value.w = colorNow;
  }
  const inkGate = () => U.smooth(.55, 1, post.u.uInk.value) * (1 - post.u.uFlash.value);

  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  function render(target) {
    if (Stage.override) { const o = Stage.override, u = post.u; if (o.day) { u.uNight.value = u.uDusk.value = u.uRain.value = 0; u.uColor.value = u.uWave.value.w = 1; } R.setRenderTarget(rtMain); R.clear(); R.render(o.scene, o.cam); post.render(rtMain, target); if (o.lights) R.render(o.lights, o.cam); return; }
    mir.projectionMatrix.copy(cam.projectionMatrix); mir.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    mir.matrix.copy(flip).multiply(cam.matrixWorld).multiply(flip); mir.matrixWorld.copy(mir.matrix); mir.matrixWorldInverse.copy(mir.matrixWorld).invert();
    R.setRenderTarget(rtRefl); R.clear(); R.render(scene, mir);
    R.setRenderTarget(rtMain); R.clear(); R.render(scene, cam);
    post.render(rtMain, target);
    if (post.u.uFlash.value < .99) R.render(lights, cam);
  }

  // ---------- 工具 ----------
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new V3(0, 1, 0), 0), hit = new V3(), pv = new V3();
  function pick(nx, ny) { ray.setFromCamera({ x: nx, y: ny }, cam); return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null; }
  function project(p) { pv.copy(p).project(cam); return { x: (pv.x * .5 + .5) * W, y: (-.5 * pv.y + .5) * H, z: pv.z }; }
  function bloom(p, to) { const s = p ? project(p) : { x: W / 2, y: H * .6 }; post.u.uWave.value.set(s.x / W, 1 - s.y / H, 0, to); wave = { t: 0, to }; }
  // 题画：读回当前画面
  function snapshot() {
    const w = R.domElement.width, h = R.domElement.height, rt = new THREE.WebGLRenderTarget(w, h), b = new Uint8Array(w * h * 4);
    render(rt); R.readRenderTargetPixels(rt, 0, 0, w, h, b); rt.dispose(); R.setRenderTarget(null);
    const [cv, c] = Brush.canvas(w, h), im = c.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
    c.putImageData(im, 0, 0); return cv;
  }
  return {
    init, resize, setSeason, update, render, pick, project, bloom, snapshot, rollWeather, snap, sprite, S, env, view, override: null, lightAt, cur, HOME, hooks,
    get R() { return R; }, get scene() { return scene; }, get cam() { return cam; }, get post() { return post; }, get water() { return water; },
    get boat() { return boat; }, get splash() { return splash; }, get size() { return [W, H]; },
    setColor(v) { colorNow = v; wave = null; post.u.uWave.value.z = 0; },
    get quality() { return quality; }, set quality(v) { if (v !== quality) { quality = v; resize(); } },
  };
})();
