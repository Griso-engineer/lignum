/* ==========================================================================
   Lignum · Assemblages · core — assemblages traditionnels
   Méthodes « avancées » du guide CODIFAB « Dimensionnement à froid des assemblages
   traditionnels bois conformément aux Eurocodes » (C4Ci, v1.1, déc. 2015), section 4 :
   embrèvement simple, tenon-mortaise, queue d'aronde, chevilles ; modules de glissement.
   Efforts de calcul (ELU) en N, géométrie en mm.
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val, rad } = core;
  const SRC = 'Guide CODIFAB assemblages traditionnels (2015) §4';

  const Ealpha = (E0, E90, aDeg) => { const a = rad(aDeg); return E0 * E90 / (E0 * Math.sin(a) ** 2 + E90 * Math.cos(a) ** 2); };

  /**
   * Embrèvement simple taillé à la bissectrice — §4.1.
   * p = { Fd, alpha (°), barb, harb, bent, hent, htal, ltal, mat (bois), type:'massif'|'LC', kcr, kc90, kmod, gammaM }
   */
  function embrevement(p) {
    const m = p.mat;
    const a = rad(p.alpha), a2 = rad(p.alpha / 2);
    const fd = (fk) => fk * p.kmod / p.gammaM;
    const kmaj = p.type === 'LC' ? 1.25 : 1.65;
    const sous = [];
    // 1. cisaillement du talon
    const tau = p.Fd * Math.cos(a) * kmaj / (p.barb * p.kcr * p.ltal);
    sous.push(V({
      id: 'trad.embrevement.talon', titre: 'Cisaillement du talon', clause: SRC + '.1 (1)',
      formule: 'τ_d = F_d·cos α·k_maj / (b_arb·k_cr·l_tal) ≤ f_v,d',
      valeurs: { kmaj: val(kmaj, '', 'k_maj (1,25 LC / 1,65 massif)'), kcr: val(p.kcr, ''), tau: val(tau, 'MPa') },
      resultat: val(fd(m.fvk), 'MPa'), sollicitation: val(tau, 'MPa'), niveau: 'synthese'
    }));
    // 2. compression oblique de l'about (côté arbalétrier)
    const hp = p.htal / Math.cos(a2);
    const hef = hp + Math.min(30 * Math.sin(a2), hp);
    const fcak = fd(1) * 0 + (m.fc0k * m.fc90k * p.kc90) / (m.fc0k * Math.sin(a2) ** 2 + p.kc90 * m.fc90k * Math.cos(a2) ** 2);
    const sig = p.Fd * Math.cos(a2) / (p.barb * hef);
    sous.push(V({
      id: 'trad.embrevement.about', titre: "Compression oblique de l'about (côté arbalétrier)", clause: SRC + '.1 (2), (6.16) adaptée',
      formule: "σ = F_d·cos(α/2)/(b_arb·h'_tal,ef) ≤ f_c,α/2,d ; h'_tal,ef = h'_tal + min(30·sin(α/2) ; h'_tal)",
      valeurs: { hp: val(hp, 'mm', "h'_tal = h_tal/cos(α/2)"), hef: val(hef, 'mm'), fcak: val(fcak, 'MPa', 'f_c,α/2,k'), kc90: val(p.kc90, ''), sigma: val(sig, 'MPa') },
      resultat: val(fd(fcak), 'MPa'), sollicitation: val(sig, 'MPa'), niveau: 'synthese'
    }));
    // 3. compression transversale de l'entrait
    const aa = p.harb / Math.sin(a) - p.htal * Math.cos(a2);
    const aef = aa + Math.min(30, aa);
    const s90 = p.Fd * Math.sin(a) / (p.barb * aef);
    sous.push(V({
      id: 'trad.embrevement.entrait', titre: "Compression transversale de l'entrait", clause: SRC + '.1 (3)',
      formule: 'σ_c,90,d = F_d·sin α/(b_arb·a_ef) ≤ k_c,90·f_c,90,d ; a = h_arb/sin α − h_tal·cos(α/2) ; a_ef = a + min(30 ; a)',
      valeurs: { a: val(aa, 'mm'), aef: val(aef, 'mm'), sigma: val(s90, 'MPa'), kc90: val(p.kc90, '') },
      resultat: val(p.kc90 * fd(m.fc90k), 'MPa'), sollicitation: val(s90, 'MPa'), niveau: 'synthese'
    }));
    // 4. module de glissement
    const Ea = Ealpha(m.E0mean * 1000, m.E90mean * 1000, p.alpha / 2);
    const kser = 0.5 * p.barb * hp / p.ltal * Ea;
    sous.push(V({
      id: 'trad.embrevement.kser', titre: "Module de glissement de l'embrèvement", clause: SRC + '.1 (4)',
      formule: "k_ser = ½·b_arb·h'_tal/l_tal·E_α/2,mean", valeurs: { Ea: val(Ea, 'MPa', 'E_α/2,mean'), hp: val(hp, 'mm') },
      resultat: val(kser, 'N/mm'), statut: 'info'
    }));
    return sous;
  }

  /**
   * Tenon-mortaise en plancher — §4.2 (tenon toute largeur, débouchant ou avec mordâne).
   * p = { Vd, bsol, hsol, hten, lten, bpor, hsous, mat, kcr, kc90, kmod, gammaM, bten? }
   */
  function tenonMortaise(p) {
    return tenonLike(p, { kcal: 1.29, id: 'tenon', src: SRC + '.2', bmor: p.bpor, bcomp: p.bsol, bk: p.bten || p.bsol });
  }
  /**
   * Queue d'aronde en plancher — §4.3.
   * p = { Vd, bsol, hsol, hten, lten, btenHaut, btenBas, bpor, hsous, mat, kcr, kc90, kmod, gammaM }
   */
  function queueAronde(p) {
    return tenonLike(p, { kcal: 1.61, id: 'queue', src: SRC + '.3', bmor: Math.min(100, p.bpor), bcomp: p.btenBas, bk: p.btenHaut });
  }
  function tenonLike(p, o) {
    const m = p.mat, fd = (fk) => fk * p.kmod / p.gammaM;
    const sous = [];
    const t1 = 1.5 * o.kcal * p.Vd * p.hsol / (p.bsol * p.kcr * p.hten * p.hten);
    sous.push(V({
      id: 'trad.' + o.id + '.tenon', titre: 'Cisaillement du tenon (cisaillement + traction transversale)', clause: o.src + ' (1)',
      formule: 'τ_d = 3/2·k_cal·V_d·h_sol/(b_sol·k_cr·h_ten²) ≤ f_v,d', valeurs: { kcal: val(o.kcal, '', 'coefficient de calibration'), tau: val(t1, 'MPa') },
      resultat: val(fd(m.fvk), 'MPa'), sollicitation: val(t1, 'MPa'), niveau: 'synthese'
    }));
    const t2 = 0.75 * p.Vd / (o.bmor * p.kcr * p.hsous);
    sous.push(V({
      id: 'trad.' + o.id + '.mortaise', titre: 'Cisaillement de la mortaise', clause: o.src + ' (2)',
      formule: 'τ_d = 3/4·V_d/(b·k_cr·h_sous-mor) ≤ f_v,d', valeurs: { b: val(o.bmor, 'mm'), tau: val(t2, 'MPa') },
      resultat: val(fd(m.fvk), 'MPa'), sollicitation: val(t2, 'MPa'), niveau: 'synthese'
    }));
    const lef = p.lten + Math.min(30, p.lten);
    const s = p.Vd / (o.bcomp * lef);
    sous.push(V({
      id: 'trad.' + o.id + '.compression', titre: 'Compression transversale du tenon', clause: o.src + ' (3)',
      formule: 'σ_c,90,d = V_d/(b·l_ten,ef) ≤ k_c,90·f_c,90,d ; l_ten,ef = l_ten + min(30 ; l_ten)', valeurs: { b: val(o.bcomp, 'mm'), lef: val(lef, 'mm'), sigma: val(s, 'MPa') },
      resultat: val(p.kc90 * fd(m.fc90k), 'MPa'), sollicitation: val(s, 'MPa'), niveau: 'synthese'
    }));
    const E90 = m.E90mean * 1000;
    const kt = 2.5 * o.bk * p.lten / p.hten * E90, km = 3.5 * o.bk * p.lten / p.hsous * E90;
    sous.push(V({
      id: 'trad.' + o.id + '.kser', titre: "Module de glissement de l'assemblage", clause: o.src + ' (4)',
      formule: 'k_ser = 1/(1/k_ser,ten + 1/k_ser,mor) ; k_ser,ten = 2,5·b·l_ten/h_ten·E_90 ; k_ser,mor = 3,5·b·l_ten/h_sous-mor·E_90',
      valeurs: { kten: val(kt, 'N/mm'), kmor: val(km, 'N/mm') }, resultat: val(1 / (1 / kt + 1 / km), 'N/mm'), statut: 'info'
    }));
    return sous;
  }

  /**
   * Chevilles en double cisaillement — §4.4 : R_v,k = 9,5·n·d² ; fendage du porteur F_90,Rk = 14·b_por·√(d_por/(1 − d_por/h_por)).
   * p = { Fd, alpha, n, d, bpor (épaisseur réduite de celle du tenon), hpor, dpor, kmod, gammaM }
   */
  function chevilles(p) {
    const Rd = 9.5 * p.n * p.d * p.d * p.kmod / p.gammaM;
    const F90 = 14 * p.bpor * Math.sqrt(p.dpor / (1 - p.dpor / p.hpor)) * p.kmod / p.gammaM;
    return [
      V({ id: 'trad.cheville.cisaillement', titre: 'Cisaillement des chevilles', clause: SRC + '.4 (1)', formule: 'R_v,d = 9,5·n·d²·k_mod/γ_M',
        valeurs: { n: val(p.n, ''), d: val(p.d, 'mm') }, resultat: val(Rd, 'N'), sollicitation: val(p.Fd, 'N'), niveau: 'synthese' }),
      V({ id: 'trad.cheville.fendage', titre: 'Traction transversale (fendage) du porteur', clause: SRC + '.4 (2)', formule: 'F_d·sin α ≤ 14·b_por·√(d_por/(1 − d_por/h_por))·k_mod/γ_M',
        valeurs: { bpor: val(p.bpor, 'mm'), dpor: val(p.dpor, 'mm'), hpor: val(p.hpor, 'mm') }, resultat: val(F90, 'N'),
        sollicitation: val(p.Fd * Math.sin(rad(p.alpha)), 'N'), niveau: 'synthese' })
    ];
  }

  Object.assign(core, { Ealpha, embrevement, tenonMortaise, queueAronde, chevilles });
})();
