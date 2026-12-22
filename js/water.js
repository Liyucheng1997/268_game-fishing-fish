// ===================== 水：大片留白，几笔水纹，倒影是洇开的淡墨 =====================
'use strict';

const Water = (() => {
  const N = 28;
  function make(S) {
    const rip = []; for (let i = 0; i < N; i++) rip.push(new THREE.Vector4(0, 0, -1, 0));
    const u = {
      uTime: S.uTime, uWind: S.uWind, uRefl: { value: null }, uRes: S.uRes, uTint: { value: new THREE.Color('#a9c6bd') }, uRip: { value: rip },
      uWave: { value: 1 }, uMist: S.uMist, uNight: S.uNight, uHole: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    const g = new THREE.PlaneGeometry(900, 900); g.rotateX(-Math.PI / 2); g.translate(0, 0, -330);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; varying vec3 vW; uniform float uTime,uWind,uWave,uMist,uNight; uniform sampler2D uRefl; uniform vec2 uRes; uniform vec3 uTint; uniform vec4 uRip[${N}]; uniform vec4 uHole;
      ${GLSL.noise}
      // 一层水纹：沿 z 排开、沿 x 断续的笔线
      float strokes(vec2 p,float den,float sd,float th){
        float d=max(9.6-p.y,.6); float ph=log(d)*den + (fbm3(vec2(p.x*.16+uTime*.05+sd,p.y*.30-uTime*.06))-.5)*2.6*uWave + sin(p.x*.55+uTime*.35+sd+fbm3(p*.13)*6.)*.22*uWave;
        float id=floor(ph),f=fract(ph)-.5;
        float br=vn(vec2(p.x*(.9/ (1.+d*.03))+id*7.7+sd,id*3.1+uTime*.05)); float on=smoothstep(th,th+.16,br);
        float w=(.03+.095*on*br)*(.55+.6*vn(vec2(p.x*3.+id,sd))); return smoothstep(w,w*.35,abs(f+.12*sin(p.x*2.1+id)))*on;
      }
      void main(){
        vec2 p=vW.xz; if(length(p)>119.) discard; float dist=length(vW-cameraPosition); float far=smoothstep(18.,120.,dist);
        vec2 suv=gl_FragCoord.xy/uRes; suv.y=1.-suv.y;
        // 倒影
        float n1=fbm3(vec2(p.x*.5+uTime*.1,p.y*1.4-uTime*.35)), n2=vn(vec2(p.x*1.6,p.y*5.-uTime*.8));
        float amp=mix(.030,.006,far); vec2 off=vec2((n1-.5)*amp*1.1,(n2-.5)*amp*1.6+(n1-.5)*amp*2.4);
        vec3 r=vec3(0.); for(int i=-2;i<=2;i++){ r+=texture2D(uRefl,suv+off+vec2(0.,float(i)*amp*.42)).rgb; } r/=5.;
        float lane=smoothstep(.40,.72,fbm3(vec2(p.x*.035+uTime*.01,p.y*.16+3.)));
        vec3 c=vec3(1.);
        float near=1.-smoothstep(4.,30.,dist);
        vec3 tint=mix(vec3(1.),uTint,(.10+.34*near+.30*lane)*(1.-far*.7));
        c*=tint; c*=mix(vec3(1.),r,.62*(1.-.35*near)*(1.-uMist*.35)*(.75+.35*lane));
        // 水纹
        float s=strokes(p,8.5,0.,.46)*.8+strokes(p+vec2(31.,2.),14.,5.,.60)*.5; s*=(1.-smoothstep(26.,110.,dist))*(.55+.6*vn(p*.09+uTime*.02));
        c=mix(c,c*vec3(.30,.38,.43),s*.58);
        // 涟漪
        float k=0.;
        for(int i=0;i<${N};i++){ vec4 q=uRip[i]; if(q.z<0.) continue; float a=q.z/ (1.1+q.w*1.3); if(a>1.) continue; vec2 dl=p-q.xy; float l=length(dl); float R=q.z*(.75+.25*q.w)+.05; if(l>R+.4) continue;
          float an=atan(dl.y,dl.x); float brk=smoothstep(.25,.55,vn(vec2(an*2.2+q.x*3.,q.z*.6+q.y))+.25*(1.-a)); float wd=.016+.05*q.w*(1.-a)*.5+dist*.0012;
          float o=smoothstep(wd,wd*.3,abs(l-R)); o+=.6*smoothstep(wd,wd*.3,abs(l-R*.58))*step(.35,q.w); k+=o*brk*(1.-a)*(1.-a*.3); }
        c=mix(c,c*vec3(.24,.3,.35),clamp(k,0.,1.)*.85);
        // 鲲过之处，水色尽黑
        if(uHole.w>0.){ float h=length((p-uHole.xy)*vec2(1.,.55)); c=mix(c,vec3(.12,.16,.22),uHole.w*smoothstep(uHole.z*1.3,uHole.z*.2,h+(n1-.5)*6.)); }
        c=mix(c,vec3(1.),smoothstep(48.,118.,dist));   // 远水接云
        gl_FragColor=vec4(c,1.);
      }`,
    }));
    m.renderOrder = -10; m.frustumCulled = false;
    let head = 0;
    return {
      mesh: m, u,
      ripple(x, z, s = .5) { rip[head].set(x, z, 0, s); head = (head + 1) % N; },
      update(dt) { for (const r of rip) if (r.z >= 0) { r.z += dt * (1 + r.w * .5); if (r.z > 6) r.z = -1; } },
    };
  }
  return { make };
})();
