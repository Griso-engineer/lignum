/* ==========================================================================
   Lignum · Assemblages · core — tire-fonds (vis) chargés axialement
   NF EN 1995-1-1 §8.7.2 (A2) : (8.38)–(8.41), tableau 8.6.
   Flambement des vis comprimées : non traité par l'EC5 → méthode du Manuel du bois
   lamellé (Glulam Handbook vol. 3, tableau IX-15 ; Bejtka & Blass), citée comme telle.
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val, rad } = core;

  /**
   * Capacité caractéristique à l'arrachement d'une vis — (8.38)/(8.39) si 6 ≤ d ≤ 12 et 0,6 ≤ d1/d ≤ 0,75,
   * sinon (8.40a) avec f_ax,k et ρ_a de l'ETA / EN 14592.
   * p = { d, d1, lef, rhok, alpha (° vis / fil), n, fax_k?, rho_a? }
   */
  function withdrawal(p) {
    const a = rad(p.alpha == null ? 90 : p.alpha);
    const kd = Math.min(p.d / 8, 1);
    const den = 1.2 * Math.cos(a) ** 2 + Math.sin(a) ** 2;
    const n = p.n || 1, nef = Math.pow(n, 0.9);
    const std = p.fax_k == null && p.d >= 6 && p.d <= 12 && p.d1 / p.d >= 0.6 && p.d1 / p.d <= 0.75;
    let fax, F, clause, formule;
    if (std || p.fax_k == null) {
      fax = 0.52 * Math.pow(p.d, -0.5) * Math.pow(p.lef, -0.1) * Math.pow(p.rhok, 0.8);
      F = nef * fax * p.d * p.lef * kd / den;
      clause = 'EN 1995-1-1 §8.7.2 (4) (8.38)–(8.39)';
      formule = 'F_ax,α,Rk = n_ef·f_ax,k·d·l_ef·k_d / (1,2·cos²α + sin²α) ; f_ax,k = 0,52·d^−0,5·l_ef^−0,1·ρ_k^0,8 ; k_d = min(d/8 ; 1)';
    } else {
      fax = p.fax_k;
      F = nef * fax * p.d * p.lef / den * Math.pow(p.rhok / p.rho_a, 0.8);
      clause = 'EN 1995-1-1 §8.7.2 (5) (8.40a)';
      formule = 'F_ax,α,Rk = n_ef·f_ax,k·d·l_ef / (1,2·cos²α + sin²α)·(ρ_k/ρ_a)^0,8';
    }
    const notes = [];
    if ((p.alpha == null ? 90 : p.alpha) < 30) notes.push('α < 30° : hors domaine de (8.38).');
    if (p.lef < 6 * p.d) notes.push('l_ef < 6d : longueur de pénétration minimale non respectée (§8.7.2 (3)).');
    return V({
      id: 'vis.arrachement', titre: "Résistance à l'arrachement" + (n > 1 ? ' (groupe, n_ef = n^0,9)' : ' (une vis)'), clause, formule,
      valeurs: {
        d: val(p.d, 'mm'), d1: val(p.d1, 'mm'), lef: val(p.lef, 'mm', 'longueur filetée pénétrée'), rhok: val(p.rhok, 'kg/m³'),
        alpha: val(p.alpha == null ? 90 : p.alpha, '°', 'angle vis / fil'), fax: val(fax, 'MPa', 'f_ax,k'), kd: val(kd, ''), n: val(n, ''), nef: val(nef, '')
      },
      resultat: val(F, 'N'), statut: 'info', note: notes.join(' ')
    });
  }

  /** Traversée de la tête — (8.40b). p = { fhead_k, dh, rhok, rho_a, n } */
  function headPullThrough(p) {
    const nef = Math.pow(p.n || 1, 0.9);
    return V({
      id: 'vis.traversee', titre: 'Traversée de la tête', clause: 'EN 1995-1-1 §8.7.2 (6) (8.40b)',
      formule: 'F_ax,α,Rk = n_ef·f_head,k·d_h²·(ρ_k/ρ_a)^0,8',
      valeurs: { fhead: val(p.fhead_k, 'MPa', 'paramètre de traversée (ETA)'), dh: val(p.dh, 'mm'), rhok: val(p.rhok, 'kg/m³'), rho_a: val(p.rho_a, 'kg/m³'), nef: val(nef, '') },
      resultat: val(nef * p.fhead_k * p.dh * p.dh * Math.pow(p.rhok / p.rho_a, 0.8), 'N'), statut: 'info'
    });
  }

  /**
   * Résistance en traction de la vis — (8.40c) avec f_tens,k de l'ETA ; à défaut,
   * f_tens,k = 0,9·f_u·π·d1²/4 (Manuel du bois lamellé, tableau VII-10).
   */
  function tension(p) {
    const nef = Math.pow(p.n || 1, 0.9);
    const ftens = p.ftens_k != null ? p.ftens_k : 0.9 * p.fu * Math.PI * p.d1 * p.d1 / 4;
    return V({
      id: 'vis.traction', titre: 'Résistance en traction de la vis', clause: p.ftens_k != null ? 'EN 1995-1-1 §8.7.2 (7) (8.40c)' : 'EN 1995-1-1 (8.40c) ; f_tens,k : Manuel du bois lamellé vol. 3 tab. VII-10',
      formule: p.ftens_k != null ? 'F_t,Rk = n_ef·f_tens,k' : 'F_t,Rk = n_ef·0,9·f_u·π·d₁²/4',
      valeurs: { d1: val(p.d1, 'mm'), fu: val(p.fu || 0, 'MPa'), ftens: val(ftens, 'N', 'f_tens,k'), nef: val(nef, '') },
      resultat: val(nef * ftens, 'N'), statut: 'info'
    });
  }

  /**
   * Flambement d'une vis entièrement filetée comprimée — Manuel du bois lamellé vol. 3, tab. IX-15
   * (méthode Bejtka & Blass) : c_h = (0,19 + 0,012·d)·ρ_k ; N_cr = √(c_h·E_s·I_s) ;
   * λ = √(N_pl/N_cr) ; k = 0,5·[1 + 0,49·(λ − 0,2) + λ²] ; κ = 1/(k + √(k² − λ²)).
   * p = { d, d1, fy, rhok, Es = 210000, gammaM1 = 1 }
   */
  function screwBuckling(p) {
    const Es = p.Es || 210000;
    const ch = (0.19 + 0.012 * p.d) * p.rhok;
    const I = Math.PI * Math.pow(p.d1, 4) / 64;
    const Ncr = Math.sqrt(ch * Es * I);
    const Npl = p.fy * Math.PI * p.d1 * p.d1 / 4;
    const lam = Math.sqrt(Npl / Ncr);
    const k = 0.5 * (1 + 0.49 * (lam - 0.2) + lam * lam);
    const kap = Math.min(1, 1 / (k + Math.sqrt(k * k - lam * lam)));
    return V({
      id: 'vis.flambement', titre: "Flambement de la vis comprimée", clause: 'Manuel du bois lamellé vol. 3, tableau IX-15 (hors EC5)',
      formule: 'R_k = κ·N_pl ; N_cr = √(c_h·E_s·I_s) ; c_h = (0,19 + 0,012·d)·ρ_k ; courbe c (α = 0,49)',
      valeurs: {
        ch: val(ch, 'N/mm²', 'raideur latérale du bois'), I: val(I, 'mm⁴'), Ncr: val(Ncr, 'N'), Npl: val(Npl, 'N'),
        lambda: val(lam, ''), k: val(k, ''), kappa: val(kap, '')
      },
      resultat: val(kap * Npl, 'N'), statut: 'info'
    });
  }

  /**
   * Résistance de calcul axiale d'une vis : min(F_t,Rk/γ_M2 ; k_mod·F_ax,Rk/γ_M) — usage du Manuel du bois lamellé.
   */
  function axialDesign(p) {
    const parts = [p.withdrawal, p.tension].concat(p.extra || []);
    const wood = p.withdrawal.resultat.v * p.kmod / p.gammaM;
    const steel = p.tension.resultat.v / (p.gammaM2 || 1.25);
    const R = Math.min(wood, steel);
    return V({
      id: 'vis.axialeRd', titre: 'Résistance de calcul axiale', clause: 'EN 1995-1-1 §8.7.2, §2.4.3',
      formule: 'R_ax,d = min(k_mod·F_ax,Rk/γ_M ; F_t,Rk/γ_M2)',
      valeurs: { bois: val(wood, 'N', 'arrachement (calcul)'), acier: val(steel, 'N', 'traction (calcul)'), kmod: val(p.kmod, ''), gammaM: val(p.gammaM, ''), gammaM2: val(p.gammaM2 || 1.25, '') },
      resultat: val(R, 'N'), statut: 'info', sous: parts
    });
  }

  Object.assign(core, { withdrawal, headPullThrough, tension, screwBuckling, axialDesign });
})();
