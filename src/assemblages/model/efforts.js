/* ==========================================================================
   Lignum · Assemblages · model — répartition des efforts dans un groupe d'organes
   Efforts N (selon x), V (selon y), M (autour de z) appliqués au point de référence
   (x₀, y₀) du plan de l'assemblage. Méthode élastique : translation uniforme +
   rotation autour du centre élastique (organes de même raideur), ou répartition
   uniforme pour les cas centrés. Option « rotule » : M = V·e (excentricité).
   Unités : N, mm, N·mm.
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm;
  const model = (NS.model = NS.model || {});

  /** Grille régulière d'organes : n1 lignes selon x (pas p1), n2 files selon y (pas p2), centrée en (cx, cy), quinconce optionnel. */
  function grid(o) {
    const pts = [];
    for (let i = 0; i < o.n1; i++) {
      for (let j = 0; j < o.n2; j++) {
        const shift = o.quinconce && j % 2 ? o.p1 / 2 : 0;
        pts.push({ x: (o.cx || 0) + (i - (o.n1 - 1) / 2) * o.p1 + shift, y: (o.cy || 0) + (j - (o.n2 - 1) / 2) * o.p2, i, j });
      }
    }
    return pts;
  }

  /**
   * Efforts par organe. pts : [{x, y}] ; load : { N, V, M, x0, y0, rotule, e } ; uniform : booléen.
   * Renvoie { centre:{x,y}, Ip, list:[{x, y, fx, fy, f, angle}] }.
   */
  function distribute(pts, load, uniform) {
    const n = pts.length || 1;
    const cx = pts.reduce((a, p) => a + p.x, 0) / n, cy = pts.reduce((a, p) => a + p.y, 0) / n;
    const N = load.N || 0, V = load.V || 0;
    // moment ramené au centre élastique (sens trigonométrique) : M + V·(x₀ − cx) − N·(y₀ − cy)
    const x0 = load.x0 != null ? load.x0 : cx, y0 = load.y0 != null ? load.y0 : cy;
    let M = load.rotule ? 0 : (load.M || 0);
    M += V * (x0 - cx) - N * (y0 - cy);
    const Ip = pts.reduce((a, p) => a + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0);
    const list = pts.map((p) => {
      let fx = N / n, fy = V / n;
      if (!uniform && Ip > 0) { fx += -M * (p.y - cy) / Ip; fy += M * (p.x - cx) / Ip; }
      const f = Math.hypot(fx, fy);
      return { x: p.x, y: p.y, fx, fy, f, angle: Math.atan2(fy, fx) * 180 / Math.PI };
    });
    return { centre: { x: cx, y: cy }, Ip, Mc: M, list };
  }

  /** Angle effort / fil [0 ; 90°] pour un effort d'angle θ (°) dans une pièce dont le fil fait β (°) avec x. */
  function angleToGrain(thetaDeg, grainDeg) {
    let a = Math.abs(((thetaDeg - grainDeg) % 180 + 180) % 180);
    if (a > 90) a = 180 - a;
    return a;
  }

  Object.assign(model, { grid, distribute, angleToGrain });
})();
