# Module Assemblages — questions et écarts ouverts

Écarts relevés en comparant le noyau `src/assemblages/core` aux références. Conformément au cahier des
charges, **aucune formule n'a été ajustée pour coller** : chaque écart est expliqué ici et apparaît en
« info » dans `tests/assemblages/index.html`.

| N° | Sujet | Constat | Effet | À valider |
|---|---|---|---|---|
| Q1 | Ex. 18 — résistance d'une pointe Ø4 sur plat de 6 mm | Le Manuel lit R_k = 1,72 kN dans son tableau XVI-19 (non reproduit). Johansen (8.10), plaque épaisse (t = 6 ≥ d = 4), sans effet de corde : 2,07 kN. | Lignum +20 % | Hypothèses du tableau XVI-19 (ρ_k, f_u, plaque mince ?). Les tests reprennent R_k = 1,72 kN pour la suite de l'exemple. |
| Q2 | Ex. 18 — plat S275 | Le texte écrit N_plat,Rd = 163 296 N puis utilise 195,05 kN ; 0,9·430·630/1,25 = 195 048 N. | aucun | coquille du Manuel |
| Q3 | Ex. 19 — appui renforcé | Formule de l_ef,2 (tableau IX-14) reconstituée depuis l'exemple : le texte affiche « 190·785·1,6 » mais le résultat 264 442 N correspond à l_ef,2 = 870 mm. N_cr est écrit avec E = 21 000 MPa mais calculé avec 210 000 MPa. | aucun | Lire le tableau IX-14 dans le vol. 2 pour coder l_ef,2 (aujourd'hui saisi). |
| Q4 | **Ex. 21 — broches, bois extérieur** | Le Manuel calcule f_h·t₁·d·[√(2 + **M_y**/(f_h·d·t₁²)) − 1] = 7 587 N : il **omet le facteur 4** de (8.10) (d) / (8.11) (g). Avec le 4 : 9 648 N. Le test « sans le 4 » redonne exactement 7 587 N. | Lignum +4,3 % sur R_k par broche, taux −3,7 % | Erreur du Manuel (côté sécurité). |
| Q5 | Ex. 21 — plats de 8 mm, broches Ø12 | Le Manuel traite les plats insérés comme **épais** alors que t = 8 < d = 12 : §8.2.3 (1) demande une interpolation entre plaque mince et épaisse (R_k −16 %). Lignum interpole par défaut et propose le choix « épaisse » à justifier (plats insérés serrés). | −16 % si interpolation | Règle à retenir pour les plats insérés en fente. |
| Q6 | **Guide CODIFAB « tiges », cohérence** | Consigne : EC5 complet (k_mod = 0,6, γ_M = 1,3, ÷ 1,35) ≥ méthode simplifiée. Vrai pour les applications numériques du guide (pointes 52,8 ≥ 45,2 daN ; boulons 602 ≥ 353 daN) et pour les boulons sur plaque centrale. **Faux** sur une partie du domaine pour les pointes (rapport mini 0,64 à d = 2,5, e = 80 ; 0,82 dans le domaine des tableaux e ≤ 60), les boulons bois-bois (0,87 à e = 200) et les tire-fonds (0,33). Avec k_mod = 0,8 toutes les configurations pointes / boulons passent (≥ 1,09). La formule simplifiée croît en √e sans plafond, alors que l'EC5 plafonne au mode à rotules plastiques. | — | **Le guide suppose-t-il k_mod = 0,8 (charges d'exploitation) plutôt que 0,6 ?** |
| Q7 | Guide CODIFAB « tiges », vis Ø6 (p. 25) | Avec d_ef = 1,1·d₁ (§8.7.1 (3), filet dans le plan de cisaillement) : 83 daN < 128 daN. Avec d_ef = d : 109 daN. Avec d_ef = d et k_mod = 0,8 : 145 daN. | — | Hypothèses de d_ef et de k_mod du guide. Aussi : exemple p. 31 calculé avec le coefficient feuillus 2,9 pour de l'épicéa. |
| Q8 | Ex. 20 — tige collée | R_d imprimé 11,36 kN alors que min(13,92/1,25 ; 29,65·0,8/1,3) = 11,14 kN ; le taux publié (0,53) correspond bien à 11,14 kN. | aucun | coquille |
| Q9 | CODIFAB traditionnels — tenon-mortaise | Les applications numériques de la mortaise et de la compression utilisent V = 6 000 N et h_sous-mor = 60 mm (énoncé : 4 500 N et 75 mm) ; k_ser,ten utilise h = 165 mm (h_ten = 150). | — | Les tests reprennent les valeurs effectivement utilisées. |
| Q10 | CODIFAB traditionnels — queue d'aronde | Mortaise avec h_sous-mor = 60 mm (énoncé 70) ; k_ser avec b = 70 (b_ten-haut = 80), h_ten = 120 (110). | — | idem |
| Q11 | Ex. 17 et 22 — k_mod | Exemples avec neige à altitude > 1000 m et k_mod = 0,9 (court terme). En France (AN EN 1995-1-1 tab. 2.2) la neige au-delà de 1000 m est de moyen terme (0,8). | Manuel +12,5 % sur la part bois | Choix du Manuel (paramètres suédois ?). Les tests reprennent 0,9. |
| Q12 | Flambement des vis comprimées | Non traité par l'EC5 : méthode du Manuel (tab. IX-15, Bejtka & Blass) codée et citée comme telle ; les ETA récentes donnent leurs propres règles. | — | Accepter cette méthode par défaut ? |

## Points d'architecture (écarts au cahier des charges)

- **Pas d'étape de build** : Lignum est en scripts classiques (aucun Node/npm sur le poste). Le code est rangé
  comme demandé (`src/assemblages/core|model|report|view|ui`) mais sans TypeScript ; le type `Verification`
  est documenté en tête de `core/verif.js`.
- **Formules** : texte Unicode lisible (pas de KaTeX), cohérent avec le reste de Lignum.
- **Rendu 3D** : Firmitas n'utilise pas three.js mais son propre moteur à tampon de profondeur (`js/r3d.js`) ;
  c'est lui qui est repris (`src/assemblages/view/r3d.js`), étendu aux pièces inclinées ; vue orientable à la souris.
- **Produits sous ETA** (équerres, étriers, sabots, connecteurs cachés, équerres CLT) : l'utilisateur saisit
  le n° d'ETA et les résistances caractéristiques R_k ; Lignum applique k_mod/γ_M et l'interaction
  déclarée. Aucune base de produits n'est embarquée.
- **Taux affiché** : les espacements posés exactement au minimum donnent un taux de conformité de 100 % ;
  ils ne pilotent le taux de l'assemblage que s'ils sont non conformes (voir SOURCES.md).
- **Miniatures du catalogue** : générées à l'ouverture par le moteur 3D (≈ 5 s pour 37 solutions sur un
  portable courant), puis gardées en mémoire pendant la session.

## À valider par l'ingénieur

- Q6 (k_mod 0,6 vs 0,8 dans le guide CODIFAB tiges) et Q11 (k_mod 0,9 neige > 1000 m dans le Manuel).
- Q4 (facteur 4 de (8.10) dans l'ex. 21) : Lignum suit la norme, taux 0,71 au lieu de 0,74.
- Q12 : méthode de flambement des vis comprimées (Bejtka & Blass, Manuel tab. IX-15).
- Q5 : plats de 8 mm avec d = 12 traités par interpolation mince / épaisse (le Manuel les prend épais).
