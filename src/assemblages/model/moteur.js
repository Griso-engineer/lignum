/* ==========================================================================
   Lignum · Assemblages · model — moteurs de calcul
   1. groupe d'organes de type tige (pointes, boulons, broches, tire-fonds) :
      efforts par organe → Johansen selon la configuration et l'angle au fil de chaque
      pièce → n_ef par file (interpolé selon α) → taux par organe ; espacements, fendage,
      cisaillement de bloc, plats acier, k_ser.
   2. vis chargées axialement (vis inclinées, vis croisées, faîtage) ;
   3. produit sous ETA (étrier, sabot, connecteur caché, équerre) : résistance saisie.
   Chaque moteur renvoie { verifs: Verification[], organes: [...], gov } pour toutes les
   combinaisons ELU ; la combinaison dimensionnante est retenue par vérification.
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm, C = NS.core, model = NS.model;
  const { V, val } = C;
  const GM = 1.3, GM2 = 1.25, GM0 = 1.0;     // γ_M assemblages (EC5 tab. 2.3 + AN), acier (EC3 + AN)

  // ------------------------------------------------------------------ outils
  /** Coordonnées d'un point dans le repère d'une pièce : u le long du fil, v perpendiculaire. */
  function local(p, piece) {
    const g = (piece.grain || 0) * Math.PI / 180, ox = piece.ox || 0, oy = piece.oy || 0;
    const dx = p.x - ox, dy = p.y - oy;
    return { u: dx * Math.cos(g) + dy * Math.sin(g), v: -dx * Math.sin(g) + dy * Math.cos(g) };
  }
  /** Files d'organes parallèles au fil d'une pièce : regroupement par v (tolérance 1 mm). */
  function rowsOf(pts, piece, tol) {
    const L = pts.map((p, i) => Object.assign({ i }, local(p, piece)));
    const rows = [];
    // organes décalés de moins d'un diamètre : même file (décalage insuffisant pour être distincts)
    L.slice().sort((a, b) => a.v - b.v).forEach((q) => {
      const r = rows.find((R) => Math.abs(R.v - q.v) < (tol || 1));
      if (r) r.items.push(q); else rows.push({ v: q.v, items: [q] });
    });
    rows.forEach((r) => {
      r.items.sort((a, b) => a.u - b.u);
      r.n = r.items.length;
      r.a1 = r.n > 1 ? Math.min(...r.items.slice(1).map((q, k) => q.u - r.items[k].u)) : Infinity;
    });
    return rows;
  }

  /**
   * Capacité caractéristique d'UN organe (somme des plans) dans la configuration, pour des
   * portances fh1 (pièce latérale) et fh2 (pièce centrale).
   */
  function capacity(cfg, fh1, fh2, ax) {
    const f = cfg.fast, d = ax.d, My = ax.My, rope = C.ropeLimit(cfg.organe, f), Fax = f.Fax || 0;
    const t1 = cfg.pieces[0].t, t2 = cfg.pieces[1] ? cfg.pieces[1].t : t1;
    const plate = cfg.plate || {};
    switch (cfg.layout) {
      case 'boisBois1': return { v: C.timberTimber({ fh1, fh2, t1, t2: cfg.tpen || t2, d, My, Fax, rope }), planes: 1 };
      case 'boisBois2': return { v: C.timberTimber({ fh1, fh2, t1, t2, d, My, Fax, rope, double: true }), planes: 2 };
      case 'boisMetal1': return { v: C.steelTimber({ fh: fh1, t1: cfg.tpen || t1, d, My, Fax, rope, tp: plate.t, layout: 'simple', plaque: plate.plaque }), planes: 1 };
      case 'platCentral': return { v: C.steelTimber({ fh: fh1, t1, d, My, Fax, rope, tp: plate.t, layout: 'central' }), planes: 2 };
      case 'platsExt': return { v: C.steelTimber({ fh: fh2, t2, d, My, Fax, rope, tp: plate.t, layout: 'exterieur', plaque: plate.plaque }), planes: 2 };
      case 'platsMultiples': return { v: C.multiplePlates({ fh: fh1, t1, t2, d, My, tp: plate.t, nPlats: plate.n || 1, plaque: plate.plaque, Fax, rope }), planes: 1, total: true };
      default: throw new Error('Configuration inconnue : ' + cfg.layout);
    }
  }

  /**
   * Moteur 1 — groupe d'organes de type tige.
   * cfg = { organe, fast:{d, d1, fu, prebored, square, smoothShank, Fax}, layout, tpen?,
   *         pieces:[{ nom, grade, t, h, grain, ox, oy, endU?, endDir?, signe? }],   // pièce 0 = latérale (t₁), 1 = centrale (t₂)
   *         plate?:{ t, fy, fu, b, d0, n, plaque, e1, e2 },
   *         pts:[{x,y}], uniforme?, combos:[{ nom, kmod, N, V, M, x0, y0, rotule }], els?:{ jeu } }
   */
  function groupe(cfg) {
    const pts = cfg.pts;
    const verifs = [];
    const mats = cfg.pieces.map((p) => C.material(p.grade));
    const lat = cfg.pieces[0], cen = cfg.pieces[1] || cfg.pieces[0];
    const rowsP = cfg.pieces.map((p) => rowsOf(pts, p, cfg.fast.d));
    const steel = /Metal|plat/i.test(cfg.layout);
    // propriétés de l'organe (portance à α = 0 pour pointes / vis ≤ 6 mm)
    const base = C.fastenerProps(cfg.organe, Object.assign({}, cfg.fast, { alpha: 0 }), mats[0]);
    const byFast = pts.map(() => ({ worst: 0, combo: null }));
    let govCombo = null, govRatio = -1, govDetail = null;
    const capCache = {};

    (cfg.combos || []).forEach((cb) => {
      const dist = model.distribute(pts, cb, cfg.uniforme);
      dist.list.forEach((F, i) => {
        // angle au fil et portance dans chaque pièce
        const fh = cfg.pieces.map((p, k) => {
          const a = model.angleToGrain(F.angle, p.grain || 0);
          const pr = C.fastenerProps(cfg.organe, Object.assign({}, cfg.fast, { alpha: a }), mats[k]);
          return { a, fh: pr.fh, rules: pr.rules };
        });
        const key = fh.map((x) => x.a.toFixed(1)).join('/');
        if (!capCache[key]) {
          const c = capacity(cfg, fh[0].fh, (fh[1] || fh[0]).fh, base);
          const Rk = c.total ? c.v.resultat.v : c.v.resultat.v * c.planes;
          capCache[key] = { Rk, ver: c.v };
        }
        const { Rk } = capCache[key];
        // n_ef / n de la file dans chaque pièce (interpolé selon α), on retient le plus pénalisant
        let red = 1, nefInfo = null;
        cfg.pieces.forEach((p, k) => {
          const row = rowsP[k].find((r) => r.items.some((q) => q.i === i));
          if (!row || row.n <= 1) return;
          let nef;
          if (base.rules === 'pointe') nef = C.nefNail(row.n, row.a1, base.d, cfg.fast.prebored).resultat.v;
          else nef = C.nefBolt(row.n, row.a1, base.d, fh[k].a).resultat.v;
          const r = nef / row.n;
          if (r < red) { red = r; nefInfo = { piece: p.nom, n: row.n, nef, a1: row.a1, alpha: fh[k].a }; }
        });
        const Rd = Rk * cb.kmod / GM * red;
        const ratio = F.f / Rd;
        if (ratio > byFast[i].worst) byFast[i] = { worst: ratio, combo: cb.nom, F: F.f, Rd, alpha: fh.map((x) => x.a) };
        if (ratio > govRatio) { govRatio = ratio; govCombo = cb; govDetail = { i, F, Rk, Rd, red, nefInfo, fh, key, dist }; }
      });
    });

    if (!govDetail) return { verifs: [V({ id: 'groupe.vide', titre: 'Aucune combinaison', statut: 'info' })], organes: [] };
    const g = govDetail;
    const capVer = capCache[g.key].ver;
    // --- vérification principale : organe le plus sollicité
    verifs.push(V({
      id: 'assemblage.organes', titre: "Capacité des organes (organe le plus sollicité)", clause: 'EN 1995-1-1 §8.1.2, §8.2, §8.5.1.1 (4)',
      formule: 'F_v,Ed,i ≤ F_v,Rd·n_ef/n = k_mod·F_v,Rk/γ_M·n_ef/n',
      valeurs: {
        combo: val(govCombo.nom, '', 'combinaison dimensionnante'), F: val(g.F.f, 'N', 'effort sur l\'organe n° ' + (g.i + 1)),
        angle: val(g.fh.map((x) => x.a.toFixed(0) + '°').join(' / '), '', 'angle effort / fil par pièce'),
        Rk: val(g.Rk, 'N', 'F_v,Rk de l\'organe (tous plans)'), kmod: val(govCombo.kmod, ''), gammaM: val(GM, ''),
        red: val(g.red, '', g.nefInfo ? `n_ef/n = ${g.nefInfo.nef.toFixed(2)}/${g.nefInfo.n} (${g.nefInfo.piece})` : 'n_ef/n')
      },
      resultat: val(g.Rd, 'N'), sollicitation: val(g.F.f, 'N'), niveau: 'synthese',
      sous: [capVer].concat(base.sous || [])
    }));

    // --- dispositions constructives par pièce
    cfg.pieces.forEach((p, k) => {
      if (p.noCheck) return;
      const L = pts.map((q) => local(q, p));
      const real = {};
      const aGov = g.fh[k] ? g.fh[k].a : 0;
      const org = base.rules === 'pointe' ? 'pointe' : cfg.organe === 'broche' ? 'broche' : 'boulon';
      // contrôle par paires : a₁ entre organes d'une même file (écart transversal < a₂,min),
      // a₂ entre organes d'une même colonne (écart longitudinal < a₁,min)
      const Smin = C.minSpacings(org, { d: cfg.fast.d, rhok: mats[k].rhok, prebored: cfg.fast.prebored }, aGov);
      let a1r = Infinity, a2r = Infinity;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const du = Math.abs(L[i].u - L[j].u), dv = Math.abs(L[i].v - L[j].v);
        if (dv < Smin.a2) { if (du < a1r) a1r = du; }            // même file → contrôle de a₁
        else if (du < Smin.a1 && dv < a2r) a2r = dv;              // même colonne → contrôle de a₂
      }
      if (Number.isFinite(a1r)) real.a1 = a1r;
      if (Number.isFinite(a2r)) real.a2 = a2r;
      if (p.endU != null) real.a3 = Math.min(...L.map((q) => Math.abs(p.endU - q.u)));
      if (p.h) real.a4 = Math.min(...L.map((q) => p.h / 2 - Math.abs(q.v)));
      // conservatif : extrémité et rive supposées chargées
      const sp = C.checkSpacings(org, { d: cfg.fast.d, rhok: mats[k].rhok, prebored: cfg.fast.prebored }, aGov, real);
      sp.titre = 'Dispositions constructives — ' + p.nom;
      sp.note = 'Extrémité (a₃) et rive (a₄) vérifiées comme chargées (côté sécurité) ; α = ' + aGov.toFixed(0) + '°.';
      if (Object.keys(real).length) verifs.push(sp);
    });

    // --- fendage : composante perpendiculaire au fil de l'effort total transmis à chaque pièce
    cfg.pieces.forEach((p, k) => {
      if (!p.h || p.noCheck) return;
      let worst = null;
      (cfg.combos || []).forEach((cb) => {
        const gr = (p.grain || 0) * Math.PI / 180;
        const Fperp = (-(cb.N || 0) * Math.sin(gr) + (cb.V || 0) * Math.cos(gr)) * (p.signe || 1);
        if (Math.abs(Fperp) < 1e-6) return;
        // rive chargée : celle vers laquelle la pièce est tirée ; h_e mesuré depuis cette rive jusqu'à l'organe le plus éloigné
        const L = pts.map((q) => local(q, p));
        const he = Fperp > 0 ? Math.max(...L.map((q) => p.h / 2 + q.v)) : Math.max(...L.map((q) => p.h / 2 - q.v));
        if (he / p.h >= 0.7) return;     // usage courant : au-delà de 0,7h la traction transversale n'est pas déterminante
        const Fv = Math.abs(Fperp) / (p.cotes || 2);
        const s = C.splitting({ b: p.t * (p.nPieces || 1), h: p.h, he, kmod: cb.kmod, gammaM: GM, Fv1: Fv, Fv2: Fv });
        if (!worst || s.taux > worst.taux) { worst = s; worst.valeurs.combo = val(cb.nom, ''); }
      });
      if (worst) { worst.titre = 'Fendage — ' + p.nom; verifs.push(worst); }
    });

    // --- cisaillement de bloc (effort parallèle au fil vers une extrémité) — annexe A + AN 2
    cfg.pieces.forEach((p, k) => {
      if (p.endU == null || p.noCheck) return;
      const rows = rowsP[k];
      const L = pts.map((q) => local(q, p));
      let worst = null;
      (cfg.combos || []).forEach((cb) => {
        const gr = (p.grain || 0) * Math.PI / 180;
        const Fpar = Math.abs((cb.N || 0) * Math.cos(gr) + (cb.V || 0) * Math.sin(gr));
        if (Fpar < 1e-6) return;
        const d = cfg.fast.d;
        const vs = rows.map((r) => r.v);
        const Lnet_t = rows.length > 1 ? (Math.max(...vs) - Math.min(...vs)) - (rows.length - 1) * d : 0;
        const a3 = Math.min(...L.map((q) => Math.abs(p.endU - q.u)));
        const span = Math.max(...rows.map((r) => r.items[r.n - 1].u - r.items[0].u));
        const nMax = Math.max(...rows.map((r) => r.n));
        const Lnet_v = 2 * (a3 + span - (nMax - 0.5) * d);
        const mode = (capCache[govDetail.key].ver.sous || []).find((s) => /déterminant/.test(s.titre));
        const m = mode ? (mode.id.split('.').pop()) : 'c';
        const tShear = p.tBloc || (k === 0 ? (cfg.tpen || p.t) : p.t);
        const fd = cb.kmod / GM;
        const b = C.blockShear({ Lnet_t, Lnet_v, t1: p.tBloc ? tShear : tShear * (p.nPieces || 1), mode: p.tBloc ? 'c' : m, My: base.My, d, fh: base.fh, ft0: mats[k].ft0k * fd, fv: mats[k].fvk * fd, Fd: Fpar });
        if (!worst || b.taux > worst.taux) { worst = b; worst.valeurs.combo = val(cb.nom, ''); }
      });
      if (worst) { worst.titre = 'Cisaillement de bloc — ' + p.nom; worst.note = 'Résistances de calcul (k_mod/γ_M) ; AN 2 : annexe A normative et étendue au bois-bois.'; verifs.push(worst); }
    });

    // --- plats acier : section nette, pression diamétrale, cisaillement des organes
    if (steel && cfg.plate) {
      const P = cfg.plate, nPl = P.n || (cfg.layout === 'platsExt' ? 2 : 1);
      let Fmax = 0, cbMax = null;
      (cfg.combos || []).forEach((cb) => { const F = Math.hypot(cb.N || 0, cb.V || 0); if (F > Fmax) { Fmax = F; cbMax = cb; } });
      const rows0 = rowsP[0];
      const holes = Math.max(...rows0.map(() => rows0.length));
      if (P.b) {
        const t = C.plateTension({ b: P.b, t: P.t, nHoles: Math.min(holes, rows0.length), d0: P.d0 || cfg.fast.d + 1, fy: P.fy || 235, fu: P.fu || 360, gammaM0: GM0, gammaM2: GM2, F: Fmax / nPl });
        t.titre = 'Plat acier — traction (section brute et nette), effort par plat'; verifs.push(t);
      }
      // pression diamétrale : entraxes dans le repère de la pièce 0 (files et rangées du quadrillage),
      // résistance dans les deux directions et interaction vectorielle (comme Firmitas, éclisse boulonnée)
      const d = cfg.fast.d, d0 = P.d0 || d + (cfg.organe === 'broche' ? 0 : 1);
      const R0 = rowsP[0];
      const pA = Math.min(...R0.map((r) => r.a1)), nA = Math.max(...R0.map((r) => r.n));
      const pP = R0.length > 1 ? Math.min(...R0.slice(1).map((r, j) => r.v - R0[j].v)) : Infinity;
      const e1 = P.e1 || Math.max(2 * d0, 2 * d), e2 = P.e2 || Math.max(1.5 * d0, 1.5 * d);
      const gF = govDetail.F, g0 = (lat.grain || 0) * Math.PI / 180;
      const Fa = Math.abs(gF.fx * Math.cos(g0) + gF.fy * Math.sin(g0)) / nPl, Fp = Math.abs(-gF.fx * Math.sin(g0) + gF.fy * Math.cos(g0)) / nPl;
      const common = { d, d0, t: P.t, fu: P.fu || 360, fub: cfg.fast.fu, gammaM2: GM2 };
      const bA = C.bearing(Object.assign({}, common, { e1, p1: Number.isFinite(pA) ? pA : 3 * d0, n1: nA, e2, p2: Number.isFinite(pP) ? pP : 3 * d0, n2: R0.length }));
      const bP = C.bearing(Object.assign({}, common, { e1: e2, p1: Number.isFinite(pP) ? pP : 3 * d0, n1: R0.length, e2: e1, p2: Number.isFinite(pA) ? pA : 3 * d0, n2: nA }));
      const tB = Math.hypot(Fa / bA.resultat.v, Fp / bP.resultat.v);
      verifs.push(V({
        id: 'acier.pressionDiametrale', titre: 'Plat acier — pression diamétrale (organe le plus sollicité, par plat)', clause: 'EN 1993-1-8 §3.6.1, tableau 3.4',
        formule: '√((F_∥/F_b,∥,Rd)² + (F_⊥/F_b,⊥,Rd)²) ≤ 1 ; F_b,Rd = k₁·α_b·f_u·d·t/γ_M2',
        valeurs: { Fa: val(Fa, 'N', 'composante dans l\'axe de la pièce'), Fp: val(Fp, 'N', 'composante perpendiculaire'), RbA: val(bA.resultat.v, 'N', 'F_b,∥,Rd'), RbP: val(bP.resultat.v, 'N', 'F_b,⊥,Rd'),
          e1: val(e1, 'mm', 'pince longitudinale (défaut 2d₀)'), e2: val(e2, 'mm', 'pince transversale (défaut 1,5d₀)') },
        resultat: val(1, ''), taux: tB, niveau: 'synthese', sous: [bA, bP],
        note: 'Pinces du plat prises par défaut à 2d₀ / 1,5d₀ : à confirmer sur le plan de détail.'
      }));
      if (cfg.organe !== 'pointe' && cfg.organe !== 'vis') {
        const planes = cfg.layout === 'platsMultiples' ? 2 * nPl : cfg.layout === 'boisMetal1' ? 1 : 2;
        const s = C.pinShear({ d: cfg.fast.d, fub: cfg.fast.fu, gammaM2: GM2, planes, F: govDetail.F.f });
        s.titre = "Cisaillement de l'organe acier (" + planes + ' plan' + (planes > 1 ? 's' : '') + ')'; verifs.push(s);
      }
    }

    // --- rigidité (ELS) : k_ser par plan et par organe, glissement sous la combinaison ELS
    const rhom = mats.map((m) => m.rhomean);
    const orgK = base.rules === 'pointe' ? (cfg.fast.prebored ? 'pointePrepercee' : 'pointe') : 'boulon';
    const ks = C.kser(orgK, base.d, rhom[0], rhom[1], steel);
    const planes = capacity(cfg, 1, 1, base).planes;
    const nPlanes = cfg.layout === 'platsMultiples' ? 2 * ((cfg.plate && cfg.plate.n) || 1) : planes;
    const Kgroup = ks.resultat.v * nPlanes * pts.length;
    verifs.push(V({
      id: 'assemblage.raideur', titre: "Raideur de l'assemblage (glissement)", clause: 'EN 1995-1-1 §7.1, tableau 7.1',
      formule: 'K_ser = k_ser × n_plans × n_organes ; K_u = 2/3·K_ser',
      valeurs: { kser: val(ks.resultat.v, 'N/mm', 'par plan et par organe'), nPlans: val(nPlanes, ''), n: val(pts.length, ''), Ku: val(C.ku(Kgroup), 'N/mm', 'K_u (ELU)') },
      resultat: val(Kgroup, 'N/mm'), statut: 'info', niveau: 'detail', sous: [ks]
    }));
    if (cfg.els && cfg.els.F) {
      const u = cfg.els.F / Kgroup + (cfg.els.jeu || 0);
      verifs.push(V({ id: 'assemblage.glissement', titre: 'Glissement instantané sous la combinaison ELS', clause: 'EN 1995-1-1 §7.1', formule: 'u = F_ser/K_ser + jeu',
        valeurs: { F: val(cfg.els.F, 'N'), jeu: val(cfg.els.jeu || 0, 'mm') }, resultat: val(u, 'mm'), statut: 'info', niveau: 'synthese' }));
    }

    return { verifs, organes: pts.map((q, i) => Object.assign({}, q, byFast[i])), gov: { combo: govCombo && govCombo.nom, ratio: govRatio }, dist: govDetail.dist };
  }

  // =========================================================== moteur 2 : vis axiales
  /**
   * cfg = { grade, d, d1, fu, fy?, lef, alpha (° vis/fil), n, nRangs?, angleEffort (° effort/axe vis : 0 = axial),
   *         compression?:bool, combos:[{nom, kmod, F}], gammaM2? }
   * F = effort de calcul total à reprendre ; composante axiale = F·cos(angleEffort).
   */
  function visAxiales(cfg) {
    const m = C.material(cfg.grade);
    const w = C.withdrawal({ d: cfg.d, d1: cfg.d1, lef: cfg.lef, rhok: m.rhok, alpha: cfg.alpha });
    const t = C.tension({ d1: cfg.d1, fu: cfg.fu });
    const nef = C.nefScrewAxial(cfg.n);
    const bk = cfg.compression ? C.screwBuckling({ d: cfg.d, d1: cfg.d1, fy: cfg.fy || 0.9 * cfg.fu, rhok: m.rhok }) : null;
    let worst = null;
    (cfg.combos || []).forEach((cb) => {
      const wood = w.resultat.v * cb.kmod / GM, steelR = (bk ? bk.resultat.v / 1.0 : t.resultat.v / (cfg.gammaM2 || GM2));
      const R1 = Math.min(wood, steelR);
      const R = (cfg.nRangs || 1) * nef.resultat.v * R1;
      // l'effort est transmis par la seule composante axiale des vis : F_ax·cos γ = F → F_ax = F/cos γ
      const Fax = Math.abs(cb.F) / Math.cos((cfg.angleEffort || 0) * Math.PI / 180);
      const v = V({
        id: 'vis.groupe', titre: 'Vis chargées axialement — résistance du groupe', clause: 'EN 1995-1-1 §8.7.2 (8.38)–(8.41)',
        formule: 'F_ax,Ed ≤ n_rangs·n_ef·min(k_mod·F_ax,Rk/γ_M ; ' + (bk ? 'R_k,flamb/γ_M1' : 'F_t,Rk/γ_M2') + ')',
        valeurs: { combo: val(cb.nom, ''), Fax: val(Fax, 'N', 'effort axial F/cos γ'), nef: val(nef.resultat.v, '', 'n_ef = n^0,9'), nRangs: val(cfg.nRangs || 1, ''),
          bois: val(wood, 'N', 'arrachement (calcul, 1 vis)'), acier: val(steelR, 'N', bk ? 'flambement (calcul, 1 vis)' : 'traction (calcul, 1 vis)') },
        resultat: val(R, 'N'), sollicitation: val(Fax, 'N'), niveau: 'synthese', sous: [w, t, nef].concat(bk ? [bk] : [])
      });
      if (!worst || v.taux > worst.taux) worst = v;
    });
    const verifs = worst ? [worst] : [];
    const s = C.minSpacings('visAxiale', { d: cfg.d });
    if (cfg.reel) {
      const sous = Object.keys(cfg.reel).filter((k) => s[k] != null).map((k) => V({ id: 'groupe.espacement.' + k, titre: C.SPACING_LABEL[k] || k, clause: 'EN 1995-1-1 tableau 8.6',
        formule: 'requis ≤ réel', valeurs: { requis: val(s[k], 'mm'), reel: val(cfg.reel[k], 'mm') }, resultat: val(cfg.reel[k], 'mm'), sollicitation: val(s[k], 'mm') }));
      const bad = sous.filter((x) => x.statut === 'nok');
      verifs.push(V({ id: 'vis.espacements', titre: 'Dispositions constructives — vis axiales', clause: 'EN 1995-1-1 §8.7.2 (2), tableau 8.6', formule: 'a_i,réel ≥ a_i,min ; épaisseur ≥ 12d',
        valeurs: {}, resultat: val(sous.length - bad.length, '', 'conformes'), statut: bad.length ? 'nok' : 'ok', taux: sous.reduce((mx, x) => Math.max(mx, x.taux || 0), 0), niveau: 'synthese', sous }));
    }
    return { verifs, organes: [] };
  }

  // =========================================================== moteur 3 : produit ETA
  /**
   * cfg = { produit, eta, R1k, R2k?, kmodProduit?, gammaM?, interaction:'lineaire'|'quadratique', combos:[{nom, kmod, F1, F2}] }
   */
  function produitETA(cfg) {
    let worst = null;
    (cfg.combos || []).forEach((cb) => {
      const g = cfg.gammaM || GM, k = cb.kmod;
      const R1 = cfg.R1k * k / g, R2 = cfg.R2k ? cfg.R2k * k / g : null;
      const x = Math.abs(cb.F1 || 0) / R1, y = R2 ? Math.abs(cb.F2 || 0) / R2 : 0;
      const t = cfg.interaction === 'quadratique' ? x * x + y * y : x + y;
      const v = V({
        id: 'eta.produit', titre: (cfg.produit || 'Produit') + ' — résistance selon ETA ' + (cfg.eta || '(à préciser)'), clause: 'ETA ' + (cfg.eta || '—') + ' ; EN 1995-1-1 §2.4.3',
        formule: (R2 ? (cfg.interaction === 'quadratique' ? '(F₁/R₁,d)² + (F₂/R₂,d)² ≤ 1' : 'F₁/R₁,d + F₂/R₂,d ≤ 1') : 'F₁ ≤ R₁,d') + ' ; R_d = k_mod·R_k/γ_M',
        valeurs: { combo: val(cb.nom, ''), F1: val(cb.F1 || 0, 'N'), R1k: val(cfg.R1k, 'N', 'R₁,k (ETA)'), F2: val(cb.F2 || 0, 'N'), R2k: val(cfg.R2k || 0, 'N', 'R₂,k (ETA)'), kmod: val(k, ''), gammaM: val(g, '') },
        resultat: val(1, ''), taux: t, niveau: 'synthese',
        note: "Résistances caractéristiques saisies d'après l'ETA du fabricant ; la conformité de la mise en œuvre (organes, distances, bois support) relève de l'ETA."
      });
      if (!worst || v.taux > worst.taux) worst = v;
    });
    return { verifs: worst ? [worst] : [], organes: [] };
  }

  Object.assign(model, { GM, GM2, local, rowsOf, groupe, visAxiales, produitETA });
})();
