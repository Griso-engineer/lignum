/* ==========================================================================
   Lignum · Assemblages · model — géométrie des solutions
   Plan de l'assemblage : (x, y) = plan des pièces (x horizontal, y vertical) ;
   3D : x, z ← (x, y) du plan, y 3D = épaisseur (perpendiculaire au plan).
   Pièces en bois : 'bois' (rendu deux tons) ; acier : couleur d'accent.
   ========================================================================== */
(function () {
  'use strict';
  const NS = window.LignumAsm, model = NS.model;
  const ACCENT = '#FE7C2B';
  const rad = (a) => a * Math.PI / 180;

  /**
   * Pièce de bois rectiligne : de (x0, y0) dans la direction ang (°), longueur L, hauteur h (dans le plan),
   * épaisseur b (hors plan) centrée en yc (3D). Renvoie { poly2d, obox, axis }.
   */
  function member(o) {
    const a = rad(o.ang || 0), ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
    const x1 = o.x0 + ux * o.L, y1 = o.y0 + uy * o.L, hh = o.h / 2;
    const poly = [[o.x0 + nx * hh, o.y0 + ny * hh], [x1 + nx * hh, y1 + ny * hh], [x1 - nx * hh, y1 - ny * hh], [o.x0 - nx * hh, o.y0 - ny * hh]];
    const cx = o.x0 + ux * o.L / 2, cy = o.y0 + uy * o.L / 2;
    return {
      nom: o.nom, poly2d: poly, grain: o.ang || 0, h: o.h, b: o.b,
      obox: { c: [cx, o.yc || 0, cy], u: [ux, 0, uy], v: [0, 1, 0], w: [nx, 0, ny], hu: o.L / 2, hv: o.b / 2, hw: hh, col: o.col || 'bois', nom: o.nom }
    };
  }
  /** Plat d'acier dans le plan, rectangle (x0..x1, y0..y1) ou polygone, épaisseur t centrée en yc. */
  function plate(o) {
    const poly = o.poly || [[o.x0, o.y0], [o.x1, o.y0], [o.x1, o.y1], [o.x0, o.y1]];
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    const xa = Math.min(...xs), xb = Math.max(...xs), ya = Math.min(...ys), yb = Math.max(...ys);
    return { poly2d: poly, acier: true, cache: !!o.xray, box: { x0: xa, x1: xb, y0: o.yc - o.t / 2, y1: o.yc + o.t / 2, z0: ya, z1: yb, col: ACCENT, xray: !!o.xray } };
  }
  /** Organes : cylindres perpendiculaires au plan (axe y 3D), de y0 à y1. */
  function pins(pts, d, y0, y1, steel) {
    return pts.map((p) => ({ c: [p.x, 0, p.y], r: d / 2, a0: y0, a1: y1, axis: 'y', n: 14, col: steel === false ? '#9a958c' : ACCENT }));
  }
  /**
   * Vis inclinée dans le plan (x, y) : de (x0, y0) à (x1, y1), diamètre d, centrée en yc (épaisseur).
   * Rendue « en transparence » (visible à travers le bois) en couleur d'accent ; tracée en trait sur la face.
   */
  function screw(o) {
    const dx = o.x1 - o.x0, dy = o.y1 - o.y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    return { line: { x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1, d: o.d },
      obox: { c: [(o.x0 + o.x1) / 2, o.yc || 0, (o.y0 + o.y1) / 2], u: [ux, 0, uy], v: [0, 1, 0], w: [-uy, 0, ux], hu: L / 2, hv: o.d / 2, hw: o.d / 2, col: ACCENT, xray: true } };
  }
  /** Grille d'organes tournée d'un angle ang (°) autour de (cx, cy). */
  function gridRot(o) {
    const g = model.grid({ n1: o.n1, n2: o.n2, p1: o.p1, p2: o.p2, quinconce: o.quinconce });
    const a = rad(o.ang || 0);
    return g.map((p) => ({ x: o.cx + p.x * Math.cos(a) - p.y * Math.sin(a), y: o.cy + p.x * Math.sin(a) + p.y * Math.cos(a), i: p.i, j: p.j }));
  }
  /** Pièce de calcul pour le moteur à partir d'une pièce géométrique. */
  function calcPiece(m, extra) {
    return Object.assign({ nom: m.nom, t: m.b, h: m.h, grain: m.grain, ox: m.ox != null ? m.ox : 0, oy: m.oy != null ? m.oy : 0 }, extra || {});
  }
  /** Scène 3D et plan 2D à partir des éléments. */
  function scene(parts) {
    const sc = { boxes: [], prisms: [], oboxes: [] }, plan = { pieces: [], plats: [], organes: [], cotes: [], vis: [] };
    (parts.members || []).forEach((m) => { sc.oboxes.push(m.obox); plan.pieces.push({ poly: m.poly2d, nom: m.nom, grain: m.grain, ghost: m.ghost }); });
    (parts.plates || []).forEach((p) => { sc.boxes.push(p.box); plan.plats.push({ poly: p.poly2d, cache: p.cache }); });
    (parts.pins || []).forEach((p) => sc.prisms.push(p));
    (parts.screws || []).forEach((s) => { sc.oboxes.push(s.obox); plan.vis.push(s.line); });
    plan.organes = parts.pts || [];
    plan.d = parts.d;
    return { scene3d: sc, plan };
  }

  Object.assign(model, { ACCENT, member, plate, pins, screw, gridRot, calcPiece, scene });
})();
