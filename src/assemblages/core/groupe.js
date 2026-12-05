/* ==========================================================================
   Lignum · Assemblages · core — groupe d'organes
   Nombre efficace (8.17), (8.34), (8.41) ; espacements et distances
   (tableaux 8.2, 8.4, 8.5, 8.6) ; interaction axial + latéral (8.27), (8.28).
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val, rad } = core;

  // ------------------------------------------------------------ nombre efficace
  /** kef des pointes — tableau 8.1, interpolation linéaire entre les espacements tabulés. */
  function kefNail(a1, d, prebored) {
    const r = a1 / d;
    const pts = prebored ? [[4, 0.5], [7, 0.7], [10, 0.85], [14, 1]] : [[10, 0.85], [14, 1]];
    if (r >= 14) return 1;
    if (r < pts[0][0]) return NaN;                       // espacement non admis
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      if (r >= x0 && r <= x1) return y0 + (y1 - y0) * (r - x0) / (x1 - x0);
    }
    return 1;
  }
  /** Pointes : n_ef = n^k_ef — (8.17), file parallèle au fil, organes non décalés. */
  function nefNail(n, a1, d, prebored) {
    const k = kefNail(a1, d, prebored);
    return V({
      id: 'groupe.nef.pointes', titre: "Nombre efficace de pointes d'une file", clause: 'EN 1995-1-1 §8.3.1.1 (8), (8.17), tableau 8.1',
      formule: 'n_ef = n^k_ef', valeurs: { n: val(n, '', 'pointes dans la file'), a1: val(a1, 'mm'), kef: val(k, '', 'tableau 8.1') },
      resultat: val(Number.isFinite(k) ? Math.pow(n, k) : 0, ''), statut: Number.isFinite(k) ? 'info' : 'nok',
      note: Number.isFinite(k) ? '' : 'Espacement a₁ inférieur au minimum du tableau 8.1.'
    });
  }
  /** Boulons, broches : n_ef = min(n ; n^0,9·(a1/13d)^¼) — (8.34), interpolé vers n pour α → 90° — §8.5.1.1 (4). */
  function nefBolt(n, a1, d, alphaDeg) {
    // un organe seul n'est pas une file : n_ef = 1 (la formule donnerait (a₁/13d)^0,25 < 1 sans objet)
    const n0 = n <= 1 ? n : Math.min(n, Math.pow(n, 0.9) * Math.pow(a1 / (13 * d), 0.25));
    const a = Math.min(90, Math.abs(alphaDeg || 0));
    const nef = n0 + (n - n0) * a / 90;
    return V({
      id: 'groupe.nef.boulons', titre: "Nombre efficace d'organes d'une file (boulons, broches)", clause: 'EN 1995-1-1 §8.5.1.1 (4), (8.34)',
      formule: a > 0 ? 'n_ef = n_ef,0 + (n − n_ef,0)·α/90 avec n_ef,0 = min(n ; n^0,9·(a₁/13d)^0,25)' : 'n_ef = min(n ; n^0,9·(a₁/13d)^0,25)',
      valeurs: { n: val(n, ''), a1: val(a1, 'mm'), d: val(d, 'mm'), alpha: val(a, '°'), nef0: val(n0, '', 'parallèle au fil') },
      resultat: val(nef, '')
    });
  }
  /** Tire-fonds chargés axialement : n_ef = n^0,9 — (8.41). */
  function nefScrewAxial(n) {
    return V({ id: 'groupe.nef.visAxiales', titre: 'Nombre efficace de tire-fonds chargés axialement', clause: 'EN 1995-1-1 §8.7.2 (8), (8.41)',
      formule: 'n_ef = n^0,9', valeurs: { n: val(n, '') }, resultat: val(Math.pow(n, 0.9), '') });
  }

  // -------------------------------------------------------- espacements minimaux
  const ca = (a) => Math.abs(Math.cos(rad(a)));
  const sa = (a) => Math.abs(Math.sin(rad(a)));
  /**
   * Espacements et distances minimaux [mm] pour un angle effort / fil α [°].
   * organe : 'pointe' | 'boulon' | 'broche' | 'visAxiale' ; o = { d, rhok, prebored }
   * Pour α : a3,t (extrémité chargée) si −90° ≤ α ≤ 90°, sinon a3,c ; a4,t (rive chargée) si 0° < α < 180°.
   */
  function minSpacings(organe, o, alphaDeg) {
    const d = o.d, a = ((alphaDeg % 360) + 360) % 360;
    const S = {};
    if (organe === 'pointe') {
      // tableau 8.2
      if (o.prebored) {
        Object.assign(S, { a1: (4 + ca(a)) * d, a2: (3 + sa(a)) * d, a3t: (7 + 5 * ca(a)) * d, a3c: 7 * d, a4t: d < 5 ? (3 + 2 * sa(a)) * d : (3 + 4 * sa(a)) * d, a4c: 3 * d });
      } else if (o.rhok <= 420) {
        Object.assign(S, { a1: d < 5 ? (5 + 5 * ca(a)) * d : (5 + 7 * ca(a)) * d, a2: 5 * d, a3t: (10 + 5 * ca(a)) * d, a3c: 10 * d, a4t: d < 5 ? (5 + 2 * sa(a)) * d : (5 + 5 * sa(a)) * d, a4c: 5 * d });
      } else {
        Object.assign(S, { a1: (7 + 8 * ca(a)) * d, a2: 7 * d, a3t: (15 + 5 * ca(a)) * d, a3c: 15 * d, a4t: d < 5 ? (7 + 2 * sa(a)) * d : (7 + 5 * sa(a)) * d, a4c: 7 * d });
      }
      S.table = 'tableau 8.2';
    } else if (organe === 'boulon') {
      // tableau 8.4
      const a3t = Math.max(7 * d, 80);
      S.a1 = (4 + ca(a)) * d; S.a2 = 4 * d; S.a3t = a3t;
      S.a3c = (a >= 150 && a <= 210) ? 4 * d : Math.max((1 + 6 * sa(a)) * d, 4 * d);
      S.a4t = Math.max((2 + 2 * sa(a)) * d, 3 * d); S.a4c = 3 * d;
      S.table = 'tableau 8.4';
    } else if (organe === 'broche') {
      // tableau 8.5
      const a3t = Math.max(7 * d, 80);
      S.a1 = (3 + 2 * ca(a)) * d; S.a2 = 3 * d; S.a3t = a3t;
      S.a3c = (a >= 150 && a <= 210) ? 3 * d : Math.max(a3t * sa(a), 3 * d);
      S.a4t = Math.max((2 + 2 * sa(a)) * d, 3 * d); S.a4c = 3 * d;
      S.table = 'tableau 8.5';
    } else if (organe === 'visAxiale') {
      // tableau 8.6 (A2), épaisseur de bois t ≥ 12d
      Object.assign(S, { a1: 7 * d, a2: 5 * d, a1CG: 10 * d, a2CG: 4 * d, table: 'tableau 8.6' });
    }
    S.extremiteChargee = a <= 90 || a >= 270;
    S.riveChargee = a > 0 && a < 180;
    return S;
  }
  const LABEL = { a1: 'a₁ entraxe parallèle au fil', a2: 'a₂ entraxe perpendiculaire au fil', a3t: 'a₃,t extrémité chargée', a3c: 'a₃,c extrémité non chargée',
    a4t: 'a₄,t rive chargée', a4c: 'a₄,c rive non chargée', a1CG: 'a₁,CG centre de gravité – extrémité', a2CG: 'a₂,CG centre de gravité – rive' };

  /** Vérification des dispositions constructives : réel ≥ requis pour chaque grandeur fournie. */
  function checkSpacings(organe, o, alphaDeg, real) {
    const S = minSpacings(organe, o, alphaDeg);
    const sous = [];
    Object.keys(real).forEach((k) => {
      let key = k;
      if (k === 'a3') key = S.extremiteChargee ? 'a3t' : 'a3c';
      if (k === 'a4') key = S.riveChargee ? 'a4t' : 'a4c';
      if (S[key] == null || real[k] == null) return;
      const req = S[key], r = real[k];
      sous.push(V({
        id: 'groupe.espacement.' + key, titre: LABEL[key] || key, clause: 'EN 1995-1-1 ' + S.table,
        formule: 'requis ≤ réel', valeurs: { requis: val(req, 'mm'), reel: val(r, 'mm') },
        resultat: val(r, 'mm'), sollicitation: val(req, 'mm'), niveau: 'detail'
      }));
    });
    const bad = sous.filter((v) => v.statut === 'nok');
    return V({
      id: 'groupe.espacements', titre: 'Dispositions constructives — espacements et distances', clause: 'EN 1995-1-1 ' + S.table,
      formule: 'a_i,réel ≥ a_i,min', valeurs: { alpha: val(alphaDeg, '°', 'angle effort / fil') },
      resultat: val(sous.length - bad.length, '', 'conformes'), statut: bad.length ? 'nok' : 'ok',
      taux: sous.reduce((m, v) => Math.max(m, v.taux || 0), 0), niveau: 'synthese', sous
    });
  }

  // ---------------------------------------------------- interaction axial + latéral
  /** (8.27) pointes lisses (linéaire) ; (8.28) autres pointes et tire-fonds (quadratique). */
  function interaction(Fax, Rax, Fv, Rv, lineaire) {
    const x = Rax > 0 ? Fax / Rax : 0, y = Rv > 0 ? Fv / Rv : 0;
    const t = lineaire ? x + y : x * x + y * y;
    return V({
      id: 'groupe.interaction', titre: 'Interaction effort axial + effort latéral', clause: lineaire ? 'EN 1995-1-1 §8.3.3 (8.27)' : 'EN 1995-1-1 §8.3.3 (8.28), §8.7.3',
      formule: lineaire ? 'F_ax,Ed/F_ax,Rd + F_v,Ed/F_v,Rd ≤ 1' : '(F_ax,Ed/F_ax,Rd)² + (F_v,Ed/F_v,Rd)² ≤ 1',
      valeurs: { Fax: val(Fax, 'N'), Rax: val(Rax, 'N'), Fv: val(Fv, 'N'), Rv: val(Rv, 'N') },
      resultat: val(1, ''), taux: t, niveau: 'synthese'
    });
  }

  Object.assign(core, { kefNail, nefNail, nefBolt, nefScrewAxial, minSpacings, checkSpacings, interaction, SPACING_LABEL: LABEL });
})();
