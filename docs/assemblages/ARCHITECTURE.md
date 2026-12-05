# Module Assemblages — architecture

Trois couches séparées, en scripts classiques (pas de build, comme le reste de Lignum) :

```
src/assemblages/
  core/     couche 3 — briques EC5 pures, sans interface (namespace window.LignumAsm.core)
  model/    couches 1-2 — registre des typologies et solutions, géométrie, répartition des efforts
  report/   objets Verification → note de calcul (Synthèse / Détaillé)
  view/     rendu 2D (SVG coté) et 3D (moteur à tampon de profondeur repris de Firmitas), miniatures
  ui/       tuiles, formulaires, résultats
tests/assemblages/   index.html (runner) + run.js + fixtures/*.json
docs/assemblages/    ARCHITECTURE.md, SOURCES.md, QUESTIONS.md
```

## Format unique : Verification

Toutes les fonctions de `core` renvoient (ou composent) des objets :

```
{ id, titre, clause, formule,
  valeurs: { clé: { v, unite, desc } },
  resultat: { v, unite },
  sollicitation?: { v, unite },
  taux?,                      // sollicitation / résistance
  statut: 'ok' | 'nok' | 'info',
  niveau: 'synthese' | 'detail',
  sous?: Verification[],      // détail (modes de Johansen, espacements…)
  note? }
```

L'interface et la note de calcul lisent la même source. Unités internes : N, mm, MPa, N·mm.

## Fichiers du noyau

| Fichier | Contenu |
|---|---|
| `verif.js` | Constructeur `V`, `val`, `maxTaux` |
| `props.js` | Portance locale (pointes, boulons, broches, panneaux), M_y,Rk, d_ef des vis, règles par organe |
| `johansen.js` | Bois-bois / panneau (8.6, 8.7), bois-métal (8.9–8.13) avec interpolation, plats multiples, effet de corde |
| `groupe.js` | n_ef, espacements (tableaux 8.2, 8.4, 8.5, 8.6), interaction axial + latéral |
| `fragile.js` | Fendage (8.4), cisaillement de bloc (annexe A) |
| `vis.js` | Vis chargées axialement : arrachement, traversée, traction, flambement, résistance de calcul |
| `bois.js` | Compression transversale / oblique, k_c,90 (AN), k_cr (AN), entailles, appui renforcé, tiges collées |
| `traditionnels.js` | Embrèvement, tenon-mortaise, queue d'aronde, chevilles (guide CODIFAB) |
| `rigidite.js` | k_ser, k_u, cumul de modes (AN 8.1.2 (3)) |
| `acier.js` | Plats EC3 : section brute / nette, pression diamétrale (repris de Firmitas), cisaillement |

Les propriétés des bois proviennent de `js/data.js` (EN 338, EN 14080), partagé avec le module Éléments.
