/* ==========================================================================
   Lignum · Assemblages · view — vignettes du catalogue (#/assemblages)
   Même géométrie et même caméra isométrique que la vue 3D des fiches ; seul le rendu
   change (r3d, style « catalogue ») :
   - matière de chaque pièce (lamellé-collé, massif, CLT, LVL) déduite des paramètres ;
   - organes dessinés simplement : boulons avec rondelles et écrous, broches affleurantes,
     vis avec tête ; organes noyés dans le bois vus en transparence ;
   - appuis en gris et flèches d'effort (couleur d'accent) pour la sollicitation principale.
   Les vues des fiches de calcul ne passent pas par ce fichier.
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm, MD = NS.model, VW = NS.view;
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const UP = [0, 0, 1];

  /** Matière d'une pièce d'après son nom et les classes de bois saisies. */
  function matiere(s, P, nom) {
    if (s.groupe === 'I') return /couvre/i.test(nom) ? 'LVL' : 'CLT';
    let g = P.grade || P.grade1;
    if (/poteau/i.test(nom) && P.gradeC) g = P.gradeC;
    if (/moise|membrure/i.test(nom) && P.gradeM) g = P.gradeM;
    if (/pièce 2/i.test(nom) && P.grade2) g = P.grade2;
    if (P.type === 'LC' && !/^GL/.test(g || '')) return 'GL';
    return /LVL|kerto/i.test(g || '') ? 'LVL' : /^GL/.test(g || '') ? 'GL' : 'massif';
  }

  /** Point d'une pièce : su, sv, sw ∈ [−1 ; 1] sur ses axes (u : fil, v : épaisseur, w : hauteur dans le plan). */
  const pt = (b, su, sv, sw) => add(add(add(b.c, b.u, su * b.hu), b.v, sv * b.hv), b.w, sw * b.hw);
  /** Dessus d'une pièce horizontale (côté z positif de w). */
  const dessus = (b, su) => pt(b, su, 0, b.w[2] >= 0 ? 1 : -1);
  const dessous = (b, su) => pt(b, su, 0, b.w[2] >= 0 ? -1 : 1);

  /** Organes : rondelles et écrous des boulons, broches affleurantes, têtes de vis ; tiges noyées en transparence. */
  function organes(s, P, sc) {
    const org = P.organe || P.organeI || s.organe, out = [];
    sc.prisms.forEach((p) => {
      if (p.axis !== 'y') { out.push(Object.assign({}, p, { xray: true })); return; }
      const r = p.r, d = 2 * r;
      if (org === 'boulon' || org === 'tige') {
        // les tiges dépassent de 6 mm des faces : rondelle (2,5 mm) puis écrou / tête hexagonale (0,7d)
        const f0 = p.a0 + 6, f1 = p.a1 - 6, ew = 2.5, en = 0.7 * d;
        out.push(Object.assign({}, p, { a0: f0 - ew - en + 1, a1: f1 + ew + en - 1 }));
        [[f1, 1], [f0, -1]].forEach(([f, sg]) => {
          out.push({ c: p.c, r: r * 2.1, a0: Math.min(f, f + sg * ew), a1: Math.max(f, f + sg * ew), axis: 'y', n: 16, col: p.col });
          out.push({ c: p.c, r: r * 1.75, a0: Math.min(f + sg * ew, f + sg * (ew + en)), a1: Math.max(f + sg * ew, f + sg * (ew + en)), axis: 'y', n: 6, col: p.col });
        });
      } else if (org === 'broche') {
        // broche : tige lisse affleurant les faces du bois (les broches des fentes s'arrêtent à 4 mm des faces)
        out.push(Object.assign({}, p, { a0: p.a0 - 4.4, a1: p.a1 + 4.4, n: 14 }));
      } else {
        // pointes, vis latérales : tête plate côté a₁
        out.push(Object.assign({}, p));
        out.push({ c: p.c, r: r * 2, a0: p.a1 - 1, a1: p.a1 + 1.5, axis: 'y', n: 14, col: p.col });
      }
    });
    return out;
  }

  /** Appuis (gris) et flèches d'effort par solution, à partir des pièces nommées de la scène. */
  function sollicitations(s, P, sc) {
    const by = (re) => sc.oboxes.find((b) => re.test(b.nom || ''));
    const all = sc.oboxes.filter((b) => !b.xray);
    // longueur de flèche proportionnelle à la taille de la scène
    const ext = (i) => all.map((b) => [b.c[i] - Math.abs(b.u[i]) * b.hu - Math.abs(b.v[i]) * b.hv - Math.abs(b.w[i]) * b.hw, b.c[i] + Math.abs(b.u[i]) * b.hu + Math.abs(b.v[i]) * b.hv + Math.abs(b.w[i]) * b.hw]);
    const span = Math.max(...[0, 2].map((i) => { const e = ext(i); return Math.max(...e.map((x) => x[1])) - Math.min(...e.map((x) => x[0])); }));
    const L = Math.max(160, Math.min(520, 0.2 * span)), gap = 0.06 * L;
    const arrows = [], appuis = [];
    const down = (p) => arrows.push({ from: add(p, UP, L + gap), to: add(p, UP, gap) });
    const along = (p, dir, sens) => arrows.push(sens > 0 ? { from: add(p, dir, gap), to: add(p, dir, L + gap) } : { from: add(p, dir, L + gap), to: add(p, dir, gap) });
    const bloc = (x0, x1, z1, hy, hz = 140) => appuis.push({ x0, x1, y0: -hy, y1: hy, z0: z1 - hz, z1, col: 'appui' });
    const g = s.groupe;
    if (g === 'A') {
      const l = by(/gauche/i), r = by(/droite/i);
      // traction : chaque poutre tirée vers l'extérieur
      if (l) arrows.push({ from: add(pt(l, -1, 0, 0), l.u, -gap), to: add(pt(l, -1, 0, 0), l.u, -(L + gap)) });
      if (r) arrows.push({ from: add(pt(r, 1, 0, 0), r.u, gap), to: add(pt(r, 1, 0, 0), r.u, L + gap) });
    } else if (g === 'B') {
      const b = by(/^poutre$/i) || by(/moise avant/i); if (b) down(dessus(b, (0 - b.c[0]) / b.hu));
    } else if (g === 'C' || g === 'D') {
      sc.oboxes.filter((b) => /^poutre/i.test(b.nom || '')).forEach((b) => {
        const near = Math.sign(-b.c[0]) || -1;            // extrémité côté poteau
        down(dessus(b, near * 0.45));
      });
    } else if (g === 'E') {
      const b = by(/solive/i); if (b) down(dessus(b, -0.55));
    } else if (g === 'F') {
      const c = by(/poteau/i);
      if (c) {
        down(pt(c, 1, 0, 0));
        const zb = Math.min(...sc.boxes.map((x) => x.z0).concat([c.c[2] - c.hu]));
        bloc(-280, 280, zb, 260, 160);
      }
    } else if (g === 'G') {
      const a = by(/arbal/i), dg = by(/diagonale/i), e = by(/entrait/i);
      if (a) along(pt(a, 1, 0, 0), a.u, -1);              // compression vers le nœud
      else if (dg) along(pt(dg, 1, 0, 0), dg.u, 1);       // effort normal de la barre (traction par défaut)
      if (e) { const zb = e.c[2] - e.hw; bloc(-320, 60, zb, e.hv + 30, 130); }
    } else if (g === 'H') {
      if (s.id === 'H1') { const b = by(/^poutre$/i), ap = by(/appui/i); if (b) down(dessus(b, (0 - b.c[0]) / b.hu)); if (ap) ap.col = 'appui'; }
      else if (s.id === 'H2') {
        const n = by(/entaille/i), b = by(/^poutre$/i);
        if (n) { const zb = n.c[2] - n.hw, bot = b ? b.c[2] - b.hw : zb; bloc(-20, Math.min(160, 2 * n.hu), zb, n.hv + 30, zb - bot + 140); }   // appui (mur) sous la partie entaillée
        if (b) down(dessus(b, -0.75));
      } else if (s.id === 'H3') { const m = by(/membrure haute/i); if (m) down(dessus(m, 0)); }
      else if (s.id === 'H4') {
        const zb = Math.min(...sc.boxes.map((x) => x.z0)); arrows.push({ from: [0, 0, zb - gap], to: [0, 0, zb - gap - L] });
      }
    } else if (g === 'I') {
      const p1 = by(/panneau 1/i), p2 = by(/panneau 2/i);
      if (p1) arrows.push({ from: add(dessus(p1, 0.55), p1.v, -0.35 * p1.hv), to: add(dessus(p1, 0.55), p1.v, -0.35 * p1.hv + L) });
      if (p2) arrows.push({ from: add(dessus(p2, -0.55), p2.v, 0.35 * p2.hv), to: add(dessus(p2, -0.55), p2.v, 0.35 * p2.hv - L) });
    } else if (g === 'J') {
      const a = by(/pièce 2/i), b = by(/pièce 1/i);
      if (a) arrows.push({ from: add(pt(a, 1, 0, 0), a.u, gap), to: add(pt(a, 1, 0, 0), a.u, L + gap) });
      if (b) arrows.push({ from: add(pt(b, -1, 0, 0), b.u, -gap), to: add(pt(b, -1, 0, 0), b.u, -(L + gap)) });
    }
    return { arrows, appuis };
  }

  /** Pièces de bois jointives, de même direction et de même épaisseur (poutre entaillée, réservation) : repère commun,
   *  pour que lamelles et fil se poursuivent d'une pièce à l'autre (r3d efface aussi les arêtes communes). */
  function poutresUniques(list) {
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const wood = list.filter((b) => (b.col === 'bois' || !b.col) && !b.xray);
    const same = (a, b) => dot(a.u, b.u) > 0.999 && dot(a.w, b.w) > 0.999 && Math.abs(a.hv - b.hv) < 0.5 && Math.abs(dot(a.c, a.v) - dot(b.c, a.v)) < 0.5;
    const touch = (a, b) => [[a.u, a.hu, b.hu, b.hw], [a.w, a.hw, b.hw, b.hu]].every(([ax, ha, hb, hbo]) => {
      const db = Math.abs(dot(b.u, ax)) > 0.5 ? hb : hbo;
      return Math.abs(dot(a.c, ax) - dot(b.c, ax)) <= ha + db + 1;
    });
    const grp = wood.map((b, i) => i);
    const root = (i) => (grp[i] === i ? i : (grp[i] = root(grp[i])));
    wood.forEach((a, i) => wood.forEach((b, j) => { if (j > i && same(a, b) && touch(a, b)) grp[root(j)] = root(i); }));
    const refs = {};
    wood.forEach((b, i) => { const r = root(i), cur = refs[r]; if (!cur || b.hu * b.hw > cur.hu * cur.hw) refs[r] = b; });
    wood.forEach((b, i) => {
      const r = refs[root(i)];
      if (r === b) return;
      b.bloc = r.bloc = r.nom || 'bloc' + root(i);
      b.ref = r.c; b.refHw = r.hw;   // même orientation : dessus de la pièce de référence
    });
  }

  /** Vignette PNG (fond transparent) d'une solution, avec ses paramètres par défaut. */
  function vignette(s, opts = {}) {
    const P = MD.defaults(s), g = s.build(P), src = g.scene3d;
    const sc = {
      oboxes: (src.oboxes || []).map((b) => Object.assign({}, b, { mat: matiere(s, P, b.nom || '') }, /^appui/i.test(b.nom || '') ? { col: 'appui' } : {}, b.xray ? { col: 'organe' } : {})),
      boxes: (src.boxes || []).map((b) => Object.assign({}, b)),
      prisms: []
    };
    sc.prisms = organes(s, P, { prisms: src.prisms || [] });
    if (s.groupe === 'H') poutresUniques(sc.oboxes);   // renforts : une seule poutre décrite en plusieurs pièces
    const { arrows, appuis } = sollicitations(s, P, sc);
    sc.boxes.push(...appuis);
    const extra = []; arrows.forEach((a) => extra.push(a.from, a.to));
    return VW.r3d.render(sc, Object.assign({ W: 260, H: 170, ss: 2, pad: 14, top: 10, style: 'catalogue', az: -35, el: 28, edge: 0.65, arrows, extra }, opts)).img;
  }

  Object.assign(VW, { vignette, _vignette: { matiere, sollicitations } });
})();
