# Module Assemblages — clause → fonction → test

Normes : NF EN 1995-1-1 (2005) + A1 (2008) + A2 (2014), NF EN 1995-1-1/NA (2010), NF EN 1993-1-1 et 1-8.
Fonctions : `window.LignumAsm.core` (`src/assemblages/core/*.js`). Tests : `tests/assemblages/index.html`
(section n°) et fixtures `tests/assemblages/fixtures/*.json`.

| Clause | Objet | Fonction | Tests |
|---|---|---|---|
| §8.3.1.1 (8.15), (8.16) | Portance locale des pointes | `fhNail` | 1 ; 3 (ex. 18) ; 9 |
| §8.3.1.1 (8.14) | M_y,Rk pointes rondes / carrées | `MyNail` | 1 ; 3 ; 9 |
| §8.3.1.1 (8), (8.17), tab. 8.1 | k_ef, n_ef des pointes | `kefNail`, `nefNail` | 1 ; 3 |
| §8.3.1.3, §8.5.1.2 (8.20)–(8.22), (8.36), (8.37) | Portance dans les panneaux | `fhPanel` | 1 |
| §8.5.1.1 (8.31)–(8.33) | Portance boulons / broches, k90 | `fhBolt`, `k90` | 1 ; 6 (ex. 21) ; 9 |
| §8.5.1.1 (8.30) | M_y,Rk boulons, broches, tire-fonds | `MyBolt` | 6 |
| §8.5.1.1 (4), (8.34) | n_ef boulons / broches (interpolé vers n à 90°) | `nefBolt` | 1 ; 6 |
| §8.7.1 (2)–(5) (A2) | d_ef des tire-fonds, règles pointes / boulons | `dEfScrew`, `fastenerProps` | 9 |
| §8.2.2 (8.6)–(8.8) | Johansen bois-bois et bois-panneau | `timberTimber` | 1 ; 9 |
| §8.2.2 (2) | Effet de corde plafonné (15 / 25 / 50 / 100 / 25 / 0 %) | `ropeLimit`, `withRope` | 1 ; 9 |
| §8.2.3 (8.9)–(8.13) | Johansen bois-métal, plaque mince / épaisse, interpolation | `steelTimber` | 1 ; 3 ; 6 |
| §8.1.3 | Plans de cisaillement multiples (plats insérés) | `multiplePlates` | 6 (ex. 21) |
| Tab. 8.2, 8.4, 8.5, 8.6 (A2) | Espacements et distances minimaux selon α | `minSpacings`, `checkSpacings` | 1 ; 2 (ex. 17) ; 7 (ex. 22) |
| §8.3.3 (8.27), (8.28), §8.7.3 | Interaction axial + latéral | `interaction` | 1 |
| §8.1.4 (8.2)–(8.4) | Fendage F_90,Rk | `F90Rk`, `splitting` | 1 ; 8 (chevilles) |
| Annexe A (A.1)–(A.7) (A2) + AN 2 | Cisaillement de bloc et de plaque | `blockShear`, `tef` | 6 (ex. 21) |
| §8.7.2 (4) (8.38), (8.39) | Arrachement des vis | `withdrawal` | 2 ; 3 ; 4 ; 5 ; 7 |
| §8.7.2 (5) (8.40a) | Arrachement, paramètres ETA | `withdrawal` (f_ax,k, ρ_a) | — |
| §8.7.2 (6) (8.40b) | Traversée de la tête | `headPullThrough` | 1 |
| §8.7.2 (7) (8.40c) + Manuel tab. VII-10 | Traction de la vis | `tension` | 2 ; 3 ; 5 ; 7 |
| §8.7.2 (8) (8.41) | n_ef = n^0,9 | `nefScrewAxial` | 2 ; 3 ; 7 |
| Manuel vol. 3 tab. IX-15 (hors EC5) | Flambement des vis comprimées | `screwBuckling` | 4 (ex. 19) |
| Manuel vol. 3 tab. IX-14 | Appui renforcé par vis | `reinforcedSupport` | 4 |
| §6.1.5 (6.3), (6.4) + **AN 6.1.5 (4)** | Compression transversale, k_c,90 (h > 300 mm : 1,75 LC/LVL, 1,50 massif) | `kc90`, `compressionPerp` | 1 ; 4 |
| §6.2.2 (6.16) | Compression oblique | `fcAlpha`, `compressionOblique` | 1 ; 8 |
| **AN 6.1.7** | k_cr selon classe de service et matériau | `kcrAN` | 1 |
| §6.5.2 (6.60)–(6.62) + AN 6.5.2 | Entailles | `notch` | 5 (ex. 20) |
| Manuel vol. 3 tab. XI-2, XVI-23/24 | Renforts d'entaille (traction transversale, tiges collées) | `notchTension`, `gluedRod` | 5 |
| Guide CODIFAB traditionnels §4.1 | Embrèvement : talon (k_maj), about (h'_tal,ef), entrait, k_ser | `embrevement` | 8 |
| Guide CODIFAB §4.2 | Tenon-mortaise (k_cal = 1,29), k_ser | `tenonMortaise` | 8 |
| Guide CODIFAB §4.3 | Queue d'aronde (k_cal = 1,61), k_ser | `queueAronde` | 8 |
| Guide CODIFAB §4.4 | Chevilles R_v,k = 9,5·n·d², fendage | `chevilles` | 8 |
| §7.1 tab. 7.1, §7.1 (3), (4) | k_ser, ×2 acier-bois, k_u = 2/3·k_ser | `kser`, `ku` | 1 |
| **AN 8.1.2 (3)** | Cumul de modes : 0,67 ≤ k₁/k₂ ≤ 1,5 et Δjeu ≤ 1 mm | `cumulModes` | 1 |
| EN 1993-1-1 (6.6), (6.7) + AN EC5 8.2.3 (2) | Plat en traction, section brute et nette | `plateTension` | 3 (ex. 18) |
| EN 1993-1-8 tab. 3.4 | Pression diamétrale, cisaillement des organes | `bearing`, `pinShear` | 1 ; 10 ; 12 (via les solutions bois-métal) |
| Guide CODIFAB tiges (C4Ci, 2018) | Contrôle de cohérence de la méthode simplifiée | (tests) | 9 |

## Solutions du registre (`src/assemblages/model/registre.js`)

Chaque solution (groupes A à J, registre v3) est calculée avec ses valeurs par défaut (section 10), produit sa note Synthèse et
Détaillée, sa vue 3D, sa face cotée et sa coupe sans valeur non numérique (section 12). Rejouées sur un cas de
référence publié (section 11) : H1 ↔ Manuel ex. 19, H2 ↔ ex. 20, H3 ↔ ex. 15,
G3 ↔ ex. 21, G1 / E5 / E6 ↔ guide CODIFAB assemblages traditionnels. L'ex. 22 (faîtage par vis inclinées, section 7)
et l'ex. 16 (traction transversale d'apex, section 11) restent vérifiés au niveau du noyau, les solutions
correspondantes ayant été retirées du catalogue.

