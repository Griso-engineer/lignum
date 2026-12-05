/* ==========================================================================
   Lignum · Assemblages · core — rigidités
   Module de glissement k_ser (tableau 7.1), k_u = 2/3·k_ser (§7.1 (4)),
   ×2 pour les assemblages acier-bois (§7.1 (3)) ; cumul de modes d'assemblage
   différents selon l'AN 8.1.2 (3).
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val } = core;

  /**
   * k_ser par plan de cisaillement et par organe — tableau 7.1.
   * organe : 'boulon' | 'broche' | 'vis' | 'pointePrepercee' | 'pointe' | 'agrafe' ; rhom1, rhom2 [kg/m³] ;
   * acierBois : true → ×2 avec ρ_m du bois (§7.1 (3)).
   */
  function kser(organe, d, rhom1, rhom2, acierBois) {
    const rm = acierBois ? rhom1 : Math.sqrt(rhom1 * (rhom2 || rhom1));      // §7.1 (2)
    let k, f;
    if (organe === 'pointe') { k = Math.pow(rm, 1.5) * Math.pow(d, 0.8) / 30; f = 'ρ_m^1,5·d^0,8/30'; }
    else if (organe === 'agrafe') { k = Math.pow(rm, 1.5) * Math.pow(d, 0.8) / 80; f = 'ρ_m^1,5·d^0,8/80'; }
    else { k = Math.pow(rm, 1.5) * d / 23; f = 'ρ_m^1,5·d/23'; }
    if (acierBois) k *= 2;
    return V({
      id: 'rigidite.kser', titre: 'Module de glissement par plan et par organe', clause: 'EN 1995-1-1 §7.1, tableau 7.1' + (acierBois ? ', §7.1 (3)' : ''),
      formule: 'k_ser = ' + f + (acierBois ? ' × 2 (acier-bois)' : ''), valeurs: { rhom: val(rm, 'kg/m³'), d: val(d, 'mm') },
      resultat: val(k, 'N/mm'), statut: 'info'
    });
  }
  /** Module instantané aux ELU — §7.1 (4). */
  function ku(kserV) { return 2 / 3 * kserV; }

  /**
   * AN 8.1.2 (3) : cumul des résistances de deux modes d'assemblage seulement si
   * 0,67 ≤ k₁/k₂ ≤ 1,5 ET |jeu₁ − jeu₂| ≤ 1 mm ; sinon seul le mode le plus rigide compte.
   * modes : [{ nom, k (N/mm), R (N), jeu (mm) }, …] (deux modes)
   */
  function cumulModes(modes) {
    const [m1, m2] = modes;
    const ratio = m1.k / m2.k, dj = Math.abs((m1.jeu || 0) - (m2.jeu || 0));
    const ok = ratio >= 0.67 && ratio <= 1.5 && dj <= 1;
    const stiff = m1.k >= m2.k ? m1 : m2;
    return V({
      id: 'rigidite.cumulAN', titre: "Cumul de modes d'assemblage différents", clause: 'NF EN 1995-1-1/NA, clause 8.1.2 (3)',
      formule: 'cumul si 0,67 ≤ k₁/k₂ ≤ 1,5 et Δjeu ≤ 1 mm, sinon mode le plus rigide seul',
      valeurs: { ratio: val(ratio, '', 'k₁/k₂'), djeu: val(dj, 'mm'), R1: val(m1.R, 'N', m1.nom), R2: val(m2.R, 'N', m2.nom) },
      resultat: val(ok ? m1.R + m2.R : stiff.R, 'N', ok ? 'cumul' : 'mode le plus rigide : ' + stiff.nom),
      statut: 'info', note: ok ? 'Cumul admis.' : 'Cumul refusé : seul « ' + stiff.nom + ' » est retenu.'
    });
  }

  Object.assign(core, { kser, ku, cumulModes });
})();
