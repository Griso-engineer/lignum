/* ==========================================================================
   Lignum · Assemblages · model — registre déclaratif des solutions (groupes A à J)
   Chaque solution : id, groupe, titre, organe, materiaux, params (valeurs par défaut
   réalistes), efforts (champs des combinaisons, en kN / kN·m), build(P) → géométrie
   (scène 3D + plan 2D), run(P, combos, ctx) → { verifs, organes }, limites (domaine).
   Efforts des combinaisons : saisis en kN et kN·m, convertis en N et N·mm.
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm, C = NS.core, M = NS.model;
  const KN = 1e3, KNM = 1e6;

  // ------------------------------------------------------------- paramètres
  const num = (k, label, unite, def, groupe, hint) => ({ k, label, unite, def, type: 'num', groupe: groupe || 'Pièces', hint });
  const sel = (k, label, options, def, groupe) => ({ k, label, options, def, type: 'sel', groupe: groupe || 'Pièces' });
  const grade = (k, label, def) => ({ k, label: label || 'Classe de bois', def: def || 'GL24h', type: 'grade', groupe: 'Pièces' });
  const ORG_TIGE = [['boulon', 'Boulons'], ['broche', 'Broches']];
  const fastParams = (def) => [
    sel('organe', 'Organe', def.organes || ORG_TIGE, def.organe || 'boulon', 'Organes'),
    num('d', 'Diamètre d', 'mm', def.d || 16, 'Organes'),
    num('fu', 'f_u de l\'organe', 'MPa', def.fu || 400, 'Organes', 'Boulon 4.6 : 400 ; 8.8 : 800 ; broche S235 : 360, S355 : 490'),
    num('n1', 'Organes par file (selon x)', '', def.n1 || 3, 'Organes'),
    num('n2', 'Nombre de files', '', def.n2 || 2, 'Organes'),
    num('p1', 'Entraxe a₁ (selon x)', 'mm', def.p1 || 5 * (def.d || 16), 'Organes'),
    num('p2', 'Entraxe a₂ (entre files)', 'mm', def.p2 || 4 * (def.d || 16), 'Organes')
  ];
  const plateParams = (def) => [num('tp', 'Épaisseur des plats', 'mm', def.tp || 8, 'Plats'), sel('acier', 'Acier des plats', [['S235', 'S235'], ['S275', 'S275'], ['S355', 'S355']], def.acier || 'S235', 'Plats')];
  const STEEL = { S235: { fy: 235, fu: 360 }, S275: { fy: 275, fu: 430 }, S355: { fy: 355, fu: 490 } };
  const EFF_NVM = [{ k: 'N', label: 'N', unite: 'kN', hint: 'traction > 0' }, { k: 'V', label: 'V', unite: 'kN' }, { k: 'M', label: 'M', unite: 'kN·m' }];

  const fastOf = (P) => ({ d: +P.d, fu: +P.fu, prebored: true });
  const kmodOf = (cb, ctx) => (window.LIGNUM_DATA.KMOD[ctx.sc || 1] || window.LIGNUM_DATA.KMOD[1])[cb.duree || 'MT'];
  const mapCombos = (combos, ctx, fn) => (combos || []).map((cb) => Object.assign({ nom: cb.nom, kmod: kmodOf(cb, ctx) }, fn(cb)));
  const nvm = (cb) => ({ N: (+cb.N || 0) * KN, V: (+cb.V || 0) * KN, M: (+cb.M || 0) * KNM });
  const prefix = (verifs, label) => verifs.map((v) => Object.assign(v, { titre: label + ' — ' + v.titre }));

  // ======================================================================
  //  GROUPE A — continuité
  // ======================================================================
  /** Géométrie commune : joint bout à bout en x = 0, groupe d'organes du côté droit. */
  function spliceGeo(P, mode) {
    const b = +P.b, h = +P.h, d = +P.d, gap = 10;
    const a3 = Math.max(7 * d, 80), n1 = +P.n1, n2 = +P.n2, p1 = +P.p1, p2 = +P.p2;
    const cx = gap / 2 + a3 + (n1 - 1) * p1 / 2;
    const pts = M.gridRot({ n1, n2, p1, p2, cx, cy: 0 });
    const Lg = 2 * (a3 + (n1 - 1) * p1) + gap + 2 * a3;
    const ptsAll = pts.concat(pts.map((p) => ({ x: -p.x, y: p.y })));
    const members = [M.member({ nom: 'Poutre gauche', x0: -Lg / 2 - 300, y0: 0, ang: 0, L: Lg / 2 - gap / 2 + 300, h, b }),
      M.member({ nom: 'Poutre droite', x0: gap / 2, y0: 0, ang: 0, L: Lg / 2 - gap / 2 + 300, h, b })];
    const plates = [], pins = [];
    const Lc = Lg - gap;
    if (mode === 'moises') {
      const bm = +P.bm;
      members.push(M.member({ nom: 'Moise avant', x0: -Lc / 2, y0: 0, ang: 0, L: Lc, h, b: bm, yc: b / 2 + bm / 2 }));
      members.push(M.member({ nom: 'Moise arrière', x0: -Lc / 2, y0: 0, ang: 0, L: Lc, h, b: bm, yc: -b / 2 - bm / 2 }));
      pins.push(...M.pins(ptsAll, d, -b / 2 - bm - 6, b / 2 + bm + 6));
    } else if (mode === 'platsExt') {
      const tp = +P.tp, hp = h - 2 * Math.max(3 * d, 30);
      [1, -1].forEach((s) => plates.push(M.plate({ x0: -Lc / 2, x1: Lc / 2, y0: -hp / 2, y1: hp / 2, t: tp, yc: s * (b / 2 + tp / 2) })));
      pins.push(...M.pins(ptsAll, d, -b / 2 - tp - 6, b / 2 + tp + 6));
    } else {
      const n = +P.nPlats, tp = +P.tp, hp = h - 2 * Math.max(3 * d, 30), slot = tp + 2;
      const t1 = +P.t1, t2 = n > 1 ? (b - 2 * t1 - n * slot) / (n - 1) : 0;
      for (let i = 0; i < n; i++) { const y = -b / 2 + t1 + slot / 2 + i * (slot + t2); plates.push(M.plate({ x0: -Lc / 2, x1: Lc / 2, y0: -hp / 2, y1: hp / 2, t: tp, yc: y })); }
      pins.push(...M.pins(ptsAll, d, -b / 2 + 4, b / 2 - 4));
    }
    return { members, plates, pins, pts, ptsAll, gap, a3, hp: h - 2 * Math.max(3 * d, 30) };
  }
  function spliceRun(P, combos, ctx, mode) {
    const g = spliceGeo(P, mode);
    const beam = { nom: 'Poutre', grade: P.grade, t: +P.b, h: +P.h, grain: 0, ox: 0, oy: 0, endU: g.gap / 2 };
    const st = STEEL[P.acier] || STEEL.S235;
    let cfg;
    if (mode === 'moises') {
      cfg = { organe: P.organe, fast: fastOf(P), layout: 'boisBois2',
        pieces: [{ nom: 'Moise', grade: P.gradeM, t: +P.bm, h: +P.h, grain: 0, ox: 0, oy: 0, nPieces: 2 }, beam] };
    } else if (mode === 'platsExt') {
      cfg = { organe: P.organe, fast: fastOf(P), layout: 'platsExt', pieces: [beam],
        plate: { t: +P.tp, fy: st.fy, fu: st.fu, b: g.hp, n: 2 } };
    } else {
      const n = +P.nPlats, slot = +P.tp + 2, t1 = +P.t1, t2 = n > 1 ? (+P.b - 2 * t1 - n * slot) / (n - 1) : t1;
      cfg = { organe: P.organe, fast: fastOf(P), layout: n > 1 ? 'platsMultiples' : 'platCentral',
        pieces: [Object.assign({}, beam, { t: t1, tBloc: +P.b - n * slot }), Object.assign({}, beam, { nom: 'Poutre (bois intérieur)', t: t2, noCheck: true })],
        plate: { t: +P.tp, fy: st.fy, fu: st.fu, b: g.hp, n, plaque: P.plaque || 'auto' } };
      if (n === 1) cfg.pieces = [Object.assign({}, beam, { t: t1, tBloc: +P.b - slot })];
    }
    cfg.pts = g.pts;
    cfg.combos = mapCombos(combos, ctx, (cb) => Object.assign(nvm(cb), { x0: 0, y0: 0, rotule: !!P.rotule }));
    return M.groupe(cfg);
  }
  const spliceParams = (extra, def) => [grade('grade', 'Bois de la poutre', 'GL24h'), num('b', 'Largeur b', 'mm', def.b || 160), num('h', 'Hauteur h', 'mm', def.h || 400)].concat(extra, fastParams(def));
  const spliceBuild = (mode) => (P) => { const g = spliceGeo(P, mode); return M.scene({ members: g.members, plates: g.plates, pins: g.pins, pts: g.ptsAll, d: +P.d }); };

  const SOLUTIONS = [];
  const add = (s) => SOLUTIONS.push(Object.assign({ efforts: EFF_NVM }, s));

  add({ id: 'A1', groupe: 'A', titre: 'Éclisses bois (moises)', organe: 'boulon', materiaux: ['bois-bois'],
    params: spliceParams([grade('gradeM', 'Bois des moises', 'C24'), num('bm', 'Épaisseur d\'une moise', 'mm', 75)], { b: 120, d: 16, organe: 'boulon' }),
    build: spliceBuild('moises'), run: (P, c, x) => spliceRun(P, c, x, 'moises'),
    limites: 'Deux moises symétriques, bois-bois en double cisaillement (8.7). Organes identiques de part et d\'autre du joint ; un côté est vérifié.' });
  add({ id: 'A2', groupe: 'A', titre: 'Plats extérieurs', organe: 'boulon', materiaux: ['bois-métal'],
    params: spliceParams(plateParams({ tp: 8 }), { d: 16 }), build: spliceBuild('platsExt'), run: (P, c, x) => spliceRun(P, c, x, 'platsExt'),
    limites: 'Deux plats extérieurs (8.12)/(8.13), interpolation mince/épaisse selon t/d.' });
  const slotParams = (n) => plateParams({ tp: 8 }).concat([num('nPlats', 'Nombre de plats insérés', '', n), num('t1', 'Bois extérieur t₁', 'mm', n > 1 ? 45 : 76, 'Plats', 'Bois intérieurs : t₂ déduit de b'),
    sel('plaque', 'Classement des plats (§8.2.3)', [['auto', 'Selon t/d (interpolation)'], ['epaisse', 'Épais (plats serrés, à justifier)']], 'auto', 'Plats')]);
  add({ id: 'A3', groupe: 'A', titre: 'Plat(s) intérieur(s) broché(s)', organe: 'broche', materiaux: ['bois-métal'],
    params: spliceParams(slotParams(1), { b: 180, d: 12, fu: 360, organe: 'broche', n1: 4, n2: 3, p1: 60, p2: 60 }),
    build: spliceBuild('plats'), run: (P, c, x) => spliceRun(P, c, x, 'plats'), limites: 'Plats insérés en fente (8.11) ou multiples (§8.1.3).' });
  add({ id: 'A4', groupe: 'A', titre: 'Joint articulé', organe: 'broche', materiaux: ['bois-métal'],
    params: spliceParams(slotParams(1).concat([sel('rotule', 'Rotule au joint (M = 0)', [['true', 'Oui'], ['', 'Non']], 'true', 'Organes')]), { b: 160, d: 12, fu: 360, organe: 'broche', n1: 2, n2: 3, p1: 60, p2: 50 }),
    build: spliceBuild('plats'), run: (P, c, x) => spliceRun(P, c, x, 'plats'), limites: 'Articulation : seuls N et V sont transmis (M annulé au joint).' });
  add({ id: 'A5', groupe: 'A', titre: 'Joint rigide (plats multiples)', organe: 'broche', materiaux: ['bois-métal'],
    params: spliceParams(slotParams(2), { b: 200, h: 600, d: 12, fu: 360, organe: 'broche', n1: 5, n2: 6, p1: 60, p2: 80 }),
    build: spliceBuild('plats'), run: (P, c, x) => spliceRun(P, c, x, 'plats'), limites: 'Moment transmis par le groupe (répartition élastique autour du centre).' });

  // ======================================================================
  //  GROUPES B et F — poutre sur poteau, pied de poteau
  // ======================================================================
  function headGeo(P, mode) {
    const bb = +P.b, hb = +P.h, bc = +P.bc, hc = +P.hc, d = +P.d;
    const members = [M.member({ nom: 'Poteau', x0: 0, y0: -900, ang: 90, L: 900, h: hc, b: bc }),
      M.member({ nom: 'Poutre', x0: -700, y0: hb / 2, ang: 0, L: 1400, h: hb, b: bb })];
    const ptsB = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: 0, cy: hb / 2 });
    const ptsC = M.gridRot({ n1: +P.n2, n2: +P.n1, p1: +P.p2, p2: +P.p1, cx: 0, cy: -Math.max(+P.p1 * (+P.n1 - 1) / 2 + 7 * d, 120) });
    const plates = [], pins = [];
    const y0 = Math.min(...ptsC.map((p) => p.y)) - 3 * d, y1 = Math.max(...ptsB.map((p) => p.y)) + 3 * d, xh = Math.max(hc / 2 - 10, (+P.p1 * (+P.n1 - 1)) / 2 + 2 * d);
    if (mode === 'platsExt') [1, -1].forEach((s) => plates.push(M.plate({ x0: -xh, x1: xh, y0, y1, t: +P.tp, yc: s * (Math.max(bb, bc) / 2 + +P.tp / 2) })));
    if (mode === 'platCentral') plates.push(M.plate({ x0: -xh, x1: xh, y0, y1, t: +P.tp, yc: 0 }));
    if (mode === 'moises') { members[1] = M.member({ nom: 'Moise avant', x0: -700, y0: hb / 2, ang: 0, L: 1400, h: hb, b: bb, yc: bc / 2 + bb / 2 }); members.push(M.member({ nom: 'Moise arrière', x0: -700, y0: hb / 2, ang: 0, L: 1400, h: hb, b: bb, yc: -bc / 2 - bb / 2 })); }
    const wide = mode === 'moises' ? bc / 2 + bb : Math.max(bb, bc) / 2 + (+P.tp || 0);
    pins.push(...M.pins(mode === 'moises' ? ptsB : ptsB.concat(ptsC), d, -wide - 6, wide + 6));
    return { members, plates, pins, ptsB, ptsC };
  }
  function headRun(P, combos, ctx, mode) {
    const g = headGeo(P, mode), st = STEEL[P.acier] || STEEL.S235, d = +P.d, out = { verifs: [], organes: [] };
    const beam = { nom: 'Poutre', grade: P.grade, t: +P.b, h: +P.h, grain: 0, ox: 0, oy: +P.h / 2 };
    const col = { nom: 'Poteau', grade: P.gradeC, t: +P.bc, h: +P.hc, grain: 90, ox: 0, oy: 0, endU: 0 };
    // les organes reprennent H (horizontal) et le soulèvement ; la compression passe par contact
    const load = (cb) => ({ N: (+cb.H || 0) * KN, V: Math.max(0, -(+cb.R || 0)) * KN, M: 0 });
    const lay = mode === 'platsExt' ? 'platsExt' : mode === 'platCentral' ? 'platCentral' : 'boisBois2';
    const plate = mode === 'moises' ? undefined : { t: +P.tp, fy: st.fy, fu: st.fu, b: Math.max(+P.hc, +P.p1 * (+P.n1 - 1) + 4 * d), n: mode === 'platsExt' ? 2 : 1 };
    const piece = (p) => (mode === 'platCentral' ? Object.assign({}, p, { t: (p.t - +P.tp - 2) / 2, tBloc: p.t - +P.tp - 2 }) : p);
    if (mode === 'moises') {
      const r = M.groupe({ organe: P.organe, fast: fastOf(P), layout: 'boisBois2', pieces: [Object.assign({}, beam, { nom: 'Moise', nPieces: 2 }), Object.assign({}, col, { endU: null })], pts: g.ptsB,
        combos: mapCombos(combos, ctx, (cb) => ({ N: (+cb.H || 0) * KN, V: (+cb.R || 0) * KN, M: 0 })) });
      out.verifs.push(...r.verifs); out.organes = r.organes;
    } else {
      [['Côté poutre', [piece(beam)], g.ptsB], ['Côté poteau', [piece(col)], g.ptsC]].forEach(([lab, pcs, pts]) => {
        const r = M.groupe({ organe: P.organe, fast: fastOf(P), layout: lay, pieces: pcs, plate, pts, combos: mapCombos(combos, ctx, load) });
        out.verifs.push(...prefix(r.verifs, lab)); out.organes.push(...r.organes);
      });
      // contact : compression transversale de la poutre sur le poteau
      const m = C.material(P.grade);
      let worst = null;
      (combos || []).forEach((cb) => {
        const R = Math.max(0, +cb.R || 0) * KN; if (!R) return;
        const v = C.compressionPerp({ F: R, b: Math.min(+P.b, +P.bc), l: +P.hc, h: +P.h, ext: [200, 200], fc90k: m.fc90k, kmod: kmodOf(cb, ctx), gammaM: window.LIGNUM_DATA.GAMMA_M[m.type], type: m.type });
        if (!worst || v.taux > worst.taux) worst = v;
      });
      if (worst) { worst.titre = 'Appui de la poutre sur le poteau — ' + worst.titre.toLowerCase(); out.verifs.push(worst); }
    }
    return out;
  }
  const headParams = (extra, def) => [grade('grade', 'Bois de la poutre', 'GL24h'), num('b', 'Largeur poutre b', 'mm', def.b || 160), num('h', 'Hauteur poutre h', 'mm', def.h || 500),
    grade('gradeC', 'Bois du poteau', 'GL24h'), num('bc', 'Largeur poteau', 'mm', def.bc || 160), num('hc', 'Profondeur poteau', 'mm', def.hc || 200)].concat(extra, fastParams(def));
  const EFF_RH = [{ k: 'R', label: 'R (compression > 0)', unite: 'kN', hint: 'réaction verticale, < 0 = soulèvement' }, { k: 'H', label: 'H', unite: 'kN', hint: 'effort horizontal dans l\'axe de la poutre' }];
  const headBuild = (mode) => (P) => { const g = headGeo(P, mode); return M.scene({ members: g.members, plates: g.plates, pins: g.pins, pts: mode === 'moises' ? g.ptsB : g.ptsB.concat(g.ptsC), d: +P.d }); };

  add({ id: 'B1', groupe: 'B', titre: 'Tête de poteau — plats extérieurs', organe: 'boulon', materiaux: ['bois-métal'], efforts: EFF_RH,
    params: headParams(plateParams({ tp: 6 }), { d: 12, n1: 2, n2: 2, p1: 60, p2: 60 }), build: headBuild('platsExt'), run: (P, c, x) => headRun(P, c, x, 'platsExt'),
    limites: 'Compression transmise par contact (appui vérifié), organes dimensionnés pour H et le soulèvement.' });
  add({ id: 'B2', groupe: 'B', titre: 'Tête de poteau — plat d\'âme broché', organe: 'broche', materiaux: ['bois-métal'], efforts: EFF_RH,
    params: headParams(plateParams({ tp: 8 }), { d: 12, fu: 360, organe: 'broche', n1: 2, n2: 2, p1: 60, p2: 60 }), build: headBuild('platCentral'), run: (P, c, x) => headRun(P, c, x, 'platCentral'),
    limites: 'Plat central en fente (8.11) dans la poutre et dans le poteau.' });
  add({ id: 'B3', groupe: 'B', titre: 'Poutre moisée boulonnée', organe: 'boulon', materiaux: ['bois-bois'], efforts: EFF_RH,
    params: headParams([], { b: 75, h: 300, bc: 200, hc: 200, d: 16, n1: 2, n2: 2, p1: 80, p2: 85 }), build: headBuild('moises'), run: (P, c, x) => headRun(P, c, x, 'moises'),
    limites: 'Deux moises boulonnées de part et d\'autre du poteau (8.7) ; R est repris par les boulons.' });

  /** Produit sous ETA : équerres, étriers, sabots, connecteurs cachés. */
  const etaParams = (def) => [sel('etaNom', 'Produit', [[def.produit, def.produit]], def.produit, 'Produit'), { k: 'eta', label: 'N° d\'ETA', type: 'txt', def: def.eta || '', groupe: 'Produit' },
    num('R1k', 'R₁,k (ETA)', 'kN', def.R1k || 20, 'Produit', def.h1), num('R2k', 'R₂,k (ETA)', 'kN', def.R2k || 0, 'Produit', def.h2),
    sel('inter', 'Interaction', [['lineaire', 'Linéaire'], ['quadratique', 'Quadratique']], def.inter || 'lineaire', 'Produit'),
    grade('grade', 'Bois', 'GL24h'), num('b', def.lb || 'Largeur b', 'mm', def.b || 140), num('h', def.lh || 'Hauteur h', 'mm', def.h || 300)].concat(def.extra || []);
  const etaRun = (P, combos, ctx) => M.produitETA({ produit: P.etaNom, eta: P.eta, R1k: +P.R1k * KN, R2k: +P.R2k ? +P.R2k * KN : null, interaction: P.inter,
    combos: mapCombos(combos, ctx, (cb) => ({ F1: (+cb.F1 || 0) * KN, F2: (+cb.F2 || 0) * KN })) });
  const PORTEUSE = (bs, hs) => [num('bs', 'Largeur de la porteuse', 'mm', bs), num('hs', 'Hauteur de la porteuse', 'mm', hs)];
  const EFF_ETA = (l1, l2) => [{ k: 'F1', label: l1, unite: 'kN' }, { k: 'F2', label: l2, unite: 'kN' }];
  /**
   * Étrier ou connecteur caché contre une face d'appui verticale en x = xf ; la poutre portée part
   * dans le sens dir (+1 vers la droite, −1 vers la gauche), axe en y = 0, largeur b, hauteur h.
   */
  function hanger(kind, xf, dir, b, h, nom) {
    const plates = [], X = (u) => xf + dir * u;
    let x0 = 0;
    if (kind === 'etrier') {
      const t = 3, L = 100, top = h / 2 - 30;
      [1, -1].forEach((s) => plates.push(M.plate({ x0: Math.min(X(0), X(t)), x1: Math.max(X(0), X(t)), y0: -h / 2 - t, y1: top, t: 45, yc: s * (b / 2 + t + 22.5) })));   // ailes sur l'appui
      [1, -1].forEach((s) => plates.push(M.plate({ x0: Math.min(X(t), X(t + L)), x1: Math.max(X(t), X(t + L)), y0: -h / 2, y1: top, t, yc: s * (b / 2 + t / 2) })));     // joues
      plates.push(M.plate({ x0: Math.min(X(0), X(t + L)), x1: Math.max(X(0), X(t + L)), y0: -h / 2 - t, y1: -h / 2, t: b + 2 * t, yc: 0 }));                              // assise
      x0 = t;
    } else {
      // connecteur caché : platine encastrée dans l'appui + âme dans une fente de la poutre (vus en transparence)
      plates.push(M.plate({ x0: Math.min(X(-12), X(0)), x1: Math.max(X(-12), X(0)), y0: -h / 2 + 30, y1: h / 2 - 30, t: Math.min(b - 20, 70), yc: 0, xray: true }));
      plates.push(M.plate({ x0: Math.min(X(0), X(90)), x1: Math.max(X(0), X(90)), y0: -h / 2 + 40, y1: h / 2 - 40, t: 10, yc: 0, xray: true }));
    }
    const L = 900, m = M.member({ nom: nom || 'Poutre portée', x0: dir > 0 ? X(x0) : X(x0 + L), y0: 0, ang: 0, L, h, b });
    return { member: m, plates };
  }
  function etaBuild(kind) {
    return (P) => {
      const b = +P.b, h = +P.h, members = [], plates = [];
      if (kind === 'equerre') {
        members.push(M.member({ nom: 'Poteau', x0: 0, y0: -700, ang: 90, L: 700, h: 200, b: 160 }), M.member({ nom: 'Poutre', x0: -500, y0: h / 2, ang: 0, L: 1000, h, b }));
        [1, -1].forEach((s) => { plates.push(M.plate({ x0: -45, x1: 45, y0: -80, y1: 0, t: 3, yc: s * (Math.max(b, 160) / 2 + 1.5) }), M.plate({ x0: -45, x1: 45, y0: 0, y1: 80, t: 3, yc: s * (Math.max(b, 160) / 2 + 1.5) })); });
      } else if (kind === 'etrier' || kind === 'cache') {
        // poutre porteuse perpendiculaire : section bs × hs dans le plan, longue hors plan ; dessus arasé avec la solive
        const bs = +P.bs || 160, hs = Math.max(+P.hs || h + 80, h);
        members.push(M.member({ nom: 'Porteuse', x0: -bs, y0: h / 2 - hs / 2, ang: 0, L: bs, h: hs, b: 1100 }));
        const g = hanger(kind, 0, 1, b, h, 'Solive'); members.push(g.member); plates.push(...g.plates);
      } else if (kind === 'etrierPoteau' || kind === 'cachePoteau' || kind === 'etrierPoteau2' || kind === 'cachePoteau2') {
        const bc = +P.bc || 200, hc = +P.hc || 200, k = kind.replace(/Poteau2?$/, '');
        members.push(M.member({ nom: 'Poteau', x0: 0, y0: -1100, ang: 90, L: 1900, h: hc, b: bc }));
        const sides = /2$/.test(kind) ? [1, -1] : [1];
        sides.forEach((dir) => { const g = hanger(k, dir * hc / 2, dir, b, h, sides.length > 1 ? (dir > 0 ? 'Poutre droite' : 'Poutre gauche') : 'Poutre'); members.push(g.member); plates.push(...g.plates); });
      } else if (kind === 'sabot') {
        members.push(M.member({ nom: 'Poteau', x0: 0, y0: 0, ang: 90, L: 700, h: 200, b: 160 }));
        plates.push(M.plate({ x0: -130, x1: 130, y0: -8, y1: 0, t: 220, yc: 0 }));
        [1, -1].forEach((s) => plates.push(M.plate({ x0: -60, x1: 60, y0: 0, y1: 180, t: 5, yc: s * 82.5 })));
      }
      return M.scene({ members, plates });
    };
  }
  add({ id: 'B4', groupe: 'B', titre: 'Équerres', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (cisaillement)', 'F₂ (soulèvement)'),
    params: etaParams({ produit: 'Équerre', R1k: 12, R2k: 8, h1: 'cisaillement, paire d\'équerres', h2: 'soulèvement' }), build: etaBuild('equerre'), run: etaRun,
    limites: 'Résistances caractéristiques et domaine d\'emploi selon l\'ETA du fabricant (pointes, bois support, entraxes).' });

  /** Vis axiales (vis inclinées, vis croisées, faîtage). */
  const visParams = (def) => [grade('grade', 'Bois', def.grade || 'GL24h'), num('b', 'Largeur', 'mm', def.b || 160), num('h', 'Hauteur', 'mm', def.h || 400),
    num('d', 'Diamètre d', 'mm', def.d || 9, 'Organes'), num('d1', 'Diamètre intérieur d₁', 'mm', def.d1 || 5.9, 'Organes'), num('fu', 'f_u', 'MPa', def.fu || 1000, 'Organes'),
    num('lef', 'Longueur filetée l_ef (côté pointe)', 'mm', def.lef || 200, 'Organes'), num('alpha', 'Angle vis / fil α', '°', def.alpha || 45, 'Organes'),
    num('gamma', 'Angle effort / axe de la vis', '°', def.gamma || 45, 'Organes'), num('n', 'Vis par rangée', '', def.n || 4, 'Organes'), num('nRangs', 'Rangées', '', def.nRangs || 2, 'Organes'),
    num('a1', 'Entraxe a₁ réel', 'mm', def.a1 || 7 * (def.d || 9), 'Organes'), num('a2', 'Entraxe a₂ réel', 'mm', def.a2 || 5 * (def.d || 9), 'Organes')];
  const visRun = (sens) => (P, combos, ctx) => {
    const base = { grade: P.grade, d: +P.d, d1: +P.d1, fu: +P.fu, lef: +P.lef, alpha: +P.alpha, n: +P.n, nRangs: +P.nRangs, angleEffort: +P.gamma, reel: { a1: +P.a1, a2: +P.a2 } };
    if (sens === 'croisees') {
      // vis croisées : la moitié des vis en traction, l'autre en compression (flambement) ; chaque famille reprend V/2
      const cb = mapCombos(combos, ctx, (c) => ({ F: (+c.V || 0) * KN / 2 }));
      const t = M.visAxiales(Object.assign({}, base, { combos: cb }));
      const c = M.visAxiales(Object.assign({}, base, { compression: true, combos: cb, reel: null }));
      return { verifs: prefix(t.verifs, 'Vis tendues').concat(prefix(c.verifs, 'Vis comprimées')), organes: [] };
    }
    return M.visAxiales(Object.assign({}, base, { combos: mapCombos(combos, ctx, (c) => ({ F: (+c.V || 0) * KN })) }));
  };
  /**
   * Vis croisées solive → porteuse, dans le plan vertical de la solive : la vis comprimée entre par le dessus
   * de la solive et descend vers la porteuse, la vis tendue entre par le dessous et remonte ; les deux
   * se croisent au nu de la porteuse (x = 0, mi-hauteur de la solive). Paires réparties sur la largeur (a₂).
   */
  function croiseesBuild(P) {
    const b = +P.b, h = +P.h, d = +P.d, a = (+P.alpha || 45) * Math.PI / 180, lef = +P.lef;
    const bs = +P.bs || 160, hs = Math.max(+P.hs || h + 80, h);
    const members = [M.member({ nom: 'Porteuse', x0: -bs, y0: h / 2 - hs / 2, ang: 0, L: bs, h: hs, b: 1100 }), M.member({ nom: 'Solive', x0: 0, y0: 0, ang: 0, L: 900, h, b })];
    const ca = Math.cos(a), sa = Math.sin(a), xs = (h / 2) / Math.tan(a);
    // pénétration dans la porteuse limitée à sa largeur et à sa hauteur
    const pen = Math.min(lef, (bs - 10) / ca, (hs - h / 2 - 10) / sa);
    const n = Math.max(1, +P.n || 1), a2 = +P.a2 || 4 * d, screws = [];
    for (let i = 0; i < n; i++) {
      const yc = (i - (n - 1) / 2) * a2;
      screws.push(M.screw({ x0: xs, y0: h / 2, x1: -pen * ca, y1: -pen * sa, d, yc: yc - d * 0.6 }));     // comprimée (solive qui descend)
      screws.push(M.screw({ x0: xs, y0: -h / 2, x1: -pen * ca, y1: pen * sa, d, yc: yc + d * 0.6 }));     // tendue
    }
    return M.scene({ members, screws, d });
  }

  // ======================================================================
  //  GROUPES C et D — poteau traversant : la poutre (C) ou les deux poutres (D) viennent
  //  buter contre le poteau continu. Plat d'âme traversant le poteau ou plats extérieurs,
  //  un groupe d'organes dans chaque poutre et un groupe dans le poteau.
  // ======================================================================
  /** sides : [+1] (une poutre à droite) ou [−1, +1] (poutre gauche et poutre droite). */
  function travGeo(P, mode, sides) {
    const b = +P.b, h = +P.h, bc = +P.bc, hc = +P.hc, d = +P.d, tp = +P.tp;
    const n1 = +P.n1, n2 = +P.n2, p1 = +P.p1, p2 = +P.p2, a3 = Math.max(7 * d, 80), e = Math.max(3 * d, 30);
    const members = [M.member({ nom: 'Poteau', x0: 0, y0: -1100, ang: 90, L: 2000, h: hc, b: bc })];
    const groups = sides.map((dir) => {
      const cx = dir * (hc / 2 + a3 + (n1 - 1) * p1 / 2);
      const nom = sides.length > 1 ? (dir > 0 ? 'Poutre droite' : 'Poutre gauche') : 'Poutre';
      members.push(M.member({ nom, x0: dir > 0 ? hc / 2 : -hc / 2 - 1100, y0: 0, ang: 0, L: 1100, h, b }));
      return { dir, nom, pts: M.gridRot({ n1, n2, p1, p2, cx, cy: 0 }) };
    });
    const ptsC = M.gridRot({ n1: +P.n1c, n2: +P.n2c, p1: +P.p1c, p2: +P.p2c, cx: 0, cy: 0, ang: 90 });
    // plat(s) : du groupe poteau jusqu'au-delà du dernier organe de chaque poutre
    const hp = Math.min(h - 20, Math.max((n2 - 1) * p2, (+P.n1c - 1) * +P.p1c) + 2 * e);
    const xEnd = (dir) => dir * (hc / 2 + 2 * a3 + (n1 - 1) * p1);
    const x0 = sides.includes(-1) ? xEnd(-1) : -(Math.max(...ptsC.map((q) => Math.abs(q.x))) + e + 10), x1 = xEnd(1);
    const plates = [], pins = [];
    const W = mode === 'platsExt' ? Math.max(b, bc) / 2 : 0;
    if (mode === 'platsExt') [1, -1].forEach((s) => plates.push(M.plate({ x0, x1, y0: -hp / 2, y1: hp / 2, t: tp, yc: s * (W + tp / 2) })));
    else plates.push(M.plate({ x0, x1, y0: -hp / 2, y1: hp / 2, t: tp, yc: 0 }));
    groups.forEach((g) => pins.push(...M.pins(g.pts, d, mode === 'platsExt' ? -W - tp - 6 : -b / 2 + 4, mode === 'platsExt' ? W + tp + 6 : b / 2 - 4)));
    pins.push(...M.pins(ptsC, d, mode === 'platsExt' ? -W - tp - 6 : -bc / 2 + 4, mode === 'platsExt' ? W + tp + 6 : bc / 2 - 4));
    return { members, plates, pins, groups, ptsC, hp, pts: groups.flatMap((g) => g.pts).concat(ptsC) };
  }
  function travRun(P, combos, ctx, mode, sides) {
    const g = travGeo(P, mode, sides), st = STEEL[P.acier] || STEEL.S235, tp = +P.tp, hc = +P.hc, out = { verifs: [], organes: [] };
    const slot = (t) => (mode === 'platsExt' ? { t } : { t: (t - tp - 2) / 2, tBloc: t - tp - 2 });
    const layout = mode === 'platsExt' ? 'platsExt' : 'platCentral', nPl = mode === 'platsExt' ? 2 : 1;
    const plate = { t: tp, fy: st.fy, fu: st.fu, b: g.hp, n: nPl };
    const Vof = (cb, dir) => (sides.length > 1 ? (dir < 0 ? +cb.V1 : +cb.V2) : +cb.V) || 0;
    // côté poutre : réaction V (vers le haut sur la poutre) et N dans l'axe, appliqués au nu du poteau
    g.groups.forEach((gr) => {
      const piece = Object.assign({ nom: gr.nom, grade: P.grade, h: +P.h, grain: 0, ox: gr.dir * hc / 2, oy: 0, endU: 0 }, slot(+P.b));
      const r = M.groupe({ organe: P.organe, fast: fastOf(P), layout, pieces: [piece], plate, pts: gr.pts,
        combos: mapCombos(combos, ctx, (cb) => ({ N: gr.dir * (+cb.N || 0) * KN, V: Vof(cb, gr.dir) * KN, M: 0, x0: gr.dir * hc / 2, y0: 0 })) });
      out.verifs.push(...prefix(r.verifs, 'Côté ' + gr.nom.toLowerCase())); out.organes.push(...r.organes);
    });
    // côté poteau : somme des réactions (vers le bas) au droit des nus ; N transmis par le plat continu si deux poutres
    const col = Object.assign({ nom: 'Poteau', grade: P.gradeC, h: hc, grain: 90, ox: 0, oy: 0 }, slot(+P.bc));
    const r = M.groupe({ organe: P.organe, fast: fastOf(P), layout, pieces: [col], plate, pts: g.ptsC,
      combos: mapCombos(combos, ctx, (cb) => {
        if (sides.length > 1) { const V1 = (+cb.V1 || 0) * KN, V2 = (+cb.V2 || 0) * KN, S = V1 + V2; return { N: 0, V: -S, M: 0, x0: S ? (V2 - V1) / S * hc / 2 : 0, y0: 0 }; }
        return { N: (+cb.N || 0) * KN, V: -(+cb.V || 0) * KN, M: 0, x0: hc / 2, y0: 0 };
      }) });
    out.verifs.push(...prefix(r.verifs, 'Côté poteau')); out.organes.push(...r.organes);
    return out;
  }
  const travParams = (extra, def) => [grade('grade', 'Bois de la poutre', 'GL24h'), num('b', 'Largeur poutre b', 'mm', def.b || 160), num('h', 'Hauteur poutre h', 'mm', def.h || 400),
    grade('gradeC', 'Bois du poteau', 'GL24h'), num('bc', 'Largeur poteau', 'mm', def.bc || 200), num('hc', 'Profondeur poteau (dans le plan)', 'mm', def.hc || 200)]
    .concat(extra, fastParams(def), [
      num('n1c', 'Organes dans le poteau (selon la hauteur)', '', def.n1c || 2, 'Organes côté poteau'), num('n2c', 'Files dans le poteau', '', def.n2c || 2, 'Organes côté poteau'),
      num('p1c', 'Entraxe a₁ dans le poteau (vertical)', 'mm', def.p1c || 7 * (def.d || 16), 'Organes côté poteau'), num('p2c', 'Entraxe a₂ dans le poteau', 'mm', def.p2c || 4 * (def.d || 16), 'Organes côté poteau')]);
  const travBuild = (mode, sides) => (P) => { const g = travGeo(P, mode, sides); return M.scene({ members: g.members, plates: g.plates, pins: g.pins, pts: g.pts, d: +P.d }); };
  const EFF_1P = [{ k: 'V', label: 'V (réaction de la poutre)', unite: 'kN' }, { k: 'N', label: 'N (effort normal, traction > 0)', unite: 'kN' }];
  const EFF_2P = [{ k: 'V1', label: 'V₁ (poutre gauche)', unite: 'kN' }, { k: 'V2', label: 'V₂ (poutre droite)', unite: 'kN' }, { k: 'N', label: 'N (continuité, traction > 0)', unite: 'kN' }];
  const POTEAU = (bc, hc) => [num('bc', 'Largeur du poteau', 'mm', bc), num('hc', 'Profondeur du poteau (dans le plan)', 'mm', hc)];
  const EXC = 'Le moment d\'excentricité de la réaction (V × h_c/2 au nu) est à reprendre dans la vérification du poteau (module Éléments).';

  add({ id: 'C1', groupe: 'C', titre: 'Plat d\'âme traversant broché', organe: 'broche', materiaux: ['bois-métal'], efforts: EFF_1P,
    params: travParams(plateParams({ tp: 8 }), { d: 12, fu: 360, organe: 'broche', n1: 3, n2: 3, p1: 60, p2: 80, n1c: 4, n2c: 2, p1c: 84, p2c: 80 }),
    build: travBuild('plat', [1]), run: (P, c, x) => travRun(P, c, x, 'plat', [1]),
    limites: 'Plat central en fente (8.11) dans la poutre et dans le poteau ; articulation au nu du poteau (moment V·e repris par chaque groupe). ' + EXC });
  add({ id: 'C2', groupe: 'C', titre: 'Plats extérieurs boulonnés', organe: 'boulon', materiaux: ['bois-métal'], efforts: EFF_1P,
    params: travParams(plateParams({ tp: 8 }), { d: 16, n1: 3, n2: 2, p1: 80, p2: 120, n1c: 3, n2c: 2, p1c: 112, p2c: 100, hc: 240, bc: 200 }),
    build: travBuild('platsExt', [1]), run: (P, c, x) => travRun(P, c, x, 'platsExt', [1]),
    limites: 'Deux plats extérieurs (8.12)/(8.13) ; si la poutre et le poteau n\'ont pas la même largeur, fourrures à prévoir. ' + EXC });
  add({ id: 'C3', groupe: 'C', titre: 'Étrier (résistance ETA)', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (réaction verticale)', 'F₂ (latéral)'),
    params: etaParams({ produit: 'Étrier', R1k: 40, R2k: 5, b: 140, h: 360, lb: 'Largeur de la poutre b', lh: 'Hauteur de la poutre h', extra: POTEAU(200, 200) }), build: etaBuild('etrierPoteau'), run: etaRun,
    limites: 'Résistances selon ETA (fixation dans le poteau comprise) ; vérifier le fendage du poteau si l\'ETA le demande. ' + EXC });
  add({ id: 'C4', groupe: 'C', titre: 'Connecteur caché (résistance ETA)', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (réaction verticale)', 'F₂ (axial)'),
    params: etaParams({ produit: 'Connecteur caché', R1k: 35, R2k: 10, b: 140, h: 360, lb: 'Largeur de la poutre b', lh: 'Hauteur de la poutre h', extra: POTEAU(200, 200) }), build: etaBuild('cachePoteau'), run: etaRun,
    limites: 'Résistances selon ETA. ' + EXC });

  add({ id: 'D1', groupe: 'D', titre: 'Plat d\'âme traversant broché', organe: 'broche', materiaux: ['bois-métal'], efforts: EFF_2P,
    params: travParams(plateParams({ tp: 8 }), { d: 12, fu: 360, organe: 'broche', n1: 3, n2: 3, p1: 60, p2: 80, n1c: 4, n2c: 2, p1c: 84, p2c: 80 }),
    build: travBuild('plat', [-1, 1]), run: (P, c, x) => travRun(P, c, x, 'plat', [-1, 1]),
    limites: 'Plat continu traversant le poteau : N passe d\'une poutre à l\'autre par le plat, le groupe du poteau reprend V₁ + V₂ (et le moment de leur dissymétrie). Plat en fente (8.11).' });
  add({ id: 'D2', groupe: 'D', titre: 'Plats extérieurs boulonnés', organe: 'boulon', materiaux: ['bois-métal'], efforts: EFF_2P,
    params: travParams(plateParams({ tp: 8 }), { d: 16, n1: 3, n2: 2, p1: 80, p2: 120, n1c: 3, n2c: 2, p1c: 112, p2c: 100, hc: 240, bc: 200 }),
    build: travBuild('platsExt', [-1, 1]), run: (P, c, x) => travRun(P, c, x, 'platsExt', [-1, 1]),
    limites: 'Plats extérieurs continus (8.12)/(8.13) ; N transmis par les plats, le poteau reprend V₁ + V₂. Fourrures si largeurs différentes.' });
  add({ id: 'D3', groupe: 'D', titre: 'Étriers (résistance ETA)', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (réaction de la poutre la plus chargée)', 'F₂ (latéral)'),
    params: etaParams({ produit: 'Étrier', R1k: 40, R2k: 5, b: 140, h: 360, lb: 'Largeur des poutres b', lh: 'Hauteur des poutres h', extra: POTEAU(200, 200) }), build: etaBuild('etrierPoteau2'), run: etaRun,
    limites: 'Un étrier par poutre, vérifié pour la poutre la plus chargée ; organes des deux étriers non concourants dans le poteau (ETA). Dissymétrie des réactions : moment à reprendre dans le poteau.' });
  add({ id: 'D4', groupe: 'D', titre: 'Connecteurs cachés (résistance ETA)', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (réaction de la poutre la plus chargée)', 'F₂ (axial)'),
    params: etaParams({ produit: 'Connecteur caché', R1k: 35, R2k: 10, b: 140, h: 360, lb: 'Largeur des poutres b', lh: 'Hauteur des poutres h', extra: POTEAU(200, 200) }), build: etaBuild('cachePoteau2'), run: etaRun,
    limites: 'Un connecteur par poutre, vérifié pour la poutre la plus chargée ; vis des deux connecteurs décalées dans le poteau (ETA).' });

  // ======================================================================
  //  GROUPE E — poutre / poutre perpendiculaire
  // ======================================================================
  add({ id: 'E1', groupe: 'E', titre: 'Étrier / sabot (résistance ETA)', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (charge verticale)', 'F₂ (latéral)'),
    params: etaParams({ produit: 'Étrier', R1k: 25, R2k: 5, b: 100, h: 240, lb: 'Largeur de la solive b', lh: 'Hauteur de la solive h', extra: PORTEUSE(160, 320) }), build: etaBuild('etrier'), run: etaRun,
    limites: 'Résistances selon ETA ; vérifier en complément le fendage de la porteuse si l\'étrier est fixé bas (§8.1.4).' });
  add({ id: 'E2', groupe: 'E', titre: 'Connecteur caché (résistance ETA)', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (charge verticale)', 'F₂ (axial)'),
    params: etaParams({ produit: 'Connecteur caché', R1k: 35, R2k: 10, b: 120, h: 300, lb: 'Largeur de la solive b', lh: 'Hauteur de la solive h', extra: PORTEUSE(160, 380) }), build: etaBuild('cache'), run: etaRun, limites: 'Résistances selon ETA.' });
  add({ id: 'E3', groupe: 'E', titre: 'Vis croisées', organe: 'vis', materiaux: ['bois-bois'], efforts: [{ k: 'V', label: 'V (réaction de la solive)', unite: 'kN' }],
    params: visParams({ b: 100, h: 240, d: 8, d1: 5.3, alpha: 45, gamma: 45, lef: 120, n: 2, nRangs: 1, a1: 60, a2: 40 }).concat(PORTEUSE(160, 320)), build: croiseesBuild, run: visRun('croisees'),
    limites: 'Paires de vis à ±45° : moitié en traction, moitié en compression (flambement, Manuel tab. IX-15).' });

  /** Plat d'âme broché (solive, pied de poteau, pied d'arc) : un groupe dans la pièce, plat central. */
  function slotGeo(P, ang, kind) {
    const b = +P.b, h = +P.h, d = +P.d, n1 = +P.n1, n2 = +P.n2, p1 = +P.p1, p2 = +P.p2, a3 = Math.max(7 * d, 80);
    const a = ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
    const s = a3 + (n1 - 1) * p1 / 2;
    const pts = M.gridRot({ n1, n2, p1, p2, cx: ux * s, cy: uy * s, ang });
    const members = [M.member({ nom: kind === 'solive' ? 'Solive' : kind === 'arc' ? 'Arc' : 'Poteau', x0: 0, y0: 0, ang, L: 2 * a3 + (n1 - 1) * p1 + 500, h, b })];
    const plates = [], hp = (n2 - 1) * p2 + 2 * Math.max(3 * d, 30), lp = 2 * a3 + (n1 - 1) * p1;
    const corners = [[0, -hp / 2], [lp, -hp / 2], [lp, hp / 2], [0, hp / 2]].map(([u, v]) => [ux * u - uy * v, uy * u + ux * v]);
    plates.push(M.plate({ poly: corners, t: +P.tp, yc: 0 }));
    if (kind === 'solive') members.push(M.member({ nom: 'Porteuse', x0: -h * 0.6, y0: 0, ang: 0, L: h * 0.6, h: h + 120, b: 500 }));
    else plates.push(M.plate({ poly: [[-h / 2 - 60, -12], [h / 2 + 60, -12], [h / 2 + 60, 0], [-h / 2 - 60, 0]].map(([x, y]) => [x, y]), t: b + 120, yc: 0 }));
    return { members, plates, pins: M.pins(pts, d, -b / 2 + 4, b / 2 - 4), pts, a3, hp };
  }
  function slotRun(P, combos, ctx, ang, kind) {
    const g = slotGeo(P, ang, kind), st = STEEL[P.acier] || STEEL.S235, tp = +P.tp;
    const piece = { nom: kind === 'solive' ? 'Solive' : kind === 'arc' ? 'Arc' : 'Poteau', grade: P.grade, t: (+P.b - tp - 2) / 2, tBloc: +P.b - tp - 2, h: +P.h, grain: ang, ox: 0, oy: 0, endU: 0 };
    const a = ang * Math.PI / 180;
    // N dans l'axe de la pièce (compression > 0), V perpendiculaire ; la compression est transmise par contact
    const load = (cb) => {
      const Nt = Math.max(0, -(+cb.N || 0)) * KN, Vv = (+cb.V || 0) * KN;
      return kind === 'solive' ? { N: 0, V: Vv, M: 0, x0: 0, y0: 0 } : { N: Nt * Math.cos(a) - Vv * Math.sin(a), V: Nt * Math.sin(a) + Vv * Math.cos(a), M: 0, x0: 0, y0: 0 };
    };
    const r = M.groupe({ organe: P.organe, fast: fastOf(P), layout: 'platCentral', pieces: [piece], plate: { t: tp, fy: st.fy, fu: st.fu, b: g.hp, n: 1 }, pts: g.pts, combos: mapCombos(combos, ctx, load) });
    if (kind !== 'solive') {
      const m = C.material(P.grade);
      let worst = null;
      (combos || []).forEach((cb) => {
        const Nc = Math.max(0, +cb.N || 0) * KN; if (!Nc) return;
        const v = C.compressionOblique({ F: Nc, A: +P.b * +P.h, alpha: 0, fc0k: m.fc0k, fc90k: m.fc90k, kc90: 1, kmod: kmodOf(cb, ctx), gammaM: window.LIGNUM_DATA.GAMMA_M[m.type] });
        if (!worst || v.taux > worst.taux) worst = v;
      });
      if (worst) { worst.titre = 'Compression de bout (contact sur la platine)'; r.verifs.push(worst); }
    }
    return r;
  }
  const slotParams2 = (def) => [grade('grade', 'Bois', def.grade || 'GL24h'), num('b', 'Largeur b', 'mm', def.b || 160), num('h', 'Hauteur h', 'mm', def.h || 300)]
    .concat(plateParams({ tp: 8 }), fastParams(Object.assign({ organe: 'broche', fu: 360, d: 12, p1: 60, p2: 60, n1: 3, n2: 3 }, def)));
  add({ id: 'E4', groupe: 'E', titre: 'Plat d\'âme + broches (solive)', organe: 'broche', materiaux: ['bois-métal'], efforts: [{ k: 'V', label: 'V (réaction)', unite: 'kN' }],
    params: slotParams2({ b: 140, h: 360, n1: 2, n2: 3, p2: 80 }), build: (P) => { const g = slotGeo(P, 0, 'solive'); return M.scene(Object.assign(g, { d: +P.d })); },
    run: (P, c, x) => slotRun(P, c, x, 0, 'solive'), limites: 'Groupe côté solive (excentricité de la réaction prise au nu de la porteuse) ; la fixation du plat sur la porteuse est hors périmètre.' });

  // traditionnels
  const tradMat = (P) => C.material(P.grade);
  add({ id: 'E5', groupe: 'E', titre: 'Tenon-mortaise', organe: 'bois', materiaux: ['traditionnel'], efforts: [{ k: 'V', label: 'V (réaction de la solive)', unite: 'kN' }],
    params: [grade('grade', 'Bois', 'C24'), num('bsol', 'Largeur solive', 'mm', 75), num('hsol', 'Hauteur solive', 'mm', 225), num('hten', 'Hauteur du tenon', 'mm', 150), num('lten', 'Longueur du tenon', 'mm', 50),
      num('bpor', 'Largeur porteuse', 'mm', 75), num('hpor', 'Hauteur porteuse', 'mm', 225), num('hsous', 'Bois sous mortaise', 'mm', 75), num('kc90', 'k_c,90', '', 1.5)],
    build: (P) => M.scene({ members: [M.member({ nom: 'Porteuse', x0: -+P.bpor, y0: 0, ang: 0, L: +P.bpor, h: +P.hpor, b: 700 }), M.member({ nom: 'Solive', x0: 0, y0: (+P.hsol - +P.hpor) / 2, ang: 0, L: 800, h: +P.hsol, b: +P.bsol }), M.member({ nom: 'Tenon', x0: -+P.lten, y0: (+P.hsol - +P.hpor) / 2 + (+P.hten - +P.hsol) / 2, ang: 0, L: +P.lten, h: +P.hten, b: +P.bsol, yc: 0 })] }),
    run: (P, combos, ctx) => {
      const m = tradMat(P); let all = [];
      (combos || []).forEach((cb) => {
        const kcr = C.kcrAN({ sc: ctx.sc || 1, type: m.type, b: +P.bsol, h: +P.hsol });
        const r = C.tenonMortaise({ Vd: (+cb.V || 0) * KN, bsol: +P.bsol, hsol: +P.hsol, hten: +P.hten, lten: +P.lten, bpor: +P.bpor, hsous: +P.hsous, mat: m, kcr, kc90: +P.kc90, kmod: kmodOf(cb, ctx), gammaM: window.LIGNUM_DATA.GAMMA_M[m.type] });
        r.forEach((v, i) => { if (!all[i] || (v.taux || 0) > (all[i].taux || 0)) { v.valeurs.combo = C.val(cb.nom, ''); all[i] = v; } });
      });
      return { verifs: all.filter(Boolean), organes: [] };
    },
    limites: 'Guide CODIFAB §4.2 : bois classés de même nature, b ≤ 180 mm, h ≤ 300 mm, 45° ≤ α ≤ 135°, 40 ≤ l_ten ≤ 80 mm, h_ten ≥ h_sol/2, h_sous-mor ≥ h_por/4.' });
  add({ id: 'E6', groupe: 'E', titre: 'Queue d\'aronde', organe: 'bois', materiaux: ['traditionnel'], efforts: [{ k: 'V', label: 'V (réaction de la solive)', unite: 'kN' }],
    params: [grade('grade', 'Bois', 'C24'), num('bsol', 'Largeur solive', 'mm', 80), num('hsol', 'Hauteur solive', 'mm', 160), num('hten', 'Hauteur du tenon', 'mm', 110), num('lten', 'Longueur du tenon', 'mm', 30),
      num('btenHaut', 'Largeur du tenon en haut', 'mm', 80), num('btenBas', 'Largeur du tenon en bas', 'mm', 70), num('bpor', 'Largeur porteuse', 'mm', 100), num('hpor', 'Hauteur porteuse', 'mm', 180), num('hsous', 'Bois sous mortaise', 'mm', 70), num('kc90', 'k_c,90', '', 1.5)],
    build: (P) => M.scene({ members: [M.member({ nom: 'Porteuse', x0: -+P.bpor, y0: 0, ang: 0, L: +P.bpor, h: +P.hpor, b: 700 }), M.member({ nom: 'Solive', x0: 0, y0: (+P.hsol - +P.hpor) / 2, ang: 0, L: 800, h: +P.hsol, b: +P.bsol })] }),
    run: (P, combos, ctx) => {
      const m = tradMat(P); let all = [];
      (combos || []).forEach((cb) => {
        const kcr = C.kcrAN({ sc: ctx.sc || 1, type: m.type, b: +P.bsol, h: +P.hsol });
        const r = C.queueAronde({ Vd: (+cb.V || 0) * KN, bsol: +P.bsol, hsol: +P.hsol, hten: +P.hten, lten: +P.lten, btenHaut: +P.btenHaut, btenBas: +P.btenBas, bpor: +P.bpor, hsous: +P.hsous, mat: m, kcr, kc90: +P.kc90, kmod: kmodOf(cb, ctx), gammaM: window.LIGNUM_DATA.GAMMA_M[m.type] });
        r.forEach((v, i) => { if (!all[i] || (v.taux || 0) > (all[i].taux || 0)) { v.valeurs.combo = C.val(cb.nom, ''); all[i] = v; } });
      });
      return { verifs: all.filter(Boolean), organes: [] };
    },
    limites: 'Guide CODIFAB §4.3 : b ≤ 180 mm, h ≤ 240 mm, h_ten ≥ 0,6·h_sol, 25 ≤ l_ten ≤ 80 mm, 4° ≤ β ≤ 20°, 10° ≤ γ ≤ 20°.' });

  // ======================================================================
  //  GROUPE F — pied de poteau
  // ======================================================================
  const EFF_NV = [{ k: 'N', label: 'N (compression > 0)', unite: 'kN' }, { k: 'V', label: 'V (horizontal)', unite: 'kN' }];
  add({ id: 'F1', groupe: 'F', titre: 'Plat d\'âme broché sur platine', organe: 'broche', materiaux: ['bois-métal'], efforts: EFF_NV,
    params: slotParams2({ b: 160, h: 200, n1: 3, n2: 2, p1: 60, p2: 80 }), build: (P) => { const g = slotGeo(P, 90, 'poteau'); return M.scene(Object.assign(g, { d: +P.d })); },
    run: (P, c, x) => slotRun(P, c, x, 90, 'poteau'), limites: 'Compression par contact sur la platine ; traction (soulèvement) et effort horizontal par les broches. Ancrage béton : hors périmètre (renvoi Firmitas).' });
  add({ id: 'F2', groupe: 'F', titre: 'Étrier en U', organe: 'boulon', materiaux: ['bois-métal'], efforts: EFF_NV,
    params: [grade('grade', 'Bois', 'GL24h'), num('b', 'Largeur b', 'mm', 160), num('h', 'Profondeur h', 'mm', 200)].concat(plateParams({ tp: 6 }), fastParams({ d: 12, n1: 2, n2: 1, p1: 80, p2: 60 })),
    build: (P) => { const b = +P.b, tp = +P.tp, pts = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: 0, cy: Math.max(7 * +P.d, 80) + (+P.n1 - 1) * +P.p1 / 2, ang: 90 });
      return M.scene({ members: [M.member({ nom: 'Poteau', x0: 0, y0: 0, ang: 90, L: 700, h: +P.h, b })], plates: [1, -1].map((s) => M.plate({ x0: -+P.h / 2 + 10, x1: +P.h / 2 - 10, y0: 0, y1: 260, t: tp, yc: s * (b / 2 + tp / 2) })).concat([M.plate({ x0: -+P.h / 2 - 60, x1: +P.h / 2 + 60, y0: -10, y1: 0, t: b + 2 * tp + 80, yc: 0 })]), pins: M.pins(pts, +P.d, -b / 2 - tp - 6, b / 2 + tp + 6), pts, d: +P.d }); },
    run: (P, combos, ctx) => {
      const st = STEEL[P.acier] || STEEL.S235, d = +P.d;
      const pts = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: 0, cy: Math.max(7 * d, 80) + (+P.n1 - 1) * +P.p1 / 2, ang: 90 });
      const r = M.groupe({ organe: P.organe, fast: fastOf(P), layout: 'platsExt', pieces: [{ nom: 'Poteau', grade: P.grade, t: +P.b, h: +P.h, grain: 90, ox: 0, oy: 0, endU: 0 }],
        plate: { t: +P.tp, fy: st.fy, fu: st.fu, b: +P.h - 20, n: 2 }, pts, combos: mapCombos(combos, ctx, (cb) => ({ N: (+cb.V || 0) * KN, V: Math.max(0, -(+cb.N || 0)) * KN, M: 0, x0: 0, y0: 0 })) });
      return r;
    },
    limites: 'Ailes de l\'étrier boulonnées (8.12)/(8.13) ; compression par contact non vérifiée ici (platine). Ancrage béton hors périmètre.' });
  add({ id: 'F3', groupe: 'F', titre: 'Sabot (résistance ETA)', organe: 'ETA', materiaux: ['produit ETA'], efforts: EFF_ETA('F₁ (soulèvement)', 'F₂ (horizontal)'),
    params: etaParams({ produit: 'Sabot de poteau', R1k: 30, R2k: 15 }), build: etaBuild('sabot'), run: etaRun, limites: 'Résistances selon ETA ; ancrage béton hors périmètre.' });

  // ======================================================================
  //  GROUPE G — nœud de barres inclinées
  // ======================================================================
  add({ id: 'G1', groupe: 'G', titre: 'Embrèvement simple', organe: 'bois', materiaux: ['traditionnel'], efforts: [{ k: 'F', label: 'F (compression de l\'arbalétrier)', unite: 'kN' }],
    params: [grade('grade', 'Bois', 'C24'), sel('type', 'Nature', [['massif', 'Massif'], ['LC', 'Lamellé-collé / BMR']], 'massif'), num('alpha', 'Angle arbalétrier / entrait', '°', 35),
      num('barb', 'Largeur arbalétrier', 'mm', 100), num('harb', 'Hauteur arbalétrier', 'mm', 200), num('bent', 'Largeur entrait', 'mm', 160), num('hent', 'Hauteur entrait', 'mm', 160),
      num('htal', 'Hauteur du talon', 'mm', 40), num('ltal', 'Longueur du talon', 'mm', 200), num('kc90', 'k_c,90', '', 1.5)],
    build: (P) => { const a = +P.alpha; return M.scene({ members: [M.member({ nom: 'Entrait', x0: -400, y0: 0, ang: 0, L: 1400, h: +P.hent, b: +P.bent }),
      M.member({ nom: 'Arbalétrier', x0: 0, y0: +P.hent / 2 - +P.htal, ang: a, L: 1100, h: +P.harb, b: +P.barb })] }); },
    run: (P, combos, ctx) => {
      const m = C.material(P.grade); const all = [];
      (combos || []).forEach((cb) => {
        const kcr = C.kcrAN({ sc: ctx.sc || 1, type: P.type === 'LC' ? 'LC' : 'massif', b: +P.bent, h: +P.hent });
        const r = C.embrevement({ Fd: (+cb.F || 0) * KN, alpha: +P.alpha, barb: +P.barb, harb: +P.harb, bent: +P.bent, hent: +P.hent, htal: +P.htal, ltal: +P.ltal, mat: m, type: P.type, kcr, kc90: +P.kc90, kmod: kmodOf(cb, ctx), gammaM: window.LIGNUM_DATA.GAMMA_M[m.type] });
        r.forEach((v, i) => { if (!all[i] || (v.taux || 0) > (all[i].taux || 0)) { v.valeurs.combo = C.val(cb.nom, ''); all[i] = v; } });
      });
      return { verifs: all.filter(Boolean), organes: [] };
    },
    limites: 'Guide CODIFAB §4.1 : embrèvement simple taillé à la bissectrice, b_arb ≤ 180, b_ent ≤ 200, h ≤ 300 mm, h_tal ≤ h_ent/4 (α < 50°) ou h_ent/6, 150 mm ≤ l_tal ≤ 8·h_tal, appui proche (d_app ≤ h_ent). Embrèvement double : hors domaine du guide, non traité.' });

  /** Barre inclinée assemblée sur une membrure : moises, plats multiples, gousset. */
  function diagGeo(P, mode) {
    const a = +P.alpha, d = +P.d, b = +P.b, h = +P.h;
    const ar = a * Math.PI / 180, ux = Math.cos(ar), uy = Math.sin(ar);
    const a3 = Math.max(7 * d, 80);
    // moises : groupe centré sur l'intersection des axes (origine) ; plats / gousset : groupe dans la diagonale, extrémité en 0
    const s = mode === 'moises' ? 0 : a3 + (+P.n1 - 1) * +P.p1 / 2;
    const pts = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: ux * s, cy: uy * s, ang: a });
    const s0 = mode === 'moises' ? -(a3 + (+P.n1 - 1) * +P.p1 / 2) : 0;     // abscisse de l'extrémité de la diagonale
    const members = [M.member({ nom: 'Membrure', x0: -700, y0: -(+P.hm) / 2 - 20, ang: 0, L: 1400, h: +P.hm, b, ghost: true }),
      M.member({ nom: 'Diagonale', x0: ux * s0, y0: uy * s0, ang: a, L: 2 * a3 + (+P.n1 - 1) * +P.p1 + 500, h, b })];
    const plates = [], lp = 2 * a3 + (+P.n1 - 1) * +P.p1, hp = (+P.n2 - 1) * +P.p2 + 2 * Math.max(3 * d, 30);
    const poly = [[-300, -(+P.hm) - 20], [300, -(+P.hm) - 20], [ux * lp + uy * hp / 2, uy * lp - ux * hp / 2], [ux * lp - uy * hp / 2, uy * lp + ux * hp / 2]].map((q) => q);
    if (mode === 'moises') { members[0] = M.member({ nom: 'Membrure avant', x0: -700, y0: 0, ang: 0, L: 1400, h: +P.hm, b: +P.bm, yc: b / 2 + +P.bm / 2 }); members.push(M.member({ nom: 'Membrure arrière', x0: -700, y0: 0, ang: 0, L: 1400, h: +P.hm, b: +P.bm, yc: -b / 2 - +P.bm / 2 })); }
    if (mode === 'plats') { const n = +P.nPlats, slot = +P.tp + 2, t1 = +P.t1, t2 = n > 1 ? (b - 2 * t1 - n * slot) / (n - 1) : 0; for (let i = 0; i < n; i++) plates.push(M.plate({ poly, t: +P.tp, yc: -b / 2 + t1 + slot / 2 + i * (slot + t2) })); }
    if (mode === 'gousset') [1, -1].forEach((sg) => plates.push(M.plate({ poly, t: +P.tp, yc: sg * (b / 2 + +P.tp / 2) })));
    const wide = mode === 'moises' ? b / 2 + +P.bm : b / 2 + (+P.tp || 0);
    return { members, plates, pins: M.pins(pts, d, -wide - 6, wide + 6), pts, hp, s0 };
  }
  function diagRun(P, combos, ctx, mode) {
    const g = diagGeo(P, mode), st = STEEL[P.acier] || STEEL.S235, a = +P.alpha, ar = a * Math.PI / 180;
    const diag = { nom: 'Diagonale', grade: P.grade, t: +P.b, h: +P.h, grain: a, ox: 0, oy: 0, endU: g.s0 };
    // effort normal F dans la diagonale (traction > 0), appliqué au groupe dans l'axe de la barre
    const load = (cb) => ({ N: (+cb.F || 0) * KN * Math.cos(ar), V: (+cb.F || 0) * KN * Math.sin(ar), M: 0 });
    let cfg;
    if (mode === 'moises') cfg = { layout: 'boisBois2', pieces: [{ nom: 'Membrure (moises)', grade: P.gradeM, t: +P.bm, h: +P.hm, grain: 0, ox: 0, oy: 0, nPieces: 2, signe: -1 }, diag] };
    else if (mode === 'plats') {
      const n = +P.nPlats, slot = +P.tp + 2, t1 = +P.t1, t2 = n > 1 ? (+P.b - 2 * t1 - n * slot) / (n - 1) : t1;
      cfg = { layout: n > 1 ? 'platsMultiples' : 'platCentral', pieces: n > 1 ? [Object.assign({}, diag, { t: t1, tBloc: +P.b - n * slot }), Object.assign({}, diag, { t: t2, noCheck: true })] : [Object.assign({}, diag, { t: t1, tBloc: +P.b - slot })],
        plate: { t: +P.tp, fy: st.fy, fu: st.fu, b: g.hp, n, plaque: P.plaque || 'auto' } };
    } else cfg = { layout: 'platsExt', pieces: [diag], plate: { t: +P.tp, fy: st.fy, fu: st.fu, b: g.hp, n: 2 } };
    return M.groupe(Object.assign(cfg, { organe: P.organe, fast: fastOf(P), pts: g.pts, combos: mapCombos(combos, ctx, load) }));
  }
  const diagParams = (extra, def) => [grade('grade', 'Bois de la diagonale', def.grade || 'GL24h'), num('b', 'Largeur diagonale', 'mm', def.b || 160), num('h', 'Hauteur diagonale', 'mm', def.h || 200),
    num('alpha', 'Angle diagonale / membrure', '°', def.alpha || 45), num('hm', 'Hauteur membrure', 'mm', def.hm || 240)].concat(extra, fastParams(def));
  const EFF_F = [{ k: 'F', label: 'F (effort normal de la barre, traction > 0)', unite: 'kN' }];
  add({ id: 'G2', groupe: 'G', titre: 'Moises boulonnées', organe: 'boulon', materiaux: ['bois-bois'], efforts: EFF_F,
    params: diagParams([grade('gradeM', 'Bois des moises (membrure)', 'C24'), num('bm', 'Épaisseur d\'une moise', 'mm', 75)], { b: 100, d: 16, n1: 2, n2: 1, p1: 110, p2: 70 }),
    build: (P) => { const g = diagGeo(P, 'moises'); return M.scene(Object.assign(g, { d: +P.d })); }, run: (P, c, x) => diagRun(P, c, x, 'moises'),
    limites: 'Membrure moisée, diagonale centrale (8.7) avec angles au fil différents par pièce.' });
  add({ id: 'G3', groupe: 'G', titre: 'Plats multiples', organe: 'broche', materiaux: ['bois-métal'], efforts: EFF_F,
    params: diagParams(slotParams(4).map((p) => (p.k === 't1' ? Object.assign({}, p, { def: 45 }) : p)), { grade: 'GL28h', b: 355, h: 300, d: 12, fu: 490, organe: 'broche', n1: 5, n2: 3, p1: 100, p2: 60, alpha: 45 }),
    build: (P) => { const g = diagGeo(P, 'plats'); return M.scene(Object.assign(g, { d: +P.d })); }, run: (P, c, x) => diagRun(P, c, x, 'plats'),
    limites: 'Plats insérés multiples, broches (§8.1.3). Le gousset acier et sa soudure sont hors périmètre bois.' });
  add({ id: 'G4', groupe: 'G', titre: 'Gousset', organe: 'boulon', materiaux: ['bois-métal'], efforts: EFF_F,
    params: diagParams(plateParams({ tp: 8 }), { b: 140, d: 16, n1: 3, n2: 2, p1: 80, p2: 70 }),
    build: (P) => { const g = diagGeo(P, 'gousset'); return M.scene(Object.assign(g, { d: +P.d })); }, run: (P, c, x) => diagRun(P, c, x, 'gousset'),
    limites: 'Goussets acier de part et d\'autre (8.12)/(8.13) ; groupe de la diagonale vérifié.' });

  // ======================================================================
  //  GROUPE H — renforts et détails locaux
  // ======================================================================
  add({ id: 'H1', groupe: 'H', titre: 'Renfort d\'appui par vis', organe: 'vis', materiaux: ['renfort'], efforts: [{ k: 'R', label: 'R (réaction d\'appui)', unite: 'kN' }],
    params: [grade('grade', 'Bois', 'GL28h'), num('b', 'Largeur b', 'mm', 190), num('h', 'Hauteur h', 'mm', 405), num('l', 'Longueur d\'appui', 'mm', 405), num('debord', 'Débord au-delà de l\'appui', 'mm', 30),
      num('d', 'Diamètre d', 'mm', 11, 'Organes'), num('d1', 'd₁', 'mm', 7.5, 'Organes'), num('fy', 'f_y de la vis', 'MPa', 900, 'Organes'), num('lv', 'Longueur des vis', 'mm', 450, 'Organes'), num('n', 'Nombre de vis', '', 4, 'Organes'), num('lef2', 'l_ef,2 (au niveau des pointes)', 'mm', 870, 'Organes', 'Manuel tab. IX-14')],
    build: (P) => { const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].slice(0, +P.n).map(([i, j]) => ({ x: i * 40, y: j * 0 })); return M.scene({ members: [M.member({ nom: 'Poutre', x0: -400, y0: 0, ang: 0, L: 1200, h: +P.h, b: +P.b }), M.member({ nom: 'Appui', x0: -+P.l / 2, y0: -+P.h / 2 - 60, ang: 0, L: +P.l, h: 120, b: +P.b + 60, ghost: true })], pins: pts.map((p, k) => ({ c: [p.x + (k % 2 ? 60 : -60), (k < 2 ? -1 : 1) * 45, 0], r: +P.d / 2, a0: -+P.h / 2, a1: -+P.h / 2 + +P.lv, axis: 'z', n: 10, col: M.ACCENT })) }); },
    run: (P, combos, ctx) => {
      const m = C.material(P.grade), gM = window.LIGNUM_DATA.GAMMA_M[m.type]; const out = [];
      let w1 = null, w2 = null;
      (combos || []).forEach((cb) => {
        const k = kmodOf(cb, ctx), R = (+cb.R || 0) * KN;
        const cp = C.compressionPerp({ F: R, b: +P.b, l: +P.l, h: +P.h, ext: [+P.debord, null], fc90k: m.fc90k, kmod: k, gammaM: gM, type: m.type });
        const lef = +P.lv - +P.d;
        const w = C.withdrawal({ d: +P.d, d1: +P.d1, lef, rhok: m.rhok, alpha: 90 });
        const bk = C.screwBuckling({ d: +P.d, d1: +P.d1, fy: +P.fy, rhok: m.rhok });
        const Rd = Math.min(w.resultat.v * k / 1.3, bk.resultat.v / 1.0);
        const rs = C.reinforcedSupport({ b: +P.b, lef1: +P.l + Math.min(30, +P.debord), lef2: +P.lef2, kc90: cp.valeurs.kc90.v, fc90d: m.fc90k * k / gM, n: +P.n, Rd, F: R });
        rs.sous = [w, bk]; rs.valeurs.combo = C.val(cb.nom, '');
        cp.statut = 'info'; cp.titre = 'Sans renfort — ' + cp.titre;
        if (!w1 || cp.taux > w1.taux) w1 = cp;
        if (!w2 || rs.taux > w2.taux) w2 = rs;
      });
      if (w1) out.push(w1); if (w2) out.push(w2);
      return { verifs: out, organes: [] };
    },
    limites: 'Vis entièrement filetées, têtes sur plat d\'acier ; méthode du Manuel du bois lamellé (tab. IX-14, IX-15). Épaisseur du plat à vérifier (flexion entre vis).' });
  add({ id: 'H2', groupe: 'H', titre: 'Entaille d\'appui', organe: 'bois', materiaux: ['renfort'], efforts: [{ k: 'V', label: 'V (effort tranchant à l\'appui)', unite: 'kN' }],
    params: [grade('grade', 'Bois', 'GL28h'), sel('type', 'Nature', [['LC', 'Lamellé-collé'], ['massif', 'Massif'], ['LVL', 'LVL']], 'LC'), num('b', 'Largeur b', 'mm', 90), num('h', 'Hauteur h', 'mm', 405), num('hef', 'Hauteur restante h_ef', 'mm', 205),
      num('x', 'Distance x (appui → angle de l\'entaille)', 'mm', 110), num('i', 'Pente de l\'entaille i', '', 0),
      sel('renfort', 'Renfort', [['aucun', 'Aucun'], ['vis', 'Vis entièrement filetées'], ['tiges', 'Tiges filetées collées']], 'vis', 'Organes'),
      num('d', 'Diamètre', 'mm', 9, 'Organes'), num('d1', 'd₁ (vis) / A_s (tige, mm²)', '', 5.9, 'Organes'), num('fu', 'f_u', 'MPa', 1000, 'Organes'), num('lad', 'Longueur d\'ancrage au-dessus de l\'entaille', 'mm', 180, 'Organes'), num('n', 'Nombre', '', 2, 'Organes')],
    build: (P) => M.scene({ members: [M.member({ nom: 'Poutre', x0: +P.x, y0: 0, ang: 0, L: 1200, h: +P.h, b: +P.b }), M.member({ nom: 'Poutre (entaille)', x0: 0, y0: (+P.h - +P.hef) / 2, ang: 0, L: +P.x, h: +P.hef, b: +P.b })] }),
    run: (P, combos, ctx) => {
      const m = C.material(P.grade), gM = window.LIGNUM_DATA.GAMMA_M[m.type]; let wN = null, wR = null;
      (combos || []).forEach((cb) => {
        const k = kmodOf(cb, ctx), Vd = (+cb.V || 0) * KN;
        const kcr = C.kcrAN({ sc: ctx.sc || 1, type: P.type === 'LC' ? 'LC' : 'massif', b: +P.b, h: +P.h });
        const n = C.notch({ V: Vd, b: +P.b, h: +P.h, hef: +P.hef, x: +P.x, i: +P.i, type: P.type, kcr, fvk: m.fvk, kmod: k, gammaM: gM });
        n.valeurs.combo = C.val(cb.nom, '');
        if (!wN || n.taux > wN.taux) wN = n;
        if (P.renfort !== 'aucun') {
          const Ft = C.notchTension(Vd, +P.hef / +P.h);
          let Rd, sous;
          if (P.renfort === 'vis') { const w = C.withdrawal({ d: +P.d, d1: +P.d1, lef: +P.lad, rhok: m.rhok, alpha: 90 }), t = C.tension({ d1: +P.d1, fu: +P.fu }); Rd = Math.min(t.resultat.v / 1.25, w.resultat.v * k / 1.3); sous = [w, t]; }
          else { const g = C.gluedRod({ d: +P.d, lad: +P.lad, fk1k: 5.5, kappa1: 1, k1: 1, fub: +P.fu, As: +P.d1, kmod: k, gammaM: 1.3 }); Rd = g.resultat.v; sous = [g]; }
          const v = C.V({ id: 'renfort.entaille', titre: 'Renfort de l\'entaille — traction perpendiculaire', clause: 'Manuel du bois lamellé vol. 3, tab. XI-2', formule: 'F_t,90,d ≤ n·R_ax,d',
            valeurs: { combo: C.val(cb.nom, ''), Ft: C.val(Ft.resultat.v, 'N'), n: C.val(+P.n, ''), Rd: C.val(Rd, 'N', 'par organe') }, resultat: C.val(+P.n * Rd, 'N'), sollicitation: C.val(Ft.resultat.v, 'N'), niveau: 'synthese', sous: [Ft].concat(sous) });
          if (!wR || v.taux > wR.taux) wR = v;
        }
      });
      if (wN && wR) wN.statut = 'info', wN.titre = 'Sans renfort — ' + wN.titre;
      return { verifs: [wN, wR].filter(Boolean), organes: [] };
    },
    limites: 'Entaille côté appui en sous-face (6.60)–(6.62) ; AN 6.5.2 : si x > h_ef, justification particulière en flexion. Renfort selon le Manuel (tab. XI-2).' });
  add({ id: 'H3', groupe: 'H', titre: 'Réservation', organe: 'bois', materiaux: ['renfort'], efforts: [{ k: 'V', label: 'V au bord de la réservation', unite: 'kN' }, { k: 'M', label: 'M au bord de la réservation', unite: 'kN·m' }],
    params: [grade('grade', 'Bois', 'GL28h'), num('b', 'Largeur b', 'mm', 90), num('h', 'Hauteur h', 'mm', 495), num('hd', 'Hauteur du trou h_d', 'mm', 145), num('ld', 'Longueur du trou', 'mm', 640),
      num('hro', 'Bois au-dessus h_ro', 'mm', 175), num('hru', 'Bois au-dessous h_ru', 'mm', 175),
      sel('renfort', 'Renfort', [['aucun', 'Aucun'], ['vis', 'Vis entièrement filetées'], ['tiges', 'Tiges filetées collées']], 'tiges', 'Organes'),
      num('d', 'Diamètre', 'mm', 10, 'Organes'), num('d1', 'd₁ (vis) / A_s (tige, mm²)', '', 58, 'Organes'), num('fu', 'f_u', 'MPa', 400, 'Organes'), num('n', 'Organes par bord', '', 1, 'Organes')],
    build: (P) => M.scene({ members: [M.member({ nom: 'Poutre (gauche)', x0: -700, y0: 0, ang: 0, L: 700 - +P.ld / 2, h: +P.h, b: +P.b }), M.member({ nom: 'Poutre (droite)', x0: +P.ld / 2, y0: 0, ang: 0, L: 700 - +P.ld / 2, h: +P.h, b: +P.b }),
      M.member({ nom: 'Membrure haute', x0: -+P.ld / 2, y0: +P.h / 2 - +P.hro / 2, ang: 0, L: +P.ld, h: +P.hro, b: +P.b }), M.member({ nom: 'Membrure basse', x0: -+P.ld / 2, y0: -+P.h / 2 + +P.hru / 2, ang: 0, L: +P.ld, h: +P.hru, b: +P.b })] }),
    run: (P, combos, ctx) => {
      const m = C.material(P.grade), gM = window.LIGNUM_DATA.GAMMA_M[m.type]; let wH = null, wR = null;
      (combos || []).forEach((cb) => {
        const k = kmodOf(cb, ctx), Vd = (+cb.V || 0) * KN, Md = (+cb.M || 0) * KNM;
        const t = C.holeTension({ V: Vd, M: Md, b: +P.b, h: +P.h, hd: +P.hd, hr: Math.min(+P.hro, +P.hru), ft90k: m.ft90k, kmod: k, gammaM: gM });
        t.valeurs.combo = C.val(cb.nom, '');
        if (!wH || t.taux > wH.taux) wH = t;
        if (P.renfort !== 'aucun') {
          const lad = Math.min(+P.hro, +P.hru);
          let Rd;
          if (P.renfort === 'vis') { const w = C.withdrawal({ d: +P.d, d1: +P.d1, lef: lad, rhok: m.rhok, alpha: 90 }), tt = C.tension({ d1: +P.d1, fu: +P.fu }); Rd = Math.min(tt.resultat.v / 1.25, w.resultat.v * k / 1.3); }
          else Rd = C.gluedRod({ d: +P.d, lad, fk1k: 5.5, kappa1: 1, k1: Math.min(1, 0.84), fub: +P.fu, As: +P.d1, kmod: k, gammaM: 1.3 }).resultat.v;
          const v = C.V({ id: 'renfort.reservation', titre: 'Renfort de la réservation', clause: 'Manuel du bois lamellé vol. 3, ex. 15 ; N300 §6.6', formule: 'F_t,90,d ≤ n·R_ax,d',
            valeurs: { combo: C.val(cb.nom, ''), n: C.val(+P.n, ''), Rd: C.val(Rd, 'N') }, resultat: C.val(+P.n * Rd, 'N'), sollicitation: C.val(t.sollicitation.v, 'N'), niveau: 'synthese' });
          if (!wR || v.taux > wR.taux) wR = v;
        }
      });
      if (wH && wR) wH.statut = 'info', wH.titre = 'Sans renfort — ' + wH.titre;
      return { verifs: [wH, wR].filter(Boolean), organes: [] };
    },
    limites: 'Règles géométriques du Manuel vol. 2 tab. XII-3 à respecter (l_v, l_A, h_ro, h_ru, h_d ≤ 0,15h sans renfort, rayon des angles ≥ 15 mm). Tiges collées : k₁ du tab. XVI-24 à saisir (0,84 par défaut).' });
  add({ id: 'H4', groupe: 'H', titre: 'Traction transversale d\'apex', organe: 'bois', materiaux: ['renfort'], efforts: [{ k: 'M', label: 'M_ap,d à l\'apex', unite: 'kN·m' }],
    params: [grade('grade', 'Bois', 'GL28h'), num('b', 'Largeur b', 'mm', 215), num('hap', 'Hauteur à l\'apex h_ap', 'mm', 1600), num('kp', 'k_p (6.56)', '', 0.05), num('Vap', 'Volume de la zone d\'apex V', 'm³', 0.6, 'Pièces', 'k_vol = (0,01/V)^0,2'),
      sel('kdis', 'k_dis', [['1.4', '1,4 — double décroissance, courbe'], ['1.7', '1,7 — inertie variable']], '1.7'),
      sel('renfort', 'Renfort', [['aucun', 'Aucun'], ['tiges', 'Tiges filetées collées']], 'tiges', 'Organes'), num('d', 'Diamètre', 'mm', 12, 'Organes'), num('As', 'A_s', 'mm²', 84, 'Organes'),
      num('fu', 'f_u', 'MPa', 600, 'Organes'), num('lad', 'Longueur collée', 'mm', 400, 'Organes'), num('k1', 'k₁ (tab. XVI-24)', '', 0.52, 'Organes'), num('a1', 'Entraxe a₁', 'mm', 400, 'Organes'), num('n', 'Tiges par rangée', '', 1, 'Organes')],
    build: (P) => M.scene({ members: [M.member({ nom: 'Poutre gauche', x0: -1600, y0: -300, ang: 9, L: 1620, h: +P.hap, b: +P.b }), M.member({ nom: 'Poutre droite', x0: 1600, y0: -300, ang: 171, L: 1620, h: +P.hap, b: +P.b })] }),
    run: (P, combos, ctx) => {
      const m = C.material(P.grade), gM = window.LIGNUM_DATA.GAMMA_M[m.type]; let wA = null, wR = null;
      (combos || []).forEach((cb) => {
        const k = kmodOf(cb, ctx);
        const a = C.apexTension({ M: (+cb.M || 0) * KNM, b: +P.b, hap: +P.hap, kp: +P.kp, V: +P.Vap, kdis: +P.kdis, ft90k: m.ft90k, kmod: k, gammaM: gM });
        a.valeurs.combo = C.val(cb.nom, '');
        if (!wA || a.taux > wA.taux) wA = a;
        if (P.renfort === 'tiges') {
          const g = C.gluedRod({ d: +P.d, lad: +P.lad, fk1k: 5.5, kappa1: 1, k1: +P.k1, fub: +P.fu, As: +P.As, kmod: k, gammaM: 1.3 });
          const F = a.sollicitation.v * +P.b * +P.a1 / (2 * +P.n);
          const v = C.V({ id: 'renfort.apex', titre: 'Renfort de l\'apex — effort par tige (zone centrale)', clause: 'Manuel du bois lamellé vol. 3, ex. 16', formule: 'F_t,90,d = σ_t,90,d·b·a₁/(2·n) ≤ R_ax,d',
            valeurs: { combo: C.val(cb.nom, ''), sigma: C.val(a.sollicitation.v, 'MPa'), a1: C.val(+P.a1, 'mm') }, resultat: C.val(g.resultat.v, 'N'), sollicitation: C.val(F, 'N'), niveau: 'synthese', sous: [g] });
          if (!wR || v.taux > wR.taux) wR = v;
        }
      });
      if (wA && wR) wA.statut = 'info', wA.titre = 'Sans renfort — ' + wA.titre;
      return { verifs: [wA, wR].filter(Boolean), organes: [] };
    },
    limites: 'k_p et V issus de la géométrie de la poutre (module Typologies) ; quarts extérieurs de la zone d\'apex : effort ×2/3 sur un entraxe a₁,e (Manuel ex. 16).' });
  add({ id: 'H5', groupe: 'H', titre: 'Charge suspendue', organe: 'boulon', materiaux: ['bois-métal'], efforts: [{ k: 'F', label: 'F (charge suspendue)', unite: 'kN' }],
    params: [grade('grade', 'Bois de la poutre', 'GL24h'), num('b', 'Largeur b', 'mm', 140), num('h', 'Hauteur h', 'mm', 400)].concat(plateParams({ tp: 8 }), fastParams({ d: 12, n1: 2, n2: 2, p1: 60, p2: 50 }), [num('ypos', 'Position du groupe (depuis la sous-face)', 'mm', 120, 'Organes')]),
    build: (P) => { const pts = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: 0, cy: -+P.h / 2 + +P.ypos }); return M.scene({ members: [M.member({ nom: 'Poutre', x0: -600, y0: 0, ang: 0, L: 1200, h: +P.h, b: +P.b })],
      plates: [1, -1].map((s) => M.plate({ x0: -80, x1: 80, y0: -+P.h / 2 - 200, y1: -+P.h / 2 + +P.ypos + 60, t: +P.tp, yc: s * (+P.b / 2 + +P.tp / 2) })), pins: M.pins(pts, +P.d, -+P.b / 2 - +P.tp - 6, +P.b / 2 + +P.tp + 6), pts, d: +P.d }); },
    run: (P, combos, ctx) => {
      const st = STEEL[P.acier] || STEEL.S235;
      const pts = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: 0, cy: -+P.h / 2 + +P.ypos });
      return M.groupe({ organe: P.organe, fast: fastOf(P), layout: 'platsExt', pieces: [{ nom: 'Poutre', grade: P.grade, t: +P.b, h: +P.h, grain: 0, ox: 0, oy: 0, signe: 1, cotes: 2 }],
        plate: { t: +P.tp, fy: st.fy, fu: st.fu, b: 160, n: 2 }, pts, combos: mapCombos(combos, ctx, (cb) => ({ N: 0, V: -(+cb.F || 0) * KN, M: 0 })) });
    },
    limites: 'Fendage (8.4) avec h_e mesuré depuis la rive chargée ; poutre continue de part et d\'autre (F_v,Ed = F/2 de chaque côté).' });

  // ======================================================================
  //  GROUPE I — panneaux CLT / LVL (vis latérales, règles EC5 du bois massif — à confirmer par l'ETA du panneau)
  // ======================================================================
  const CLT = (rhok) => ({ name: 'CLT', type: 'massif', kind: 'resineux', rhok: +rhok, rhomean: +rhok * 1.15, fvk: 1.0, ft0k: 0, fc90k: 2.5, fmk: 24, fc0k: 21, ft90k: 0.4, E0mean: 11, E90mean: 0.37 });
  function cltRun(P, combos, ctx, kind) {
    const mat = CLT(P.rhok);
    const pts = M.gridRot({ n1: +P.n1, n2: 1, p1: +P.p1, p2: 0, cx: 0, cy: 0 });
    const t1 = kind === 'plancher' ? +P.tj : +P.t1, t2 = +P.lv - t1;
    const r = M.groupe({ organe: 'vis', fast: { d: +P.d, d1: +P.d1, fu: +P.fu, prebored: false, smoothShank: false, Fax: C.withdrawal({ d: +P.d, d1: +P.d1, lef: Math.max(1, t2), rhok: +P.rhok, alpha: 90 }).resultat.v },
      layout: 'boisBois1', tpen: t2, pieces: [{ nom: 'Panneau 1', grade: mat, t: t1, grain: 0, ox: 0, oy: 0 }, { nom: 'Panneau 2', grade: mat, t: t2, grain: 0, ox: 0, oy: 0, noCheck: true }],
      pts, combos: mapCombos(combos, ctx, (cb) => ({ N: 0, V: (+cb.V || 0) * KN * +P.Lj / 1000, M: 0 })) });
    r.verifs.forEach((v) => { v.note = ((v.note || '') + ' Panneau traité comme bois massif de ρ_k saisi (EC5 2004 sans règles CLT) : valeurs à confirmer par l\'ETA du panneau et des vis.').trim(); });
    return r;
  }
  const cltParams = (def) => [num('rhok', 'ρ_k du panneau', 'kg/m³', 350), num('t1', 'Épaisseur du panneau 1', 'mm', def.t1 || 100), num('tj', 'Épaisseur traversée (couvre-joint)', 'mm', def.tj || 27),
    num('Lj', 'Longueur de joint considérée', 'mm', 1000), num('d', 'Diamètre d', 'mm', def.d || 8, 'Organes'), num('d1', 'd₁', 'mm', def.d1 || 5.3, 'Organes'), num('fu', 'f_u', 'MPa', 800, 'Organes'),
    num('lv', 'Longueur des vis', 'mm', def.lv || 200, 'Organes'), num('n1', 'Vis sur la longueur de joint', '', def.n1 || 5, 'Organes'), num('p1', 'Entraxe', 'mm', def.p1 || 200, 'Organes')];
  const EFF_CLT = [{ k: 'V', label: 'Effort de cisaillement linéique', unite: 'kN/m' }];
  const cltBuild = (kind) => (P) => {
    const members = [];
    if (kind === 'plancher') { members.push(M.member({ nom: 'Panneau 1', x0: -1200, y0: 0, ang: 0, L: 1200, h: 160, b: 1000 }), M.member({ nom: 'Panneau 2', x0: 0, y0: 0, ang: 0, L: 1200, h: 160, b: 1000 }), M.member({ nom: 'Couvre-joint', x0: -100, y0: 80 + +P.tj / 2, ang: 0, L: 200, h: +P.tj, b: 1000 })); }
    return M.scene({ members });
  };
  add({ id: 'I1', groupe: 'I', titre: 'Joint de plancher (couvre-joint vissé)', organe: 'vis', materiaux: ['CLT / LVL'], efforts: EFF_CLT, params: cltParams({ tj: 27, lv: 80, d: 6, d1: 4, n1: 7, p1: 150 }), build: cltBuild('plancher'), run: (P, c, x) => cltRun(P, c, x, 'plancher'), limites: 'Couvre-joint en LVL ou contreplaqué vissé de chaque côté (un côté vérifié).' });

  // ======================================================================
  //  GROUPE J — libre
  // ======================================================================
  add({ id: 'J1', groupe: 'J', titre: 'Groupe d\'organes générique', organe: 'tige', materiaux: ['bois-bois', 'bois-métal'], efforts: EFF_NVM,
    params: [sel('layout', 'Configuration', [['boisBois1', 'Bois-bois, simple cisaillement'], ['boisBois2', 'Bois-bois, double cisaillement'], ['boisMetal1', 'Bois-métal, simple cisaillement'], ['platCentral', 'Plat central'], ['platsExt', 'Plats extérieurs'], ['platsMultiples', 'Plats multiples']], 'boisBois2'),
      grade('grade1', 'Bois pièce 1 (latérale)', 'C24'), num('t1', 'Épaisseur pièce 1', 'mm', 75), num('h1', 'Hauteur pièce 1', 'mm', 240), num('g1', 'Fil pièce 1 / x', '°', 0),
      grade('grade2', 'Bois pièce 2 (centrale)', 'GL24h'), num('t2', 'Épaisseur pièce 2', 'mm', 140), num('h2', 'Hauteur pièce 2', 'mm', 240), num('g2', 'Fil pièce 2 / x', '°', 0),
      sel('organeI', 'Organe', [['boulon', 'Boulons'], ['broche', 'Broches'], ['pointe', 'Pointes'], ['vis', 'Tire-fonds']], 'boulon', 'Organes')]
      .concat(fastParams({ d: 16 }).filter((p) => p.k !== 'organe'), plateParams({ tp: 8 }), [num('nPl', 'Nombre de plats', '', 1, 'Plats'), sel('uni', 'Répartition', [['', 'Élastique (centre)'], ['1', 'Uniforme']], '', 'Organes')]),
    build: (P) => { const pts = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: 0, cy: 0 });
      const members = [M.member({ nom: 'Pièce 1', x0: -500, y0: 0, ang: +P.g1, L: 1000, h: +P.h1, b: +P.t1, yc: +P.t2 / 2 + +P.t1 / 2 }), M.member({ nom: 'Pièce 2', x0: -500 * Math.cos(+P.g2 * Math.PI / 180), y0: -500 * Math.sin(+P.g2 * Math.PI / 180), ang: +P.g2, L: 1000, h: +P.h2, b: +P.t2 })];
      return M.scene({ members, pins: M.pins(pts, +P.d, -+P.t2 / 2 - 6, +P.t2 / 2 + +P.t1 + 6), pts, d: +P.d }); },
    run: (P, combos, ctx) => {
      const st = STEEL[P.acier] || STEEL.S235, pts = M.gridRot({ n1: +P.n1, n2: +P.n2, p1: +P.p1, p2: +P.p2, cx: 0, cy: 0 });
      return M.groupe({ organe: P.organeI, fast: { d: +P.d, d1: 0.7 * +P.d, fu: +P.fu, prebored: true }, layout: P.layout, uniforme: !!P.uni,
        pieces: [{ nom: 'Pièce 1', grade: P.grade1, t: +P.t1, h: +P.h1, grain: +P.g1, ox: 0, oy: 0 }, { nom: 'Pièce 2', grade: P.grade2, t: +P.t2, h: +P.h2, grain: +P.g2, ox: 0, oy: 0 }],
        plate: { t: +P.tp, fy: st.fy, fu: st.fu, b: (+P.n2 - 1) * +P.p2 + 4 * +P.d, n: +P.nPl }, pts, combos: mapCombos(combos, ctx, nvm) });
    },
    limites: 'Deux pièces dans un plan, quadrillage régulier ; efforts N, V, M au centre du groupe. Pour 3 à 5 pièces, combiner plusieurs calculs (un par interface).' });

  const GROUPES = [
    ['A', 'Continuité'], ['B', 'Poutre sur poteau'], ['C', 'Poteau traversant — une poutre'], ['D', 'Poteau traversant — deux poutres'],
    ['E', 'Poutre / poutre perpendiculaire'], ['F', 'Pied de poteau'], ['G', 'Nœud de barres inclinées'], ['H', 'Renforts et détails locaux'],
    ['I', 'Panneaux CLT / LVL'], ['J', 'Libre']
  ];
  /** Identifiants de la version 1 du registre (6 décembre 2026) → version 2 ; null = solution retirée. */
  const MIGRATION_V2 = { B5: null, C1: 'E1', C2: 'E2', C3: 'E3', C4: 'E4', C5: 'E5', C6: 'E6', D1: 'F1', D2: 'F2', D3: 'F3',
    E1: 'G1', E2: 'G2', E3: 'G3', E4: 'G4', F1: null, F2: null, F3: null, G1: 'H1', G2: 'H2', G3: 'H3', G4: 'H4', G5: 'H5',
    H1: 'I1', H2: null, H3: null, H4: null, H5: null, I1: 'J1' };
  /** Met à jour l'état d'un calcul enregistré (v1 → v2). Renvoie false si la solution a été retirée. */
  function migrate(state) {
    if (!state || state.v >= 2) return true;
    if (Object.prototype.hasOwnProperty.call(MIGRATION_V2, state.sol)) state.sol = MIGRATION_V2[state.sol];
    state.v = 2;
    return !!state.sol;
  }
  const defaults = (s) => { const P = {}; s.params.forEach((p) => { P[p.k] = p.def; }); return P; };
  const defaultCombos = (s) => {
    const z = {}; s.efforts.forEach((e) => { z[e.k] = 0; });
    const ex = { N: 0, V: 20, M: 0, R: 40, H: 5, F: 30, F1: 10, F2: 2 };
    const one = Object.assign({}, z); s.efforts.forEach((e) => { one[e.k] = ex[e.k] != null ? ex[e.k] : 10; });
    // efforts d'exemple réalistes par solution (kN, kN·m)
    const EX = {
      A1: { N: 60, V: 8, M: 2 }, A2: { N: 60, V: 8, M: 2 }, A3: { N: 60, V: 8, M: 0 }, A4: { N: 35, V: 8, M: 0 }, A5: { N: 80, V: 20, M: 12 },
      B1: { R: 60, H: 5 }, B2: { R: 60, H: 5 }, B3: { R: 25, H: 3 }, B4: { F1: 4, F2: 1 },
      C1: { V: 22, N: 5 }, C2: { V: 18, N: 5 }, C3: { F1: 15, F2: 1 }, C4: { F1: 15, F2: 1 },
      D1: { V1: 22, V2: 16, N: 5 }, D2: { V1: 18, V2: 14, N: 5 }, D3: { F1: 15, F2: 1 }, D4: { F1: 15, F2: 1 },
      E1: { F1: 10, F2: 0.5 }, E2: { F1: 15, F2: 1 }, E3: { V: 8 }, E4: { V: 22 }, E5: { V: 4.5 }, E6: { V: 3 },
      F1: { N: -20, V: 12 }, F2: { N: -6, V: 3 }, F3: { F1: 8, F2: 3 },
      G1: { F: 15 }, G2: { F: 15 }, G3: { F: 400 }, G4: { F: 65 },
      H1: { R: 200 }, H2: { V: 15 }, H3: { V: 20, M: 12 }, H4: { M: 600 }, H5: { F: 12 },
      I1: { V: 8 }, J1: { N: 20, V: 10, M: 1 }
    };
    Object.assign(one, EX[s.id] || {});
    return [Object.assign({ nom: 'ELU 1', duree: 'MT' }, one)];
  };

  Object.assign(M, { SOLUTIONS, GROUPES, solutionById: (id) => SOLUTIONS.find((s) => s.id === id), defaults, defaultCombos, STEEL, kmodOf, MIGRATION_V2, migrate });
})();
