// ===================== 山水：群山皴法烘焙 + 手绘树石荷苇 =====================
'use strict';

const Scenery = (() => {
  const B = Brush, PI = Math.PI;
  const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

  // ---------- 山：在离屏贴图上“画”好，再当远景用 ----------
  const mtFrag = `precision highp float; varying vec2 vUv; uniform float uW,uH,uSeed,uStyle,uFar,uSnow,uGap; uniform vec3 uTop,uFoot;
  ${GLSL.noise}
  float bump(float x,float w){ x/=w; return exp(-pow(abs(x),2.4)); }
  // 山脊线
  float ridge(float x,float k){
    float s=uSeed+k*17.31, h=0., x0=x; x*=clamp(58./uH,.8,2.6);
    if(uStyle<.5){ h=.34+.42*fbm3(vec2(x*.012+s,s))+.34*smoothstep(.42,.8,vn(vec2(x*.017+s*2.,1.)))*(.7+.5*vn(vec2(x*.05,s))); }          // 江南缓丘
    else if(uStyle<1.5){ float c=x/34.+s; float i=floor(c); h=.16+.18*fbm3(vec2(x*.02,s)); for(float j=-1.;j<=1.;j++){ float r=h11(i+j+s*3.); h=max(h,(.3+.68*r)*bump(c-(i+j+.5+(r-.5)*.5),.30+.2*h11(i+j+9.))); } }   // 桂林孤峰
    else { float n=fbm(vec2(x*.013+s,s)); float r=1.-abs(2.*vn(vec2(x*.024+s,3.))-1.); h=.18+.5*n+.42*r*r*n+.05*vn(vec2(x*.2,s)); }                                                     // 斧劈高峰
    h*=mix(1.,.62+.38*smoothstep(0.,1.,abs(x0/uW-.5+.03)*3.4),uGap);                                                                 // 中间让出一线天
    return h*uH*(1.-k*.16);
  }
  void main(){
    float x=vUv.x*uW,y=vUv.y*uH; vec4 acc=vec4(0.); vec3 ink=vec3(.09,.105,.125);
    for(float k=0.;k<5.;k++){                       // 由近及远层层叠出；acc 为前层
      float kk=k; float r=ridge(x,4.-kk)*(.42+.145*kk);
      float jag=(fbm3(vec2(x*.5+kk*9.,y*.35))-.5)*(uStyle>1.5?3.2:1.8);
      float d=r+jag-y; if(d<-7.) continue;
      float e=1.6, slope=(ridge(x+e,4.-kk)-ridge(x-e,4.-kk))*(.42+.145*kk)/(2.*e);
      float in_=smoothstep(-.12,.35,d);
      float fade=uFar;
      // 勾勒
      float wob=fbm3(vec2(x*.25+kk*5.,y*.25)); float line=exp(-max(d,0.)*(1.8-1.*wob))*smoothstep(.28,.62,wob+.16)*in_;
      // 皴：顺坡而下的干笔
      float flow=x*1.+d*slope*.9+(fbm3(vec2(x*.09,y*.09+kk))-.5)*11.;
      float c1=fbm(vec2(flow*(uStyle>1.5?.62:.85),d*(uStyle>1.5?.16:.07)+kk*3.)), c2=fbm(vec2(flow*2.1+7.,d*.22));
      float cun=smoothstep(.5,.74,c1)*.75+smoothstep(.56,.8,c2)*.4; float reach=exp(-d*(uStyle>1.5?.045:.06));
      float shade=smoothstep(-.55,.85,-slope+(c1-.5)*1.4);
      float dens=line*.95+cun*reach*(.32+.55*shade)+shade*.20*reach+.07*reach;
      if(uSnow>.5) dens=line*.85+cun*reach*(.1+.75*smoothstep(.35,.95,shade))*.8;
      // 点苔与远树
      vec2 g=vec2(x*.9,y*.9+kk*3.),gi=floor(g),gf=fract(g)-.5; vec2 of=(h22(gi+uSeed+kk*7.)-.5)*.6; float md=length((gf-of)*vec2(1.,1.35));
      float moss=smoothstep(.36,.2,md)*step(h21(gi+3.3+kk),.72*exp(-d*.17)*smoothstep(.35,.7,vn(vec2(x*.07+kk*4.,y*.07))))*in_;
      // 远树：成丛，高低错落，三两笔带过
      float grove=smoothstep(.50,.72,fbm3(vec2(x*.035+kk*7.,uSeed+kk)));
      float tree=0.,blob=0.;
      for(float j=0.;j<2.;j++){ float tx=x*(1.05+.55*j)+j*3.7,ti=floor(tx),tf=fract(tx)-.5; float rr=h11(ti+kk*31.+uSeed+j*77.); float cx=(rr-.5)*.5; float th=(.9+2.9*rr*rr+1.2*grove)*step(1.-grove*.95,h11(ti*1.7+j*9.+kk))*(1.25-.2*kk);
        float dd=ridge((ti+.5-j*3.7)/(1.05+.55*j),4.-kk)*(.42+.145*kk)-y; float up=-dd/max(th,.01); if(th<.05||up<-.25||up>1.25) continue;
        tree=max(tree,smoothstep(.10,.03,abs(tf-cx))*step(up,.7)*.55);
        float sh=(rr>.55?.40*(1.-up)+.03:.34*sqrt(max(0.,1.-pow((up-.62)/.42,2.)))); blob=max(blob,smoothstep(sh+.12,sh-.10,abs(tf-cx)+(vn(vec2(x*4.,y*4.))-.5)*.34)*step(.18,up)*step(up,1.04)*(.42+.4*vn(vec2(x*3.,y*3.5+9.)))*step(.05,sh)); }
      float inkA=clamp(max(dens*in_,max(moss*(uSnow>.5?.38:.8),(tree+blob)*(uSnow>.5?.5:.8)))*(1.-.62*fade),0.,1.);
      float cov=max(in_,max(tree,blob));
      // 山脚化入云气
      float q=y/max(r,1.); float foot=smoothstep(.16,.86,q+(fbm3(vec2(x*.03+kk*3.,y*.06))-.5)*.5);
      float a=cov*foot;
      vec3 pig=mix(uFoot,uTop,smoothstep(.35,1.,q+(c1-.5)*.5)); pig=mix(vec3(1.),pig,(uSnow>.5?.22:.72)*(1.-.45*fade)*(.35+.65*smoothstep(.2,.95,q)));
      if(uSnow>.5) pig=mix(pig,vec3(1.),smoothstep(.35,.0,shade));
      vec3 col=mix(pig,ink,inkA);
      acc.rgb+=(1.-acc.a)*col*a; acc.a+=(1.-acc.a)*a;
    }
    gl_FragColor=acc;
  }`;
  const quadV = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
  const bakeCam = new THREE.Camera(), bakeScene = new THREE.Scene();
  const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); bakeQuad.frustumCulled = false; bakeScene.add(bakeQuad);
  function bakeMountain(R, o) {
    const rt = new THREE.WebGLRenderTarget(o.px || 4096, o.py || 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    rt.texture.anisotropy = 8; rt.texture.wrapS = THREE.ClampToEdgeWrapping;
    const m = new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: mtFrag, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uW: { value: o.w }, uH: { value: o.h }, uSeed: { value: o.seed }, uStyle: { value: o.style }, uFar: { value: o.far }, uSnow: { value: o.snow ? 1 : 0 }, uGap: { value: o.gap || 0 }, uTop: { value: new THREE.Color(o.top) }, uFoot: { value: new THREE.Color(o.foot) } } });
    bakeQuad.material = m; const old = R.getRenderTarget(); R.setRenderTarget(rt); rt.scissorTest = true; const gl = R.getContext(), N = 8;
    for (let i = 0; i < N; i++) { rt.scissor.set(Math.floor(rt.width * i / N), 0, Math.ceil(rt.width / N) + 1, rt.height); R.setRenderTarget(rt); R.render(bakeScene, bakeCam); gl.flush(); } // 分条绘制，弱显卡不至于超时
    rt.scissorTest = false; R.setRenderTarget(old); m.dispose();
    return rt;
  }
  // 弧形远景
  function mountainMesh(rt, radius, w, h, S) {
    const arc = w / radius, g = new THREE.CylinderGeometry(radius, radius, h, 96, 1, true, PI - arc / 2, arc);
    g.translate(0, h / 2 - 0.3, 0);
    const m = new THREE.ShaderMaterial(Object.assign({}, PREMUL, { side: THREE.DoubleSide,
      uniforms: { t: { value: rt.texture }, uTime: S.uTime, uMist: S.uMist, uD: { value: radius } },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=vec2(1.-uv.x,uv.y); vW=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vW; uniform sampler2D t; uniform float uTime,uMist,uD; ${GLSL.noise}
      void main(){ vec4 c=texture2D(t,vUv); float m=fbm3(vec2(vW.x*.022+uTime*.012,vW.y*.07-uTime*.004+uD)); float hh=mix(7.,34.,uMist)*(uD/160.);
        float a=smoothstep(0.,hh,vW.y+(m-.55)*hh*1.5); a*=mix(1.,.62,uMist*smoothstep(90.,260.,uD));
        gl_FragColor=c*a; }` }));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -60 - radius * 0.05;
    return mesh;
  }

  // ---------- 手绘卡片 ----------
  const INK = '#171a1d';
  const paint = {
    // 桃树
    peach(r) {
      const [cv, c] = B.canvas(1024, 1024), tips = [];
      B.branch(c, r, 430, 1010, -PI / 2 + .12, 230, 46, 5, { ink: '#241d1b', gnarl: .55, spread: .62, a: .92 }, tips);
      tips.forEach(([x, y]) => { for (let i = 0; i < 7; i++) { const a = r() * 7, d = Math.pow(r(), .7) * 58, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .8, s = 4 + r() * 6, col = U.pick(['#eaa3aa', '#dd7d8a', '#f3c4c6', '#c95e70', '#f8dcdb'], r);
        for (let k = 0; k < 5; k++) { const t = k / 5 * PI * 2 + a; B.dot(c, px + Math.cos(t) * s * .7, py + Math.sin(t) * s * .7, s * .72, t, col, .72, .8); }
        if (r() < .5) B.dot(c, px, py, 1.8, 0, '#7a1f33', .9, .9); }
        if (r() < .4) B.dot(c, x + r() * 30, y + r() * 30, 10, r() * 7, '#7f9b5e', .7, .34); });
      return cv;
    },
    // 垂柳
    willow(r) {
      const [cv, c] = B.canvas(1024, 1024), tips = [];
      B.branch(c, r, 520, 1015, -PI / 2 - .1, 215, 54, 4, { ink: '#26231f', gnarl: .5, spread: .72, a: .9 }, tips);
      tips.forEach(([x, y]) => { const n = 5; for (let i = 0; i < n; i++) { const dir = (x - 520) / 520, L = 170 + r() * 330, x0 = x + (r() - .5) * 60, y0 = y + (r() - .5) * 30, sw = dir * 60 + (r() - .5) * 40; const pts = [[x0, y0], [x0 + sw * .55, y0 + L * .22 - 20], [x0 + sw * .95, y0 + L * .6], [x0 + sw * 1.05, y0 + L]];
        B.stroke(c, pts, { w: 1.7, ink: '#3d4a2c', a: .55, pf: 'even' });
        const P = B.resample(pts, 13); P.forEach((p, j) => { if (r() < .82) B.dot(c, p[0] + (r() - .5) * 5, p[1], 6 + r() * 5, PI / 2 + (r() - .5) * 1.3, U.pick(['#7d9a55', '#97ad62', '#5e7d4b', '#a9b86f'], r), .5 + r() * .25, .27); }); } });
      return cv;
    },
    // 前景垂柳枝（自画外垂下）
    willowHang(r) {
      const [cv, c] = B.canvas(1024, 1024);
      for (let i = 0; i < 26; i++) { const x0 = 30 + i / 26 * 900 + r() * 30, L = (300 + r() * 560) * (1 - .55 * Math.pow(i / 26, 1.2)); const pts = [[x0, -20], [x0 + 22, L * .4], [x0 + 6 + r() * 26, L * .8], [x0 + r() * 34, L]];
        B.stroke(c, pts, { w: 2.6, ink: '#39462b', a: .6, pf: 'tail' });
        const P = B.resample(pts, 21); P.forEach((p, j) => { const sg = j % 2 ? 1 : -1; B.stroke(c, [[p[0], p[1]], [p[0] + sg * (9 + r() * 6), p[1] + 16], [p[0] + sg * (13 + r() * 9), p[1] + 40 + r() * 10]], { w: 7 + r() * 3, ink: U.pick(['#6d8b4d', '#86a055', '#55744a', '#9bb066'], r), a: .55 + r() * .3, pf: 'leaf', dry: .1 }); }); }
      return cv;
    },
    // 枯树（可积雪）
    bare(r, snow = true) {
      const [cv, c] = B.canvas(1024, 1024), tips = [];
      B.branch(c, r, 470, 1015, -PI / 2 + .1, 235, 44, 6, { ink: INK, gnarl: .75, spread: .58, a: .95, snow }, tips);
      return cv;
    },
    bareHang(r) {
      const [cv, c] = B.canvas(1024, 1024), tips = [];
      B.branch(c, r, -10, 70, .22, 300, 34, 5, { ink: INK, gnarl: .6, spread: .5, a: .95, snow: true }, tips);
      for (let i = 0; i < 26; i++) { const t = U.pick(tips, r); for (let k = 0; k < 5; k++) B.dot(c, t[0] + Math.cos(k * 1.256) * 8, t[1] + Math.sin(k * 1.256) * 8, 8, k * 1.256, U.pick(['#c4463c', '#d8695c', '#b23a34'], r), .85, .8); B.dot(c, t[0], t[1], 3, 0, '#f0d890', 1, .9); }
      return cv;
    },
    // 松
    pine(r, snow) {
      const [cv, c] = B.canvas(1024, 1024), pts = [[500, 1015], [470, 820], [540, 620], [500, 430], [570, 250], [545, 120]];
      B.stroke(c, pts, { w: 48, ink: '#2b2420', a: .92, dry: .45, pf: t => 1 - .75 * t, jit: .3 });
      const T = B.resample(pts, 10);
      for (let i = 0; i < 15; i++) { const t = .3 + i / 15 * .7, p = T[Math.floor(t * (T.length - 1))], d = i % 2 ? 1 : -1, L = (330 - i * 14) * (.7 + r() * .5); const e = [p[0] + d * L, p[1] + 10 + r() * 50];
        B.stroke(c, [p, [p[0] + d * L * .5, p[1] - 22], e], { w: 13 - i * .5, ink: '#2b2420', a: .9, dry: .25, pf: 'tail' });
        for (let k = 0; k < 8; k++) { const q = .25 + k / 8 * .8, cx = U.lerp(p[0], e[0], q), cy = U.lerp(p[1], e[1], q) - 24 * Math.sin(q * PI) - 8, R = 46 + r() * 24;
          for (let n = 0; n < 24; n++) { const a = -PI + n / 23 * PI + (r() - .5) * .12; B.stroke(c, [[cx, cy], [cx + Math.cos(a) * R, cy + Math.sin(a) * R * .72]], { w: 2.2, ink: U.pick([INK, '#24352f', '#2f4a3e'], r), a: .55 + r() * .3, pf: 'tail' }); }
          if (snow) B.wash(c, cx, cy - R * .5, R * .8, R * .24, '#fff', 2.6, { rough: .4 }); } }
      return cv;
    },
    // 枫
    maple(r) {
      const [cv, c] = B.canvas(1024, 1024), tips = [];
      B.branch(c, r, 500, 1015, -PI / 2, 215, 42, 5, { ink: '#2a211c', gnarl: .5, spread: .66, a: .92 }, tips);
      tips.forEach(([x, y]) => { B.glow(c, x, y, 70, 52, '#d0683a', .16); for (let i = 0; i < 13; i++) { const a = r() * 7, d = Math.pow(r(), .6) * 72; B.dot(c, x + Math.cos(a) * d, y + Math.sin(a) * d * .72, 5 + r() * 8, r() * 7, U.pick(['#b5331f', '#cf5126', '#dc7a2e', '#9a2a1c', '#e2a043'], r), .62 + r() * .3, .55); } });
      return cv;
    },
    mapleHang(r) {
      const [cv, c] = B.canvas(1024, 1024), tips = [];
      B.branch(c, r, 1030, 60, PI - .3, 290, 24, 4, { ink: '#2a211c', gnarl: .5, spread: .5, a: .92 }, tips);
      const leaf = (x, y, s, a, col) => { for (let k = -2; k <= 2; k++) { const t = a + k * .62, L = s * (1 - Math.abs(k) * .17); B.stroke(c, [[x, y], [x + Math.cos(t) * L * .5, y + Math.sin(t) * L * .5], [x + Math.cos(t) * L, y + Math.sin(t) * L]], { w: s * .42, ink: col, a: .78, pf: 'leaf', dry: .12 }); B.stroke(c, [[x, y], [x + Math.cos(t) * L * .85, y + Math.sin(t) * L * .85]], { w: 1.4, ink: '#5a1510', a: .6, pf: 'even' }); } };
      tips.forEach(([x, y]) => { for (let i = 0; i < 3; i++) leaf(x + (r() - .5) * 110, y + (r() - .2) * 90, 26 + r() * 24, PI / 2 + (r() - .5) * 1.6, U.pick(['#b8331f', '#d25428', '#de8433', '#a02a1c'], r)); });
      return cv;
    },
    // 芦苇丛
    reeds(r, col = ['#8d7a4e', '#6f6a45', '#a8925c'], plume = '#d9cba4') {
      const [cv, c] = B.canvas(1024, 512);
      for (let i = 0; i < 86; i++) { const x = 60 + r() * 900, h = (160 + r() * 280) * (1 - Math.pow(Math.abs(x - 512) / 560, 2) * .6), ln = (r() - .4) * 110; const top = [x + ln, 512 - h];
        B.stroke(c, [[x, 515], [x + ln * .3, 512 - h * .55], top], { w: 3.4, ink: U.pick(col, r), a: .8, pf: 'tail' });
        for (let k = 0; k < 3; k++) { const t = .25 + r() * .5, px = x + ln * t * .8, py = 512 - h * t, d = r() < .5 ? -1 : 1; B.stroke(c, [[px, py], [px + d * 36, py - 44], [px + d * (66 + r() * 40), py - 20 + r() * 40]], { w: 6, ink: U.pick(col, r), a: .7, pf: 'leaf', dry: .15 }); }
        if (r() < .62) for (let k = 0; k < 16; k++) { const t = k / 16; B.stroke(c, [[top[0] - ln * .06 * t, top[1] + t * 46], [top[0] + 14 + r() * 12, top[1] + t * 46 - 4 + r() * 16]], { w: 3.2, ink: U.pick([plume, '#b9a67c', '#efe6cc'], r), a: .75, pf: 'tail' }); } }
      return cv;
    },
    // 坡岸与石
    bank(r, o = {}) {
      const [cv, c] = B.canvas(2048, 512), base = 470;
      const top = x => base - (170 * Math.pow(Math.sin(PI * U.clamp(x / 2048)), .8) * (.35 + .9 * U.n1(x * .0035 + 5 * r.s)) + 14 * U.n1(x * .03));
      r.s = r() * 50;
      c.save(); c.beginPath(); c.moveTo(0, base); for (let x = 0; x <= 2048; x += 8) c.lineTo(x, top(x)); c.lineTo(2048, base); for (let x = 2048; x >= 0; x -= 16) c.lineTo(x, base + 12 * U.n1(x * .02)); c.closePath(); c.fillStyle = o.fill || '#f6f3ea'; c.fill(); c.clip();
      for (let i = 0; i < 46; i++) { const x = r() * 2048; B.wash(c, x, U.lerp(top(x), base, r()), 60 + r() * 150, 14 + r() * 28, U.pick(o.cols || ['#a49a68', '#8c9a6a', '#7d8a63'], r), .5, { rough: .4 }); }
      for (let i = 0; i < 150; i++) { const x = r() * 2048, y = U.lerp(top(x), base, .1 + r() * .9), L = 40 + r() * 120; B.stroke(c, [[x, y], [x + L * .5, y + 3], [x + L, y + 5 + r() * 6]], { w: 3 + r() * 6, ink: INK, a: .28 + r() * .3, dry: .62, pf: 'taper' }); }
      c.restore();
      const E = []; for (let x = 10; x <= 2038; x += 26) E.push([x, top(x)]); B.stroke(c, E, { w: 7, ink: INK, a: .8, dry: .4, pf: 'flat', jit: .5 });
      if (o.rocks !== false) for (let i = 0; i < 7; i++) rock(c, r, 160 + r() * 1700, base + 8, 60 + r() * 110, 50 + r() * 90, o.snow);
      if (!o.snow) for (let i = 0; i < 260; i++) { const x = 30 + r() * 1990, y = top(x); B.stroke(c, [[x, y + 4], [x + (r() - .5) * 20, y - 14 - r() * 26]], { w: 3, ink: U.pick(o.grass || ['#5f7a45', '#40543a', '#8a9a55'], r), a: .7, pf: 'tail' }); }
      return cv;
    },
    // 茅亭
    pavilion(r, snow) {
      const [cv, c] = B.canvas(512, 512), L = (a, w = 7, ink = INK, d = .15) => B.stroke(c, a, { w, ink, a: .9, dry: d, pf: 'flat', jit: .25 });
      c.fillStyle = '#efe6d2'; c.beginPath(); c.moveTo(70, 268); c.quadraticCurveTo(200, 220, 256, 110); c.quadraticCurveTo(312, 220, 442, 268); c.closePath(); c.fill();
      for (let i = 0; i < 90; i++) { const t = r(), s = (r() - .5) * 2; const x = 256 + s * 176 * t, y = 120 + 138 * Math.pow(t, .8); B.stroke(c, [[x, y], [x + s * 26, y + 26]], { w: 4, ink: snow ? '#8b9096' : U.pick(['#8d6f45', '#5f4a30', '#b08f5b'], r), a: .55, pf: 'tail', dry: .2 }); }
      if (snow) { c.fillStyle = '#fff'; c.globalAlpha = .96; c.beginPath(); c.moveTo(86, 254); c.quadraticCurveTo(205, 210, 256, 98); c.quadraticCurveTo(307, 210, 426, 254); c.quadraticCurveTo(256, 232, 86, 254); c.fill(); c.globalAlpha = 1; }
      L([[64, 270], [190, 232], [256, 104]], 9); L([[256, 104], [322, 232], [448, 270]], 9); L([[66, 272], [256, 256], [446, 272]], 8);
      [118, 206, 306, 394].forEach((x, i) => L([[x, 262], [x + 1, 470]], i % 3 ? 7 : 10)); L([[96, 474], [256, 470], [416, 474]], 12); L([[118, 400], [206, 398]], 5); L([[306, 398], [394, 400]], 5); L([[118, 432], [206, 430]], 5); L([[306, 430], [394, 432]], 5);
      return cv;
    },
    // 枫桥：拱桥
    bridge(r) {
      const [cv, c] = B.canvas(2048, 768); const deck = x => 470 - 250 * Math.pow(Math.sin(PI * x / 2048), 1.25);
      const fadeEnds = () => { c.save(); c.globalCompositeOperation = 'destination-out'; for (const d of [0, 1]) { const g = c.createLinearGradient(d ? 2048 : 0, 0, d ? 1800 : 248, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(d ? 1800 : 0, 0, 248, 768); } c.restore(); };
      c.fillStyle = '#efe7d6'; c.beginPath(); c.moveTo(0, 700); for (let x = 0; x <= 2048; x += 16) c.lineTo(x, deck(x)); c.lineTo(2048, 700); c.closePath(); c.fill();
      c.save(); c.clip(); for (let i = 0; i < 60; i++) B.wash(c, r() * 2048, 300 + r() * 420, 60 + r() * 120, 30 + r() * 40, U.pick(['#b8a88a', '#94907e', '#a89a80'], r), .35);
      for (let row = 0; row < 12; row++) for (let i = 0; i < 30; i++) { const x = i * 70 + (row % 2) * 35 + r() * 12, y = deck(x) + 40 + row * 38; B.stroke(c, [[x, y], [x + 58, y + (deck(x + 58) - deck(x)) * .9]], { w: 3.4, ink: INK, a: .4, dry: .45, pf: 'taper' }); if (r() < .7) B.stroke(c, [[x, y], [x, y + 34]], { w: 2.6, ink: INK, a: .35, dry: .4, pf: 'taper' }); } c.restore();
      c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.ellipse(1024, 700, 330, 340, 0, PI, 0); c.fill(); c.restore();
      const A = []; for (let i = 0; i <= 24; i++) { const t = PI + i / 24 * PI; A.push([1024 + Math.cos(t) * 334, 700 + Math.sin(t) * 344]); } B.stroke(c, A, { w: 13, ink: INK, a: .85, dry: .3, pf: 'flat' }); B.stroke(c, A.map(p => [1024 + (p[0] - 1024) * 1.1, 700 + (p[1] - 700) * 1.1]), { w: 5, ink: INK, a: .6, dry: .4, pf: 'flat' });
      const D = o => { const p = []; for (let x = 6; x <= 2042; x += 60) p.push([x, deck(x) - o]); return p; }; B.stroke(c, D(0), { w: 13, ink: INK, a: .85, dry: .3, pf: 'flat' }); B.stroke(c, D(50), { w: 8, ink: INK, a: .8, dry: .3, pf: 'flat' });
      for (let x = 40; x < 2030; x += 92) B.stroke(c, [[x, deck(x)], [x, deck(x) - 62]], { w: 11, ink: INK, a: .85, dry: .25, pf: 'even' });
      fadeEnds(); return cv;
    },
    // 寒山寺塔
    pagoda(r) {
      const [cv, c] = B.canvas(512, 1024);
      for (let i = 0; i < 7; i++) { const y = 940 - i * 116, w = 118 - i * 11; c.fillStyle = '#efe5d0'; c.fillRect(256 - w * .72, y - 78, w * 1.44, 82); B.wash(c, 256 + w * .3, y - 40, w * .4, 40, '#8f6a4a', .5);
        for (let k = -1; k <= 1; k++) B.stroke(c, [[256 + k * w * .7, y], [256 + k * w * .7, y - 78]], { w: 6, ink: '#6b3226', a: .85, pf: 'even', dry: .2 }); c.fillStyle = INK; c.globalAlpha = .75; c.beginPath(); c.arc(256 - w * .34, y - 28, 10, PI, 0); c.rect(256 - w * .34 - 10, y - 28, 20, 26); c.arc(256 + w * .34, y - 28, 10, PI, 0); c.rect(256 + w * .34 - 10, y - 28, 20, 26); c.fill(); c.globalAlpha = 1;
        for (let q = 0; q < 4; q++) B.stroke(c, [[256 - w * 1.18, y - 92 + q], [256 - w * .7, y - 84 + q * 3], [256, y - 88 + q * 6], [256 + w * .7, y - 84 + q * 3], [256 + w * 1.18, y - 92 + q]], { w: 10, ink: q ? '#3c4044' : INK, a: .8, dry: .2, pf: 'taper' }); }
      B.stroke(c, [[256, 160], [256, 40]], { w: 9, ink: INK, a: .9, pf: 'tail' }); for (let i = 0; i < 4; i++) B.dot(c, 256, 130 - i * 22, 12 - i * 2, 0, INK, .9, .5);
      return cv;
    },
    // 远帆
    sail(r) {
      const [cv, c] = B.canvas(256, 256);
      c.fillStyle = '#efe6d3'; c.beginPath(); c.moveTo(120, 40); c.quadraticCurveTo(196, 110, 182, 196); c.lineTo(120, 200); c.closePath(); c.fill();
      for (let i = 0; i < 7; i++) B.stroke(c, [[122, 60 + i * 21], [150 + i * 5, 58 + i * 21]], { w: 2, ink: INK, a: .6, pf: 'flat' });
      B.stroke(c, [[120, 40], [168, 92], [184, 196]], { w: 3.5, ink: INK, a: .8, pf: 'flat' }); B.stroke(c, [[120, 30], [120, 210]], { w: 4, ink: INK, a: .9, pf: 'even' }); B.stroke(c, [[60, 208], [100, 226], [170, 226], [214, 202]], { w: 13, ink: INK, a: .92, dry: .2, pf: 'taper' });
      return cv;
    },
    // 荷叶（俯视，泼墨）
    lotusPad(r, col) {
      const [cv, c] = B.canvas(512, 512), cols = col || ['#2f5a44', '#4c7a55', '#1f3b33', '#6b9160'];
      c.save(); c.beginPath(); const n = 60; for (let i = 0; i <= n; i++) { const t = i / n * PI * 2, R = 222 * (1 + (U.n2(Math.cos(t) * 2 + 9, Math.sin(t) * 2) - .5) * .16) * (1 - .6 * Math.exp(-Math.pow(U.angDiff(t, 1.2) * 9, 2))); const p = [256 + Math.cos(t) * R, 256 + Math.sin(t) * R]; i ? c.lineTo(...p) : c.moveTo(...p); } c.closePath(); c.fillStyle = '#8fae84'; c.fill(); c.clip();
      for (let i = 0; i < 26; i++) { const a = r() * 7, d = r() * 200; B.wash(c, 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 40 + r() * 80, 34 + r() * 60, U.pick(cols, r), .5, { rough: .6 }); }
      B.glow(c, 256, 256, 90, 90, '#cfe0b4', .55);
      for (let i = 0; i < 19; i++) { const a = i / 19 * PI * 2 + .1; B.stroke(c, [[256 + Math.cos(a) * 14, 256 + Math.sin(a) * 14], [256 + Math.cos(a + .04) * 120, 256 + Math.sin(a + .04) * 120], [256 + Math.cos(a) * 216, 256 + Math.sin(a) * 216]], { w: 5, ink: '#16241f', a: .62, dry: .25, pf: 'tail' }); if (i % 2) B.stroke(c, [[256 + Math.cos(a) * 130, 256 + Math.sin(a) * 130], [256 + Math.cos(a + .13) * 214, 256 + Math.sin(a + .13) * 214]], { w: 3, ink: '#16241f', a: .5, pf: 'tail' }); }
      c.restore(); return cv;
    },
    // 立荷：侧视的大墨叶与花
    lotusStand(r) {
      const [cv, c] = B.canvas(1024, 1024);
      const stem = (x0, x1, y1) => { const p = [[x0, 1030], [x0 + (x1 - x0) * .2, 780], [x1, y1]]; B.stroke(c, p, { w: 9, ink: '#2c3f33', a: .85, dry: .3, pf: 'even' }); B.resample(p, 24).forEach(q => { if (r() < .55) B.dot(c, q[0] + (r() < .5 ? -5 : 5), q[1], 2.6, r() * 7, INK, .8, .8); }); };
      const leaf = (x, y, w, h, tilt) => { c.save(); c.translate(x, y); c.rotate(tilt); c.save(); c.beginPath(); const n = 40; for (let i = 0; i <= n; i++) { const t = i / n * PI * 2, k = 1 + (U.n1(i * .5 + x) - .5) * .22; const p = [Math.cos(t) * w * k, Math.sin(t) * h * k + (Math.sin(t) < 0 ? 0 : -h * .25 * Math.sin(t))]; i ? c.lineTo(...p) : c.moveTo(...p); } c.closePath(); c.fillStyle = '#87a67d'; c.fill(); c.clip();
        for (let i = 0; i < 22; i++) B.wash(c, (r() - .5) * 2 * w, (r() - .5) * 2 * h, w * (.2 + r() * .4), h * (.3 + r() * .5), U.pick(['#1c332c', '#2f5a47', '#4d7d58', '#14211e', '#6c9563'], r), .6, { rough: .6 });
        for (let i = 0; i < 13; i++) { const a = PI + i / 12 * PI + (r() - .5) * .1; B.stroke(c, [[0, h * .15], [Math.cos(a) * w * .5, Math.sin(a) * h * .55], [Math.cos(a) * w, Math.sin(a) * h]], { w: 4.5, ink: '#0f1a17', a: .55, dry: .3, pf: 'tail' }); } for (let i = 1; i < 7; i++) { const a = i / 7 * PI; B.stroke(c, [[0, h * .15], [Math.cos(a) * w * .9, Math.sin(a) * h * .8]], { w: 4, ink: '#0f1a17', a: .5, dry: .3, pf: 'tail' }); } c.restore(); c.restore(); };
      const flower = (x, y, s, bud) => { const P = bud ? [[-.2, 1], [.2, 1], [0, 1.12]] : [[-1.25, .55], [1.25, .55], [-.95, .82], [.95, .82], [-.55, 1.02], [.55, 1.02], [0, 1.1], [-.3, .8], [.3, .8]]; P.forEach(([a, l]) => { const tx = x + Math.sin(a) * s * l * 1.05, ty = y - Math.cos(a) * s * l, nx = Math.cos(a) * s * .27, ny = Math.sin(a) * s * .27; c.save(); c.beginPath(); c.moveTo(x, y); c.bezierCurveTo((x + tx) / 2 - nx * 1.5, (y + ty) / 2 - ny * 1.5, tx - nx * .5, ty + s * .18, tx, ty); c.bezierCurveTo(tx + nx * .5, ty + s * .18, (x + tx) / 2 + nx * 1.5, (y + ty) / 2 + ny * 1.5, x, y); c.fillStyle = '#fdf3ef'; c.fill(); c.clip(); B.glow(c, tx, ty, s * .62, s * .62, '#d64a70', .85); for (let k = -2; k <= 2; k++) B.stroke(c, [[x, y], [(x + tx) / 2 + nx * k * .4, (y + ty) / 2 + ny * k * .4], [tx, ty]], { w: 1.5, ink: '#b03358', a: .45, pf: 'tail' }); c.restore(); c.strokeStyle = '#8e2947'; c.globalAlpha = .7; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo((x + tx) / 2 - nx * 1.5, (y + ty) / 2 - ny * 1.5, tx - nx * .5, ty + s * .18, tx, ty); c.bezierCurveTo(tx + nx * .5, ty + s * .18, (x + tx) / 2 + nx * 1.5, (y + ty) / 2 + ny * 1.5, x, y); c.stroke(); c.globalAlpha = 1; }); };
      const N = 7; for (let i = 0; i < N; i++) { const x = 130 + i / N * 780 + r() * 60, y = 330 + r() * 330, x0 = x + (r() - .5) * 90; stem(x0, x, y); leaf(x, y, 120 + r() * 90, 46 + r() * 52, (r() - .5) * .5); }
      for (let i = 0; i < 3; i++) { const x = 200 + i * 290 + r() * 90, y = 200 + r() * 130; stem(x + (r() - .5) * 80, x, y); flower(x, y, 92 + r() * 30, i === 1 && r() < .6); }
      { const x = 640 + r() * 120, y = 250; stem(x + 30, x, y); c.fillStyle = '#6f7d47'; c.beginPath(); c.moveTo(x - 34, y - 34); c.lineTo(x + 34, y - 34); c.quadraticCurveTo(x + 18, y + 18, x, y + 20); c.quadraticCurveTo(x - 18, y + 18, x - 34, y - 34); c.fill(); c.fillStyle = '#93a05d'; c.beginPath(); c.ellipse(x, y - 34, 35, 11, 0, 0, 7); c.fill(); for (let k = 0; k < 6; k++) B.dot(c, x - 22 + k * 9, y - 35 + (k % 2) * 5, 4, 0, INK, .85, .8); }
      return cv;
    },
    goose() { const [cv, c] = B.canvas(128, 64); B.stroke(c, [[10, 20], [44, 30], [64, 40]], { w: 7, ink: INK, a: .9, pf: 'taper' }); B.stroke(c, [[64, 40], [86, 26], [118, 24]], { w: 7, ink: INK, a: .9, pf: 'taper' }); B.stroke(c, [[50, 40], [76, 42], [92, 38]], { w: 6, ink: INK, a: .9, pf: 'taper' }); return cv; },
  };
  function rock(c, r, x, y, w, h, snow) {
    const n = 14, P = []; for (let i = 0; i <= n; i++) { const t = PI + i / n * PI; const k = 1 + (r() - .5) * .34; P.push([x + Math.cos(t) * w * k, y + Math.sin(t) * h * k]); }
    c.save(); c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fillStyle = '#f3efe4'; c.fill(); c.clip();
    for (let i = 0; i < 8; i++) B.wash(c, x + w * (.1 + r() * .8), y - h * r() * .8, w * .5, h * .3, U.pick(['#5c6468', '#83826f', '#3e464a'], r), snow ? .3 : .55, { rough: .5 });
    for (let i = 0; i < 26; i++) { const a = x + (r() - .3) * w * 1.6, b = y - r() * h; B.stroke(c, [[a, b], [a + w * .16, b + h * .16], [a + w * .2, b + h * .42]], { w: 7, ink: INK, a: .6, dry: .6, pf: 'tail' }); }
    if (snow) B.wash(c, x, y - h * .95, w * .95, h * .5, '#ffffff', 2.8, { rough: .4 });
    c.restore(); B.stroke(c, P, { w: 8, ink: INK, a: .9, dry: .3, pf: 'flat', jit: .5 });
    if (!snow) for (let i = 0; i < 14; i++) { const p = U.pick(P, r); B.dot(c, p[0] + (r() - .5) * 16, p[1] + r() * 12, 4 + r() * 4, r() * 7, INK, .85, .7); }
  }

  // 卡片材质：随风摇曳，近水处化开
  function cardMat(tex, S, o = {}) {
    return new THREE.ShaderMaterial(Object.assign({}, PREMUL, { side: THREE.DoubleSide,
      uniforms: { t: { value: tex }, uTime: S.uTime, uWind: S.uWind, uSway: { value: o.sway || 0 }, uPh: { value: Math.random() * 9 }, uFog: { value: o.fog || 0 }, uHang: { value: o.hang ? 1 : 0 }, uMist: S.uMist },
      vertexShader: `varying vec2 vUv; varying float vH; uniform float uTime,uWind,uSway,uPh,uHang; void main(){ vUv=uv; vec3 p=position; float k=uHang>.5?1.-uv.y:uv.y; k*=k; float s=sin(uTime*.9+uPh+uv.x*2.)+.5*sin(uTime*2.1+uPh*2.+uv.x*5.+uv.y*3.); p.x+=s*k*uSway*(.35+uWind); vec4 w=modelMatrix*vec4(p,1.); vH=w.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; varying vec2 vUv; varying float vH; uniform sampler2D t; uniform float uFog,uMist,uTime,uHang; ${GLSL.noise} void main(){ vec4 c=texture2D(t,vUv); float f=clamp(uFog*(1.+uMist),0.,.9); c.rgb=mix(c.rgb,vec3(c.a),f); c*=1.-f*.45; if(uHang<.5) c*=smoothstep(-.02,.35+uFog*2.5,vH+uFog*3.*(vn(vec2(vUv.x*9.+uTime*.03,uTime*.05))-.3)); if(c.a<.004) discard; gl_FragColor=c; }` }));
  }
  const texCache = {};
  const tex = (key, fn) => texCache[key] || (texCache[key] = B.texture(fn()));
  function card(S, key, fn, o) {
    const t = tex(key, fn), a = t.image.width / t.image.height, h = o.h, w = h * a, g = new THREE.PlaneGeometry(w, h, 6, 10);
    g.translate(0, o.hang ? -h / 2 : h / 2, 0);
    const m = new THREE.Mesh(g, cardMat(t, S, o)); m.position.set(o.x, o.y || 0, o.z); if (o.flip) m.scale.x = -1; if (o.ry) m.rotation.y = o.ry; m.frustumCulled = false;
    if (o.order) m.renderOrder = o.order;
    return m;
  }
  return { bakeMountain, mountainMesh, paint, card, cardMat, tex, rock, PREMUL };
})();
