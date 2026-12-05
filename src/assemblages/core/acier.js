/* ==========================================================================
   Lignum · Assemblages · core — plats et organes en acier
   NF EN 1993-1-1 §6.2.3 (section brute, section nette — AN 8.2.3 (2) de l'EC5),
   NF EN 1993-1-8 tableau 3.4 (pression diamétrale, cisaillement des boulons).
   Pression diamétrale reprise de Firmitas (js/eclisse-calc.js, fonction bearing),
   dépôt Griso-engineer/firmitas.
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val } = core;

  /** Traction d'un plat : N_pl,Rd = A·f_y/γ_M0 ; N_u,Rd = 0,9·A_net·f_u/γ_M2 — EN 1993-1-1 (6.6), (6.7). */
  function plateTension(p) {
    const A = p.b * p.t, Anet = (p.b - p.nHoles * p.d0) * p.t;
    const Npl = A * p.fy / (p.gammaM0 || 1), Nu = 0.9 * Anet * p.fu / (p.gammaM2 || 1.25);
    const R = Math.min(Npl, Nu);
    return V({
      id: 'acier.platTraction', titre: 'Plat en traction — section brute et nette', clause: 'EN 1993-1-1 §6.2.3 (6.6)–(6.7) ; EC5 AN 8.2.3 (2)',
      formule: 'N_t,Rd = min(A·f_y/γ_M0 ; 0,9·A_net·f_u/γ_M2)',
      valeurs: { b: val(p.b, 'mm'), t: val(p.t, 'mm'), nHoles: val(p.nHoles, '', 'trous dans la section'), d0: val(p.d0, 'mm'), A: val(A, 'mm²'), Anet: val(Anet, 'mm²'), Npl: val(Npl, 'N'), Nu: val(Nu, 'N') },
      resultat: val(R, 'N'), sollicitation: p.F != null ? val(p.F, 'N') : undefined, niveau: 'synthese'
    });
  }

  /**
   * Pression diamétrale d'un organe sur un plat — EN 1993-1-8 tableau 3.4.
   * p = { d, d0, t, fu, fub, gammaM2, e1, p1, n1, e2, p2, n2, F }
   */
  function bearing(p) {
    const ad = Math.min(p.e1 / (3 * p.d0), p.n1 > 1 ? p.p1 / (3 * p.d0) - 0.25 : Infinity);
    const ab = Math.max(0, Math.min(ad, p.fub / p.fu, 1));
    const k1 = Math.max(0, Math.min(2.8 * p.e2 / p.d0 - 1.7, p.n2 > 1 ? 1.4 * p.p2 / p.d0 - 1.7 : Infinity, 2.5));
    const Fb = k1 * ab * p.fu * p.d * p.t / (p.gammaM2 || 1.25);
    return V({
      id: 'acier.pressionDiametrale', titre: 'Pression diamétrale sur le plat', clause: 'EN 1993-1-8 §3.6.1, tableau 3.4',
      formule: 'F_b,Rd = k₁·α_b·f_u·d·t/γ_M2', valeurs: { k1: val(k1, ''), ab: val(ab, '', 'α_b'), d: val(p.d, 'mm'), t: val(p.t, 'mm'), fu: val(p.fu, 'MPa') },
      resultat: val(Fb, 'N'), sollicitation: p.F != null ? val(p.F, 'N') : undefined, niveau: 'synthese'
    });
  }

  /** Cisaillement d'une broche / d'un boulon par plan — EN 1993-1-8 tableau 3.4 : F_v,Rd = α_v·f_ub·A/γ_M2. */
  function pinShear(p) {
    const A = p.A != null ? p.A : Math.PI * p.d * p.d / 4;
    const av = p.alphaV != null ? p.alphaV : 0.6;
    const R = av * p.fub * A / (p.gammaM2 || 1.25) * (p.planes || 1);
    return V({
      id: 'acier.cisaillementOrgane', titre: "Cisaillement de l'organe (acier)", clause: 'EN 1993-1-8 §3.6.1, tableau 3.4',
      formule: 'F_v,Rd = α_v·f_ub·A/γ_M2 × nombre de plans', valeurs: { A: val(A, 'mm²'), alphaV: val(av, ''), fub: val(p.fub, 'MPa'), planes: val(p.planes || 1, '') },
      resultat: val(R, 'N'), sollicitation: p.F != null ? val(p.F, 'N') : undefined, niveau: 'synthese'
    });
  }

  Object.assign(core, { plateTension, bearing, pinShear });
})();
