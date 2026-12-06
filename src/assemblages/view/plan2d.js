/* ==========================================================================
   Lignum · Assemblages · view — vues 2D cotées (SVG)
   Face : pièces, plats, organes colorés selon leur taux, lignes de cote des entraxes
   et distances (en couleur d'accent celles qui ne passent pas). Coupe : empilement
   des épaisseurs (bois, plats, organes) au droit du groupe.
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm;
  const view = (NS.view = NS.view || {});
  const ACC = '#FE7C2B', INK = '#111110';
  const f0 = (x) => Math.round(x).toString();

  function bbox(pts) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }

  /**
   * Vue de face. plan = { pieces:[{poly,nom,grain,ghost}], plats:[{poly}], organes:[{x,y}], d } ;
   * res = résultat du moteur ({ organes:[{x,y,worst}], verifs }) ; opts = { W, H }
   */
  function face(plan, res, opts = {}) {
    const W = opts.W || 520, H = opts.H || 380, pad = 34;
    const all = [];
    plan.pieces.forEach((p) => all.push(...p.poly));
    plan.plats.forEach((p) => all.push(...p.poly));
    plan.organes.forEach((o) => all.push([o.x, o.y]));
    (plan.vis || []).forEach((l) => all.push([l.x0, l.y0], [l.x1, l.y1]));
    // cadrage resserré autour des organes et plats si les pièces sont très longues
    const focus = plan.organes.length || (plan.vis || []).length ? plan.organes.map((o) => [o.x, o.y]).concat(...plan.plats.map((p) => p.poly), ...(plan.vis || []).map((l) => [[l.x0, l.y0], [l.x1, l.y1]])) : all;
    let bb = bbox(focus.length ? focus : all);
    const m = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0, 200) * 0.45 + 60;
    bb = { x0: bb.x0 - m, x1: bb.x1 + m, y0: bb.y0 - m, y1: bb.y1 + m };
    const k = Math.min((W - 2 * pad) / (bb.x1 - bb.x0), (H - 2 * pad) / (bb.y1 - bb.y0));
    const X = (x) => pad + (x - bb.x0) * k + ((W - 2 * pad) - (bb.x1 - bb.x0) * k) / 2;
    const Y = (y) => H - pad - (y - bb.y0) * k - ((H - 2 * pad) - (bb.y1 - bb.y0) * k) / 2;
    const P = (poly) => poly.map((q) => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ');
    let s = `<svg class="asm-plan" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Vue de face cotée"><defs><clipPath id="clipF"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
      <pattern id="fil" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 4 H8" stroke="#c9c7c1" stroke-width=".6"/></pattern></defs><g clip-path="url(#clipF)">`;
    plan.pieces.forEach((p) => {
      s += `<polygon points="${P(p.poly)}" fill="${p.ghost ? '#f4f4f2' : '#EDEDED'}" stroke="${INK}" stroke-width="1.1"${p.ghost ? ' stroke-dasharray="5 3"' : ''}/>`;
    });
    plan.plats.forEach((p) => { s += `<polygon points="${P(p.poly)}" fill="${ACC}" fill-opacity="${p.cache ? '.08' : '.16'}" stroke="${ACC}" stroke-width="1.2"${p.cache ? ' stroke-dasharray="5 3"' : ''}/>`; });
    (plan.vis || []).forEach((l) => { s += `<line x1="${X(l.x0).toFixed(1)}" y1="${Y(l.y0).toFixed(1)}" x2="${X(l.x1).toFixed(1)}" y2="${Y(l.y1).toFixed(1)}" stroke="${ACC}" stroke-width="${Math.max(2, l.d * k).toFixed(1)}" stroke-linecap="round"/>`; });
    // organes
    const byXY = {};
    (res && res.organes || []).forEach((o) => { byXY[o.x.toFixed(1) + '/' + o.y.toFixed(1)] = o; });
    const r = Math.max(2.5, (plan.d || 10) / 2 * k);
    plan.organes.forEach((o, i) => {
      const q = byXY[o.x.toFixed(1) + '/' + o.y.toFixed(1)];
      const t = q && q.worst != null ? q.worst : null;
      const fill = t == null ? INK : t > 1 ? ACC : t > 0.9 ? '#f3a46b' : INK;
      s += `<circle cx="${X(o.x).toFixed(1)}" cy="${Y(o.y).toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" stroke="${fill}" stroke-width="1.4"/><circle cx="${X(o.x).toFixed(1)}" cy="${Y(o.y).toFixed(1)}" r="${(r * 0.38).toFixed(1)}" fill="${fill}"><title>Organe ${i + 1}${t != null ? ' — taux ' + Math.round(t * 100) + ' %' : ''}</title></circle>`;
    });
    // cotes : entraxes de la première file et entre files (repère des pièces non tourné : x / y)
    const sp = (res && res.verifs || []).filter((v) => v.id === 'groupe.espacements');
    const bad = new Set(); sp.forEach((v) => (v.sous || []).forEach((x) => { if (x.statut === 'nok') bad.add(x.id.split('.').pop()); }));
    if (plan.organes.length > 1) {
      const xs = [...new Set(plan.organes.map((o) => Math.round(o.x)))].sort((a, b) => a - b);
      const ys = [...new Set(plan.organes.map((o) => Math.round(o.y)))].sort((a, b) => a - b);
      const yTop = Math.max(...plan.organes.map((o) => o.y));
      const xRight = Math.max(...plan.organes.map((o) => o.x));
      const dim = (x1, y1, x2, y2, label, warn, vert) => {
        const c = warn ? ACC : '#6e6d69';
        const ox = vert ? 18 : 0, oy = vert ? 0 : -18;
        s += `<g stroke="${c}" stroke-width=".9" fill="${c}"><line x1="${X(x1) + ox}" y1="${Y(y1) + oy}" x2="${X(x2) + ox}" y2="${Y(y2) + oy}"/>
          <line x1="${X(x1) + ox - (vert ? 4 : 0)}" y1="${Y(y1) + oy - (vert ? 0 : 4)}" x2="${X(x1) + ox + (vert ? 4 : 0)}" y2="${Y(y1) + oy + (vert ? 0 : 4)}"/>
          <line x1="${X(x2) + ox - (vert ? 4 : 0)}" y1="${Y(y2) + oy - (vert ? 0 : 4)}" x2="${X(x2) + ox + (vert ? 4 : 0)}" y2="${Y(y2) + oy + (vert ? 0 : 4)}"/>
          <text x="${(X(x1) + X(x2)) / 2 + ox + (vert ? 6 : 0)}" y="${(Y(y1) + Y(y2)) / 2 + oy - (vert ? 0 : 4)}" font-size="10.5" font-family="Inter, sans-serif" font-weight="600" stroke="none" text-anchor="${vert ? 'start' : 'middle'}">${label}</text></g>`;
      };
      for (let i = 0; i < xs.length - 1 && i < 6; i++) dim(xs[i], yTop + 0, xs[i + 1], yTop, f0(xs[i + 1] - xs[i]), bad.has('a1'), false);
      for (let i = 0; i < ys.length - 1 && i < 6; i++) dim(xRight, ys[i], xRight, ys[i + 1], f0(ys[i + 1] - ys[i]), bad.has('a2'), true);
    }
    s += '</g>';
    if (bad.size) s += `<text x="${pad}" y="${H - 8}" font-size="11" font-family="Inter, sans-serif" font-weight="700" fill="${ACC}">Espacement(s) insuffisant(s) : ${[...bad].join(', ')}</text>`;
    return s + '</svg>';
  }

  /** Coupe schématique : épaisseurs (axe y 3D) et hauteurs au droit du groupe. */
  function coupe(scene3d, opts = {}) {
    const W = opts.W || 300, H = opts.H || 380, pad = 26;
    const items = [];
    (scene3d.oboxes || []).filter((b) => !b.xray).forEach((b) => {
      const zr = Math.abs(b.u[2]) * b.hu + Math.abs(b.w[2]) * b.hw;
      items.push({ y0: b.c[1] - b.hv, y1: b.c[1] + b.hv, z0: b.c[2] - Math.min(zr, 900), z1: b.c[2] + Math.min(zr, 900), steel: false });
    });
    (scene3d.boxes || []).forEach((b) => items.push({ y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, steel: true }));
    (scene3d.prisms || []).filter((p) => p.axis === 'y').slice(0, 40).forEach((p) => items.push({ y0: p.a0, y1: p.a1, z0: p.c[2] - p.r, z1: p.c[2] + p.r, pin: true }));
    if (!items.length) return '';
    const y0 = Math.min(...items.map((i) => i.y0)), y1 = Math.max(...items.map((i) => i.y1));
    const z0 = Math.min(...items.map((i) => i.z0)), z1 = Math.max(...items.map((i) => i.z1));
    const k = Math.min((W - 2 * pad) / Math.max(1, y1 - y0), (H - 2 * pad) / Math.max(1, z1 - z0));
    const X = (y) => W / 2 + (y - (y0 + y1) / 2) * k, Y = (z) => H / 2 - (z - (z0 + z1) / 2) * k;
    let s = `<svg class="asm-plan" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Coupe">`;
    items.filter((i) => !i.steel && !i.pin).forEach((i) => { s += `<rect x="${X(i.y0)}" y="${Y(i.z1)}" width="${(i.y1 - i.y0) * k}" height="${(i.z1 - i.z0) * k}" fill="#D6D6D6" stroke="${INK}" stroke-width="1"/>`; });
    items.filter((i) => i.steel).forEach((i) => { s += `<rect x="${X(i.y0)}" y="${Y(i.z1)}" width="${Math.max(1.5, (i.y1 - i.y0) * k)}" height="${(i.z1 - i.z0) * k}" fill="${ACC}" stroke="${ACC}" stroke-width=".8"/>`; });
    items.filter((i) => i.pin).forEach((i) => { s += `<rect x="${X(i.y0)}" y="${Y(i.z1)}" width="${(i.y1 - i.y0) * k}" height="${Math.max(1.5, (i.z1 - i.z0) * k)}" fill="${INK}" opacity=".55"/>`; });
    // cote d'épaisseur totale
    s += `<g stroke="#6e6d69" fill="#6e6d69" stroke-width=".9"><line x1="${X(y0)}" y1="${H - 10}" x2="${X(y1)}" y2="${H - 10}"/><text x="${W / 2}" y="${H - 14}" font-size="10.5" font-family="Inter, sans-serif" text-anchor="middle" stroke="none">${f0(y1 - y0)} mm</text></g>`;
    return s + '</svg>';
  }

  Object.assign(view, { face, coupe });
})();
