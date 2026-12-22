// ===================== 宣纸：把渲染结果变成一张画 =====================
'use strict';

const Post = (() => {
  // 纸纹：R 纤维　G 颗粒　B 厚薄云纹
  function paperTex() {
    const n = 512, [cv, c] = Brush.canvas(n, n), r = U.rng(11), im = c.createImageData(n, n);
    const tile = (x, y, f, s) => {
      const u = x / n, v = y / n;
      const a = U.n2(x * f + s, y * f + s), b = U.n2((x - n) * f + s, y * f + s), e = U.n2(x * f + s, (y - n) * f + s), d = U.n2((x - n) * f + s, (y - n) * f + s);
      return U.lerp(U.lerp(a, b, u), U.lerp(e, d, u), v);
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const o = (y * n + x) * 4;
      im.data[o] = 128;
      im.data[o + 1] = 128 + (r() - .5) * 90 + (tile(x, y, .45, 0) - .5) * 90;
      im.data[o + 2] = 255 * (tile(x, y, .02, 9) * .6 + tile(x, y, .07, 40) * .4);
      im.data[o + 3] = 255;
    }
    c.putImageData(im, 0, 0);
    // 纤维只写 R 通道：用 lighter/difference 会串色，直接在单独画布上画再合并
    const [f2, g] = Brush.canvas(n, n); g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 950; i++) {
      const x = r() * n, y = r() * n, a = r() * 7, L = 12 + r() * 46, b = (r() - .5) * 26;
      g.strokeStyle = r() < .5 ? `rgba(255,255,255,${.12 + r() * .3})` : `rgba(0,0,0,${.10 + r() * .26})`;
      g.lineWidth = .5 + r() * 1.1;
      for (const ox of [0, n, -n]) for (const oy of [0, n, -n]) {
        if (Math.abs(x + ox - n / 2) > n / 2 + 60 || Math.abs(y + oy - n / 2) > n / 2 + 60) continue;
        g.beginPath(); g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox + Math.cos(a) * L / 2 - Math.sin(a) * b, y + oy + Math.sin(a) * L / 2 + Math.cos(a) * b, x + ox + Math.cos(a) * L, y + oy + Math.sin(a) * L);
        g.stroke();
      }
    }
    const A = c.getImageData(0, 0, n, n), F = g.getImageData(0, 0, n, n);
    for (let i = 0; i < A.data.length; i += 4) A.data[i] = F.data[i];
    c.putImageData(A, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }

  const frag = `precision highp float;
  varying vec2 vUv; uniform sampler2D tScene,tPaper; uniform vec2 uRes;
  uniform float uPx,uTime,uNight,uDusk,uRain,uWind,uColor,uInk,uTense,uWarp,uFrame,uFlash; uniform vec3 uPaper,uInkAt; uniform vec4 uWave;
  ${GLSL.noise}
  void main(){
    vec2 px=1./uRes; float asp=uRes.x/uRes.y; vec2 pc=vUv*uRes/(uPx*512.);
    vec3 pp=texture2D(tPaper,pc).rgb, pq=texture2D(tPaper,pc*.31+.4).rgb;

    // 笔触沿纸纹走样
    vec2 g=vUv*uRes/uPx*.085;
    vec2 w=vec2(vn(g)-.5,vn(g+77.)-.5)*2.1+(pp.rg-.5)*2.2; vec2 uv=vUv+w*px*uPx;
    if(uWarp>0.){ vec2 q=vec2(fbm3(vUv*3.+uTime*.05),fbm3(vUv*3.+9.-uTime*.05))-.5; uv+=q*.10*uWarp; }
    vec3 c=texture2D(tScene,uv).rgb;

    // 洇墨：取四周较浓处，沿纤维渗开
    vec3 mn=c, bl=vec3(0.);
    for(int i=0;i<8;i++){ float a=float(i)*.7854+pq.r*2.; vec2 o=vec2(cos(a),sin(a))*px*uPx*(2.2+3.*pp.r); vec3 s=texture2D(tScene,uv+o).rgb; mn=min(mn,s); bl+=s; }
    bl/=8.; float bleed=smoothstep(.45,.75,pp.r)*.42+.10; c=mix(c,mix(bl,mn,.6),bleed);
    // 水彩边：颜料积在边缘
    float ed=clamp(lum(bl)-lum(c),0.,1.); c*=1.-ed*.55;
    // 颗粒沉淀
    vec3 dn=1.-c; float L=lum(dn);
    dn*=1.+(pp.g-.5)*.62*smoothstep(0.,.35,L)*(1.2-L)+(pq.b-.5)*.36*smoothstep(0.,.3,L); c=1.-clamp(dn,0.,1.);

    // 设色：自一点晕开
    vec2 wv=(vUv-uWave.xy)*vec2(asp,1.); float wd=length(wv)+(fbm(vUv*vec2(asp,1.)*4.)-.5)*.42;
    float front=smoothstep(uWave.z,uWave.z-.28,wd); float sat=mix(uColor,uWave.w,front);
    float l=lum(c); vec3 mono=vec3(l)*mix(vec3(1.),vec3(.965,.985,1.02),1.-l);
    float keep=smoothstep(.10,.34,c.r-max(c.g,c.b)*1.02);
    vec3 cc=mix(mono,c,max(sat,keep)); cc=mix(vec3(lum(cc)),cc,1.+.18*sat);
    float ring=smoothstep(.10,.0,abs(wd-uWave.z+.1))*step(.001,uWave.z)*step(uWave.z,3.); c=cc*(1.-ring*.05);

    // 雨丝
    if(uRain>.01){
      vec2 q=vUv*vec2(asp,1.); q.x+=q.y*(.10+.16*uWind); float a=0.;
      for(float i=0.;i<3.;i++){
        float s=26.+i*17.; float col=floor(q.x*s*1.6);
        vec2 r=vec2(q.x*s*1.6,q.y*(1.7+i*.5)+uTime*(3.6+i*.7)+h11(col+i*50.)*9.);
        float id=h21(floor(r)+i*13.); float ln=smoothstep(.5,.46,abs(fract(r.x)-.5)*(9.+i*4.));
        float sg=smoothstep(0.,.3,fract(r.y))*smoothstep(.72,.35,fract(r.y));
        a+=ln*sg*step(1.-uRain*.55,id)*(.30-.06*i);
      }
      c=mix(c,c*vec3(.42,.47,.52),clamp(a,0.,.7));
    }

    // 纸
    vec3 paper=uPaper*(1.+(pp.r-.5)*.075+(pp.g-.5)*.030+(pq.b-.5)*.055);
    vec3 dusk=mix(vec3(1.),mix(vec3(1.02,.80,.62),vec3(1.,.90,.80),clamp(vUv.y*.3+.5*abs(vUv.x-.5),0.,1.)),uDusk);
    vec3 day=c*paper*dusk;
    // 夜：纸染成磁青，墨退入夜色
    float moon=.62+.38*smoothstep(1.1,.2,length((vUv-vec2(.72,.82))*vec2(asp*.8,1.)));
    vec3 np=vec3(.335,.425,.545)*moon*(1.+(pp.r-.5)*.10+(pq.b-.5)*.08);
    vec3 nc=mix(vec3(lum(c)),c,.62); vec3 ng=np*mix(vec3(.13,.15,.20),vec3(1.),nc);
    c=mix(day,ng,uNight);

    // 旧纸四缘
    vec2 e=abs(vUv-.5)*2.; float vg=pow(max(e.x,e.y),7.)*.5+pow(length(e*vec2(.75,.8)),4.)*.18;
    c*=1.-vg*(.26+.18*uNight)*(.7+.6*pq.b)*uFrame;
    // 张力：四缘泛朱
    c=mix(c,c*vec3(1.,.55,.46),uTense*smoothstep(.55,1.3,length(e*vec2(.9,1.)))*.8);

    // 墨起：由纸纹里洇出
    if(uInk<1.){
      float n=fbm(vUv*vec2(asp,1.)*3.1+4.)*.62+fbm(vUv*vec2(asp,1.)*11.)*.22+(pp.r-.5)*.22;
      float t=n+length((vUv-uInkAt.xy)*vec2(asp,1.))*uInkAt.z; float k=uInk*(1.1+1.6*uInkAt.z)-.12;
      float a=smoothstep(k,k-.10,t); vec3 blank=mix(paper*dusk,np,uNight);
      float rim=smoothstep(.10,.0,abs(t-k+.03)); c=mix(blank,c,a); c*=1.-rim*.27*step(.005,uInk)*(.5+pp.r);
    }
    c=mix(c,uPaper*(1.+(pp.r-.5)*.06+(pq.b-.5)*.05),uFlash);
    gl_FragColor=vec4(c,1.);
  }`;

  function make(R) {
    const V = v => ({ value: v });
    const u = {
      tScene: V(null), tPaper: V(paperTex()), uRes: V(new THREE.Vector2(1, 1)), uPx: V(1), uTime: V(0),
      uPaper: V(new THREE.Color('#f4eedf')), uNight: V(0), uDusk: V(0), uRain: V(0), uWind: V(.3),
      uColor: V(1), uWave: V(new THREE.Vector4(.5, .5, 0, 1)), // 旧浓度 + 自某点晕开的新浓度
      uInk: V(1),                                               // 1 = 画面全现，0 = 白纸
      uInkAt: V(new THREE.Vector3(.5, .5, .3)), uFlash: V(0), uTense: V(0), uWarp: V(0), uFrame: V(1),
    };
    const mat = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, fragmentShader: frag, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }' });
    const scene = new THREE.Scene(), cam = new THREE.Camera(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    q.frustumCulled = false; scene.add(q);
    return { u, render(rt, target) { u.tScene.value = rt.texture; R.setRenderTarget(target || null); R.render(scene, cam); } };
  }
  return { make };
})();