Taux affiché d'un assemblage : maximum des vérifications de résistance ; les dispositions constructives
(espacements, pinces) sont des contrôles de conformité qui ne pilotent le taux que lorsqu'elles ne sont pas
respectées (section 12).

### Registre v2 (6 décembre 2026)

- Nouveaux groupes **C — poteau traversant, une poutre** et **D — poteau traversant, deux poutres** :
  plat d'âme traversant broché (8.11), plats extérieurs boulonnés (8.12)/(8.13), étrier et connecteur caché
  (résistances ETA). Un groupe d'organes dans chaque poutre et un dans le poteau (fil vertical), effort
  appliqué au nu du poteau (moment V·e repris par chaque groupe) ; deux poutres : N transmis par le plat
  continu, le poteau reprend V₁ + V₂ et le moment de leur dissymétrie (tests section 12).
- Retirés : vis inclinées poutre / poteau (ancien B5), rotules (ancien groupe F : faîtage, pied d'arc,
  clé d'arc), liaisons de panneaux mur–plancher, mur–mur, mur–poutre, mur–béton (anciens H2 à H5).
- Renumérotation : ancien C → E, D → F, E → G, G → H, H1 → I1, I1 → J1. Les calculs enregistrés sont
  migrés à l'ouverture du module (`model.migrate`) ; ceux d'une solution retirée sont signalés et conservés.
- Étrier, connecteur caché et vis croisées (E1 à E3) : porteuse dessinée comme une poutre (section
  b_s × h_s, dessus arasé). Vis croisées dans le plan de la solive, croisement au nu de la porteuse ;
  organes noyés dans le bois rendus en transparence.

### Registre v3 (11 décembre 2026)

- Retirée : traction transversale d'apex (ancien H4). La charge suspendue devient H4 (ancien H5).
  Migration v2 → v3 dans `model.migrate` ; l'ex. 16 du Manuel reste vérifié sur les fonctions du noyau.
- Vignettes du catalogue (`view/vignette.js`, style « catalogue » de r3d) : une poutre décrite par
  plusieurs pièces (entaille, réservation) est dessinée d'un seul tenant, sans arêtes de joint.
