/* ==========================================================================
   Lignum · Assemblages · core — capacité latérale par organe (Johansen)
   NF EN 1995-1-1 §8.2.2 (8.6)–(8.8) bois-bois et bois-panneau,
   §8.2.3 (8.9)–(8.13) bois-métal, effet de corde plafonné §8.2.2 (2).
   Résultats par plan de cisaillement et par organe, valeurs caractéristiques [N].
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val } = core;

  /** Plafond de l'effet de corde, en fraction de la partie Johansen — §8.2.2 (2). */
  const ROPE = { pointeRonde: 0.15, pointeCarree: 0.25, pointeAutre: 0.50, vis: 1.00, boulon: 0.25, broche: 0 };
  function ropeLimit(organe, o) {
    if (organe === 'pointe') return o && o.square ? ROPE.pointeCarree : o && o.profiled ? ROPE.pointeAutre : ROPE.pointeRonde;
    return ROPE[organe] != null ? ROPE[organe] : 0;
  }
  /** Partie Johansen + Fax/4 plafonnée. */
  function withRope(joh, Fax, lim) {
    const rope = Math.min((Fax || 0) / 4, lim * joh);
    return { v: joh + rope, joh, rope };
  }
  function pickMin(modes) {
    let m = modes[0];
    modes.forEach((x) => { if (x.v < m.v) m = x; });
    return m;
  }
  function modeVerifs(prefix, modes, gov) {
    return modes.map((m) => V({
      id: prefix + '.' + m.k, titre: 'Mode (' + m.k + ')' + (m.k === gov.k ? ' — déterminant' : ''),
      clause: m.clause, formule: m.f,
      valeurs: m.rope != null ? { joh: val(m.joh, 'N', 'partie Johansen'), corde: val(m.rope, 'N', 'effet de corde F_ax,Rk/4 plafonné') } : {},
      resultat: val(m.v, 'N'), statut: 'info'
    }));
  }

  /**
   * Bois-bois ou bois-panneau — (8.6) simple cisaillement, (8.7) double cisaillement.
   * p = { fh1, fh2, t1, t2, d, My, Fax, rope, double }
   */
  function timberTimber(p) {
    const { fh1, fh2, t1, t2, d, My } = p;
    const b = fh2 / fh1, Fax = p.Fax || 0, lim = p.rope || 0;
    const modes = [];
    const cl = p.double ? 'EN 1995-1-1 §8.2.2 (8.7)' : 'EN 1995-1-1 §8.2.2 (8.6)';
    if (!p.double) {
      modes.push({ k: 'a', v: fh1 * t1 * d, f: 'f_h,1,k·t_1·d', clause: cl });
      modes.push({ k: 'b', v: fh2 * t2 * d, f: 'f_h,2,k·t_2·d', clause: cl });
      const r = t2 / t1;
      const c = fh1 * t1 * d / (1 + b) * (Math.sqrt(b + 2 * b * b * (1 + r + r * r) + b ** 3 * r * r) - b * (1 + r));
      modes.push(Object.assign({ k: 'c', f: 'f_h,1,k·t_1·d/(1+β)·[√(β + 2β²(1 + t₂/t₁ + (t₂/t₁)²) + β³(t₂/t₁)²) − β(1 + t₂/t₁)] + F_ax,Rk/4', clause: cl }, withRope(c, Fax, lim)));
      const dd = 1.05 * fh1 * t1 * d / (2 + b) * (Math.sqrt(2 * b * (1 + b) + 4 * b * (2 + b) * My / (fh1 * d * t1 * t1)) - b);
      modes.push(Object.assign({ k: 'd', f: '1,05·f_h,1,k·t_1·d/(2+β)·[√(2β(1+β) + 4β(2+β)M_y,Rk/(f_h,1,k·d·t_1²)) − β] + F_ax,Rk/4', clause: cl }, withRope(dd, Fax, lim)));
      const e = 1.05 * fh1 * t2 * d / (1 + 2 * b) * (Math.sqrt(2 * b * b * (1 + b) + 4 * b * (1 + 2 * b) * My / (fh1 * d * t2 * t2)) - b);
      modes.push(Object.assign({ k: 'e', f: '1,05·f_h,1,k·t_2·d/(1+2β)·[√(2β²(1+β) + 4β(1+2β)M_y,Rk/(f_h,1,k·d·t_2²)) − β] + F_ax,Rk/4', clause: cl }, withRope(e, Fax, lim)));
      const f = 1.15 * Math.sqrt(2 * b / (1 + b)) * Math.sqrt(2 * My * fh1 * d);
      modes.push(Object.assign({ k: 'f', f: '1,15·√(2β/(1+β))·√(2·M_y,Rk·f_h,1,k·d) + F_ax,Rk/4', clause: cl }, withRope(f, Fax, lim)));
    } else {
      modes.push({ k: 'g', v: fh1 * t1 * d, f: 'f_h,1,k·t_1·d', clause: cl });
      modes.push({ k: 'h', v: 0.5 * fh2 * t2 * d, f: '0,5·f_h,2,k·t_2·d', clause: cl });
      const j = 1.05 * fh1 * t1 * d / (2 + b) * (Math.sqrt(2 * b * (1 + b) + 4 * b * (2 + b) * My / (fh1 * d * t1 * t1)) - b);
      modes.push(Object.assign({ k: 'j', f: '1,05·f_h,1,k·t_1·d/(2+β)·[√(2β(1+β) + 4β(2+β)M_y,Rk/(f_h,1,k·d·t_1²)) − β] + F_ax,Rk/4', clause: cl }, withRope(j, Fax, lim)));
      const k = 1.15 * Math.sqrt(2 * b / (1 + b)) * Math.sqrt(2 * My * fh1 * d);
      modes.push(Object.assign({ k: 'k', f: '1,15·√(2β/(1+β))·√(2·M_y,Rk·f_h,1,k·d) + F_ax,Rk/4', clause: cl }, withRope(k, Fax, lim)));
    }
    const gov = pickMin(modes);
    return V({
      id: p.double ? 'johansen.boisBois.double' : 'johansen.boisBois.simple',
      titre: 'Capacité résistante par plan de cisaillement et par organe — ' + (p.double ? 'double' : 'simple') + ' cisaillement (mode ' + gov.k + ')',
      clause: cl, formule: 'F_v,Rk = min(modes ' + modes.map((m) => m.k).join(', ') + ')',
      valeurs: {
        fh1: val(fh1, 'MPa', 'portance élément 1'), fh2: val(fh2, 'MPa', 'portance élément 2'), beta: val(b, '', 'β = f_h,2,k / f_h,1,k'),
        t1: val(t1, 'mm'), t2: val(t2, 'mm'), d: val(d, 'mm'), My: val(My, 'N·mm'), Fax: val(Fax, 'N', 'F_ax,Rk (effet de corde)')
      },
      resultat: val(gov.v, 'N'), statut: 'info', sous: modeVerifs('johansen.boisBois', modes, gov)
    });
  }

  /**
   * Bois-métal — §8.2.3. layout : 'simple' (plaque d'un côté, simple cisaillement),
   * 'central' (plaque centrale, double cisaillement), 'exterieur' (deux plaques extérieures, double cisaillement).
   * p = { fh, t1 (bois latéral ou pénétration), t2 (bois central), d, My, Fax, rope, tp (épaisseur plaque), layout }
   * Interpolation linéaire entre plaque mince (tp ≤ 0,5d) et épaisse (tp ≥ d) — §8.2.3 (1).
   */
  function steelTimber(p) {
    const { fh, d, My, layout } = p;
    const Fax = p.Fax || 0, lim = p.rope || 0;
    const t1 = p.t1, t2 = p.t2;
    const thin = [], thick = [];
    let cl;
    if (layout === 'simple') {
      cl = 'EN 1995-1-1 §8.2.3 (8.9)/(8.10)';
      thin.push({ k: 'a', v: 0.4 * fh * t1 * d, f: '0,4·f_h,k·t_1·d', clause: 'EN 1995-1-1 (8.9)' });
      thin.push(Object.assign({ k: 'b', f: '1,15·√(2·M_y,Rk·f_h,k·d) + F_ax,Rk/4', clause: 'EN 1995-1-1 (8.9)' }, withRope(1.15 * Math.sqrt(2 * My * fh * d), Fax, lim)));
      thick.push({ k: 'c', v: fh * t1 * d, f: 'f_h,k·t_1·d', clause: 'EN 1995-1-1 (8.10)' });
      thick.push(Object.assign({ k: 'd', f: 'f_h,k·t_1·d·[√(2 + 4M_y,Rk/(f_h,k·d·t_1²)) − 1] + F_ax,Rk/4', clause: 'EN 1995-1-1 (8.10)' },
        withRope(fh * t1 * d * (Math.sqrt(2 + 4 * My / (fh * d * t1 * t1)) - 1), Fax, lim)));
      thick.push(Object.assign({ k: 'e', f: '2,3·√(M_y,Rk·f_h,k·d) + F_ax,Rk/4', clause: 'EN 1995-1-1 (8.10)' }, withRope(2.3 * Math.sqrt(My * fh * d), Fax, lim)));
    } else if (layout === 'central') {
      cl = 'EN 1995-1-1 §8.2.3 (8.11)';
      const m = [];
      m.push({ k: 'f', v: fh * t1 * d, f: 'f_h,1,k·t_1·d', clause: cl });
      m.push(Object.assign({ k: 'g', f: 'f_h,1,k·t_1·d·[√(2 + 4M_y,Rk/(f_h,1,k·d·t_1²)) − 1] + F_ax,Rk/4', clause: cl },
        withRope(fh * t1 * d * (Math.sqrt(2 + 4 * My / (fh * d * t1 * t1)) - 1), Fax, lim)));
      m.push(Object.assign({ k: 'h', f: '2,3·√(M_y,Rk·f_h,1,k·d) + F_ax,Rk/4', clause: cl }, withRope(2.3 * Math.sqrt(My * fh * d), Fax, lim)));
      const gov = pickMin(m);
      return V({
        id: 'johansen.boisMetal.platCentral', titre: 'Capacité par plan de cisaillement — plaque métallique centrale, double cisaillement (mode ' + gov.k + ')',
        clause: cl, formule: 'F_v,Rk = min(f, g, h)',
        valeurs: { fh: val(fh, 'MPa'), t1: val(t1, 'mm', 'épaisseur du bois latéral'), d: val(d, 'mm'), My: val(My, 'N·mm'), Fax: val(Fax, 'N') },
        resultat: val(gov.v, 'N'), statut: 'info', sous: modeVerifs('johansen.boisMetal', m, gov)
      });
    } else {
      cl = 'EN 1995-1-1 §8.2.3 (8.12)/(8.13)';
      thin.push({ k: 'j', v: 0.5 * fh * t2 * d, f: '0,5·f_h,2,k·t_2·d', clause: 'EN 1995-1-1 (8.12)' });
      thin.push(Object.assign({ k: 'k', f: '1,15·√(2·M_y,Rk·f_h,2,k·d) + F_ax,Rk/4', clause: 'EN 1995-1-1 (8.12)' }, withRope(1.15 * Math.sqrt(2 * My * fh * d), Fax, lim)));
      thick.push({ k: 'l', v: 0.5 * fh * t2 * d, f: '0,5·f_h,2,k·t_2·d', clause: 'EN 1995-1-1 (8.13)' });
      thick.push(Object.assign({ k: 'm', f: '2,3·√(M_y,Rk·f_h,2,k·d) + F_ax,Rk/4', clause: 'EN 1995-1-1 (8.13)' }, withRope(2.3 * Math.sqrt(My * fh * d), Fax, lim)));
    }
    const gThin = pickMin(thin), gThick = pickMin(thick);
    const tp = p.tp;
    let v, kind;
    // p.plaque : 'auto' (défaut, §8.2.3 (1)) | 'mince' | 'epaisse' (choix imposé, à justifier : ex. plats insérés serrés)
    if (p.plaque === 'mince' || (p.plaque !== 'epaisse' && tp <= 0.5 * d)) { v = gThin.v; kind = 'mince'; }
    else if (p.plaque === 'epaisse' || tp >= d) { v = gThick.v; kind = 'épaisse'; }
    else { const w = (tp - 0.5 * d) / (0.5 * d); v = gThin.v + w * (gThick.v - gThin.v); kind = 'interpolée (w = ' + w.toFixed(2) + ')'; }
    const gov = kind === 'mince' ? gThin : kind === 'épaisse' ? gThick : (gThin.v < gThick.v ? gThin : gThick);
    return V({
      id: 'johansen.boisMetal.' + (layout === 'simple' ? 'simple' : 'platsExterieurs'),
      titre: 'Capacité par plan de cisaillement — bois-métal, plaque ' + kind + (layout === 'simple' ? ', simple cisaillement' : ', plaques extérieures, double cisaillement'),
      clause: cl, formule: tp > 0.5 * d && tp < d ? 'interpolation linéaire entre plaque mince (t ≤ 0,5d) et épaisse (t ≥ d) — §8.2.3 (1)' : 'F_v,Rk = min(modes)',
      valeurs: {
        fh: val(fh, 'MPa'), t1: val(layout === 'simple' ? t1 : t2, 'mm', layout === 'simple' ? 'épaisseur / pénétration du bois' : 'épaisseur du bois central'),
        d: val(d, 'mm'), My: val(My, 'N·mm'), tp: val(tp, 'mm', 'épaisseur de la plaque'), Fax: val(Fax, 'N'),
        mince: val(gThin.v, 'N', 'plaque mince (mode ' + gThin.k + ')'), epaisse: val(gThick.v, 'N', 'plaque épaisse (mode ' + gThick.k + ')')
      },
      resultat: val(v, 'N'), statut: 'info', sous: modeVerifs('johansen.boisMetal', thin.concat(thick), gov)
    });
  }

  /**
   * Plats multiples insérés : capacité d'UN organe, somme sur tous les plans — §8.1.3.
   * Chaque élément de bois extérieur (épaisseur t1, un plat d'un côté) suit (8.9)/(8.10) ;
   * chaque élément de bois intérieur (épaisseur t2, entre deux plats) suit (8.12)/(8.13)
   * pour ses deux plans. nPlats plats → 2 bois extérieurs et (nPlats − 1) bois intérieurs.
   * p = { fh, t1, t2, d, My, tp, nPlats, plaque, Fax, rope }
   */
  function multiplePlates(p) {
    const outer = steelTimber(Object.assign({}, p, { layout: 'simple' }));
    const inner = steelTimber(Object.assign({}, p, { layout: 'exterieur' }));
    const nIn = Math.max(0, (p.nPlats || 1) - 1);
    const R = 2 * outer.resultat.v + nIn * 2 * inner.resultat.v;
    return V({
      id: 'johansen.boisMetal.platsMultiples', titre: "Capacité d'un organe — " + (p.nPlats || 1) + ' plat(s) inséré(s), ' + (2 * (p.nPlats || 1)) + ' plans de cisaillement',
      clause: 'EN 1995-1-1 §8.1.3, (8.9)–(8.13)', formule: 'F_v,Rk,organe = 2·F_v,Rk,ext + 2·(n_plats − 1)·F_v,Rk,int',
      valeurs: {
        ext: val(outer.resultat.v, 'N', 'par plan, bois extérieur (t₁)'), int: val(inner.resultat.v, 'N', 'par plan, bois intérieur (t₂, entre deux plats)'),
        nPlats: val(p.nPlats || 1, '', 'nombre de plats')
      },
      resultat: val(R, 'N'), statut: 'info', sous: [outer, inner]
    });
  }

  Object.assign(core, { ROPE, ropeLimit, timberTimber, steelTimber, multiplePlates });
})();
