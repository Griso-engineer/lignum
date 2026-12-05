/* ==========================================================================
   Lignum · Assemblages · report — note de calcul (Synthèse / Détaillé)
   Lit les objets Verification produits par le moteur. Plan :
   1. hypothèses ; 2. géométrie (vues 2D, 3D) ; 3. efforts et repère ; 4. efforts par organe ;
   5. vérifications par mode de rupture ; 6. dispositions constructives (requis / réel) ;
   7. synthèse des taux. NDC projet : tableau récapitulatif des assemblages en tête.
   Export : système NDC de Lignum (js/report.js → PDF, Word, JPEG).
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm;
  const report = (NS.report = NS.report || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nf = (x, d = 2) => (typeof x === 'number' && Number.isFinite(x) ? x.toLocaleString('fr-FR', { maximumFractionDigits: d }) : esc(x));
  const pct = (t) => (t == null ? '—' : Number.isFinite(t) ? Math.round(t * 100) + ' %' : '∞');
  const st = (v) => (v.statut === 'ok' ? '<span class="rp-ok">OK</span>' : v.statut === 'nok' ? '<span class="rp-ko">Non vérifié</span>' : '<span style="color:#777">info</span>');
  /** Valeur affichée : N → kN, N·mm → kN·m, N/mm → kN/mm ; le reste tel quel. */
  function disp(v) {
    if (v.unite === 'N') return nf(v.v / 1000, 2) + ' kN';
    if (v.unite === 'N·mm') return nf(v.v / 1e6, 3) + ' kN·m';
    if (v.unite === 'N/mm') return nf(v.v / 1000, 2) + ' kN/mm';
    return nf(v.v, 3) + (v.unite ? ' ' + v.unite : '');
  }

  /** Taux maximal et critère d'un calcul. Les dispositions constructives (espacements) sont des
   *  contrôles de conformité : elles ne fixent le taux affiché que si elles ne sont pas respectées. */
  function summary(res) {
    let m = 0, gov = null;
    (res.verifs || []).forEach((v) => {
      if (v.statut === 'info' || v.taux == null) return;
      if (/espacements/.test(v.id) && v.statut !== 'nok') return;
      if (v.taux > m) { m = v.taux; gov = v; }
    });
    return { taux: m, gov, ok: (res.verifs || []).every((v) => v.statut !== 'nok') };
  }

  function verifBlock(v, detail, depth = 0) {
    const vals = Object.keys(v.valeurs || {}).map((k) => `<div><span>${esc(v.valeurs[k].desc || k)}</span><b>${disp(v.valeurs[k])}</b></div>`).join('');
    let h = `<tr class="${v.statut === 'nok' ? 'gov' : ''}"><td>${'&nbsp;'.repeat(depth * 3)}${esc(v.titre)}</td><td>${esc(v.clause)}</td><td class="num">${v.sollicitation ? disp(v.sollicitation) : ''}</td><td class="num">${v.resultat ? disp(v.resultat) : ''}</td><td class="num">${pct(v.taux)}</td><td>${st(v)}</td></tr>`;
    if (detail) {
      h += `<tr><td colspan="6" style="border-bottom:0;padding:1pt 4pt 6pt 14pt"><div class="f" style="font-size:7.8pt">${esc(v.formule)}</div>${vals ? `<div class="rp-calc" style="margin-top:2pt">${vals}</div>` : ''}${v.note ? `<div class="f" style="font-size:7.6pt;margin-top:2pt">${esc(v.note)}</div>` : ''}</td></tr>`;
      (v.sous || []).forEach((s) => { h += verifBlock(s, detail, depth + 1); });
    }
    return h;
  }

  /**
   * Pages d'un assemblage. a = { repere, solution, params, combos, sc, res, scene, plan, img3d, project }
   */
  function pages(a, opts) {
    const R = window.LignumReport, s = a.solution, detail = !!opts.detail;
    const sm = summary(a.res);
    let n = 0;
    const H2 = (t) => `<h2><span class="n">${++n}</span>${t}</h2>`;
    const head = (pg) => R.head({ name: a.repere + ' — ' + s.id, kind: 'Assemblage bois' }, a.project, pg);
    const pv = (p) => { const v = a.params[p.k]; const o = p.type === 'sel' && (p.options || []).find((x) => String(x[0]) === String(v)); return o ? o[1] : v; };
    const params = s.params.filter((p) => pv(p) !== '' && pv(p) != null).map((p) => `<div><span>${esc(p.label)}</span><b>${esc(pv(p))}${p.unite ? ' ' + p.unite : ''}</b></div>`).join('');
    const KM = window.LIGNUM_DATA.KMOD[a.sc || 1];
    const combosT = `<table><thead><tr><th>Combinaison</th><th>Durée</th><th class="num">k_mod</th>${s.efforts.map((e) => `<th class="num">${esc(e.label)} [${e.unite}]</th>`).join('')}</tr></thead><tbody>
      ${(a.combos || []).map((c) => `<tr><td>${esc(c.nom)}</td><td>${esc((window.LIGNUM_DATA.DURATIONS.find((d) => d[0] === c.duree) || ['', ''])[1])}</td><td class="num">${nf(KM[c.duree || 'MT'])}</td>${s.efforts.map((e) => `<td class="num">${nf(+c[e.k] || 0)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const org = (a.res.organes || []).filter((o) => o.F != null);
    const orgT = org.length ? `<table><thead><tr><th>Organe</th><th class="num">x [mm]</th><th class="num">y [mm]</th><th>Combinaison</th><th class="num">F_d [kN]</th><th class="num">R_d,ef [kN]</th><th>α au fil</th><th class="num">Taux</th></tr></thead><tbody>
      ${org.slice(0, detail ? 200 : 24).map((o, i) => `<tr${o.worst > 1 ? ' class="gov"' : ''}><td>${i + 1}</td><td class="num">${nf(o.x, 0)}</td><td class="num">${nf(o.y, 0)}</td><td>${esc(o.combo)}</td><td class="num">${nf(o.F / 1000)}</td><td class="num">${nf(o.Rd / 1000)}</td><td>${(o.alpha || []).map((x) => Math.round(x) + '°').join(' / ')}</td><td class="num">${pct(o.worst)}</td></tr>`).join('')}</tbody></table>
      ${!detail && org.length > 24 ? `<p class="f" style="font-size:7.6pt">… ${org.length - 24} autres organes (note détaillée).</p>` : ''}` : '<p class="f">Sans objet pour cette solution (vérification globale).</p>';
    const disp6 = (a.res.verifs || []).filter((v) => /espacements/.test(v.id));
    const dispT = disp6.length ? disp6.map((v) => `<h3>${esc(v.titre)}</h3><table><thead><tr><th>Grandeur</th><th class="num">Requis [mm]</th><th class="num">Réel [mm]</th><th>Statut</th></tr></thead><tbody>
      ${(v.sous || []).map((x) => `<tr${x.statut === 'nok' ? ' class="gov"' : ''}><td>${esc(x.titre)}</td><td class="num">${nf(x.valeurs.requis.v, 0)}</td><td class="num">${nf(x.valeurs.reel.v, 0)}</td><td>${st(x)}</td></tr>`).join('')}</tbody></table>${v.note ? `<p class="f" style="font-size:7.6pt">${esc(v.note)}</p>` : ''}`).join('') : '<p class="f">Dispositions propres à la solution : voir son domaine de validité.</p>';
    const synth = `<table><thead><tr><th>Vérification</th><th>Référence</th><th class="num">Taux</th><th>Statut</th></tr></thead><tbody>
      ${(a.res.verifs || []).filter((v) => v.taux != null || v.statut !== 'info').map((v) => `<tr${v === sm.gov ? ' class="gov"' : ''}><td>${esc(v.titre)}</td><td>${esc(v.clause)}</td><td class="num">${pct(v.taux)}</td><td>${st(v)}</td></tr>`).join('')}</tbody></table>`;

    let p1 = `<section class="rp-page">${head('p. 1')}
      <div class="rp-title"><h1>${esc(a.repere)} — ${esc(s.titre)}</h1><p>Assemblage ${esc(s.groupe)} · ${esc(s.id)} · classe de service ${a.sc || 1} · NF EN 1995-1-1 + A1 + A2 et AN, NF EN 1993-1-8 pour l'acier</p></div>
      ${H2('Hypothèses')}<div class="rp-kv">${params}<div><span>γ_M assemblages</span><b>1,30</b></div><div><span>γ_M2 acier</span><b>1,25</b></div></div>
      ${H2('Géométrie')}<div class="rp-fig" style="align-items:center">${a.img3d ? `<img src="${a.img3d}" style="width:62mm">` : ''}<div style="flex:1">${a.plan2d || ''}</div><div style="width:34mm">${a.coupe || ''}</div></div>
      ${H2('Efforts et repère')}<p style="font-size:8pt">Plan de l'assemblage (x horizontal, y vertical). Convention : N &gt; 0 en traction sauf mention ; efforts de calcul ELU saisis par combinaison, k_mod selon la classe de service et la durée.</p>${combosT}
      ${H2('Efforts par organe — combinaison dimensionnante')}${orgT}
    </section>`;
    let p2 = `<section class="rp-page">${head('p. 2')}
      ${H2('Vérifications par mode de rupture')}<table><thead><tr><th>Vérification</th><th>Référence</th><th class="num">Sollicitation</th><th class="num">Résistance</th><th class="num">Taux</th><th>Statut</th></tr></thead><tbody>
      ${(a.res.verifs || []).map((v) => verifBlock(v, detail)).join('')}</tbody></table>
      ${H2('Dispositions constructives')}${dispT}
      ${H2('Synthèse des taux')}${synth}
      <div class="rp-concl"><span>Conclusion — ${esc(a.repere)}</span><b class="${sm.ok ? 'rp-ok' : 'rp-ko'}">${sm.ok ? 'Vérifié' : 'Non vérifié'} — taux max. ${pct(sm.taux)}${sm.gov ? ' (' + esc(sm.gov.titre) + ')' : ''}</b></div>
      <p style="font-size:7.4pt;color:#555;margin-top:5pt">Domaine de validité : ${esc(s.limites || '')}</p>
    </section>`;
    return p1 + p2;
  }

  /** NDC projet : tableau des assemblages (repère, typologie, solution, taux max, critère) puis chaque note. */
  function projectPages(list, opts) {
    const R = window.LignumReport;
    const rows = list.map((a, i) => { const sm = summary(a.res); return `<tr${sm.ok ? '' : ' class="gov"'}><td>${esc(a.repere)}</td><td>${esc(a.solution.groupe)} — ${esc((window.LignumAsm.model.GROUPES.find((g) => g[0] === a.solution.groupe) || ['', ''])[1])}</td><td>${esc(a.solution.titre)}</td><td class="num">${pct(sm.taux)}</td><td>${esc(sm.gov ? sm.gov.titre : '—')}</td></tr>`; }).join('');
    const first = `<section class="rp-page">${R.head({ name: 'Assemblages', kind: 'Assemblages bois' }, list[0] && list[0].project, 'synthèse')}
      <div class="rp-title"><h1>Assemblages — synthèse du projet</h1><p>${list.length} assemblage${list.length > 1 ? 's' : ''} vérifié${list.length > 1 ? 's' : ''} selon NF EN 1995-1-1 + A1 + A2 et AN</p></div>
      <table><thead><tr><th>Repère</th><th>Typologie</th><th>Solution</th><th class="num">Taux max.</th><th>Critère dimensionnant</th></tr></thead><tbody>${rows}</tbody></table></section>`;
    return first + list.map((a) => pages(a, opts)).join('');
  }

  Object.assign(report, { pages, projectPages, summary });
})();
