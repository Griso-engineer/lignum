/* ==========================================================================
   Lignum · Assemblages · core — ruptures fragiles
   Fendage §8.1.4 (8.2)–(8.4) ; cisaillement de bloc et de plaque, annexe A (A2),
   normative en France et applicable aussi au bois-bois et au bois-panneau (AN 2).
   ========================================================================== */
(function () {
  'use strict';
  const core = window.LignumAsm.core;
  const { V, val } = core;

  /**
   * Capacité au fendage — (8.4) ; w = 1 sauf plaques embouties (w = max((w_pl/100)^0,35 ; 1)).
   * p = { b, h, he, wpl? } en mm ; renvoie la valeur caractéristique F90,Rk [N].
   */
  function F90Rk(p) {
    const w = p.wpl ? Math.max(Math.pow(p.wpl / 100, 0.35), 1) : 1;
    const v = p.he < p.h ? 14 * p.b * w * Math.sqrt(p.he / (1 - p.he / p.h)) : Infinity;
    return V({
      id: 'fragile.F90Rk', titre: 'Capacité caractéristique au fendage', clause: 'EN 1995-1-1 §8.1.4 (8.4)',
      formule: 'F_90,Rk = 14·b·w·√(h_e / (1 − h_e/h))',
      valeurs: { b: val(p.b, 'mm', 'épaisseur'), h: val(p.h, 'mm', 'hauteur'), he: val(p.he, 'mm', 'distance de la rive chargée à l\'organe le plus éloigné'), w: val(w, '') },
      resultat: val(v, 'N'), statut: 'info'
    });
  }
  /**
   * Vérification au fendage — (8.2) : F_v,Ed = max(F_v,Ed,1 ; F_v,Ed,2) ≤ F_90,Rd.
   * p = { b, h, he, wpl?, kmod, gammaM, Fv1, Fv2 } (efforts de calcul en N)
   */
  function splitting(p) {
    const rk = F90Rk(p);
    const Rd = rk.resultat.v * p.kmod / p.gammaM;
    const Fv = Math.max(Math.abs(p.Fv1 || 0), Math.abs(p.Fv2 || 0));
    return V({
      id: 'fragile.fendage', titre: 'Fendage (traction perpendiculaire au fil)', clause: 'EN 1995-1-1 §8.1.4 (8.2)–(8.4)',
      formule: 'max(F_v,Ed,1 ; F_v,Ed,2) ≤ F_90,Rd = k_mod·F_90,Rk/γ_M',
      valeurs: { F90Rk: val(rk.resultat.v, 'N'), kmod: val(p.kmod, ''), gammaM: val(p.gammaM, '') },
      resultat: val(Rd, 'N'), sollicitation: val(Fv, 'N'), niveau: 'synthese', sous: [rk]
    });
  }

  /**
   * Épaisseur efficace t_ef — (A.6) plaques minces, (A.7) plaques épaisses (A2).
   * mode : 'a' | 'b' (mince) ; 'd' | 'g' | 'e' | 'h' (épaisse) ; pour c, f, j/l, k, m on prend t1.
   */
  function tef(mode, t1, My, d, fh) {
    switch (mode) {
      case 'a': return 0.4 * t1;
      case 'b': return 1.4 * Math.sqrt(My / (d * fh));
      case 'e': case 'h': return 2 * Math.sqrt(My / (fh * d));
      case 'd': case 'g': return t1 * (Math.sqrt(2 + 4 * My / (fh * d * t1 * t1)) - 1);
      default: return t1;
    }
  }
  /**
   * Cisaillement de bloc — annexe A (A.1)–(A.5), A2.
   * p = { Lnet_t, Lnet_v, t1, mode, My, d, fh, ft0k, fvk } ; valeurs de calcul si ft0, fv fournis en « design ».
   * Renvoie F_bs,Rk (ou F_bs,Rd si les résistances passées sont de calcul).
   */
  function blockShear(p) {
    const full = ['c', 'f', 'j', 'l', 'k', 'm'].includes(p.mode);
    const te = full ? p.t1 : tef(p.mode, p.t1, p.My, p.d, p.fh);
    const Anet_t = p.Lnet_t * p.t1;
    const Anet_v = full ? p.Lnet_v * p.t1 : p.Lnet_v / 2 * (p.Lnet_t + 2 * te);
    const r1 = 1.5 * Anet_t * p.ft0, r2 = 0.7 * Anet_v * p.fv;
    const R = Math.max(r1, r2);
    const out = V({
      id: 'fragile.bloc', titre: 'Cisaillement de bloc (rupture le long du périmètre du groupe)', clause: 'EN 1995-1-1 annexe A (A.1)–(A.7) + AN 2',
      formule: 'F_bs = max(1,5·A_net,t·f_t,0 ; 0,7·A_net,v·f_v)' + (full ? ', A_net,v = L_net,v·t₁' : ', A_net,v = L_net,v/2·(L_net,t + 2·t_ef)'),
      valeurs: {
        Lnet_t: val(p.Lnet_t, 'mm', 'longueur nette en traction'), Lnet_v: val(p.Lnet_v, 'mm', 'longueur nette en cisaillement'),
        t1: val(p.t1, 'mm'), tef: val(te, 'mm', 'épaisseur efficace (mode ' + p.mode + ')'),
        Anet_t: val(Anet_t, 'mm²'), Anet_v: val(Anet_v, 'mm²'), ft0: val(p.ft0, 'MPa'), fv: val(p.fv, 'MPa'),
        r1: val(r1, 'N', '1,5·A_net,t·f_t,0'), r2: val(r2, 'N', '0,7·A_net,v·f_v')
      },
      resultat: val(R, 'N'), statut: 'info'
    });
    if (p.Fd != null) {
      out.sollicitation = val(Math.abs(p.Fd), 'N');
      out.taux = Math.abs(p.Fd) / R; out.statut = out.taux <= 1 ? 'ok' : 'nok'; out.niveau = 'synthese';
    }
    return out;
  }

  Object.assign(core, { F90Rk, splitting, tef, blockShear });
})();
