// ===================== 一叶扁舟：船、蓑笠翁、鱼竿、鸬鹚 =====================
'use strict';

const Boat = (() => {
  const V3 = THREE.Vector3, PI = Math.PI, B = Brush, INK = '#171a1d';
  const texs = {};
  function tx(k, fn) { if (!texs[k]) { const t = B.texture(fn(), { repeat: true }); texs[k] = t; } return texs[k]; }
  const planks = () => { const r = U.rng(5), [cv, c] = B.canvas(512, 256); c.fillStyle = '#b79a72'; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 20; i++) B.wash(c, r() * 512, r() * 256, 90, 30, r() < .5 ? '#7d5f3f' : '#d2bb94', .35); for (let j = 0; j < 5; j++) B.stroke(c, [[-10, j * 51 + 8], [256, j * 51 + 5 + r() * 6], [522, j * 51 + 8]], { w: 5, ink: INK, a: .8, dry: .3, pf: 'flat' }); for (let i = 0; i < 80; i++) { const x = r() * 512, y = r() * 256; B.stroke(c, [[x, y], [x + 60 + r() * 90, y + 2]], { w: 2.4, ink: '#3a2a1c', a: .4, dry: .4 }); } return cv; };
  const weave = () => { const r = U.rng(6), [cv, c] = B.canvas(512, 512); c.fillStyle = '#4c463c'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 34; i++) for (let j = 0; j < 34; j++) { const x = i * 15.4, y = j * 15.4, h = (i + j) % 2; B.stroke(c, h ? [[x, y + 7], [x + 15, y + 7]] : [[x + 7, y], [x + 7, y + 15]], { w: 9, ink: U.pick(['#1c1a18', '#6d6250', '#8a7b60', '#2a2622'], r), a: .8, dry: .2, pf: 'flat' }); } return cv; };
  const straw = () => { const r = U.rng(7), [cv, c] = B.canvas(512, 512); c.fillStyle = '#a58c5e'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 620; i++) { const x = r() * 512, y = -40 + r() * 512, L = 60 + r() * 120; B.stroke(c, [[x, y], [x + (r() - .5) * 20, y + L]], { w: 2 + r() * 5, ink: U.pick(['#2b231a', '#5e4c30', '#8d754a', '#d8c496', '#3a2f22'], r), a: .7, pf: 'tail', dry: .15 }); } return cv; };
  const hat = () => { const r = U.rng(8), [cv, c] = B.canvas(512, 256); c.fillStyle = '#c4a873'; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 90; i++) { const x = i / 90 * 512; B.stroke(c, [[x, 0], [x + 2, 256]], { w: 3, ink: '#4a3820', a: .55, dry: .4, pf: 'even' }); } for (let j = 0; j < 9; j++) B.stroke(c, [[-6, j * 29], [256, j * 29 + 3], [518, j * 29]], { w: 4, ink: '#2d2216', a: .6, dry: .35, pf: 'flat' }); return cv; };

  function inkMat(S, o) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: !!o.ragged,
      uniforms: { t: { value: o.map || null }, uMap: { value: o.map ? 1 : 0 }, uC: { value: new THREE.Color(o.color || '#fff') }, uRep: { value: new THREE.Vector2(...(o.rep || [1, 1])) }, uRag: { value: o.ragged || 0 }, uRim: { value: o.rim === undefined ? .8 : o.rim }, uSnow: S.uSnowy, uTime: S.uTime, uSnowK: { value: o.snow === undefined ? 1 : o.snow } },
      vertexShader: `varying vec2 vUv; varying vec3 vN,vV,vP; uniform float uRag,uTime; void main(){ vUv=uv; vP=position; vec3 p=position; if(uRag>0.) p.xz*=1.+.03*sin(uTime*1.3+uv.x*20.)*(1.-uv.y); vec4 w=modelMatrix*vec4(p,1.); vN=normalize(mat3(modelMatrix)*normal); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vN,vV,vP; uniform sampler2D t; uniform float uMap,uRag,uRim,uSnow,uSnowK; uniform vec3 uC; uniform vec2 uRep; ${GLSL.noise}
      void main(){ vec3 N=normalize(vN); if(dot(N,vV)<0.) N=-N; vec3 ink=vec3(.075,.085,.1); float g=fbm3(vP.xy*14.+vP.z*11.);
        vec3 c=uC; if(uMap>.5) c*=texture2D(t,vUv*uRep).rgb; float rim=1.-abs(dot(N,normalize(vV)));
        float sh=smoothstep(.55,-.5,dot(N,normalize(vec3(.35,.9,.25)))+(g-.5)*.5); c=mix(c,c*vec3(.36,.38,.42),sh*.85); c=mix(c,ink,smoothstep(.6,.92,rim+(g-.5)*.4)*uRim);
        c=mix(c,vec3(1.,1.,1.),uSnow*uSnowK*smoothstep(.42,.62,N.y+(g-.5)*.5)*.97);
        float a=1.; if(uRag>0.){ float s=vn(vec2(vUv.x*90.,1.)); a=smoothstep(0.,.05,vUv.y-uRag*(.25+.75*s)); if(a<.3) discard; }
        gl_FragColor=vec4(c,1.); }`,
    });
  }
  const hullMat = w => new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { w: { value: w } }, vertexShader: `uniform float w; varying float k; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); k=sin(position.x*21.)*.5+sin(position.y*17.+position.z*13.)*.5; p.xyz+=n*w*(1.+.55*k)*(-p.z)*.1; gl_Position=projectionMatrix*p; }`, fragmentShader: `void main(){ gl_FragColor=vec4(.07,.08,.095,1.); }` });

  function make(S) {
    const root = new THREE.Group(), hull = new THREE.Group(); root.add(hull);
    const add = (g, m, p = hull, ol = .012) => { const x = new THREE.Mesh(g, m); p.add(x); if (ol) { const o = new THREE.Mesh(g, hullMat(ol)); o.position.copy(x.position); x.add(o); } return x; };
    const wood = inkMat(S, { map: tx('pl', planks), rep: [2, 1], snow: .9 }), dark = inkMat(S, { color: '#4a3b2c', map: tx('pl', planks), rep: [1, .4], snow: .2 });
    // 船身：z 轴为船长，+z 船头
    const L = 2.9, width = s => .66 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.7)), .75) + .10, top = s => .30 + .40 * Math.pow(Math.abs(s), 3.2), bot = s => -.16 + .52 * Math.pow(Math.abs(s), 3.4);
    const loft = (inner) => { const NU = 40, NV = 14, p = [], uv = [], ix = []; for (let i = 0; i <= NU; i++) { const s = i / NU * 2 - 1, w = width(s) - inner, t = top(s), b = inner ? Math.max(.045, bot(s) + inner * 1.6) : bot(s); for (let j = 0; j <= NV; j++) { const a = j / NV * PI; const x = -Math.cos(a) * w * (.82 + .18 * Math.abs(Math.cos(a))), y = t - (t - b) * Math.pow(Math.sin(a), .55); p.push(x, y, s * L); uv.push(i / NU * 2, j / NV); } } for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b2 = a + NV + 1; ix.push(a, a + 1, b2, b2, a + 1, b2 + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    add(loft(0), wood, hull, .02); add(loft(.05), dark, hull, 0);
    [1, -1].forEach(d => { const pts = []; for (let i = 0; i <= 30; i++) { const s = i / 30 * 2 - 1; pts.push(new V3(d * width(s), top(s), s * L)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .028, 6), inkMat(S, { color: '#6a5238', rim: .6 }), hull, 0); });
    [-1, 1].forEach(s => { const g = new THREE.BoxGeometry(.26, .05, .3); const m = add(g, wood, hull, .012); m.position.set(0, top(s) - .02, s * (L - .1)); });
    { const deck = new THREE.PlaneGeometry(1.24, 1.5, 6, 6); deck.rotateX(-PI / 2); const m = add(deck, wood, hull, 0); m.position.set(0, .2, 1.55); m.scale.set(.86, 1, 1); }
    for (const z of [.85, -2.1]) { const m = add(new THREE.BoxGeometry(1.2, .05, .16), wood, hull, .01); m.position.set(0, .27, z); }
    // 乌篷
    const arch = (r, len, z, h = 1) => { const g = new THREE.CylinderGeometry(r, r, len, 28, 6, true, -PI / 2, PI); g.rotateX(-PI / 2); g.scale(1, h, 1); const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < 0) P.setY(i, 0); g.computeVertexNormals(); g.translate(0, .3, z); return g; };
    const we = inkMat(S, { map: tx('we', weave), rep: [3, 2], rim: .5 });
    add(arch(.68, 1.35, -.55, 1.28), we, hull, .02); add(arch(.72, .9, -1.35, 1.28), we, hull, .02);
    [.12, -.55, -1.22, -1.8].forEach(z => { const t = new THREE.TorusGeometry(.72, .02, 6, 28, PI); t.scale(1, 1.28, 1); t.translate(0, .3, z); add(t, inkMat(S, { color: '#6b5a3c', rim: .5 }), hull, 0); });
    // 灯笼
    const pole = new THREE.CylinderGeometry(.013, .02, 1.7, 6); pole.translate(0, .85, 0); const pm = add(pole, inkMat(S, { color: '#3b2f22' }), hull, 0); pm.position.set(.52, .25, .34); pm.rotation.set(.16, 0, -.1);
    const lan = new THREE.Group(); lan.position.set(.69, 1.86, .62); hull.add(lan);
    { const g = new THREE.SphereGeometry(.12, 18, 12); g.scale(1, 1.15, 1); const m = add(g, new THREE.ShaderMaterial({ uniforms: { n: S.uNight }, vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 v; uniform float n; void main(){ float r=abs(fract(atan(v.z,v.x)*2.55)-.5); vec3 c=mix(vec3(.80,.24,.15),vec3(.35,.09,.07),smoothstep(.12,.02,r)); gl_FragColor=vec4(mix(c,c*vec3(1.6,1.35,1.)+vec3(.35,.18,.05),n),1.); }' }), lan, .012); m.position.y = -.2; [-.06, -.34].forEach(y => { const c = new THREE.CylinderGeometry(.05, .05, .03, 12); const q = add(c, inkMat(S, { color: '#222' }), lan, 0); q.position.y = y; }); const t = new THREE.CylinderGeometry(.004, .012, .16, 5), q = add(t, inkMat(S, { color: '#a82a1c' }), lan, 0); q.position.y = -.43; }
    // 橹
    { const g = new THREE.CylinderGeometry(.02, .024, 3.1, 7); const o = add(g, wood, hull, .006); o.position.set(-.3, .5, -3.3); o.rotation.set(1.05, 0, .1); const bl = new THREE.BoxGeometry(.13, .9, .025); const q = add(bl, wood, o, .006); q.position.y = -1.75; }

    // ---- 蓑笠翁（坐在船头）----
    const man = new THREE.Group(); man.position.set(0, .25, 1.62); hull.add(man);
    const strawM = (rep, rag) => inkMat(S, { map: tx('st', straw), rep, ragged: rag, rim: .35, snow: .55 });
    const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
    const cape = lathe([[.44, 0], [.43, .1], [.37, .3], [.29, .5], [.19, .66], [.09, .74]]); cape.scale(1, 1, .92); add(cape, strawM([3, 1], .16), man, 0);
    const cape2 = lathe([[.36, .30], [.32, .44], [.25, .58], [.15, .7], [.07, .77]]); add(cape2, strawM([3, .8], .2), man, 0);
    const torso = new THREE.Group(); man.add(torso);
    const head = new THREE.Group(); head.position.set(0, .8, .03); torso.add(head);
    { const g = new THREE.SphereGeometry(.105, 16, 12); add(g, inkMat(S, { color: '#e3c9a8', snow: 0 }), head, .008); const be = new THREE.ConeGeometry(.055, .2, 10); be.rotateX(PI + .25); be.translate(0, -.13, .08); add(be, inkMat(S, { color: '#e9e6de', snow: 0 }), head, .006);
      const h = lathe([[.36, -.02], [.35, 0], [.2, .1], [.07, .2], [.02, .235], [0, .235]]); const m = add(h, inkMat(S, { map: tx('ha', hat), rep: [2, 1], rim: .55 }), head, .012); m.position.y = .045; m.rotation.x = .1; }
    const slM = inkMat(S, { color: '#5b6a72', snow: 0 }), skin = inkMat(S, { color: '#e3c9a8', snow: 0 });
    const arms = [1, -1].map(d => { const up = add(new THREE.CylinderGeometry(.055, .085, 1, 9), slM, man, .008); const ha = add(new THREE.SphereGeometry(.042, 10, 8), skin, man, .006); return { d, up, ha }; });
    // 膝
    [1, -1].forEach(d => { const g = new THREE.CapsuleGeometry(.085, .28, 4, 10); g.rotateX(PI / 2); const m = add(g, slM, man, .01); m.position.set(d * .16, .1, .4); m.rotation.y = d * .3; });
    // 鱼篓
    { const g = lathe([[.13, 0], [.19, .12], [.17, .24], [.1, .32], [.12, .37]], 20); const m = add(g, inkMat(S, { map: tx('we', weave), rep: [2, 1], color: '#e8d2a0' }), hull, .012); m.position.set(-.36, .22, 1.05); }

    // ---- 鸬鹚：立在船尾 ----
    const bird = new THREE.Group(); bird.position.set(0, 1.15, -.95); hull.add(bird);
    const bk = inkMat(S, { color: '#23282c', snow: .15 });
    { const b = new THREE.SphereGeometry(.13, 16, 12); b.scale(.85, 1.55, .95); b.rotateX(.35); b.translate(0, .22, 0); add(b, bk, bird, .01); const t = new THREE.ConeGeometry(.07, .28, 8); t.rotateX(-2.5); t.translate(0, .02, -.14); add(t, bk, bird, .008); [1, -1].forEach(d => { const w = new THREE.SphereGeometry(.12, 12, 8); w.scale(.28, 1.5, .85); w.rotateX(.4); w.translate(d * .1, .22, -.02); add(w, inkMat(S, { color: '#39434a', snow: .3 }), bird, .008); }); }
    const neck = new THREE.Group(); neck.position.set(0, .38, .05); bird.add(neck);
    { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0, -.05, 0), new V3(0, .08, .06), new V3(0, .2, .01), new V3(0, .29, .04)]), 14, .035, 8); add(g, bk, neck, .008); const h = new THREE.SphereGeometry(.05, 12, 10); h.scale(.85, .9, 1.25); h.translate(0, .31, .06); add(h, bk, neck, .007); const be = new THREE.ConeGeometry(.018, .16, 7); be.rotateX(PI / 2 + .08); be.translate(0, .3, .19); add(be, inkMat(S, { color: '#d9a03a', snow: 0 }), neck, .005); const ch = new THREE.SphereGeometry(.028, 8, 6); ch.translate(0, .275, .075); add(ch, inkMat(S, { color: '#f0ead8', snow: 0 }), neck, 0); }

    // 船头朝右前方
    hull.rotation.y = PI - 1.08; hull.position.set(-1.5, 0, .4);

    // ---- 竿与线（世界坐标）----
    const SEG = 26, RS = 6, rp = new Float32Array((SEG + 1) * RS * 3), rn = new Float32Array(rp.length), ri = [];
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RS; j++) { const a = i * RS + j, b = i * RS + (j + 1) % RS; ri.push(a, b, a + RS, b, b + RS, a + RS); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.BufferAttribute(rn, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((SEG + 1) * RS * 2), 2)); rg.setIndex(ri);
    const rodCol = ['#6f8a4a', '#8a5f3c', '#4a3246', '#2d3338'];
    const rodMat = inkMat(S, { color: rodCol[0], rim: .55, snow: .3 });
    const rod = new THREE.Mesh(rg, rodMat); rod.frustumCulled = false; root.add(rod);
    
    // 线
    const LN = 48, lp = new Float32Array((LN + 1) * 2 * 3), lt = new Float32Array((LN + 1) * 2 * 2), li = [];
    for (let i = 0; i <= LN; i++) { lt.set([i / LN, 0, i / LN, 1], i * 4); if (i < LN) li.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('uv', new THREE.BufferAttribute(lt, 2)); lg.setIndex(li);
    const lm = new THREE.ShaderMaterial(Object.assign({}, Scenery.PREMUL, { side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uTime: S.uTime }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `precision highp float; varying vec2 v; uniform float uT,uTime; ${GLSL.noise} void main(){ float e=1.-abs(v.y-.5)*2.; float fly=smoothstep(uT*.55-.1,uT*.55+.15,vn(vec2(v.x*60.+uTime*2.*uT,v.y*7.)))+step(uT,.25); vec3 c=mix(vec3(.10,.11,.13),vec3(.80,.16,.09),smoothstep(.45,.95,uT)); float a=smoothstep(0.,.55,e)*clamp(fly,0.,1.)*.92; gl_FragColor=vec4(c*a,a); }` }));
    const line = new THREE.Mesh(lg, lm); line.frustumCulled = false; line.renderOrder = 6; root.add(line);
    // 浮漂
    const fl = new THREE.Group(); root.add(fl);
    const flm = c => { const m = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c) } }, vertexShader: 'varying vec3 n; void main(){ n=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; varying vec3 n; void main(){ gl_FragColor=vec4(mix(c,vec3(.09),smoothstep(.55,.25,abs(normalize(n).z))),1.); }' }); return m; };
    { const a = new THREE.Mesh(new THREE.CylinderGeometry(.022, .03, .2, 10), flm('#d23a22')); a.position.y = .24; const b = new THREE.Mesh(new THREE.SphereGeometry(.065, 14, 10), flm('#f4efe2')); b.scale.y = 1.5; b.position.y = .08; const c = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .035, 10), flm('#1c1f22')); c.position.y = .17; const d = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .2, 6), flm('#1c1f22')); d.position.y = -.08; fl.add(a, b, c, d); fl.scale.setScalar(1.35); fl.visible = false; }

    const st = { yaw: 0, pitch: .62, bend: 0, bendDir: new V3(0, -1, 0), roll: 0, tilt: 0 };
    const v = new V3(), v2 = new V3(), v3 = new V3(), q = new THREE.Quaternion(), tip = new V3(), hand = new V3(), up = new V3(0, 1, 0), pts = []; for (let i = 0; i <= SEG; i++) pts.push(new V3());
    const api = {
      root, hull, man, bird, neck, lan, float: fl, line, st, tip, hand, rodLen: 3.9,
      setRod(i) { rodMat.uniforms.uC.value.set(rodCol[i]); api.rodLen = 3.7 + i * .25; },
      // aim: 世界方位角（0 = 正前 -Z，正 = 右）
      update(dt, t, wind) {
        const bob = Math.sin(t * .8) * .025 + Math.sin(t * 1.37) * .014;
        hull.position.y = bob - .03; hull.rotation.z = Math.sin(t * .7) * .018 + st.roll; hull.rotation.x = Math.sin(t * .53 + 1) * .010 + st.tilt;
        lan.rotation.z = Math.sin(t * 1.1) * .12 * (.4 + wind); lan.rotation.x = Math.sin(t * .9 + 1) * .08;
        const wy = PI - st.yaw; // 人转向：局部 +z 指向抛竿方向
        man.rotation.y = U.damp(man.rotation.y, wy - hull.rotation.y, 4, dt); head.rotation.y = Math.sin(t * .23) * .12; head.rotation.x = Math.sin(t * .31) * .05;
        man.children[0].scale.y = 1 + Math.sin(t * 1.5) * .008;
        root.updateMatrixWorld(true);
        hand.set(.05, .52, .44); man.localToWorld(hand);
        const dir = v.set(Math.sin(st.yaw) * Math.cos(st.pitch), Math.sin(st.pitch), -Math.cos(st.yaw) * Math.cos(st.pitch));
        // 竿身弯曲
        const LEN = api.rodLen; pts[0].copy(hand).addScaledVector(dir, -.35);
        const d = v2.copy(dir), step = LEN / SEG;
        for (let i = 1; i <= SEG; i++) { const k = i / SEG; d.addScaledVector(st.bendDir, st.bend * k * k * .16).normalize(); pts[i].copy(pts[i - 1]).addScaledVector(d, step); }
        tip.copy(pts[SEG]);
        for (let i = 0; i <= SEG; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(SEG, i + 1)]; v3.subVectors(b, a).normalize(); q.setFromUnitVectors(up, v3); const node = 1 + .22 * (i % 4 === 0 ? 1 : 0), r = U.lerp(.034, .0085, Math.pow(i / SEG, .8)) * node; for (let j = 0; j < RS; j++) { const an = j / RS * PI * 2; const o = (i * RS + j) * 3; v3.set(Math.cos(an), 0, Math.sin(an)).applyQuaternion(q); rn.set([v3.x, v3.y, v3.z], o); rp.set([pts[i].x + v3.x * r, pts[i].y + v3.y * r, pts[i].z + v3.z * r], o); } }
        rg.attributes.position.needsUpdate = rg.attributes.normal.needsUpdate = true;
        // 手臂
        arms.forEach(({ d, up: u2, ha }) => { const h = pts[0].clone().lerp(pts[3], d > 0 ? .55 : 0.05); man.worldToLocal(h); const s = new V3(d * .2, .58, .06); const dd = h.clone().sub(s), l = dd.length(); u2.scale.y = l; u2.position.copy(s).addScaledVector(dd, .5); u2.quaternion.setFromUnitVectors(up, dd.normalize()); ha.position.copy(h); });
        bird.rotation.y = Math.sin(t * .17) * .3; neck.rotation.y = U.damp(neck.rotation.y, st.birdLook || Math.sin(t * .29) * .9, 3, dt); neck.rotation.x = Math.sin(t * .41) * .08;
      },
      // 线：自竿梢到 end，slack 松弛度，T 张力
      drawLine(end, slack, T, t, cam) {
        const a = tip, len = a.distanceTo(end); lm.uniforms.uT.value = T;
        for (let i = 0; i <= LN; i++) {
          const k = i / LN; v.copy(a).lerp(end, k); v.y -= Math.sin(k * PI) * slack * len * .5 * (1 + .3 * (1 - k)); if (v.y < .012 && end.y >= -.2) v.y = .012;
          const vib = Math.sin(k * PI) * T * T * .035; v.x += Math.sin(t * 61 + k * 19) * vib; v.y += Math.sin(t * 53 + k * 13) * vib;
          v2.copy(a).lerp(end, Math.min(1, k + .02)).sub(v3.copy(a).lerp(end, Math.max(0, k - .02))); v3.copy(cam.position).sub(v); const dist = v3.length(); v2.cross(v3).normalize().multiplyScalar(dist * (.0007 + .0010 * T) * (1 + .25 * Math.sin(k * 40)));
          const o = i * 6; lp[o] = v.x - v2.x; lp[o + 1] = v.y - v2.y; lp[o + 2] = v.z - v2.z; lp[o + 3] = v.x + v2.x; lp[o + 4] = v.y + v2.y; lp[o + 5] = v.z + v2.z;
        }
        lg.attributes.position.needsUpdate = true;
      },
    };
    return api;
  }
  return { make, inkMat, hullMat };
})();
