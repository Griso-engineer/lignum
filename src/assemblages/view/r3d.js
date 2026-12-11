/* ==========================================================================
   Lignum · Assemblages · view — rendu 3D à tampon de profondeur (z-buffer).
   Repris de Firmitas (dépôt Griso-engineer/firmitas, js/r3d.js), adapté :
   + boîtes orientées (pièces inclinées : arbalétriers, diagonales, arcs) ;
   + rendu « à plat » deux tons pour les miniatures (faces supérieures #EDEDED,
     faces latérales #D6D6D6, trait noir, acier en couleur d'accent).
   Projection axonométrique fixe ; repère : x, y horizontaux, z vertical ; mm.
   ========================================================================== */
(function () {
  'use strict';
  // boîte orientée : centre c, axes unitaires u, v, w et demi-longueurs (hu, hv, hw)
  function oboxFaces(b) {
    const { c, u, v, w, hu, hv, hw } = b;
    const P = (su, sv, sw) => [0, 1, 2].map((k) => c[k] + su * hu * u[k] + sv * hv * v[k] + sw * hw * w[k]);
    const F = (pts, n, ax) => ({ v: pts, n, ax, box: b, col: b.col, id: b.id, mat: b.mat, xray: b.xray });
    const neg = (a) => a.map((x) => -x);
    return [
      F([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], w, 'w'), F([P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1)], neg(w), 'w'),
      F([P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], neg(v), 'v'), F([P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)], v, 'v'),
      F([P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)], neg(u), 'u'), F([P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], u, 'u')
    ];
  }
  function camera(az = -32, el = 24) {
    const a = az * Math.PI / 180, e = el * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
    return {
      p: (x, y, z) => { const xr = x * ca - y * sa, yr = x * sa + y * ca; return { u: xr, v: -(z * ce + yr * se), d: yr * ce - z * se }; },
      away: [sa * ce, ca * ce, -se]          // gradient de la profondeur : direction qui s'éloigne de l'observateur
    };
  }
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const LIGHT = (() => { const l = [-0.35, -0.55, 0.76]; const n = Math.hypot(...l); return l.map((v) => v / n); })();

  // ---------- primitives → faces (polygones convexes dans le monde, normale sortante) ----------
  function boxFaces(b) {
    const { x0, x1, y0, y1, z0, z1 } = b;
    const P = (x, y, z) => [x, y, z];
    return [
      { v: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], n: [0, 0, 1] },
      { v: [P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0)], n: [0, 0, -1] },
      { v: [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], n: [0, -1, 0] },
      { v: [P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0)], n: [0, 1, 0] },
      { v: [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], n: [-1, 0, 0] },
      { v: [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], n: [1, 0, 0] }
    ].map((f) => Object.assign(f, { col: b.col, id: b.id, xray: b.xray }));
  }
  // prisme à base polygonale régulière (n côtés) : axe 'x' | 'y' | 'z', centre c, rayon r, de a0 à a1 le long de l'axe
  function prismFaces(p) {
    const n = p.n || 6, { c, r, a0, a1, axis } = p;
    const ring = (a) => { const pts = []; for (let i = 0; i < n; i++) { const t = 2 * Math.PI * (i + 0.5) / n, u = r * Math.cos(t), w = r * Math.sin(t); pts.push(axis === 'z' ? [c[0] + u, c[1] + w, a] : axis === 'y' ? [c[0] + u, a, c[2] + w] : [a, c[1] + u, c[2] + w]); } return pts; };
    const A = ring(a0), B = ring(a1);
    const ax = axis === 'z' ? [0, 0, 1] : axis === 'y' ? [0, 1, 0] : [1, 0, 0];
    const faces = [{ v: A.slice().reverse(), n: ax.map((v) => -v) }, { v: B, n: ax }];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, t = 2 * Math.PI * (i + 1) / n;
      const u = Math.cos(t), w = Math.sin(t);
      const nn = axis === 'z' ? [u, w, 0] : axis === 'y' ? [u, 0, w] : [0, u, w];
      faces.push({ v: [A[i], A[j], B[j], B[i]], n: nn, smooth: n > 12 });
    }
    return faces.map((f) => Object.assign(f, { col: p.col, id: p.id, pin: true, xray: p.xray }));
  }

  // ---------- style « catalogue » (vignettes) ----------
  // Bois en aplats chauds à trois tons (dessus clair, face moyenne, côté foncé), contours fins bruns ;
  // matière lisible : lamelles (lamellé-collé), plis en tranche (CLT, LVL), fil discret (massif).
  // Acier gris métal, organes gris foncé, appuis gris neutre.
  const PAL = {
    bois: { top: [242, 224, 190], face: [226, 193, 146], side: [200, 160, 110], edge: [146, 108, 66] },
    acier: { top: [218, 222, 226], face: [178, 184, 190], side: [146, 153, 160], edge: [92, 99, 106] },
    organe: { top: [150, 157, 164], face: [116, 123, 130], side: [92, 99, 106], edge: [58, 64, 70] },
    appui: { top: [220, 220, 217], face: [192, 192, 188], side: [166, 166, 162], edge: [124, 124, 120] }
  };
  const frac = (x) => x - Math.floor(x);
  const mul = (c, m) => [Math.round(c[0] * m), Math.round(c[1] * m), Math.round(c[2] * m)];
  function catShade(f, cam, k) {
    const kind = f.pin || f.col === 'organe' ? 'organe' : f.col === 'appui' ? 'appui' : (f.col === 'bois' || !f.col) ? 'bois' : 'acier';
    const pal = PAL[kind], n = f.n;
    // ton selon l'orientation : dessus / face vue de front / côté
    const vx = -cam.away[0], vy = -cam.away[1], vh = Math.hypot(vx, vy) || 1;
    const hn = Math.hypot(n[0], n[1]) || 1;
    const tone = n[2] > 0.55 ? 'top' : (n[0] * vx + n[1] * vy) / (vh * hn) > 0.7 ? 'face' : 'side';
    const base = pal[tone];
    if (kind !== 'bois' || !f.box || f.xray) return { col: base, edge: pal.edge };
    const b = f.box, mat = b.mat || 'massif', tl = 1.05 / k;            // trait ≈ 1 px de la vignette
    const { u, v, w, hu, hv } = b, c = b.ref || b.c, hw = b.refHw || b.hw;   // repère commun aux pièces d'une même poutre
    const loc = (p) => { const r = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return [r[0] * u[0] + r[1] * u[1] + r[2] * u[2], r[0] * v[0] + r[1] * v[1] + r[2] * v[2], r[0] * w[0] + r[1] * w[1] + r[2] * w[2]]; };
    const line = (q, s, m) => (frac(q / s) < tl / s ? m : 1);
    let fn;
    if (f.ax === 'w') {
      // grandes faces (fil apparent) : fil discret, légèrement ondulé, le long de la pièce
      fn = (p) => { const [pu, pv] = loc(p); return mul(base, line(pv + 5 * Math.sin(pu / 160 + pv * 0.04), 24, 0.94)); };
    } else if (mat === 'GL') {
      const lam = 40;
      fn = (p) => { const pw = hw - loc(p)[2]; return mul(base, line(pw, lam, 0.84)); };   // lamelles comptées depuis le dessus
    } else if (mat === 'CLT' || mat === 'LVL') {
      const np = mat === 'CLT' ? Math.max(3, Math.round(2 * hw / 32) | 1) : Math.max(5, Math.round(2 * hw / Math.max(8, 3 / k)) | 1);
      const ep = 2 * hw / np, cross = (i) => (mat === 'CLT' ? i % 2 === 1 : i === (np - 1) / 2);
      fn = (p) => {
        const pw = loc(p)[2] + hw, i = Math.min(np - 1, Math.floor(pw / ep));
        // pli transversal : bois de bout sur les rives longitudinales, de fil sur les abouts (et inversement)
        const endGrain = (f.ax === 'v') === cross(i);
        return mul(base, (endGrain ? 0.9 : 1) * line(pw, ep, 0.8));
      };
    } else if (f.ax === 'v') {
      fn = (p) => { const [pu, , pw] = loc(p); return mul(base, line(pw + 8 * Math.sin(pu / 200 + pw * 0.02), 22, 0.93)); };
    } else {
      // bois massif en bout : cernes
      fn = (p) => { const [, pv, pw] = loc(p); return mul(base, line(Math.hypot(pv - 0.25 * hv, pw + 1.4 * hw), 13, 0.92)); };
    }
    return { col: fn, edge: pal.edge };
  }

  // ---------- rendu ----------
  function render(scene, opts = {}) {
    const W = opts.W || 560, H = opts.H || 360, SS = opts.ss || 2, pad = opts.pad == null ? 18 : opts.pad, top = opts.top == null ? 34 : opts.top;
    const cam = camera(opts.az, opts.el);
    const faces = [];
    (scene.boxes || []).forEach((b) => faces.push(...boxFaces(b)));
    (scene.prisms || []).forEach((p) => faces.push(...prismFaces(p)));
    (scene.oboxes || []).forEach((b) => faces.push(...oboxFaces(b)));
    // cadrage
    const pts = []; faces.forEach((f) => f.v.forEach((q) => pts.push(cam.p(q[0], q[1], q[2]))));
    (opts.extra || []).forEach((q) => pts.push(cam.p(q[0], q[1], q[2])));
    if (!pts.length) return { img: '', proj: () => ({ x: 0, y: 0 }), W, H };
    const umin = Math.min(...pts.map((q) => q.u)), umax = Math.max(...pts.map((q) => q.u)), vmin = Math.min(...pts.map((q) => q.v)), vmax = Math.max(...pts.map((q) => q.v));
    const k = Math.min((W - 2 * pad) / Math.max(1e-9, umax - umin), (H - top - pad) / Math.max(1e-9, vmax - vmin));
    const ox = (W - (umax - umin) * k) / 2 - umin * k, oy = top + (H - top - pad - (vmax - vmin) * k) / 2 - vmin * k;
    const proj = (x, y, z) => { const q = cam.p(x, y, z); return { x: ox + q.u * k, y: oy + q.v * k, d: q.d }; };
    const cw = W * SS, ch = H * SS;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(cw, ch), px = img.data;
    const zb = new Float32Array(cw * ch).fill(Infinity);
    const edgeW = opts.edge == null ? 1.1 * SS : opts.edge * SS;
    // col : couleur [r, g, b] ou fonction du point 3D (textures du style catalogue)
    const tri = (a, b, c, col) => {
      const minx = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))), maxx = Math.min(cw - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
      const miny = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))), maxy = Math.min(ch - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
      const den = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(den) < 1e-9) return;
      const fn = typeof col === 'function';
      for (let y = miny; y <= maxy; y++) {
        for (let x = minx; x <= maxx; x++) {
          const X = x + 0.5, Y = y + 0.5;
          const l1 = ((b.y - c.y) * (X - c.x) + (c.x - b.x) * (Y - c.y)) / den;
          const l2 = ((c.y - a.y) * (X - c.x) + (a.x - c.x) * (Y - c.y)) / den;
          const l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const d = l1 * a.d + l2 * b.d + l3 * c.d, i = y * cw + x;
          if (d < zb[i]) {
            zb[i] = d; const o = i * 4;
            const cc = fn ? col([0, 1, 2].map((k) => l1 * a.q[k] + l2 * b.q[k] + l3 * c.q[k])) : col;
            px[o] = cc[0]; px[o + 1] = cc[1]; px[o + 2] = cc[2]; px[o + 3] = 255;
          }
        }
      }
    };
    const line = (a, b, col) => {
      const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(len)), hw = edgeW / 2;
      for (let s = 0; s <= n; s++) {
        const t = s / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, d = a.d + (b.d - a.d) * t;
        for (let yy = Math.floor(y - hw); yy <= Math.ceil(y + hw); yy++) for (let xx = Math.floor(x - hw); xx <= Math.ceil(x + hw); xx++) {
          if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue;
          const i = yy * cw + xx;
          if (d <= zb[i] + opts.bias) { const o = i * 4; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255; }
        }
      }
    };
    opts.bias = opts.bias == null ? 0.8 / k * 1 + 0.6 : opts.bias;
    const vis = [];
    // pièces « en transparence » (organes noyés dans le bois : vis croisées…) : dessinées après, par-dessus le bois
    const drawFaces = (list) => list.forEach((f) => {
      const dot = f.n[0] * cam.away[0] + f.n[1] * cam.away[1] + f.n[2] * cam.away[2];
      if (dot >= -1e-9) return;                                 // face tournée vers l'arrière
      let col, ecol = null;
      if (opts.style === 'catalogue') { const s = catShade(f, cam, k); col = s.col; ecol = s.edge; }
      else if (opts.flat) {
        // deux tons : bois clair au-dessus, plus soutenu sur les côtés ; acier : accent plein (léger assombrissement latéral)
        const up = f.n[2] > 0.5;
        if (f.col === 'bois' || !f.col) col = hex(up ? '#EDEDED' : '#D6D6D6');
        else col = hex(f.col).map((c) => Math.round(c * (up ? 1 : 0.86)));
      } else {
        const lam = Math.max(0, f.n[0] * LIGHT[0] + f.n[1] * LIGHT[1] + f.n[2] * LIGHT[2]);
        const base = hex(f.col === 'bois' ? '#E6D3B3' : f.col), sh = 0.62 + 0.45 * lam;
        col = base.map((c) => Math.min(255, Math.round(c * sh)));
      }
      const P = f.v.map((q) => { const p = proj(q[0], q[1], q[2]); return { x: p.x * SS, y: p.y * SS, d: p.d, q }; });
      for (let i = 1; i < P.length - 1; i++) tri(P[0], P[i], P[i + 1], col);
      if (!f.smooth) { P.ec = ecol; P.f = f; vis.push(P); }
    });
    const ec = hex(opts.edgeCol || '#111110');
    // Style catalogue : une poutre décrite par plusieurs pièces (entaille, réservation) se lit d'un seul tenant —
    // on n'y trace pas les tronçons d'arête communs à deux faces de bois coplanaires et de même orientation.
    const SUB = 24;
    const sub3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const inFace = (g, p) => {
      const o = g.v[0], dn = g.n[0] * (p[0] - o[0]) + g.n[1] * (p[1] - o[1]) + g.n[2] * (p[2] - o[2]);
      if (Math.abs(dn) > 0.5) return false;
      let pos = 0, neg = 0;
      for (let i = 0; i < g.v.length; i++) {
        const a = g.v[i], b = g.v[(i + 1) % g.v.length], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
        const cx = e[1] * r[2] - e[2] * r[1], cy = e[2] * r[0] - e[0] * r[2], cz = e[0] * r[1] - e[1] * r[0];
        const s = cx * g.n[0] + cy * g.n[1] + cz * g.n[2];
        if (s > 1e-6) pos++; else if (s < -1e-6) neg++;
      }
      return !(pos && neg);   // même côté de toutes les arêtes, quel que soit le sens de parcours
    };
    const merged = (f, a, b, cen, others, opp) => {
      // point juste au-delà du milieu du tronçon, hors de la face : dans une face voisine coplanaire ?
      const m = sub3(a, b, 0.5), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(...d) || 1;
      const r = [m[0] - cen[0], m[1] - cen[1], m[2] - cen[2]], pr = (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / (dl * dl);
      const t = [r[0] - pr * d[0], r[1] - pr * d[1], r[2] - pr * d[2]], tl = Math.hypot(...t) || 1;
      const q = [m[0] + t[0] / tl * 1.5, m[1] + t[1] / tl * 1.5, m[2] + t[2] / tl * 1.5];
      if (others.some((g) => g !== f && g.box.bloc != null && g.box.bloc === f.box.bloc && g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] > 0.999 && inFace(g, q))) return true;
      // tronçon d'une face plaquée contre une autre pièce (point juste à l'intérieur couvert par une face opposée)
      const qi = [m[0] - t[0] / tl * 1.5, m[1] - t[1] / tl * 1.5, m[2] - t[2] / tl * 1.5];
      return opp.some((g) => g.box !== f.box && g.box.bloc != null && g.box.bloc === f.box.bloc && g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] < -0.999 && inFace(g, qi));
    };
    const edges = () => {
      const wood = opts.style === 'catalogue' ? vis.filter((P) => P.f && P.f.box && (P.f.col === 'bois' || !P.f.col) && !P.f.xray && !P.f.pin).map((P) => P.f) : [];
      const allWood = opts.style === 'catalogue' ? faces.filter((g) => g.box && (g.col === 'bois' || !g.col) && !g.xray) : [];
      vis.forEach((P) => {
        const f = P.f, n = P.length, col = P.ec || ec;
        const mergeable = f && wood.indexOf(f) >= 0;
        const cen = mergeable ? [0, 1, 2].map((k) => f.v.reduce((s, q) => s + q[k], 0) / f.v.length) : null;
        // face intérieure (about d'une pièce plaqué contre une autre pièce de bois) : aucune arête
        if (mergeable && allWood.some((g) => g.box !== f.box && g.box.bloc != null && g.box.bloc === f.box.bloc && g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] < -0.999 && inFace(g, cen))) return;
        for (let i = 0; i < n; i++) {
          const A = P[i], B = P[(i + 1) % n];
          if (!mergeable) { line(A, B, col); continue; }
          const a3 = f.v[i], b3 = f.v[(i + 1) % n];
          for (let s = 0; s < SUB; s++) {
            const t0 = s / SUB, t1 = (s + 1) / SUB;
            if (merged(f, sub3(a3, b3, t0), sub3(a3, b3, t1), cen, wood, allWood)) continue;
            const pa = { x: A.x + (B.x - A.x) * t0, y: A.y + (B.y - A.y) * t0, d: A.d + (B.d - A.d) * t0 }, pb = { x: A.x + (B.x - A.x) * t1, y: A.y + (B.y - A.y) * t1, d: A.d + (B.d - A.d) * t1 };
            line(pa, pb, col);
          }
        }
      });
    };
    drawFaces(faces.filter((f) => !f.xray));
    edges();
    const xr = faces.filter((f) => f.xray);
    if (xr.length) { zb.fill(Infinity); vis.length = 0; drawFaces(xr); if (opts.style === 'catalogue') edges(); }   // style courant : sans arêtes, trait d'accent plein
    ctx.putImageData(img, 0, 0);
    // flèches d'effort (style catalogue) : segments 3D projetés, pointe pleine
    (opts.arrows || []).forEach((a) => {
      const p0 = proj(...a.from), p1 = proj(...a.to);
      const x0 = p0.x * SS, y0 = p0.y * SS, x1 = p1.x * SS, y1 = p1.y * SS, L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 1) return;
      const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hl = Math.min(9 * SS, L * 0.45), hw = 4.2 * SS;
      ctx.strokeStyle = ctx.fillStyle = a.col || '#FE7C2B'; ctx.lineWidth = 2.1 * SS; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * hl * 0.9, y1 - uy * hl * 0.9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hl - uy * hw, y1 - uy * hl + ux * hw); ctx.lineTo(x1 - ux * hl + uy * hw, y1 - uy * hl - ux * hw); ctx.closePath(); ctx.fill();
    });
    return { img: cv.toDataURL('image/png'), proj, W, H, k, cam };
  }

  const NS = window.LignumAsm = window.LignumAsm || {};
  NS.view = NS.view || {};
  NS.view.r3d = { render, camera };
})();
