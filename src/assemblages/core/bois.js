/* ==========================================================================
   Lignum · Assemblages · core — vérifications du bois au droit des assemblages
   Compression transversale et oblique §6.1.5, §6.2.2 (6.16) avec AN 6.1.5 (4) ;
   entailles §6.5.2 (6.60)–(6.62) ; k_cr AN 6.1.7 ; appui renforcé par vis
   (Manuel du bois lamellé vol. 3, tab. IX-14) ; tiges collées (tab. XVI-23/24).
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val, rad } = core;

  /**
   * k_c,90 — §6.1.5 (4) + AN : si h > 300 mm, 1,75 (lamellé-collé, LVL) / 1,50 (massif)
   * quelle que soit la longueur d'appui. Sinon : appui continu 1,25 / 1,5, appuis discrets
   * (l₁ ≥ 2h) 1,5 / 1,75 (LC si l ≤ 400 mm), et 1,0 hors de ces cas.
   */
  function kc90(o) {
    const lc = o.type === 'LC' || o.type === 'LVL';
    if (o.h > 300) return { v: lc ? 1.75 : 1.5, why: 'AN 6.1.5 (4) : h > 300 mm' };
    if (o.continu) return { v: lc ? 1.5 : 1.25, why: '§6.1.5 (4) appui continu' };
    if (o.l1 != null && o.l1 >= 2 * o.h) {
      if (lc) return o.l != null && o.l > 400 ? { v: 1, why: '§6.1.5 (4) : LC avec l > 400 mm' } : { v: 1.75, why: '§6.1.5 (4) appuis discrets, LC, l ≤ 400 mm' };
      return { v: 1.5, why: '§6.1.5 (4) appuis discrets, massif' };
    }
    return { v: o.kc90 != null ? o.kc90 : 1, why: o.kc90 != null ? 'valeur imposée' : '§6.1.5 (1) : 1,0 par défaut' };
  }

  /**
   * Compression transversale — (6.3), (6.4) : σ_c,90,d = F/(b·l_ef) ≤ k_c,90·f_c,90,d,
   * l_ef = l + min(30 ; a ; l ; l₁/2) de chaque côté libre.
   * p = { F, b, l, h, ext: [c1, c2] (longueurs de débord disponibles de chaque côté, null = bord), fc90k, kmod, gammaM, type, continu, l1 }
   */
  function compressionPerp(p) {
    const add = (c) => (c == null ? 0 : Math.min(30, c, p.l, p.l1 != null ? p.l1 / 2 : Infinity));
    const ext = p.ext || [Infinity, Infinity];
    const lef = p.l + add(ext[0]) + add(ext[1]);
    const k = kc90(p);
    const fd = p.fc90k * p.kmod / p.gammaM;
    const sig = Math.abs(p.F) / (p.b * lef);
    return V({
      id: 'bois.compressionTransversale', titre: 'Compression perpendiculaire au fil', clause: 'EN 1995-1-1 §6.1.5 (6.3)–(6.4) + AN',
      formule: 'σ_c,90,d = F_c,90,d/(b·l_ef) ≤ k_c,90·f_c,90,d',
      valeurs: { F: val(p.F, 'N'), b: val(p.b, 'mm'), lef: val(lef, 'mm', 'longueur efficace'), sigma: val(sig, 'MPa'), kc90: val(k.v, '', k.why), fd: val(fd, 'MPa', 'f_c,90,d') },
      resultat: val(k.v * fd, 'MPa'), sollicitation: val(sig, 'MPa'), niveau: 'synthese'
    });
  }

  /** Résistance en compression oblique — (6.16). */
  function fcAlpha(fc0, fc90, kc, alphaDeg) {
    const a = rad(alphaDeg);
    return fc0 / (fc0 / (kc * fc90) * Math.sin(a) ** 2 + Math.cos(a) ** 2);
  }
  /** Vérification en compression oblique — (6.16). p = { F, A, alpha, fc0k, fc90k, kc90, kmod, gammaM } */
  function compressionOblique(p) {
    const fc0d = p.fc0k * p.kmod / p.gammaM, fc90d = p.fc90k * p.kmod / p.gammaM;
    const fd = fcAlpha(fc0d, fc90d, p.kc90 || 1, p.alpha);
    const sig = Math.abs(p.F) / p.A;
    return V({
      id: 'bois.compressionOblique', titre: 'Compression oblique par rapport au fil', clause: 'EN 1995-1-1 §6.2.2 (6.16)',
      formule: 'σ_c,α,d ≤ f_c,0,d / ( f_c,0,d/(k_c,90·f_c,90,d)·sin²α + cos²α )',
      valeurs: { alpha: val(p.alpha, '°'), A: val(p.A, 'mm²'), sigma: val(sig, 'MPa'), fc0d: val(fc0d, 'MPa'), fc90d: val(fc90d, 'MPa'), kc90: val(p.kc90 || 1, '') },
      resultat: val(fd, 'MPa'), sollicitation: val(sig, 'MPa'), niveau: 'synthese'
    });
  }

  /**
   * k_cr — AN 6.1.7 : classe 1 : 0,67 pour le massif dont une dimension > 150 mm, 1 sinon ;
   * classe 2 : idem + 0,67 pour le lamellé-collé si G_k/(G_k + ΣQ_k) ≥ 0,7 ; classe 3 : 0,67.
   */
  function kcrAN(o) {
    if (o.sc === 3) return 0.67;
    if (o.type !== 'LC' && Math.max(o.b, o.h) > 150) return 0.67;
    if (o.sc === 2 && o.type === 'LC' && o.gRatio != null && o.gRatio >= 0.7) return 0.67;
    return 1;
  }

  /**
   * Entaille côté appui (poutre entaillée en sous-face) — (6.60)–(6.62).
   * p = { V, b, h, hef, x, i (pente de l'entaille, 0 si droite), type: 'massif'|'LC'|'LVL', kcr, fvk, kmod, gammaM }
   */
  function notch(p) {
    const kn = p.type === 'LVL' ? 4.5 : p.type === 'LC' ? 6.5 : 5;
    const a = p.hef / p.h;
    const i = p.i || 0;
    const kv = Math.min(1, kn * (1 + 1.1 * Math.pow(i, 1.5) / Math.sqrt(p.h)) /
      (Math.sqrt(p.h) * (Math.sqrt(a * (1 - a)) + 0.8 * p.x / p.h * Math.sqrt(1 / a - a * a))));
    const tau = 1.5 * Math.abs(p.V) / (p.b * p.kcr * p.hef);
    const fvd = p.fvk * p.kmod / p.gammaM;
    return V({
      id: 'bois.entaille', titre: 'Entaille à l\'appui — cisaillement', clause: 'EN 1995-1-1 §6.5.2 (6.60)–(6.62)',
      formule: 'τ_d = 1,5·V/(b_ef·h_ef) ≤ k_v·f_v,d ; k_v = min(1 ; k_n(1 + 1,1·i^1,5/√h) / (√h·(√(α(1−α)) + 0,8·x/h·√(1/α − α²))))',
      valeurs: { kn: val(kn, ''), alpha: val(a, '', 'h_ef/h'), x: val(p.x, 'mm'), i: val(i, ''), kv: val(kv, ''), kcr: val(p.kcr, ''), tau: val(tau, 'MPa'), fvd: val(fvd, 'MPa') },
      resultat: val(kv * fvd, 'MPa'), sollicitation: val(tau, 'MPa'), niveau: 'synthese',
      note: p.x > p.hef ? 'AN 6.5.2 : x > h_ef, une justification particulière en flexion est nécessaire.' : ''
    });
  }
  /** Effort de traction transversale à reprendre par un renfort d'entaille — Manuel du bois lamellé vol. 3, tab. XI-2. */
  function notchTension(Vd, alpha) {
    const u = 1 - alpha;
    return V({
      id: 'bois.entaille.traction', titre: 'Effort de traction perpendiculaire à reprendre par le renfort', clause: 'Manuel du bois lamellé vol. 3, tab. XI-2',
      formule: 'F_t,90,d = 1,3·V_d·[3(1 − α)² − 2(1 − α)³]', valeurs: { V: val(Vd, 'N'), alpha: val(alpha, '') },
      resultat: val(1.3 * Math.abs(Vd) * (3 * u * u - 2 * u * u * u), 'N'), statut: 'info'
    });
  }

  /**
   * Appui renforcé par vis entièrement filetées — Manuel du bois lamellé vol. 3, tab. IX-14 :
   * R_c,90,d = min( k_c,90·b·l_ef,1·f_c,90,d + n·R_d ; b·l_ef,2·f_c,90,d ),
   * l_ef,1 = longueur d'appui efficace (EC5), l_ef,2 = longueur efficace au niveau des pointes des vis.
   * p = { b, lef1, lef2, kc90, fc90d, n, Rd (résistance de calcul d'une vis), F }
   */
  function reinforcedSupport(p) {
    const r1 = p.kc90 * p.b * p.lef1 * p.fc90d + p.n * p.Rd;
    const r2 = p.b * p.lef2 * p.fc90d;
    return V({
      id: 'bois.appuiRenforce', titre: 'Compression transversale de l\'appui renforcé par vis', clause: 'Manuel du bois lamellé vol. 3, tab. IX-14',
      formule: 'R_c,90,d = min(k_c,90·b·l_ef,1·f_c,90,d + n·R_d ; b·l_ef,2·f_c,90,d)',
      valeurs: { b: val(p.b, 'mm'), lef1: val(p.lef1, 'mm'), lef2: val(p.lef2, 'mm'), kc90: val(p.kc90, ''), fc90d: val(p.fc90d, 'MPa'), n: val(p.n, ''), Rd: val(p.Rd, 'N'), r1: val(r1, 'N'), r2: val(r2, 'N') },
      resultat: val(Math.min(r1, r2), 'N'), sollicitation: p.F != null ? val(p.F, 'N') : undefined, niveau: 'synthese'
    });
  }

  /**
   * Tige filetée collée — arrachement (tab. XVI-24) et traction de l'acier (tab. XVI-23), Manuel du bois lamellé :
   * R_ax,k = π·(d + 1)·l_ad·f_k1,k·κ₁·k₁ ; R_t,k = 0,6·f_ub·A_s.
   */
  function gluedRod(p) {
    const Rax = Math.PI * (p.d + 1) * p.lad * p.fk1k * (p.kappa1 || 1) * (p.k1 || 1);
    const Rt = 0.6 * p.fub * p.As;
    const Rd = Math.min(Rt / (p.gammaM2 || 1.25), Rax * p.kmod / p.gammaM);
    return V({
      id: 'bois.tigeCollee', titre: 'Tige filetée collée — résistance axiale', clause: 'Manuel du bois lamellé vol. 3, tab. XVI-23 et XVI-24',
      formule: 'R_ax,d = min(0,6·f_ub·A_s/γ_M2 ; k_mod·π·(d+1)·l_ad·f_k1,k·κ₁·k₁/γ_M)',
      valeurs: { d: val(p.d, 'mm'), lad: val(p.lad, 'mm'), fk1k: val(p.fk1k, 'MPa'), kappa1: val(p.kappa1 || 1, ''), Rax: val(Rax, 'N'), Rt: val(Rt, 'N') },
      resultat: val(Rd, 'N'), statut: 'info'
    });
  }

  /**
   * Réservation dans une poutre — traction transversale au bord (CEN/TC250/SC5 N300 §6.6 ; Manuel du bois lamellé
   * vol. 2 tab. XII-2, exemple 15 du vol. 3) :
   * F_t,V = V·h_d/(4h)·(3 − h_d²/h²) ; F_t,M = 0,008·M/h_r ; F_t,90,Rd = 0,5·l_t,90·k_t,90·b·f_t,90,d,
   * l_t,90 = 0,5·(h_d + h), k_t,90 = min(1 ; (450/h)^0,5).
   * p = { V, M, b, h, hd, hr, ft90k, kmod, gammaM }  (N, N·mm, mm)
   */
  function holeTension(p) {
    const FtV = Math.abs(p.V) * p.hd / (4 * p.h) * (3 - p.hd * p.hd / (p.h * p.h));
    const FtM = 0.008 * Math.abs(p.M) / p.hr;
    const Ft = FtV + FtM;
    const lt90 = 0.5 * (p.hd + p.h), kt90 = Math.min(1, Math.sqrt(450 / p.h));
    const ft90d = p.ft90k * p.kmod / p.gammaM;
    const R = 0.5 * lt90 * kt90 * p.b * ft90d;
    return V({
      id: 'bois.reservation', titre: 'Réservation — traction perpendiculaire au fil en bord de trou', clause: 'CEN/TC250/SC5 N300 §6.6 ; Manuel du bois lamellé vol. 2 tab. XII-2',
      formule: 'F_t,90,d = V·h_d/(4h)·(3 − h_d²/h²) + 0,008·M/h_r ≤ 0,5·l_t,90·k_t,90·b·f_t,90,d',
      valeurs: { FtV: val(FtV, 'N'), FtM: val(FtM, 'N'), lt90: val(lt90, 'mm'), kt90: val(kt90, ''), ft90d: val(ft90d, 'MPa'), hr: val(p.hr, 'mm', 'min(h_ro ; h_ru)') },
      resultat: val(R, 'N'), sollicitation: val(Ft, 'N'), niveau: 'synthese'
    });
  }

  /**
   * Zone d'apex des poutres à double décroissance, courbes et à inertie variable — (6.50), (6.54)–(6.59) :
   * σ_t,90,d = k_p·6·M_ap,d/(b·h_ap²) ≤ k_dis·k_vol·f_t,90,d ; k_vol = (V₀/V)^0,2, V₀ = 0,01 m³ ;
   * k_dis = 1,4 (double décroissance, courbe) ou 1,7 (inertie variable) ; k_p donné ou calculé (6.56)–(6.59).
   * p = { M, b, hap, kp?, alphaAp?, rin?, V (m³), kdis, ft90k, kmod, gammaM }
   */
  function apexTension(p) {
    let kp = p.kp;
    if (kp == null) {
      const t = Math.tan(rad(p.alphaAp || 0)), r = p.rin + 0.5 * p.hap;
      const k5 = 0.2 * t, k6 = 0.25 - 1.5 * t + 2.6 * t * t, k7 = 2.1 * t - 4 * t * t;
      kp = k5 + k6 * (p.hap / r) + k7 * (p.hap / r) ** 2;
    }
    const sig = kp * 6 * Math.abs(p.M) / (p.b * p.hap * p.hap);
    const kvol = Math.min(1, Math.pow(0.01 / p.V, 0.2));
    const ft90d = p.ft90k * p.kmod / p.gammaM;
    return V({
      id: 'bois.apex', titre: "Traction perpendiculaire au fil dans la zone d'apex", clause: 'EN 1995-1-1 §6.4.3 (6.50), (6.51), (6.54)–(6.59)',
      formule: 'σ_t,90,d = k_p·6·M_ap,d/(b·h_ap²) ≤ k_dis·k_vol·f_t,90,d',
      valeurs: { kp: val(kp, ''), sigma: val(sig, 'MPa'), kvol: val(kvol, '', 'k_vol = (V₀/V)^0,2'), kdis: val(p.kdis, ''), ft90d: val(ft90d, 'MPa') },
      resultat: val(p.kdis * kvol * ft90d, 'MPa'), sollicitation: val(sig, 'MPa'), niveau: 'synthese'
    });
  }

  Object.assign(core, { kc90, compressionPerp, fcAlpha, compressionOblique, kcrAN, notch, notchTension, reinforcedSupport, gluedRod, holeTension, apexTension });
})();
