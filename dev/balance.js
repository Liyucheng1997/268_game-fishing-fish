// 溜鱼平衡测试：在 ?demo&debug&skip 页面的控制台运行 await import('/dev/balance.js') 后调用 balance()
window.balance = (list, N = 8) => {
  const sim = (id, rod, line, k) => {
    Save.rod = rod; Save.line = line; let win = 0, tt = 0;
    for (let n = 0; n < N; n++) {
      Angling.debug.hookNow(id); let t = 0, h = false, lag = 0, want = false;
      while (Angling.state === 'fight' && t < 150) {
        const F = Angling.F, w = k.mash ? true : (F.mode === 'coil' || F.mode === 'jump') && Math.random() < k.jump ? false : h ? F.T < k.hi : F.T < k.lo;
        if (w !== want) { want = w; lag = k.lag; } if ((lag -= .05) <= 0) h = want; Angling.debug.setHold(h);
        const q = Stage.project(new THREE.Vector3(Angling.foe.x, 0, Angling.foe.z)); Angling.pointer(q.x / innerWidth * 2 - 1 - (k.lean ? F.dir * .6 : 0), 0);
        for (let j = 0; j < 2; j++) Angling.update(.025); t += .05;
      }
      tt += t; if (Angling.state === 'land') win++; Angling.stop(); Angling.start();
    }
    Angling.debug.setHold(false); return `${win}/${N} ${(tt / N).toFixed(0)}s`;
  };
  const P = { 熟手: { hi: .92, lo: .62, lag: .2, lean: true, jump: 1 }, 生手: { hi: 1.02, lo: .72, lag: .42, lean: false, jump: .3 }, 死按: { mash: true, lag: 0 } };
  return list.map(([id, r]) => `${fishById(id).name} 竿${r}　` + Object.keys(P).map(k => k + ' ' + sim(id, r, r, P[k])).join('　'));
};
