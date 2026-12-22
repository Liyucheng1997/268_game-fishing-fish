// ===================== 册页：起鱼后，一笔一笔把它画下来 =====================
'use strict';

const Leaf = (() => {
  let scene, cam, fishM = null, decor = null, t = 0, open = false, info = null, thumbCache = {};
  function init() {
    scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 50); cam.position.set(20, 0, 0); cam.lookAt(0, 0, 0);
  }
  // 几笔水草与落花作衬
  function backdrop(sea) {
    return Scenery.tex('leaf' + sea, () => {
      const [cv, c] = Brush.canvas(1024, 640), r = U.rng(SEASONS[sea].order * 9 + 4), B = Brush;
      const cols = { spring: ['#6f8a4c', '#93a862'], summer: ['#3f6b52', '#2c4d3e'], autumn: ['#a8823f', '#7a6a45'], winter: ['#6f7c80', '#9aa6aa'] }[sea];
      for (let k = 0; k < 2; k++) { const x0 = k ? 925 : 130; for (let i = 0; i < 11; i++) { const x = x0 + (r() - .5) * 130, h = 120 + r() * 270, b = (r() - .4) * 150; B.stroke(c, [[x, 640], [x + b * .2, 640 - h * .5], [x + b, 640 - h]], { w: 8 + r() * 9, ink: U.pick(cols, r), a: .26 + r() * .2, dry: .3, pf: 'tail' }); } }
      const pc = { spring: '#e08a96', summer: '#d8607a', autumn: '#c4452c', winter: '#b8483a' }[sea]; for (let i = 0; i < 9; i++) { const x = 90 + r() * 470, y = 40 + r() * 130; for (let j = 0; j < (sea === 'winter' ? 5 : 1); j++) B.dot(c, x + (sea === 'winter' ? Math.cos(j * 1.256) * 6 : 0), y + (sea === 'winter' ? Math.sin(j * 1.256) * 6 : 0), 7 + r() * 3, r() * 7, pc, .5, .55); }
      return cv;
    });
  }
  function frame(m, sp, W, H, scale) { // 令鱼恰好入画
    const asp = W / H, h = 1, w = h * asp; cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix();
    m.scale.setScalar(scale * Math.min(1.25, w * .9)); m.rotation.order = 'YXZ'; m.rotation.set(0, -.32, 0);
    if (sp.crab) { m.rotation.order = 'ZXY'; m.rotation.set(0, Math.PI / 2, -1.12); } if (sp.id === 'kun') m.rotation.set(-.1, -.5, -.55);
  }
  function show(i) {
    hide(); info = i; open = true; t = 0; const sp = i.sp, [W, H] = Stage.size; fishM = Fish.make(i.id, { hue: i.hue, seed: i.seed });
    frame(fishM, sp, W, H, sp.id === 'kun' ? 1.35 : 1.22); fishM.position.set(0, .06, W / H > 1.1 ? .26 : 0); fishM.u.draw = 0; fishM.u.ink = 1; fishM.u.amp = .02; fishM.u.flap = .35; scene.add(fishM);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.81), new THREE.MeshBasicMaterial(Object.assign({}, Scenery.PREMUL, { map: backdrop(sp.sea), opacity: 0 }))); m.rotation.y = Math.PI / 2; m.position.set(-3, -.16, fishM.position.z); m.renderOrder = -2; m.visible = sp.id !== 'kun'; scene.add(m); decor = m;
    Stage.post.u.uFlash.value = 0; Stage.override = { scene, cam, day: true };
  }
  function hide() { if (fishM) { scene.remove(fishM); fishM.material.dispose(); fishM = null; } if (decor) { scene.remove(decor); decor.geometry.dispose(); decor.material.dispose(); decor = null; } open = false; Stage.override = null; }
  function update(dt) {
    if (!open) return; t += dt; const u = fishM.u; u.draw = U.clamp((t - .25) / 1.9) >= 1 ? 1 : U.smooth(0, 1, (t - .25) / 1.9); u.ink = 1 - U.smooth(1.7, 3.6, t); u.t += dt * 2.4; u.amp = .012 + .03 * U.smooth(2, 4, t); if (info.id === 'hetun') u.puff = .35 + .3 * Math.sin(t * .8); if (info.sp.v.glow) u.glowk = .10 * U.smooth(2.5, 5, t) * (1 + .4 * Math.sin(t * 1.3));
    fishM.position.y = .06 + Math.sin(t * .8) * .018; decor.material.opacity = U.smooth(1.2, 3.2, t) * .9; decor.material.color.setScalar(decor.material.opacity); // 贴图已预乘，颜色随透明度一起淡入
  }
  // 小图：供鱼谱使用
  function thumb(id, hue = 0, seed = 1) {
    const key = id + hue + seed; if (thumbCache[key]) return thumbCache[key]; const W = 520, H = 300, R = Stage.R, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), sc = new THREE.Scene(), m = Fish.make(id, { hue, seed }), sp = fishById(id), b = new Uint8Array(W * H * 4);
    m.u.t = 1.4; m.u.amp = .035; frame(m, sp, W, H, sp.crab ? 1.7 : sp.id === 'wenyao' ? 1.75 : sp.id === 'kun' ? 1.9 : 2.25); sc.add(m); const cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.setClearColor(0, 0); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, W, H, b); R.setRenderTarget(null); R.setClearColor(cc, ca); rt.dispose(); m.material.dispose();
    const [cv, c] = Brush.canvas(W, H), im = c.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4, a = b[s + 3]; if (a) for (let k = 0; k < 3; k++) im.data[d + k] = Math.min(255, b[s + k] * 255 / a); im.data[d + 3] = a; } c.putImageData(im, 0, 0); return thumbCache[key] = cv.toDataURL();
  }
  return { init, show, hide, update, thumb, get open() { return open; } };
})();
