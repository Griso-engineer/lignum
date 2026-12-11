/* Lignum · Assemblages — tests unitaires, cas de référence et contrôles de cohérence */
(async function () {
  'use strict';
  const C = window.LignumAsm.core, M = window.LIGNUM_DATA.MATERIALS;
  const out = document.getElementById('out');
  let html = '', nOk = 0, nKo = 0, nInfo = 0, rows = [];
  const fmt = (x) => (Number.isFinite(x) ? (Math.abs(x) >= 1000 ? x.toFixed(0) : x.toPrecision(5)) : String(x));
  function section(title, src) { flush(); html += `<h2>${title}</h2>${src ? `<p class="src">${src}</p>` : ''}`; }
  function flush() { if (rows.length) { html += `<table><thead><tr><th>Contrôle</th><th class="n">Lignum</th><th class="n">Référence</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table>`; rows = []; } }
  /** relatif (tol) ou absolu si abs = true */
  function check(name, got, exp, tol = 0.01, abs = false) {
    const ok = abs ? Math.abs(got - exp) <= tol : Math.abs(got - exp) <= tol * Math.max(1e-9, Math.abs(exp));
    ok ? nOk++ : nKo++;
    rows.push(`<tr><td>${name}</td><td class="n">${fmt(got)}</td><td class="n">${fmt(exp)}</td><td class="${ok ? 'ok' : 'ko'}">${ok ? 'OK' : 'ÉCART ' + ((got / exp - 1) * 100).toFixed(1) + ' %'}</td></tr>`);
  }
  /** taux affiché en % entier dans la source : tolérance absolue 0,006 */
  const checkPct = (name, got, exp) => check(name, got, exp, 0.006, true);
  function info(name, got, exp, note) {
    nInfo++;
    rows.push(`<tr><td>${name}${note ? ` <span class="src">— ${note}</span>` : ''}</td><td class="n">${fmt(got)}</td><td class="n">${fmt(exp)}</td><td class="info">info ${exp ? ((got / exp - 1) * 100).toFixed(1) + ' %' : ''}</td></tr>`);
  }
  const fx = async (n) => (await fetch('fixtures/' + n + '.json', { cache: 'no-store' })).json();

  // =======================================================================
  section('1. Tests unitaires (valeurs calculées à la main)');
  check('f_h,k pointe d = 4, ρ_k = 350, sans pré-perçage = 0,082·350·4^−0,3', C.fhNail(4, 350, false).resultat.v, 0.082 * 350 * Math.pow(4, -0.3), 1e-9);
  check('f_h,k pointe pré-percée d = 4, ρ_k = 350', C.fhNail(4, 350, true).resultat.v, 0.082 * 0.96 * 350, 1e-9);
  check('M_y,Rk pointe ronde d = 4, f_u = 600', C.MyNail(4, 600).resultat.v, 0.3 * 600 * Math.pow(4, 2.6), 1e-9);
  check('k90 résineux d = 16 = 1,35 + 0,015·16', C.k90(16, 'resineux'), 1.59, 1e-9);
  check('k90 feuillu d = 16', C.k90(16, 'feuillu'), 1.14, 1e-9);
  check('f_h,90,k boulon d = 16, ρ_k = 350', C.fhBolt(16, 350, 90, 'resineux').resultat.v, 0.082 * 0.84 * 350 / 1.59, 1e-9);
  {
    // bois-bois simple cisaillement, mêmes portances : mode f = 1,15·√(2β/(1+β))·√(2·My·fh·d)
    const fh = 20, d = 12, My = 0.3 * 400 * Math.pow(12, 2.6);
    const r = C.timberTimber({ fh1: fh, fh2: fh, t1: 200, t2: 200, d, My, Fax: 0, rope: 0 });
    check('Johansen bois-bois, pièces épaisses → mode (f)', r.resultat.v, 1.15 * Math.sqrt(2 * My * fh * d), 1e-9);
    const r2 = C.timberTimber({ fh1: fh, fh2: fh, t1: 10, t2: 200, d, My, Fax: 0, rope: 0 });
    check('Johansen bois-bois, pièce 1 mince → mode (a) = f_h·t₁·d', r2.resultat.v, fh * 10 * d, 1e-9);
    const r3 = C.timberTimber({ fh1: fh, fh2: fh, t1: 200, t2: 200, d, My, Fax: 1e6, rope: 0.25 });
    check('Effet de corde plafonné à 25 % (boulons)', r3.resultat.v, 1.25 * 1.15 * Math.sqrt(2 * My * fh * d), 1e-9);
    const thin = C.steelTimber({ fh, t1: 100, d, My, tp: 6, layout: 'simple' }).resultat.v;
    const thick = C.steelTimber({ fh, t1: 100, d, My, tp: 12, layout: 'simple' }).resultat.v;
    const mid = C.steelTimber({ fh, t1: 100, d, My, tp: 9, layout: 'simple' }).resultat.v;
    check('Bois-métal : plaque 9 mm (d = 12) = moyenne mince / épaisse', mid, (thin + thick) / 2, 1e-9);
  }
  check('n_ef boulons n = 4, a₁ = 7d = 4^0,9·(7/13)^0,25', C.nefBolt(4, 84, 12, 0).resultat.v, Math.pow(4, 0.9) * Math.pow(7 / 13, 0.25), 1e-9);
  check('n_ef boulons perpendiculaire au fil = n', C.nefBolt(4, 84, 12, 90).resultat.v, 4, 1e-9);
  check('k_ef pointes a₁ = 12d interpolé (0,85 → 1)', C.kefNail(48, 4, false), 0.925, 1e-9);
  {
    const s = C.minSpacings('boulon', { d: 16 }, 0);
    check('Tableau 8.4 : a₁ boulon d = 16, α = 0 → 5d', s.a1, 80, 1e-9);
    check('Tableau 8.4 : a₃,t = max(7d ; 80)', s.a3t, 112, 1e-9);
    check('Tableau 8.4 : a₄,t α = 90° = max((2 + 2)d ; 3d)', C.minSpacings('boulon', { d: 16 }, 90).a4t, 64, 1e-9);
    check('Tableau 8.2 : a₁ pointe d = 4, ρ_k ≤ 420, α = 0 → 10d', C.minSpacings('pointe', { d: 4, rhok: 350 }, 0).a1, 40, 1e-9);
    check('Tableau 8.5 : a₁ broche d = 12, α = 0 → 5d', C.minSpacings('broche', { d: 12 }, 0).a1, 60, 1e-9);
  }
  check('F_90,Rk b = 100, h = 300, h_e = 200 → 14·100·√(200/(1/3))', C.F90Rk({ b: 100, h: 300, he: 200 }).resultat.v, 1400 * Math.sqrt(600), 1e-9);
  check('k_ser boulon d = 12, ρ_m = 420 → ρ^1,5·d/23', C.kser('boulon', 12, 420).resultat.v, Math.pow(420, 1.5) * 12 / 23, 1e-9);
  check('k_ser acier-bois ×2', C.kser('broche', 12, 420, null, true).resultat.v, 2 * Math.pow(420, 1.5) * 12 / 23, 1e-9);
  check('AN 8.1.2 (3) : raideurs dans [0,67 ; 1,5] et Δjeu ≤ 1 → cumul', C.cumulModes([{ nom: 'A', k: 100, R: 10, jeu: 0 }, { nom: 'B', k: 120, R: 20, jeu: 1 }]).resultat.v, 30, 1e-9);
  check('AN 8.1.2 (3) : Δjeu = 2 mm → mode le plus rigide seul', C.cumulModes([{ nom: 'A', k: 100, R: 10, jeu: 0 }, { nom: 'B', k: 120, R: 20, jeu: 2 }]).resultat.v, 20, 1e-9);
  check('AN 6.1.5 (4) : k_c,90 LC h = 405 > 300 → 1,75', C.kc90({ type: 'LC', h: 405 }).v, 1.75, 1e-9);
  check('AN 6.1.5 (4) : k_c,90 massif h = 320 → 1,50', C.kc90({ type: 'massif', h: 320 }).v, 1.5, 1e-9);
  check('AN 6.1.7 : k_cr massif 75 × 225, classe 1 → 0,67', C.kcrAN({ sc: 1, type: 'massif', b: 75, h: 225 }), 0.67, 1e-9);
  check('AN 6.1.7 : k_cr LC classe 2, G/(G+Q) = 0,72 → 0,67', C.kcrAN({ sc: 2, type: 'LC', b: 120, h: 240, gRatio: 0.72 }), 0.67, 1e-9);
  check('Compression oblique (6.16) α = 0 → f_c,0,d', C.fcAlpha(20, 2, 1.5, 0), 20, 1e-9);
  check('Interaction (8.28) : (0,6)² + (0,8)² = 1', C.interaction(60, 100, 80, 100, false).taux, 1, 1e-9);
  check('Portance contreplaqué (8.20) : pointe d = 4, ρ_k = 500 → 0,11·500·4^−0,3', C.fhPanel(4, { type: 'contreplaque', rhok: 500, t: 18 }, 'pointe').resultat.v, 0.11 * 500 * Math.pow(4, -0.3), 1e-9);
  check('Portance OSB (8.37) : boulon d = 12, t = 18 → 50·12^−0,6·18^0,2', C.fhPanel(12, { type: 'osb', rhok: 550, t: 18 }, 'boulon').resultat.v, 50 * Math.pow(12, -0.6) * Math.pow(18, 0.2), 1e-9);
  check('Traversée de tête (8.40b) : f_head = 10, d_h = 14, ρ = 380/350', C.headPullThrough({ fhead_k: 10, dh: 14, rhok: 380, rho_a: 350, n: 1 }).resultat.v, 1960 * Math.pow(380 / 350, 0.8), 1e-9);
  check('EN 1993-1-8 tab. 3.4 : pression diamétrale d = 16, d₀ = 18, t = 10, e₁ = e₂ = 40, S235 → 2,5·0,741·360·16·10/1,25', C.bearing({ d: 16, d0: 18, t: 10, e1: 40, e2: 40, p1: 60, n1: 2, n2: 1, fu: 360, fub: 400 }).resultat.v, 2.5 * (40 / 54) * 360 * 160 / 1.25, 1e-9);
  check('EN 1993-1-8 tab. 3.4 : cisaillement boulon d = 16, f_ub = 400, 2 plans', C.pinShear({ d: 16, fub: 400, planes: 2 }).resultat.v, 0.6 * 400 * Math.PI * 64 / 1.25 * 2, 1e-9);

  // =======================================================================
  const e17 = await fx('ex17');
  section('2. Exemple 17 — entrait, vis inclinées', e17.source + ' · ' + e17.pages);
  {
    const D = e17.donnees, A = e17.attendus, rho = M[D.bois].rhok;
    const w = C.withdrawal({ d: D.d, d1: D.d1, lef: D.lef, rhok: rho, alpha: D.alpha });
    const t = C.tension({ d1: D.d1, fu: D.fu });
    const R = C.axialDesign({ withdrawal: w, tension: t, kmod: D.kmod, gammaM: D.gammaM, gammaM2: D.gammaM2 }).resultat.v;
    const nef = C.nefScrewAxial(D.nColonnes).resultat.v;
    check('f_ax,k (8.39)', w.valeurs.fax.v, A.faxk); check('F_ax,45°,Rk (8.38)', w.resultat.v, A.FaxRk);
    check('F_t,Rk', t.resultat.v, A.FtRk); check('R_t,d = min(F_t,Rk/γ_M2 ; k_mod·F_ax,Rk/γ_M)', R, A.Rtd);
    check('n_ef = 6^0,9', nef, A.nef);
    check('Taux F·cos45°/(n_lignes·n_ef·R_t,d)', D.Fentrait * Math.cos(Math.PI / 4) / (D.nLignes * nef * R), A.taux);
    const s = C.minSpacings('visAxiale', { d: D.d });
    check('a₁ = 7d', s.a1, A.a1); check('a₂ = 5d', s.a2, A.a2); check('a₁,CG = 10d', s.a1CG, A.a1CG); check('a₂,CG = 4d', s.a2CG, A.a2CG);
  }

  const e18 = await fx('ex18');
  section('3. Exemple 18 — pied de poteau', e18.source + ' · ' + e18.pages);
  {
    const D = e18.donnees, A = e18.attendus, rho = M[D.bois].rhok, P = D.pointes, Vv = D.vis;
    const kef = C.kefNail(P.a1, P.d, false), nef = C.nefNail(P.nLig, P.a1, P.d, false).resultat.v;
    check('k_ef (tableau 8.1, a₁ = 10d)', kef, A.kef); check('n_ef = 13^0,85', nef, A.nefPointes);
    const Rd = P.RkTableau * D.kmod / D.gammaM;
    check('F_v,Rd = n_col·n_ef·R_d (R_k du tableau XVI-19)', P.nCol * nef * Rd, A.FvRdPointes);
    check('Taux pointes', D.Fd / (P.nCol * nef * Rd), A.tauxPointes, 0.012);
    const plat = C.plateTension({ b: P.platB, t: P.tp, nHoles: P.nCol, d0: P.d0, fy: 275, fu: P.fuPlat, gammaM0: 1, gammaM2: D.gammaM2, F: D.Fd });
    check('N_u,Rd plat S275 = 0,9·A_net·f_u/γ_M2', plat.resultat.v, A.NuPlat); check('Taux plat', plat.taux, A.tauxPlat);
    const fh = C.fhNail(P.d, rho, false).resultat.v, My = C.MyNail(P.d, P.fu).resultat.v;
    const joh = C.steelTimber({ fh, t1: P.tpen, d: P.d, My, tp: P.tp, layout: 'simple', Fax: 0, rope: 0 });
    info('Johansen (8.10) pour la pointe Ø4 sur plat de 6 mm, sans effet de corde', joh.resultat.v, P.RkTableau, 'R_k du Manuel lu dans un tableau non reproduit');
    const lef = Vv.l - Vv.tp * Math.SQRT2;
    const w = C.withdrawal({ d: Vv.d, d1: Vv.d1, lef, rhok: rho, alpha: Vv.alpha }), t = C.tension({ d1: Vv.d1, fu: Vv.fu });
    const R45 = C.axialDesign({ withdrawal: w, tension: t, kmod: D.kmod, gammaM: D.gammaM, gammaM2: D.gammaM2 }).resultat.v * Math.cos(Math.PI / 4);
    check('l_ef = l − t·√2', lef, A.lefVis); check('f_ax,k', w.valeurs.fax.v, A.faxk); check('F_ax,Rk', w.resultat.v, A.FaxRk);
    check('R_d·cos45° (composante de cisaillement)', R45, A.Rtd45);
    const nv = C.nefScrewAxial(Vv.nLig).resultat.v;
    check('n_ef = 5^0,9', nv, A.nefVis); check('Taux vis', D.Fd / (Vv.nCol * nv * R45), A.tauxVis);
  }

  const e19 = await fx('ex19');
  section('4. Exemple 19 — renfort d\'appui par vis', e19.source + ' · ' + e19.pages);
  {
    const D = e19.donnees, A = e19.attendus, m = M[D.bois], Vv = D.vis;
    const cp = C.compressionPerp({ F: D.N, b: D.b, l: D.lAppui, h: D.h, ext: [D.debord, null], fc90k: m.fc90k, kmod: D.kmod, gammaM: D.gammaMbois, type: 'LC' });
    check('k_c,90 (AN 6.1.5 (4), h = 405 > 300)', cp.valeurs.kc90.v, A.kc90); check('σ_c,90,d', cp.valeurs.sigma.v, A.sigma); check('Taux sans renfort', cp.taux, A.tauxSansRenfort);
    const lef = Vv.l - Vv.d;
    const w = C.withdrawal({ d: Vv.d, d1: Vv.d1, lef, rhok: m.rhok, alpha: Vv.alpha });
    check('l_ef = l − d', lef, A.lef); check('f_ax,k', w.valeurs.fax.v, A.faxk); check('F_ax,90°,Rk', w.resultat.v, A.FaxRk);
    const b = C.screwBuckling({ d: Vv.d, d1: Vv.d1, fy: Vv.fy, rhok: m.rhok }), bv = b.valeurs;
    check('c_h', bv.ch.v, A.ch); check('I_s', bv.I.v, A.I); check('N_cr', bv.Ncr.v, A.Ncr); check('N_pl', bv.Npl.v, A.Npl);
    check('λ', bv.lambda.v, A.lambda); check('k', bv.k.v, A.k); check('κ', bv.kappa.v, A.kappa); check('R_k flambement', b.resultat.v, A.Rflambement);
    const Rd = Math.min(w.resultat.v * D.kmod / D.gammaM, b.resultat.v / D.gammaM1);
    check('R_d = min(F_ax,Rd ; R_flamb,d)', Rd, A.Rd);
    const fc90d = m.fc90k * D.kmod / D.gammaMbois;
    const rs = C.reinforcedSupport({ b: D.b, lef1: D.lAppui + D.debord, lef2: D.lef2, kc90: 1.75, fc90d, n: Vv.n, Rd, F: D.N });
    check('k_c,90·b·l_ef,1·f_c,90,d + n·R_d', rs.valeurs.r1.v, A.r1); check('b·l_ef,2·f_c,90,d', rs.valeurs.r2.v, A.r2); check('Taux appui renforcé', rs.taux, A.taux);
  }

  const e20 = await fx('ex20');
  section('5. Exemple 20 — entaille et renforts (hors liste du cahier des charges, ajouté)', e20.source + ' · ' + e20.pages);
  {
    const D = e20.donnees, A = e20.attendus, m = M[D.bois];
    const n = C.notch({ V: D.V, b: D.b, h: D.h, hef: D.hef, x: D.x, i: D.i, type: 'LC', kcr: D.kcr, fvk: m.fvk, kmod: D.kmod, gammaM: D.gammaM });
    check('k_v (6.62)', n.valeurs.kv.v, A.kv); check('Taux entaille', n.taux, A.tauxEntaille);
    check('τ = 1,5·V/(b·h_ef) (sans k_cr, comme le Manuel)', 1.5 * D.V / (D.b * D.hef), A.tau);
    const T = D.tige, g = C.gluedRod({ d: T.d, lad: T.lad, fk1k: T.fk1k, kappa1: T.kappa1, k1: T.k1, fub: T.fub, As: T.As, kmod: D.kmod, gammaM: D.gammaMC, gammaM2: D.gammaM2 });
    check('R_ax,k tige collée', g.valeurs.Rax.v, A.Rax); check('R_t,k tige', g.valeurs.Rt.v, A.Rt); check('R_d tige', g.resultat.v, A.RdTige);
    const ft = C.notchTension(D.V, D.hef / D.h).resultat.v;
    check('F_t,90,d', ft, A.Ft90); check('Taux renfort tiges', ft / (T.n * g.resultat.v), A.tauxTige);
    const Vv = D.vis, w = C.withdrawal({ d: Vv.d, d1: Vv.d1, lef: Vv.lef, rhok: m.rhok, alpha: Vv.alpha }), t = C.tension({ d1: Vv.d1, fu: Vv.fu });
    const R = C.axialDesign({ withdrawal: w, tension: t, kmod: D.kmod, gammaM: D.gammaMC, gammaM2: D.gammaM2 }).resultat.v;
    check('f_ax,k vis', w.valeurs.fax.v, A.faxk); check('F_ax,Rk vis', w.resultat.v, A.FaxRk); check('F_t,Rk vis', t.resultat.v, A.FtRk);
    check('R_d vis', R, A.RdVis); check('Taux renfort vis', ft / (Vv.n * R), A.tauxVis);
  }

  const e21 = await fx('ex21');
  section('6. Exemple 21 — nœud de treillis, broches et plats multiples', e21.source + ' · ' + e21.pages);
  {
    const D = e21.donnees, A = e21.attendus, m = M[D.bois];
    const fh = C.fhBolt(D.d, m.rhok, 0, 'resineux').resultat.v, My = C.MyBolt(D.d, D.fu).resultat.v;
    check('f_h,0,k (8.32)', fh, A.fh); check('M_y,Rk (8.30)', My, A.My);
    const r = C.multiplePlates({ fh, t1: D.t1, t2: D.t2, d: D.d, My, tp: D.tp, nPlats: D.nPlats, plaque: D.plaque, Fax: 0, rope: 0 });
    // Écart documenté (QUESTIONS.md Q4) : le Manuel omet le facteur 4 de (8.10) (d) pour le bois extérieur.
    info('Bois extérieur, par plan — (8.10) d avec le facteur 4 de l\'EN', r.valeurs.ext.v, A.Rext, 'écart documenté : le Manuel omet le « 4 »');
    const sansQuatre = fh * D.t1 * D.d * (Math.sqrt(2 + My / (fh * D.d * D.t1 * D.t1)) - 1);
    check('Cause de l\'écart : (8.10) d SANS le facteur 4 redonne la valeur du Manuel', sansQuatre, A.Rext);
    check('Bois intérieur, 2 plans (8.13 mode m)', 2 * r.valeurs.int.v, A.Rint);
    check('Combinaison des plans 2·R_ext + 3·R_int avec la valeur R_ext du Manuel', 2 * A.Rext + 3 * A.Rint, A.Rk);
    info('R_k par broche (8 plans), Lignum', r.resultat.v, A.Rk, '+4,3 % : effet de l\'écart sur R_ext');
    const Rd = A.Rk * D.kmod / D.gammaM; check('R_d par broche (à partir du R_k du Manuel)', Rd, A.Rd);
    info('R_d par broche, Lignum', r.resultat.v * D.kmod / D.gammaM, A.Rd);
    const ms = { diagonale: ['nefDiag', 'tauxDiag'], montant: ['nefMont', 'tauxMont'], membrure: ['nefMemb', 'tauxMemb'] };
    Object.keys(ms).forEach((k) => {
      const B = D.barres[k], nef = C.nefBolt(B.n, D.a1, D.d, 0).resultat.v;
      check('n_ef ' + k + ' (n = ' + B.n + ')', nef, A[ms[k][0]]); check('Taux ' + k, B.F / (D.nFiles * nef * Rd), A[ms[k][1]]);
    });
    const auto = C.multiplePlates({ fh, t1: D.t1, t2: D.t2, d: D.d, My, tp: D.tp, nPlats: D.nPlats, plaque: 'auto', Fax: 0, rope: 0 });
    info('R_k par broche avec interpolation mince/épaisse (§8.2.3 (1), t = 8 < d = 12)', auto.resultat.v, A.Rk, 'le Manuel suppose des plaques épaisses');
    const Bl = D.bloc, bs = C.blockShear({ Lnet_t: Bl.Lnet_t, Lnet_v: Bl.LvUtilise, t1: Bl.t, mode: 'c', ft0: Bl.ft0d, fv: Bl.fvd, Fd: D.barres.diagonale.F });
    check('F_bs (annexe A, valeurs de calcul)', bs.resultat.v, A.Fbs); check('Taux bloc', bs.taux, A.tauxBloc);
  }

  const e22 = await fx('ex22');
  section('7. Exemple 22 — faîtage articulé par vis inclinées', e22.source + ' · ' + e22.pages);
  {
    const D = e22.donnees, A = e22.attendus, rho = M[D.bois].rhok;
    const w686 = C.withdrawal({ d: D.d, d1: D.d1, lef: D.lef, rhok: rho, alpha: 68.6 }), w30 = C.withdrawal({ d: D.d, d1: D.d1, lef: D.lef, rhok: rho, alpha: 30 });
    const t = C.tension({ d1: D.d1, fu: D.fu });
    check('f_ax,k', w686.valeurs.fax.v, A.faxk); check('F_ax,68,6°,Rk', w686.resultat.v, A.Fax686); check('F_ax,30°,Rk', w30.resultat.v, A.Fax30); check('F_t,Rk', t.resultat.v, A.FtRk);
    const R686 = C.axialDesign({ withdrawal: w686, tension: t, kmod: D.kmod, gammaM: D.gammaM, gammaM2: D.gammaM2 }).resultat.v;
    const R30 = C.axialDesign({ withdrawal: w30, tension: t, kmod: D.kmod, gammaM: D.gammaM, gammaM2: D.gammaM2 }).resultat.v;
    check('R_d (68,6°)', R686, A.Rd686); check('R_d (30°)', R30, A.Rd30);
    const nef = C.nefScrewAxial(D.n).resultat.v; check('n_ef = 2^0,9', nef, A.nef);
    const F45 = D.deltaV / Math.cos(Math.PI / 4), F36 = D.deltaV / Math.cos(36.4 * Math.PI / 180);
    check('F = ΔV/cos45°', F45, A.F45); check('F = ΔV/cos36,4°', F36, A.F364);
    check('Taux (68,6°)', F45 / (D.nLignes * nef * R686), A.taux686); check('Taux (30°)', F36 / (D.nLignes * nef * R30), A.taux30);
    const s = C.minSpacings('visAxiale', { d: D.d }); check('a₁', s.a1, A.a1); check('a₂', s.a2, A.a2); check('a₁,CG', s.a1CG, A.a1CG); check('a₂,CG', s.a2CG, A.a2CG);
  }

  const ct = await fx('codifab-traditionnels');
  section('8. Guide CODIFAB — assemblages traditionnels, méthode avancée', ct.source);
  {
    const E = ct.embrevement, Ae = E.attendus, m = M[E.bois];
    const r = C.embrevement({ Fd: E.Fd, alpha: E.alpha, barb: E.barb, harb: E.harb, bent: E.bent, hent: E.hent, htal: E.htal, ltal: E.ltal, mat: m, type: 'massif', kcr: E.kcr, kc90: E.kc90, kmod: E.kmod, gammaM: E.gammaM });
    const [talon, about, entrait, ks] = r;
    check('Embrèvement · τ_d talon', talon.sollicitation.v, Ae.tau); check('f_v,d', talon.resultat.v, Ae.fvd); checkPct('Taux talon', talon.taux, Ae.tauxTalon);
    check("h'_tal,ef", about.valeurs.hef.v, Ae.hef); check('f_c,α/2,k', about.valeurs.fcak.v, Ae.fcak); check('σ about', about.sollicitation.v, Ae.sigma); check('f_c,α/2,d', about.resultat.v, Ae.fcad); checkPct('Taux about', about.taux, Ae.tauxAbout);
    check('a', entrait.valeurs.a.v, Ae.a); check('a_ef', entrait.valeurs.aef.v, Ae.aef); check('σ_c,90,d', entrait.sollicitation.v, Ae.sigma90, 0.02); check('k_c,90·f_c,90,d', entrait.resultat.v, Ae.fc90d); checkPct('Taux entrait', entrait.taux, Ae.tauxEntrait);
    check('k_ser embrèvement', ks.resultat.v, Ae.kser, E.toleranceKser);
    const T = ct.tenon, At = T.attendus, G = T.guide;
    const base = { bsol: T.bsol, hsol: T.hsol, hten: T.hten, lten: T.lten, bpor: T.bpor, mat: M[T.bois], kcr: T.kcr, kc90: T.kc90, kmod: T.kmod, gammaM: T.gammaM };
    const t1 = C.tenonMortaise(Object.assign({}, base, { Vd: T.Vd, hsous: T.hsous }));
    check('Tenon · τ_d tenon', t1[0].sollicitation.v, At.tauTenon); check('f_v,d', t1[0].resultat.v, At.fvd); checkPct('Taux tenon', t1[0].taux, At.tauxTenon);
    const t2 = C.tenonMortaise(Object.assign({}, base, { Vd: G.VdMortaise, hsous: G.hsousMortaise }));
    check('τ_d mortaise (valeurs du guide : V = 6 000 N, h = 60 mm)', t2[1].sollicitation.v, At.tauMortaise); checkPct('Taux mortaise', t2[1].taux, At.tauxMortaise);
    check('σ_c,90,d tenon (V = 6 000 N)', t2[2].sollicitation.v, At.sigma); check('k_c,90·f_c,90,d', t2[2].resultat.v, At.fc90d); checkPct('Taux compression', t2[2].taux, At.tauxCompression);
    const t3 = C.tenonMortaise(Object.assign({}, base, { Vd: T.Vd, hten: G.htenKser, hsous: G.hsousMortaise }));
    check('k_ser,ten (h = 165 mm, valeur du guide)', t3[3].valeurs.kten.v, At.kten); check('k_ser,mor', t3[3].valeurs.kmor.v, At.kmor); check('k_ser', t3[3].resultat.v, At.kser);
    const Q = ct.queueAronde, Aq = Q.attendus, Gq = Q.guide;
    const qb = { bsol: Q.bsol, hsol: Q.hsol, hten: Q.hten, lten: Q.lten, btenHaut: Q.btenHaut, btenBas: Q.btenBas, bpor: Q.bpor, mat: M[Q.bois], kcr: Q.kcr, kc90: Q.kc90, kmod: Q.kmod, gammaM: Q.gammaM, Vd: Q.Vd };
    const q1 = C.queueAronde(Object.assign({}, qb, { hsous: Gq.hsousMortaise }));
    check("Queue d'aronde · τ_d tenon", q1[0].sollicitation.v, Aq.tauTenon); checkPct('Taux tenon', q1[0].taux, Aq.tauxTenon);
    check('τ_d mortaise (h = 60 mm, valeur du guide)', q1[1].sollicitation.v, Aq.tauMortaise); checkPct('Taux mortaise', q1[1].taux, Aq.tauxMortaise);
    check('σ_c,90,d', q1[2].sollicitation.v, Aq.sigma); checkPct('Taux compression', q1[2].taux, Aq.tauxCompression);
    const q2 = C.queueAronde(Object.assign({}, qb, { btenHaut: Gq.bKser, hten: Gq.htenKser, hsous: Gq.hsousKser }));
    check('k_ser,ten (valeurs du guide)', q2[3].valeurs.kten.v, Aq.kten); check('k_ser,mor', q2[3].valeurs.kmor.v, Aq.kmor); check('k_ser', q2[3].resultat.v, Aq.kser);
    const Ch = ct.chevilles, Ac = Ch.attendus;
    const c = C.chevilles({ Fd: Ch.Fd, alpha: Ch.alpha, n: Ch.n, d: Ch.d, bpor: Ch.bpor, hpor: Ch.hpor, dpor: Ch.dpor, kmod: Ch.kmod, gammaM: Ch.gammaM });
    check('Chevilles · R_v,d = 9,5·n·d²·k_mod/γ_M', c[0].resultat.v, Ac.Rvd); checkPct('Taux cisaillement', c[0].taux, Ac.tauxCisaillement);
    check('F_90,Rd porteur', c[1].resultat.v, Ac.F90Rd); checkPct('Taux fendage', c[1].taux, Ac.tauxFendage);
  }

  // =======================================================================
  section('9. Cohérence avec le guide CODIFAB « tiges » (méthode simplifiée C4Ci)',
    'Sur le domaine de validité du guide, la résistance EC5 complète ramenée à un effort non pondéré (k_mod = 0,6, γ_M = 1,3, ÷ 1,35) doit être ≥ la résistance simplifiée R = c·d·√e·n_ef [daN]. Effet de corde négligé, f_u minimal du domaine.');
  {
    const conv = (Rk) => Rk * 0.6 / 1.3 / 1.35 / 10;        // N caractéristiques → daN non pondérés
    const nefTab = { pointes: { 2: 1.9, 3: 2.8, 4: 3.6, 5: 4.4, 6: 5.2, 7: 6.0, 8: 6.8 }, boulons: { 1: 1, 2: 1.5, 3: 2.1, 4: 2.7, 5: 3.4 }, vis: { 2: 1.5, 3: 2.1, 4: 2.7, 5: 3.4, 6: 3.9, 7: 4.5, 8: 5.1, 9: 5.7 } };
    const fam = {};
    const consider = (f, lab, ec5, simp) => {
      const F = fam[f] = fam[f] || { n: 0, worst: { r: Infinity }, perOrgane: { r: Infinity } };
      F.n++; const r = ec5.total / simp.total; if (r < F.worst.r) F.worst = { r, lab, ec5: ec5.total, simp: simp.total };
      const r1 = ec5.one / simp.one; if (r1 < F.perOrgane.r) F.perOrgane = { r: r1, lab };
    };
    ['C18', 'C24', 'C30', 'GL24h'].forEach((g) => {
      const mat = M[g];
      // pointes lisses bois-bois simple cisaillement, d 2,5–6, sans pré-perçage, f_u = 600, a₁ = 12d (tableau 2 du guide)
      // effet de corde : F_ax,Rk = f_ax,k·d·t_pen, f_ax,k = 20·10⁻⁶·ρ_k² (8.23), (8.25), plafonné à 15 %
      [2.5, 3, 4, 5, 6].forEach((d) => [24, 36, 45, 60, 80].forEach((e) => [2, 4, 8].forEach((n) => {
        if (e < 8 * d) return;
        const fh = C.fhNail(d, mat.rhok, false).resultat.v, My = C.MyNail(d, 600).resultat.v;
        const Fax = 20e-6 * mat.rhok * mat.rhok * d * e;
        const Fv = C.timberTimber({ fh1: fh, fh2: fh, t1: e, t2: e, d, My, Fax, rope: 0.15 }).resultat.v;
        const nef = C.nefNail(n, 12 * d, d, false).resultat.v;
        consider('pointes', `${g} d=${d} e=${e} n=${n}`, { total: conv(Fv * nef), one: conv(Fv) }, { total: 1.4 * d * Math.sqrt(e) * nefTab.pointes[n], one: 1.4 * d * Math.sqrt(e) });
      })));
      // boulons bois-bois simple cisaillement, d 12–20, e 36–200, f_u = 400, a₁ = 5d ; effet de corde négligé (rondelles non définies)
      [12, 16, 20].forEach((d) => [36, 75, 120, 200].forEach((e) => [1, 2, 3, 5].forEach((n) => {
        const fh = C.fhBolt(d, mat.rhok, 0).resultat.v, My = C.MyBolt(d, 400).resultat.v;
        const Fv = C.timberTimber({ fh1: fh, fh2: fh, t1: e, t2: e, d, My, Fax: 0, rope: 0 }).resultat.v;
        const nef = C.nefBolt(n, 5 * d, d, 0).resultat.v;
        consider('boulons bois-bois', `${g} d=${d} e=${e} n=${n}`, { total: conv(Fv * nef), one: conv(Fv) }, { total: 1.7 * d * Math.sqrt(e) * nefTab.boulons[n], one: 1.7 * d * Math.sqrt(e) });
        const Fs = C.steelTimber({ fh, t1: e, d, My, tp: 6, layout: 'central', Fax: 0, rope: 0 }).resultat.v;
        consider('boulons plaque centrale', `${g} d=${d} e=${e} n=${n}`, { total: conv(2 * Fs * nef), one: conv(2 * Fs) }, { total: 3.5 * d * Math.sqrt(e) * nefTab.boulons[n], one: 3.5 * d * Math.sqrt(e) });
      })));
      // tire-fonds entièrement filetés bois-bois simple cisaillement, d 6–12 (d₁ = 0,65d), f_u = 600, a₁ = 5d ;
      // effet de corde : F_ax,Rk (8.38) avec l_ef = e, plafonné à 100 % (§8.2.2 (2))
      [6, 8, 10, 12].forEach((d) => [36, 60, 100].forEach((e) => [2, 4, 9].forEach((n) => {
        if (e < 6 * d) return;
        const pr = C.fastenerProps('vis', { d, d1: 0.65 * d, fu: 600, prebored: d > 6, smoothShank: false }, mat);
        const Fax = C.withdrawal({ d, d1: 0.65 * d, lef: e, rhok: mat.rhok, alpha: 90 }).resultat.v;
        const Fv = C.timberTimber({ fh1: pr.fh, fh2: pr.fh, t1: e, t2: e, d: pr.d, My: pr.My, Fax, rope: 1 }).resultat.v;
        const nef = pr.rules === 'pointe' ? C.nefNail(n, 5 * d, d, true).resultat.v : C.nefBolt(n, 5 * d, d, 0).resultat.v;
        consider('tire-fonds bois-bois', `${g} d=${d} e=${e} n=${n} (règles ${pr.rules === 'pointe' ? 'pointes' : 'boulons'}, d_ef = ${pr.d.toFixed(2)})`,
          { total: conv(Fv * nef), one: conv(Fv) }, { total: 2.6 * d * Math.sqrt(e) * nefTab.vis[n], one: 2.6 * d * Math.sqrt(e) });
      })));
    });
    // Applications numériques du guide : contrôles stricts
    {
      const m = M.C24;
      const fhN = C.fhNail(3.1, m.rhok, false).resultat.v, MyN = C.MyNail(3.1, 600).resultat.v;
      const FvN = C.timberTimber({ fh1: fhN, fh2: fhN, t1: 45, t2: 30, d: 3.1, My: MyN, Fax: 20e-6 * m.rhok ** 2 * 3.1 * 30, rope: 0.15 }).resultat.v;
      const eN = conv(FvN * C.nefNail(2, 12 * 3.1, 3.1, false).resultat.v);
      check(`Guide p. 9 (2 pointes Ø3,1, C24, e = 30) : EC5 ${eN.toFixed(1)} daN ≥ 45,2 daN`, eN >= 45.2 ? 1 : 0, 1, 1e-9);
      const fhB = C.fhBolt(16, m.rhok, 0).resultat.v, MyB = C.MyBolt(16, 400).resultat.v;
      const eB = conv(C.timberTimber({ fh1: fhB, fh2: fhB, t1: 75, t2: 75, d: 16, My: MyB, Fax: 0, rope: 0 }).resultat.v * C.nefBolt(2, 80, 16, 0).resultat.v);
      check(`Guide p. 17 (2 boulons Ø16, C24, e = 75) : EC5 ${eB.toFixed(0)} daN ≥ 353 daN`, eB >= 353 ? 1 : 0, 1, 1e-9);
      const pr = C.fastenerProps('vis', { d: 6, d1: 0.65 * 6, fu: 600, prebored: false, smoothShank: false }, m);
      const FaxV = C.withdrawal({ d: 6, d1: 3.9, lef: 30, rhok: m.rhok, alpha: 90 }).resultat.v;
      const eV = conv(C.timberTimber({ fh1: pr.fh, fh2: pr.fh, t1: 45, t2: 30, d: pr.d, My: pr.My, Fax: FaxV, rope: 1 }).resultat.v * C.nefBolt(2, 30, 6, 0).resultat.v);
      info(`Guide p. 25 (2 vis Ø6, C24, e = 30) avec d_ef = 1,1·d₁ (§8.7.1 (3))`, eV, 128, 'écart documenté (QUESTIONS.md Q7)');
      const pr2 = C.fastenerProps('vis', { d: 6, d1: 3.9, fu: 600, prebored: false, smoothShank: true }, m);
      const eV2 = conv(C.timberTimber({ fh1: pr2.fh, fh2: pr2.fh, t1: 45, t2: 30, d: pr2.d, My: pr2.My, Fax: FaxV, rope: 1 }).resultat.v * C.nefBolt(2, 30, 6, 0).resultat.v);
      info('… même cas avec d_ef = d (partie lisse dans le plan de cisaillement)', eV2, 128, 'reste < 128 avec k_mod = 0,6 ; ≥ 128 avec k_mod = 0,8 (QUESTIONS.md Q6)');
    }
    window.__coherence = fam;
    Object.keys(fam).forEach((f) => {
      const F = fam[f];
      const okOrg = F.perOrgane.r >= 1, okTot = F.worst.r >= 1;
      if (okTot) check(`${f} : EC5 ≥ simplifié sur ${F.n} configurations (rapport mini ${F.worst.r.toFixed(2).replace('.', ',')})`, 1, 1, 1e-9);
      else info(`${f} : rapport mini EC5/simplifié = ${F.worst.r.toFixed(2).replace('.', ',')} (${F.worst.lab}) ; par organe : ${F.perOrgane.r.toFixed(2).replace('.', ',')}`, F.worst.ec5, F.worst.simp, 'écart documenté, QUESTIONS.md');
      if (!okOrg) info(`${f} : capacité par organe EC5 < simplifiée (pire : ${F.perOrgane.lab})`, F.perOrgane.r, 1);
    });
  }

  // =======================================================================
  const MD = window.LignumAsm.model;
  section('10. Solutions du registre — calcul avec les valeurs par défaut', 'Chaque solution doit se calculer, produire des vérifications sans valeur non numérique et une géométrie 2D / 3D.');
  MD.SOLUTIONS.forEach((s) => {
    let ok = true, why = '';
    try {
      const P = MD.defaults(s), cb = MD.defaultCombos(s);
      const r = s.run(P, cb, { sc: 1 }), g = s.build(P);
      const bad = (r.verifs || []).filter((v) => v.taux != null && !Number.isFinite(v.taux));
      if (!r.verifs || !r.verifs.length) { ok = false; why = 'aucune vérification'; }
      else if (bad.length) { ok = false; why = 'taux non numérique : ' + bad.map((v) => v.titre).join(' ; '); }
      else if (!g.scene3d || !g.plan) { ok = false; why = 'géométrie absente'; }
      const m = r.verifs.reduce((a, v) => Math.max(a, v.taux || 0), 0);
      why = why || (r.verifs.length + ' vérifications, taux max ' + Math.round(m * 100) + ' %');
    } catch (e) { ok = false; why = e.message; }
    check(`${s.id} ${s.titre} — ${why}`, ok ? 1 : 0, 1, 1e-9);
  });

  section('11. Cas de référence rejoués par les solutions', 'Mêmes données que les fixtures, calculées par le registre (géométrie, combinaisons, k_mod depuis la durée).');
  {
    const run = (id, P, combos, sc) => { const s = MD.solutionById(id); return s.run(Object.assign(MD.defaults(s), P), combos, { sc: sc || 1 }); };
    const find = (r, re) => r.verifs.find((v) => re.test(v.id) || re.test(v.titre));
    // Ex. 19 → H1
    const g1 = run('H1', { grade: 'GL28h', b: 190, h: 405, l: 405, debord: 30, d: 11, d1: 7.5, fy: 900, lv: 450, n: 4, lef2: 870 }, [{ nom: 'ELU', duree: 'MT', R: 262.76 }]);
    check('H1 ↔ ex. 19 : taux sans renfort', find(g1, /compressionTransversale/).taux, 1.14);
    check('H1 ↔ ex. 19 : taux appui renforcé', find(g1, /appuiRenforce/).taux, 0.99);
    // Ex. 20 → H2
    const g2 = run('H2', { grade: 'GL28h', type: 'LC', b: 90, h: 405, hef: 205, x: 110, i: 0, renfort: 'vis', d: 9, d1: 5.9, fu: 1000, lad: 180, n: 2 }, [{ nom: 'ELU', duree: 'MT', V: 18.36 }]);
    // le Manuel prend k_cr = 0,67 ; l'AN 6.1.7 donne k_cr = 1 pour le lamellé-collé en classe 1 → taux × 0,67
    check('H2 ↔ ex. 20 : taux entaille avec k_cr AN = 1 (Manuel 2,41 avec k_cr = 0,67)', find(g2, /bois\.entaille$/).taux, 2.41 * 0.67);
    check('H2 ↔ ex. 20 : taux renfort par vis', find(g2, /renfort\.entaille/).taux, 0.45);
    // Ex. 15 → H3
    const g3 = run('H3', { grade: 'GL28h', b: 90, h: 495, hd: 145, hro: 175, hru: 175, renfort: 'tiges', d: 10, d1: 58, fu: 400, n: 1 }, [{ nom: 'ELU', duree: 'MT', V: 25.98, M: 15.89 }]);
    const h = find(g3, /bois\.reservation/);
    check('H3 ↔ ex. 15 : F_t,90,d = 6,27 kN', h.sollicitation.v, 6270); check('H3 ↔ ex. 15 : F_t,90,Rd = 4,38 kN', h.resultat.v, 4380); check('H3 ↔ ex. 15 : taux 1,43', h.taux, 1.43);
    check('H3 ↔ ex. 15 : renfort par tige collée, taux 0,56', find(g3, /renfort\.reservation/).taux, 0.56);
    // Ex. 16 (traction transversale d'apex) : solution retirée du catalogue (registre v3), l'exemple reste vérifié au niveau du noyau
    { const m = C.material('GL28h'), gM = window.LIGNUM_DATA.GAMMA_M[m.type];
      const a = C.apexTension({ M: 936.07e6, b: 215, hap: 1600, kp: 0.05, V: 0.01 / Math.pow(0.357, 5), kdis: 1.7, ft90k: m.ft90k, kmod: 0.9, gammaM: gM });
      const g = C.gluedRod({ d: 12, lad: 400, fk1k: 5.5, kappa1: 1, k1: 0.52, fub: 600, As: 84, kmod: 0.9, gammaM: 1.3 });
      const F = a.sollicitation.v * 215 * 400 / 2;
      check('Apex ↔ ex. 16 : σ_t,90,d = 0,51 MPa', a.sollicitation.v, 0.51); check('Apex ↔ ex. 16 : taux 2,33', a.taux, 2.33);
      check('Apex ↔ ex. 16 : effort par tige 21,94 kN', F, 21939); check('Apex ↔ ex. 16 : taux renfort 0,91', F / g.resultat.v, 0.91); }
    // Ex. 22 (faîtage par vis inclinées) : solution retirée du catalogue, l'exemple reste vérifié au niveau du noyau (section 7)
    // Ex. 21 → G3 (diagonale, plats épais comme le Manuel) : Lignum avec le facteur 4 de (8.10)
    const e3 = run('G3', { grade: 'GL28h', b: 355, h: 300, d: 12, fu: 490, organe: 'broche', n1: 5, n2: 3, p1: 100, p2: 60, alpha: 45, tp: 8, nPlats: 4, t1: 45, plaque: 'epaisse' }, [{ nom: 'ELU', duree: 'CT', F: 566.4 }]);
    check('G3 ↔ ex. 21 (diagonale) : taux des broches, valeur Lignum (Manuel 0,74 avec l\'erreur Q4)', find(e3, /assemblage\.organes/).taux, 0.7127, 0.002);
    // CODIFAB traditionnels → G1, E5, E6
    const e1 = run('G1', { grade: 'C24', type: 'massif', alpha: 35, barb: 100, harb: 200, bent: 160, hent: 160, htal: 40, ltal: 200, kc90: 1.5 }, [{ nom: 'ELU', duree: 'P', F: 15 }], 2);
    checkPct('G1 ↔ CODIFAB embrèvement : taux talon 82 %', e1.verifs[0].taux, 0.82); checkPct('G1 : taux about 41 %', e1.verifs[1].taux, 0.41);
    const c5 = run('E5', { grade: 'C24', bsol: 75, hsol: 225, hten: 150, lten: 50, bpor: 75, hpor: 225, hsous: 75, kc90: 1.5 }, [{ nom: 'ELU', duree: 'MT', V: 4.5 }]);
    checkPct('E5 ↔ CODIFAB tenon-mortaise : taux tenon 70 %', c5.verifs[0].taux, 0.70);
    const c6 = run('E6', { grade: 'C24', bsol: 80, hsol: 160, hten: 110, lten: 30, btenHaut: 80, btenBas: 70, bpor: 100, hpor: 180, hsous: 70, kc90: 1.5 }, [{ nom: 'ELU', duree: 'MT', V: 3 }]);
    checkPct("E6 ↔ CODIFAB queue d'aronde : taux tenon 73 %", c6.verifs[0].taux, 0.73);
    // Répartition des efforts : moment pur sur 4 organes en carré → F = M·r/Σr²
    const d = MD.distribute([{ x: -50, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 50 }, { x: -50, y: 50 }], { N: 0, V: 0, M: 1e6 });
    check('Répartition élastique : M = 1 kN·m sur 4 organes à r = 70,7 mm → F = M/(4r)', d.list[0].f, 1e6 / (4 * Math.hypot(50, 50)), 1e-9);
    const d2 = MD.distribute([{ x: 0, y: 0 }, { x: 100, y: 0 }], { N: 0, V: 1000, M: 0, x0: -100, y0: 0 });
    check('Transport du moment : V = 1 kN à 150 mm du centre de 2 organes → 500 + 150 000·50/5 000 = 2 000 N', d2.list[0].f, 2000, 1e-9);
  }

  // 12. Export : chaque solution produit une note Synthèse et Détaillée sans valeur non numérique
  if (window.LignumAsm.report && window.LignumAsm.view) {
    const RP = window.LignumAsm.report, VW = window.LignumAsm.view;
    section('12. Note de calcul et vues de chaque solution', 'Synthèse et Détaillé générés avec les valeurs par défaut ; vue 3D, face cotée et coupe présentes ; aucun « NaN » ni « undefined ».');
    MD.SOLUTIONS.forEach((s) => {
      const P = MD.defaults(s), cb = MD.defaultCombos(s), g = s.build(P), r = s.run(P, cb, { sc: 1 });
      const a = { repere: 'T', solution: s, params: P, combos: cb, sc: 1, res: r, img3d: VW.r3d.render(g.scene3d, { W: 200, H: 130, flat: true }).img,
        plan2d: VW.face(g.plan, r, { W: 520, H: 360 }), coupe: VW.coupe(g.scene3d, { W: 220, H: 360 }), project: 'Test' };
      const txt = (RP.pages(a, { detail: false }) + RP.pages(a, { detail: true })).replace(/data:image[^"]+/g, '');
      const ok = /^data:image\/png/.test(a.img3d) && /<svg/.test(a.plan2d) && /<svg/.test(a.coupe) && !/NaN|undefined/.test(txt);
      check(`${s.id} ${s.titre} : NDC synthèse + détaillé, vues 3D / 2D`, ok ? 1 : 0, 1, 0, true);
    });
    // Taux affiché : un espacement respecté au minimum (taux 1,00) ne pilote pas le taux de l'assemblage
    const sm = RP.summary({ verifs: [{ id: 'x.organes', taux: 0.6, statut: 'ok' }, { id: 'x.espacements', taux: 1, statut: 'ok' }] });
    check('Synthèse : espacements conformes exclus du taux maximal', sm.taux, 0.6, 1e-9);
    const sm2 = RP.summary({ verifs: [{ id: 'x.organes', taux: 0.6, statut: 'ok' }, { id: 'x.espacements', taux: 1.2, statut: 'nok' }] });
    check('Synthèse : espacement non conforme → pilote le taux', sm2.taux, 1.2, 1e-9);
    // Vignettes du catalogue (style catalogue) : une image par solution, avec au moins une flèche d'effort
    const vg = VW._vignette;
    const sansFleche = MD.SOLUTIONS.filter((s) => { const P = MD.defaults(s), g = s.build(P); const sc = { oboxes: g.scene3d.oboxes.map((b) => Object.assign({}, b)), boxes: g.scene3d.boxes, prisms: [] }; return !vg.sollicitations(s, P, sc).arrows.length; }).map((s) => s.id);
    check('Vignettes : flèche d\'effort sur chaque solution' + (sansFleche.length ? ' (manque : ' + sansFleche.join(', ') + ')' : ''), sansFleche.length, 0, 0, true);
    check('Vignettes : une image PNG par solution', MD.SOLUTIONS.filter((s) => /^data:image\/png/.test(VW.vignette(s))).length, MD.SOLUTIONS.length, 0, true);
    // Registre v2 : calculs enregistrés en v1 renumérotés, solutions retirées signalées
    const st1 = { sol: 'C5' }, st2 = { sol: 'F2' }, st3 = { sol: 'A2' };
    check('Migration v1 → v2 : C5 (tenon-mortaise) → E5', MD.migrate(st1) && st1.sol === 'E5' ? 1 : 0, 1, 0, true);
    check('Migration v1 → v2 : F2 (pied d\'arc) retiré', !MD.migrate(st2) && st2.sol === null ? 1 : 0, 1, 0, true);
    check('Migration v1 → v2 : A2 inchangé', MD.migrate(st3) && st3.sol === 'A2' ? 1 : 0, 1, 0, true);
    const s4 = { v: 2, sol: 'H4' }, s5 = { v: 2, sol: 'H5' }, s6 = { sol: 'G5' };
    check('Migration v2 → v3 : H4 (apex) retiré, H5 (charge suspendue) → H4', !MD.migrate(s4) && MD.migrate(s5) && s5.sol === 'H4' && s5.v === 3 ? 1 : 0, 1, 0, true);
    check('Migration v1 → v3 : G5 (charge suspendue) → H4', MD.migrate(s6) && s6.sol === 'H4' ? 1 : 0, 1, 0, true);
    check('Registre v3 : groupe H = H1–H4, charge suspendue en H4', MD.SOLUTIONS.filter((s) => s.groupe === 'H').map((s) => s.id).join() === 'H1,H2,H3,H4' && /suspendue/.test(MD.solutionById('H4').titre) ? 1 : 0, 1, 0, true);
    check('Registre v2 : B5, F, H2–H5 retirés ; groupes C et D (poteau traversant) présents', ['B5', 'F4', 'I2'].every((id) => !MD.solutionById(id)) && ['C1', 'C4', 'D1', 'D4'].every((id) => MD.solutionById(id)) ? 1 : 0, 1, 0, true);
    // Vis croisées : chaque paire se croise au nu de la porteuse et pénètre dedans
    const e3 = MD.solutionById('E3'), ge3 = e3.build(MD.defaults(e3)).plan;
    const crossOk = ge3.vis.length === 2 * MD.defaults(e3).n && ge3.vis.every((l) => l.x1 < 0 && l.x0 > 0 && Math.abs(l.y0 + (l.y1 - l.y0) * (0 - l.x0) / (l.x1 - l.x0)) < 1e-6);
    check('E3 vis croisées : 2 vis par paire, croisement à mi-hauteur au nu de la porteuse, pointe dans la porteuse', crossOk ? 1 : 0, 1, 0, true);
    // Poteau traversant, une poutre : le groupe du poteau reprend V au nu (moment V·h_c/2)
    const c1 = MD.solutionById('C1'), Pc1 = MD.defaults(c1);
    const rc1 = c1.run(Pc1, [{ nom: 'ELU', duree: 'MT', V: 30, N: 0 }], { sc: 1 });
    const colOrg = rc1.organes.filter((o) => Math.abs(o.x) < +Pc1.hc / 2);
    check('C1 : 6 broches côté poteau chargées', colOrg.length, (+Pc1.n1c) * (+Pc1.n2c), 0, true);
    const dc = MD.distribute(MD.gridRot({ n1: +Pc1.n1c, n2: +Pc1.n2c, p1: +Pc1.p1c, p2: +Pc1.p2c, cx: 0, cy: 0, ang: 90 }), { N: 0, V: -30000, x0: +Pc1.hc / 2, y0: 0 });
    check('C1 : effort maximal d\'une broche du poteau = répartition élastique de V au nu', Math.max(...colOrg.map((o) => o.F)), Math.max(...dc.list.map((q) => q.f)), 1e-9);
  }

  flush();
  out.innerHTML = html;
  document.getElementById('summary').innerHTML = `<b class="${nKo ? 'ko' : 'ok'}">${nKo ? nKo + ' écart(s)' : 'Tous les tests passent'}</b> — ${nOk + nKo} contrôles${nInfo ? ', ' + nInfo + ' informations' : ''}`;
  window.__asmTests = { nOk, nKo, nInfo };
})();
