/* ==========================================================================
   Lignum · Assemblages · core — format unique d'une vérification
   Toutes les briques renvoient des objets Verification ; l'interface et la note
   de calcul lisent la même source.
     { id, titre, clause, formule, valeurs:{k:{v,unite,desc}}, resultat:{v,unite},
       sollicitation?:{v,unite}, taux?, statut:'ok'|'nok'|'info', niveau, sous? }
   Unités internes : N, mm, MPa (N/mm²), N·mm.
   ========================================================================== */
(function () {
  'use strict';
  const NS = (window.LignumAsm = window.LignumAsm || {});
  const core = (NS.core = NS.core || {});

  /** Crée une vérification ; calcule taux et statut si une sollicitation est fournie. */
  function V(o) {
    const v = {
      id: o.id, titre: o.titre, clause: o.clause || '', formule: o.formule || '',
      valeurs: o.valeurs || {}, resultat: o.resultat || null,
      niveau: o.niveau || 'detail', statut: 'info'
    };
    if (o.sollicitation) {
      v.sollicitation = o.sollicitation;
      const r = v.resultat ? v.resultat.v : NaN;
      v.taux = r > 0 ? Math.abs(o.sollicitation.v) / r : (Math.abs(o.sollicitation.v) > 0 ? Infinity : 0);
      v.statut = v.taux <= 1 + 1e-9 ? 'ok' : 'nok';
    }
    if (o.taux != null && !o.sollicitation) { v.taux = o.taux; v.statut = o.taux <= 1 + 1e-9 ? 'ok' : 'nok'; }
    if (o.statut) v.statut = o.statut;
    if (o.sous) v.sous = o.sous;
    if (o.note) v.note = o.note;
    return v;
  }
  /** Raccourci pour une valeur : val(12.3, 'MPa', 'portance locale') */
  const val = (v, unite, desc) => ({ v, unite: unite || '', desc: desc || '' });
  const rad = (deg) => deg * Math.PI / 180;
  const num = (x, d = 0) => { const n = typeof x === 'number' ? x : parseFloat(String(x).replace(',', '.')); return Number.isFinite(n) ? n : d; };
  /** Taux maximal d'une liste de vérifications (y compris les sous-vérifications). */
  function maxTaux(list) {
    let m = 0, gov = null;
    (list || []).forEach((v) => { if (v.taux != null && v.taux > m) { m = v.taux; gov = v; } });
    return { taux: m, gov };
  }

  Object.assign(core, { V, val, rad, num, maxTaux });
})();
