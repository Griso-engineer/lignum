/* ==========================================================================
   Lignum · Assemblages · core — propriétés des organes et portance locale
   NF EN 1995-1-1 (+A1+A2) § 8.3.1, 8.5.1, 8.6, 8.7.1
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val, rad } = core;

  /** Nature du bois pour k90 et les tableaux d'espacements : 'resineux' | 'feuillu' | 'lvl'. */
  function kindOf(mat) {
    if (!mat) return 'resineux';
    if (mat.kind) return mat.kind;
    return String(mat.name || '').startsWith('D') ? 'feuillu' : 'resineux';
  }

  /** Matériau bois depuis la base Lignum (EN 338 / EN 14080) ou objet libre {rhok, rhomean, ...}. */
  function material(grade) {
    if (grade && typeof grade === 'object') return grade;
    const m = window.LIGNUM_DATA && window.LIGNUM_DATA.MATERIALS[grade];
    if (!m) throw new Error('Classe de bois inconnue : ' + grade);
    return m;
  }

  // ---------------------------------------------------------------- pointes
  /** Portance locale des pointes d ≤ 8 mm — (8.15) sans pré-perçage, (8.16) avec pré-perçage. */
  function fhNail(d, rhok, prebored) {
    const v = prebored ? 0.082 * (1 - 0.01 * d) * rhok : 0.082 * rhok * Math.pow(d, -0.3);
    return V({
      id: 'props.fh.pointe', titre: 'Portance locale (pointe)', clause: prebored ? 'EN 1995-1-1 §8.3.1.1 (8.16)' : 'EN 1995-1-1 §8.3.1.1 (8.15)',
      formule: prebored ? 'f_h,k = 0,082·(1 − 0,01·d)·ρ_k' : 'f_h,k = 0,082·ρ_k·d^−0,3',
      valeurs: { d: val(d, 'mm', 'diamètre'), rhok: val(rhok, 'kg/m³', 'masse volumique caractéristique') },
      resultat: val(v, 'MPa')
    });
  }
  /** Moment d'écoulement plastique des pointes — (8.14). */
  function MyNail(d, fu, square) {
    const k = square ? 0.45 : 0.3;
    return V({
      id: 'props.My.pointe', titre: "Moment d'écoulement plastique (pointe)", clause: 'EN 1995-1-1 §8.3.1.1 (8.14)',
      formule: (square ? 'M_y,Rk = 0,45' : 'M_y,Rk = 0,3') + '·f_u·d^2,6',
      valeurs: { d: val(d, 'mm'), fu: val(fu, 'MPa', 'résistance en traction du fil') },
      resultat: val(k * fu * Math.pow(d, 2.6), 'N·mm')
    });
  }

  // ---------------------------------------------------------- boulons / broches
  /** k90 — (8.33). */
  function k90(d, kind) {
    return kind === 'feuillu' ? 0.90 + 0.015 * d : kind === 'lvl' ? 1.30 + 0.015 * d : 1.35 + 0.015 * d;
  }
  /** Portance locale boulons / broches, fil incliné de α — (8.31)–(8.33). */
  function fhBolt(d, rhok, alphaDeg, kind) {
    const fh0 = 0.082 * (1 - 0.01 * d) * rhok;
    const k = k90(d, kind || 'resineux');
    const a = rad(alphaDeg || 0);
    const fh = fh0 / (k * Math.sin(a) ** 2 + Math.cos(a) ** 2);
    return V({
      id: 'props.fh.boulon', titre: 'Portance locale (boulon, broche)', clause: 'EN 1995-1-1 §8.5.1.1 (8.31)–(8.33)',
      formule: 'f_h,0,k = 0,082·(1 − 0,01·d)·ρ_k ; f_h,α,k = f_h,0,k / (k90·sin²α + cos²α)',
      valeurs: { d: val(d, 'mm'), rhok: val(rhok, 'kg/m³'), alpha: val(alphaDeg || 0, '°', 'angle effort / fil'), fh0: val(fh0, 'MPa', 'f_h,0,k'), k90: val(k, '', 'k90') },
      resultat: val(fh, 'MPa')
    });
  }
  /** Moment d'écoulement plastique boulons / broches / tire-fonds — (8.30). */
  function MyBolt(d, fub) {
    return V({
      id: 'props.My.boulon', titre: "Moment d'écoulement plastique (boulon, broche)", clause: 'EN 1995-1-1 §8.5.1.1 (8.30)',
      formule: 'M_y,Rk = 0,3·f_u,k·d^2,6', valeurs: { d: val(d, 'mm'), fu: val(fub, 'MPa') },
      resultat: val(0.3 * fub * Math.pow(d, 2.6), 'N·mm')
    });
  }

  // ---------------------------------------------------------------- panneaux
  /** Portance locale dans un panneau (contreplaqué, OSB, particules) — (8.20)–(8.22), (8.36), (8.37). */
  function fhPanel(d, panel, organe) {
    const { type, rhok, t } = panel;
    let f, clause, formule;
    const bolt = organe === 'boulon' || organe === 'broche';
    if (type === 'contreplaque') {
      if (bolt) { f = 0.11 * (1 - 0.01 * d) * rhok; clause = '(8.36)'; formule = 'f_h,k = 0,11·(1 − 0,01·d)·ρ_k'; }
      else { f = 0.11 * rhok * Math.pow(d, -0.3); clause = '(8.20)'; formule = 'f_h,k = 0,11·ρ_k·d^−0,3'; }
    } else {
      if (bolt) { f = 50 * Math.pow(d, -0.6) * Math.pow(t, 0.2); clause = '(8.37)'; formule = 'f_h,k = 50·d^−0,6·t^0,2'; }
      else { f = 65 * Math.pow(d, -0.7) * Math.pow(t, 0.1); clause = '(8.22)'; formule = 'f_h,k = 65·d^−0,7·t^0,1'; }
    }
    return V({
      id: 'props.fh.panneau', titre: 'Portance locale (panneau)', clause: 'EN 1995-1-1 §8.3.1.3 / 8.5.1.2 ' + clause, formule,
      valeurs: { d: val(d, 'mm'), rhok: val(rhok || 0, 'kg/m³'), t: val(t || 0, 'mm', 'épaisseur du panneau') },
      resultat: val(f, 'MPa')
    });
  }

  // ---------------------------------------------------------------- tire-fonds
  /**
   * Diamètre efficace d'un tire-fond chargé latéralement — §8.7.1 (2) et (3) (A2).
   * smoothShankInMember : la partie lisse (diamètre d) pénètre l'élément côté pointe d'au moins 4d.
   */
  function dEfScrew(d, d1, smoothShankInMember) {
    const ok = !!smoothShankInMember;
    return V({
      id: 'props.def.vis', titre: 'Diamètre efficace du tire-fond', clause: 'EN 1995-1-1 §8.7.1 (2)–(3)',
      formule: ok ? 'd_ef = d (partie lisse pénétrant ≥ 4d)' : 'd_ef = 1,1·d_1',
      valeurs: { d: val(d, 'mm', 'diamètre extérieur'), d1: val(d1, 'mm', 'diamètre intérieur du filet') },
      resultat: val(ok ? d : 1.1 * d1, 'mm')
    });
  }

  /**
   * Portance et moment d'un organe pour Johansen, selon son type.
   * organe : 'pointe' | 'boulon' | 'broche' | 'vis' ; o = {d, d1, fu, prebored, square, smoothShank, alpha}
   * Les tire-fonds suivent les règles des pointes si d_ef ≤ 6 mm, des boulons sinon (§8.7.1 (4), (5)).
   */
  function fastenerProps(organe, o, mat) {
    const rhok = mat.rhok, kind = kindOf(mat);
    let dCalc = o.d, rules = organe;
    const out = { sous: [] };
    if (organe === 'vis') {
      const def = dEfScrew(o.d, o.d1 || 0.7 * o.d, o.smoothShank);
      out.sous.push(def);
      dCalc = def.resultat.v;
      rules = dCalc > 6 ? 'boulon' : 'pointe';
    }
    if (organe === 'pointe' && o.d > 8) rules = 'boulon';         // §8.3.1.1 (5)
    let fh, My;
    if (rules === 'pointe') {
      fh = fhNail(dCalc, rhok, o.prebored);
      My = MyNail(dCalc, o.fu, o.square);
    } else {
      fh = fhBolt(dCalc, rhok, o.alpha || 0, kind);
      My = MyBolt(dCalc, o.fu);
    }
    out.sous.push(fh, My);
    return Object.assign(out, { d: dCalc, rules, fh: fh.resultat.v, My: My.resultat.v });
  }

  Object.assign(core, { kindOf, material, fhNail, MyNail, k90, fhBolt, MyBolt, fhPanel, dEfScrew, fastenerProps });
})();
