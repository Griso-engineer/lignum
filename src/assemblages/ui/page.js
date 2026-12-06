/* ==========================================================================
   Lignum · Assemblages · ui — catalogue des solutions et page de calcul
   Routes : #/assemblages (catalogue), #/assemblages/nouveau/<solution>,
            #/assemblages/calcul/<id du calcul enregistré>
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm, MD = NS.model, VW = NS.view, RP = NS.report;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (t) => (t == null ? '—' : Number.isFinite(t) ? Math.round(t * 100) + ' %' : '∞');
  const A = () => window.LignumApp;
  const D = () => window.LIGNUM_DATA;

  // ------------------------------------------------------------ miniatures 3D
  const thumbs = {};
  function thumb(s) {
    if (thumbs[s.id]) return thumbs[s.id];
    try {
      const g = s.build(MD.defaults(s));
      const img = VW.r3d.render(g.scene3d, { W: 260, H: 170, ss: 2, pad: 12, top: 8, flat: true, az: -35, el: 28, edge: 0.9 }).img;
      thumbs[s.id] = img;
    } catch (e) { thumbs[s.id] = ''; }
    return thumbs[s.id];
  }

  // ------------------------------------------------------------ état courant
  let cur = null;          // { itemId?, sol, repere, sc, params, combos }
  let res = null;

  // calculs enregistrés avec la version 1 du registre : identifiants renumérotés, solutions retirées signalées
  function migrateAll() {
    const db = A().db(); let changed = false;
    db.projects.forEach((p) => p.items.forEach((it) => {
      if (it.module !== 'assemblages' || !it.state || it.state.v >= 2) return;
      const old = it.state.sol;
      if (!MD.migrate(it.state)) { it.state.retire = old; it.summary = Object.assign({}, it.summary, { sol: 'Solution ' + old + ' retirée du catalogue', max: null }); }
      else if (it.summary && it.summary.sol) it.summary.sol = it.summary.sol.replace(old, it.state.sol);
      changed = true;
    }));
    if (changed) A().save();
  }
  function projectItems(solId) {
    const { p } = A().crumb();
    if (!p) return [];
    return p.items.filter((it) => it.module === 'assemblages' && !(it.state && it.state.retire) && (!solId || (it.state && it.state.sol === solId)));
  }

  // ======================================================================
  //  CATALOGUE
  // ======================================================================
  let filt = { q: '', mat: '', org: '' };
  function renderCatalogue(app) {
    const { p } = A().crumb();
    const mats = [...new Set(MD.SOLUTIONS.flatMap((s) => s.materiaux))];
    const orgs = [['boulon', 'Boulons'], ['broche', 'Broches'], ['vis', 'Vis'], ['pointe', 'Pointes'], ['ETA', 'Produits ETA'], ['bois', 'Bois / traditionnel']];
    app.innerHTML = `<div class="page asm-cat">
      <div class="block-head"><span class="num">03</span><h2>Assemblages</h2><p>Assemblages bois par typologie de nœud — NF EN 1995-1-1 + A1 + A2 et annexe nationale ; note de calcul Synthèse / Détaillé.${p ? ` Projet ouvert : <b style="color:var(--ink)">${esc(p.name)}</b>.` : ' Ouvrez un projet (onglet Projets) pour y ranger vos calculs.'}</p></div>
      <div class="asm-tools">
        <input type="search" id="asmQ" placeholder="Rechercher une solution (ex. broches, étrier, poteau traversant…)" value="${esc(filt.q)}">
        <div class="chips" id="asmMat"><button class="chip${filt.mat ? '' : ' on'}" data-mat="">Tous matériaux</button>${mats.map((m) => `<button class="chip${filt.mat === m ? ' on' : ''}" data-mat="${esc(m)}">${esc(m)}</button>`).join('')}</div>
        <div class="chips" id="asmOrg"><button class="chip${filt.org ? '' : ' on'}" data-org="">Tous organes</button>${orgs.map(([k, l]) => `<button class="chip${filt.org === k ? ' on' : ''}" data-org="${k}">${l}</button>`).join('')}</div>
        ${p ? `<button class="btn" id="asmNdcProj">NDC des assemblages du projet ↗</button>` : ''}
      </div>
      <div id="asmGroups"></div>
    </div>`;
    drawGroups();
    const q = document.getElementById('asmQ');
    q.addEventListener('input', () => { filt.q = q.value; drawGroups(); });
    app.querySelectorAll('[data-mat]').forEach((b) => b.addEventListener('click', () => { filt.mat = b.dataset.mat; renderCatalogue(app); }));
    app.querySelectorAll('[data-org]').forEach((b) => b.addEventListener('click', () => { filt.org = b.dataset.org; renderCatalogue(app); }));
    const nb = document.getElementById('asmNdcProj'); if (nb) nb.addEventListener('click', ndcProjet);
  }
  function match(s) {
    const q = filt.q.trim().toLowerCase();
    if (q && !(s.titre + ' ' + s.id + ' ' + s.materiaux.join(' ') + ' ' + s.organe + ' ' + (s.limites || '')).toLowerCase().includes(q)) return false;
    if (filt.mat && !s.materiaux.includes(filt.mat)) return false;
    if (filt.org && !(s.organe === filt.org || (filt.org === 'bois' && s.organe === 'bois') || (filt.org === 'boulon' && s.organe === 'tige'))) return false;
    return true;
  }
  function drawGroups() {
    const box = document.getElementById('asmGroups'); if (!box) return;
    let html = '';
    MD.GROUPES.forEach(([g, label]) => {
      const sols = MD.SOLUTIONS.filter((s) => s.groupe === g && match(s));
      if (!sols.length) return;
      html += `<details class="fold asm-group" open><summary><span><b>${g}</b>&nbsp;&nbsp;${esc(label)} <span class="muted" style="font-weight:500;font-size:13px">· ${sols.length} solution${sols.length > 1 ? 's' : ''}</span></span></summary><div class="asm-tiles">
        ${sols.map((s) => {
          const its = projectItems(s.id);
          return `<div class="asm-tile"><div class="asm-thumb" data-th="${s.id}"></div>
            <div class="asm-tile-b"><span class="asm-id">${s.id}</span><h3>${esc(s.titre)}</h3><p class="muted">${esc(s.materiaux.join(' · '))}</p>
            <a class="btn sm primary" href="#/assemblages/nouveau/${s.id}">Nouveau calcul</a>
            ${its.length ? `<ul class="asm-calcs">${its.map((it) => `<li><a href="#/assemblages/calcul/${it.id}">${esc(it.name)}</a> <span class="muted">${it.summary && it.summary.max != null ? pct(it.summary.max) : ''}</span></li>`).join('')}</ul>` : ''}</div></div>`;
        }).join('')}</div></details>`;
    });
    box.innerHTML = html || '<p class="empty">Aucune solution ne correspond à la recherche.</p>';
    // miniatures générées à la volée (moteur 3D, paramètres par défaut, caméra fixe, sans cote)
    const pend = [...box.querySelectorAll('[data-th]')];
    const step = () => {
      const el = pend.shift(); if (!el) return;
      const s = MD.solutionById(el.dataset.th), img = thumb(s);
      el.innerHTML = img ? `<img src="${img}" alt="" width="260" height="170">` : '';
      setTimeout(step, 0);
    };
    step();
  }

  // ======================================================================
  //  PAGE DE CALCUL
  // ======================================================================
  function openCalc(app, mode, key) {
    const db = A().db();
    if (mode === 'calcul') {
      let found = null;
      db.projects.forEach((p) => p.items.forEach((it) => { if (it.id === key) found = { p, it }; }));
      if (!found) { app.innerHTML = '<div class="page"><p class="empty">Calcul introuvable.</p></div>'; return; }
      db.current = { projectId: found.p.id, itemId: db.current && db.current.itemId };
      if (found.it.state && found.it.state.retire) { app.innerHTML = `<div class="page"><p class="empty">Ce calcul utilisait la solution ${esc(found.it.state.retire)}, retirée du catalogue des assemblages. Ses données restent dans le projet (export JSON).</p><p style="text-align:center"><a class="btn" href="#/assemblages">Retour au catalogue</a></p></div>`; return; }
      cur = JSON.parse(JSON.stringify(found.it.state)); cur.itemId = found.it.id;
      const s = MD.solutionById(cur.sol);
      cur.params = Object.assign(MD.defaults(s), cur.params);
    } else {
      const s = MD.solutionById(key);
      if (!s) { app.innerHTML = '<div class="page"><p class="empty">Solution inconnue.</p></div>'; return; }
      if (!cur || cur.itemId || cur.sol !== key) cur = { sol: key, repere: 'ASS-' + String(projectItems().length + 1).padStart(2, '0'), sc: 1, params: MD.defaults(s), combos: MD.defaultCombos(s) };
    }
    renderCalc(app);
  }

  function field(p, v) {
    const id = 'ap_' + p.k;
    let ctl;
    if (p.type === 'grade') {
      ctl = `<select data-k="${p.k}" id="${id}">${D().GROUPS.map(([g, ks]) => `<optgroup label="${esc(g)}">${ks.map((k) => `<option${k === v ? ' selected' : ''}>${k}</option>`).join('')}</optgroup>`).join('')}</select>`;
    } else if (p.type === 'sel') {
      ctl = `<select data-k="${p.k}" id="${id}">${p.options.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    } else {
      ctl = `<input data-k="${p.k}" id="${id}" type="${p.type === 'txt' ? 'text' : 'number'}" step="any" value="${esc(v)}">`;
    }
    return `<label class="field"><span>${esc(p.label)}${p.unite ? ` <span class="u">[${p.unite}]</span>` : ''}</span>${ctl}${p.hint ? `<span class="hint">${esc(p.hint)}</span>` : ''}</label>`;
  }

  function combosTable(s) {
    const durs = D().DURATIONS;
    return `<table class="grid asm-combos"><thead><tr><th class="rowh">Combinaison</th><th>Durée</th>${s.efforts.map((e) => `<th title="${esc(e.hint || '')}">${esc(e.label)}<br><small>${e.unite}</small></th>`).join('')}<th></th></tr></thead><tbody>
      ${cur.combos.map((c, i) => `<tr><td><input type="text" data-c="${i}" data-f="nom" value="${esc(c.nom)}" style="text-align:left;min-width:70px"></td>
        <td><select data-c="${i}" data-f="duree">${durs.map(([k, l]) => `<option value="${k}"${c.duree === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
        ${s.efforts.map((e) => `<td><input type="number" step="any" data-c="${i}" data-f="${e.k}" value="${esc(c[e.k])}"></td>`).join('')}
        <td>${cur.combos.length > 1 ? `<button class="btn ghost sm" data-del="${i}" title="Supprimer">✕</button>` : ''}</td></tr>`).join('')}
      </tbody></table><button class="btn sm" id="asmAddCombo" style="margin-top:8px">+ Combinaison</button>`;
  }

  function renderCalc(app) {
    const s = MD.solutionById(cur.sol);
    const groups = [...new Set(s.params.map((p) => p.groupe))];
    app.innerHTML = `<div class="page asm-calc">
      <div class="actionbar">
        <div class="grow"><span class="crumb"><a href="#/assemblages">Assemblages</a> › ${esc(s.groupe)} › <b>${esc(s.id)} ${esc(s.titre)}</b></span></div>
        <span id="asmVerdict"></span>
        <div class="btn-group"><button class="btn" id="asmSave">Enregistrer</button><button class="btn" id="asmDup">Dupliquer</button></div>
        <button class="btn primary" id="asmNdc">Note de calcul ↗</button>
      </div>
      <div class="asm-cols">
        <aside class="asm-form">
          <div class="fields" style="grid-template-columns:1fr 1fr">
            <label class="field"><span>Repère</span><input type="text" id="asmRep" value="${esc(cur.repere)}"></label>
            <label class="field"><span>Classe de service</span><select id="asmSc">${[1, 2, 3].map((k) => `<option value="${k}"${+cur.sc === k ? ' selected' : ''}>Classe ${k}</option>`).join('')}</select></label>
          </div>
          ${groups.map((g) => `<div class="sub-title">${esc(g)}</div><div class="fields" style="grid-template-columns:1fr 1fr">${s.params.filter((p) => p.groupe === g).map((p) => field(p, cur.params[p.k])).join('')}</div>`).join('')}
          <div class="sub-title">Efforts de calcul (ELU)</div>
          <div class="tbl-wrap" id="asmCombos">${combosTable(s)}</div>
          <p class="note">Domaine de validité : ${esc(s.limites || '')}</p>
        </aside>
        <section class="asm-views">
          <div class="asm-3d" id="asm3d"></div>
          <div class="asm-2d"><div><div class="sub-title" style="margin-top:6px">Face (cotes en mm)</div><div id="asmFace"></div></div><div><div class="sub-title" style="margin-top:6px">Coupe</div><div id="asmCoupe"></div></div></div>
        </section>
        <aside class="asm-res" id="asmRes"></aside>
      </div>
    </div>`;
    bindCalc(app, s);
    recompute(s);
  }

  let timer = null;
  function bindCalc(app, s) {
    app.querySelector('.asm-form').addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.k) cur.params[t.dataset.k] = t.type === 'number' ? t.value : t.value;
      else if (t.dataset.c != null) cur.combos[+t.dataset.c][t.dataset.f] = t.value;
      else if (t.id === 'asmRep') cur.repere = t.value;
      else if (t.id === 'asmSc') cur.sc = +t.value;
      clearTimeout(timer); timer = setTimeout(() => recompute(s), 120);
    });
    app.querySelector('.asm-form').addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') { clearTimeout(timer); recompute(s); } });
    app.querySelector('.asm-form').addEventListener('click', (e) => {
      const del = e.target.closest('[data-del]');
      if (del) { cur.combos.splice(+del.dataset.del, 1); document.getElementById('asmCombos').innerHTML = combosTable(s); recompute(s); }
      if (e.target.id === 'asmAddCombo') { const c = JSON.parse(JSON.stringify(cur.combos[cur.combos.length - 1])); c.nom = 'ELU ' + (cur.combos.length + 1); cur.combos.push(c); document.getElementById('asmCombos').innerHTML = combosTable(s); recompute(s); }
    });
    app.querySelector('#asmSave').addEventListener('click', () => save(s, false));
    app.querySelector('#asmDup').addEventListener('click', () => save(s, true));
    app.querySelector('#asmNdc').addEventListener('click', () => ndc(s));
    app.querySelector('#asmRes').addEventListener('click', (e) => { const r = e.target.closest('.asm-v'); if (r && !e.target.closest('.asm-sous')) r.classList.toggle('open'); });
  }

  // vue 3D interactive : glisser pour tourner, double-clic pour revenir à la vue iso
  let view = { az: -35, el: 26 };
  function draw3d(ss) {
    const box = document.getElementById('asm3d'); if (!box || !cur._scene) return;
    const img = VW.r3d.render(cur._scene, { W: 620, H: 380, ss, flat: true, az: view.az, el: view.el, edge: 1 }).img;
    let el = box.querySelector('img');
    if (!el) { box.innerHTML = '<img alt="Vue 3D de l\'assemblage" style="width:100%;cursor:grab" draggable="false" title="Glisser pour tourner · double-clic : vue iso">'; el = box.querySelector('img'); bind3d(el); }
    el.src = img;
  }
  function bind3d(el) {
    let drag = null, raf = 0;
    el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, az: view.az, el: view.el }; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      view.az = drag.az + (e.clientX - drag.x) * 0.5;
      view.el = Math.max(-85, Math.min(85, drag.el + (e.clientY - drag.y) * 0.4));
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw3d(1); });
    });
    const end = () => { if (drag) { drag = null; el.style.cursor = 'grab'; draw3d(2); } };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => { view = { az: -35, el: 26 }; draw3d(2); });
  }

  function recompute(s) {
    let g;
    try {
      res = s.run(cur.params, cur.combos, { sc: cur.sc });
      g = s.build(cur.params);
    } catch (err) {
      document.getElementById('asmRes').innerHTML = `<p class="note warn">Calcul impossible : ${esc(err.message)}</p>`;
      return;
    }
    cur._img3d = VW.r3d.render(g.scene3d, { W: 620, H: 380, ss: 2, flat: true, az: -35, el: 26, edge: 1 }).img;   // vue fixe pour la note
    cur._scene = g.scene3d;
    draw3d(2);
    cur._face = VW.face(g.plan, res, { W: 520, H: 360 });
    cur._coupe = VW.coupe(g.scene3d, { W: 220, H: 360 });
    document.getElementById('asmFace').innerHTML = cur._face;
    document.getElementById('asmCoupe').innerHTML = cur._coupe;
    const sm = RP.summary(res);
    document.getElementById('asmVerdict').innerHTML = `<span class="verdict ${sm.ok ? 'ok' : 'ko'}">${pct(sm.taux)} <small>${sm.ok ? 'vérifié' : 'non vérifié'}</small></span>`;
    const bar = (t) => `<div class="bar"><i class="${!(t <= 1) ? 'ko' : t > 0.9 ? 'hi' : ''}" style="width:${Math.min(100, (Number.isFinite(t) ? t : 1) * 100)}%"></i></div>`;
    const item = (v, depth) => `<div class="asm-v${v.statut === 'nok' ? ' nok' : ''}${depth ? ' asm-sous' : ''}">
      <div class="asm-v-h"><span class="asm-v-t">${esc(v.titre)}</span><span class="ratio">${v.taux != null ? pct(v.taux) : ''}</span></div>
      ${v.taux != null ? bar(v.taux) : ''}<div class="asm-v-d"><div class="muted" style="font-size:11.5px">${esc(v.clause)}</div><div style="font-size:12px;margin:3px 0">${esc(v.formule)}</div>
      ${Object.keys(v.valeurs || {}).map((k) => { const x = v.valeurs[k]; const val = x.unite === 'N' ? (x.v / 1000).toFixed(2) + ' kN' : x.unite === 'N·mm' ? (x.v / 1e6).toFixed(3) + ' kN·m' : typeof x.v === 'number' ? (Math.round(x.v * 1000) / 1000).toLocaleString('fr-FR') + ' ' + x.unite : esc(x.v); return `<div class="asm-kv"><span>${esc(x.desc || k)}</span><b>${val}</b></div>`; }).join('')}
      ${v.note ? `<p class="note">${esc(v.note)}</p>` : ''}${(v.sous || []).map((x) => item(x, depth + 1)).join('')}</div></div>`;
    document.getElementById('asmRes').innerHTML = `<div class="sub-title" style="margin-top:0">Vérifications</div>${(res.verifs || []).map((v) => item(v, 0)).join('')}
      <p class="muted" style="font-size:12px;margin-top:10px">Cliquer sur une vérification pour afficher le détail (formule, valeurs, sous-vérifications).</p>`;
  }

  async function save(s, asCopy) {
    const app = A(), db = app.db();
    let { p } = app.crumb();
    if (!p) {
      const name = await app.modal('Enregistrer l\'assemblage', '<label class="field">Nom du nouveau projet<input type="text" id="mN" placeholder="ex. Frochot"></label>', [{ label: 'Annuler' }, { label: 'Créer et enregistrer', primary: true, value: (bg) => bg.querySelector('#mN').value.trim() }]);
      if (name == null) return;
      p = { id: app.uid(), name: name || 'Projet sans nom', created: Date.now(), items: [] };
      db.projects.push(p); db.current = { projectId: p.id, itemId: null };
    }
    const sm = RP.summary(res);
    const state = { v: 2, sol: cur.sol, repere: cur.repere, sc: cur.sc, params: cur.params, combos: cur.combos };
    let it = !asCopy && cur.itemId && p.items.find((x) => x.id === cur.itemId);
    if (!it) { it = { id: app.uid(), created: Date.now(), module: 'assemblages' }; p.items.push(it); if (asCopy) state.repere = cur.repere + ' (copie)'; }
    Object.assign(it, { module: 'assemblages', name: state.repere, state: JSON.parse(JSON.stringify(state)), updated: Date.now(),
      summary: { sol: s.id + ' ' + s.titre, max: sm.taux, critere: sm.gov ? sm.gov.titre : '' } });
    cur.itemId = it.id; cur.repere = state.repere;
    app.save(); app.toast('Enregistré dans « ' + p.name + ' »');
    if (location.hash !== '#/assemblages/calcul/' + it.id) location.hash = '#/assemblages/calcul/' + it.id;
  }

  function ndc(s) {
    const { p } = A().crumb();
    const a = { repere: cur.repere, solution: s, params: cur.params, combos: cur.combos, sc: cur.sc, res, img3d: cur._img3d, plan2d: cur._face, coupe: cur._coupe, project: p ? p.name : '' };
    window.LignumReport.openCustom({ name: cur.repere + ' ' + s.id, build: (opts) => RP.pages(a, opts) });
  }

  function ndcProjet() {
    const { p } = A().crumb(); if (!p) return;
    const list = projectItems().map((it) => {
      const s = MD.solutionById(it.state.sol), P = Object.assign(MD.defaults(s), it.state.params);
      const r = s.run(P, it.state.combos, { sc: it.state.sc }), g = s.build(P);
      return { repere: it.state.repere || it.name, solution: s, params: P, combos: it.state.combos, sc: it.state.sc, res: r,
        img3d: VW.r3d.render(g.scene3d, { W: 620, H: 380, ss: 2, flat: true, az: -35, el: 26 }).img, plan2d: VW.face(g.plan, r, { W: 520, H: 360 }), coupe: VW.coupe(g.scene3d, { W: 220, H: 360 }), project: p.name };
    });
    if (!list.length) { A().toast('Aucun assemblage enregistré dans ce projet.'); return; }
    window.LignumReport.openCustom({ name: 'Assemblages ' + p.name, build: (opts) => RP.projectPages(list, opts) });
  }

  // ---------------------------------------------------------------- route
  window.LignumViews = window.LignumViews || {};
  window.LignumViews.assemblages = function (app, segs) {
    migrateAll();
    if (segs && segs[0] === 'nouveau' && segs[1]) return openCalc(app, 'nouveau', segs[1]);
    if (segs && segs[0] === 'calcul' && segs[1]) return openCalc(app, 'calcul', segs[1]);
    return renderCatalogue(app);
  };
})();
