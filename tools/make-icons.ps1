# Génère les 4 icônes de la page d'accueil (icons/*.svg) en axonométrie isométrique à 30°.
# Usage : powershell -ExecutionPolicy Bypass -File tools/make-icons.ps1
# Bois : faces supérieures #EDEDED, faces latérales #D6D6D6, trait noir 1,5 px à bouts arrondis.
# Accent (charges, organes métalliques) : couleur d'accent de Lignum.
param([string]$Accent = '#FE7C2B')

$ErrorActionPreference = 'Stop'
$inv = [Globalization.CultureInfo]::InvariantCulture
$C30 = [math]::Cos([math]::PI / 6)
$TOP = '#EDEDED'; $SIDE = '#D6D6D6'; $INK = '#111110'

function Proj([double]$x, [double]$y, [double]$z) { , @((($x - $y) * $C30), (($x + $y) * 0.5 - $z)) }

# ---------- scène ----------
$script:shapes = New-Object System.Collections.ArrayList
function Poly($pts3, $fill, [double]$sw = 1.5) {
  $p = @(); foreach ($q in $pts3) { $p += , (Proj $q[0] $q[1] $q[2]) }
  [void]$script:shapes.Add(@{ t = 'poly'; p = $p; fill = $fill; sw = $sw })
}
function Line3($pts3, $stroke, [double]$sw = 1.5) {
  $p = @(); foreach ($q in $pts3) { $p += , (Proj $q[0] $q[1] $q[2]) }
  [void]$script:shapes.Add(@{ t = 'line'; p = $p; stroke = $stroke; sw = $sw })
}
function Dot3($x, $y, $z, [double]$r, $fill) {
  $c = Proj $x $y $z
  [void]$script:shapes.Add(@{ t = 'circ'; c = $c; r = $r; fill = $fill })
}
# pavé (x0..x1, y0..y1, z0..z1) : faces vues = dessus, face x = x1, face y = y1
function Box($x0, $x1, $y0, $y1, $z0, $z1, $top = $TOP, $side = $SIDE) {
  Poly @(@($x0, $y0, $z1), @($x1, $y0, $z1), @($x1, $y1, $z1), @($x0, $y1, $z1)) $top
  Poly @(@($x1, $y0, $z0), @($x1, $y1, $z0), @($x1, $y1, $z1), @($x1, $y0, $z1)) $side
  Poly @(@($x0, $y1, $z0), @($x1, $y1, $z0), @($x1, $y1, $z1), @($x0, $y1, $z1)) $side
}
# flèche verticale descendante (charge) arrivant en (x, y, z)
function LoadArrow($x, $y, $z, [double]$len = 15) {
  Line3 @(@($x, $y, ($z + $len)), @($x, $y, ($z + 4))) $Accent 1.5
  $tip = Proj $x $y $z
  [void]$script:shapes.Add(@{ t = 'head'; tip = $tip; w = 2.6; h = 5; fill = $Accent; dir = 'down' })
}
# cercle (rayon r) dans un plan x–z à l'ordonnée y, centre (cx, cz)
function CirclePts($cx, $y, $cz, $r, [int]$n = 48) {
  $pts = @(); for ($i = 0; $i -lt $n; $i++) { $t = 2 * [math]::PI * $i / $n; $pts += , @(($cx + $r * [math]::Cos($t)), $y, ($cz + $r * [math]::Sin($t))) }; , $pts
}

# ---------- export ----------
function F([double]$v) { $v.ToString('0.##', $inv) }
function Save($name, $title) {
  # boîte englobante
  $xs = @(); $ys = @()
  foreach ($s in $script:shapes) {
    if ($s.t -eq 'circ') { $xs += ($s.c[0] - $s.r), ($s.c[0] + $s.r); $ys += ($s.c[1] - $s.r), ($s.c[1] + $s.r) }
    elseif ($s.t -eq 'head') { $xs += ($s.tip[0] - $s.w), ($s.tip[0] + $s.w); $ys += ($s.tip[1] - $s.h), $s.tip[1] }
    else { foreach ($q in $s.p) { $xs += $q[0]; $ys += $q[1] } }
  }
  $minX = ($xs | Measure-Object -Minimum).Minimum; $maxX = ($xs | Measure-Object -Maximum).Maximum
  $minY = ($ys | Measure-Object -Minimum).Minimum; $maxY = ($ys | Measure-Object -Maximum).Maximum
  $m = 9; $k = (120 - 2 * $m) / [math]::Max($maxX - $minX, $maxY - $minY)
  $ox = (120 - ($maxX - $minX) * $k) / 2 - $minX * $k; $oy = (120 - ($maxY - $minY) * $k) / 2 - $minY * $k
  $T = { param($q) (F ($q[0] * $k + $ox)) + ',' + (F ($q[1] * $k + $oy)) }
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.AppendLine('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="' + $title + '">')
  [void]$sb.AppendLine('  <title>' + $title + '</title>')
  [void]$sb.AppendLine('  <g stroke="' + $INK + '" stroke-linecap="round" stroke-linejoin="round">')
  foreach ($s in $script:shapes) {
    $vs = ' vector-effect="non-scaling-stroke"'
    switch ($s.t) {
      'poly' { [void]$sb.AppendLine('    <polygon points="' + (($s.p | ForEach-Object { & $T $_ }) -join ' ') + '" fill="' + $s.fill + '" stroke-width="' + (F $s.sw) + '"' + $vs + '/>') }
      'line' { [void]$sb.AppendLine('    <polyline points="' + (($s.p | ForEach-Object { & $T $_ }) -join ' ') + '" fill="none" stroke="' + $s.stroke + '" stroke-width="' + (F $s.sw) + '"' + $vs + '/>') }
      'circ' { $c = & $T $s.c; $cc = $c.Split(','); [void]$sb.AppendLine('    <circle cx="' + $cc[0] + '" cy="' + $cc[1] + '" r="' + (F ($s.r * $k)) + '" fill="' + $s.fill + '" stroke-width="1.5"' + $vs + '/>') }
      'head' {
        $tx = $s.tip[0] * $k + $ox; $ty = $s.tip[1] * $k + $oy; $w = $s.w * $k / 2.2; $h = $s.h * $k / 2.2
        [void]$sb.AppendLine('    <polygon points="' + (F $tx) + ',' + (F $ty) + ' ' + (F ($tx - $w)) + ',' + (F ($ty - $h)) + ' ' + (F ($tx + $w)) + ',' + (F ($ty - $h)) + '" fill="' + $s.fill + '" stroke="' + $s.fill + '" stroke-width="1"' + $vs + '/>')
      }
    }
  }
  [void]$sb.AppendLine('  </g>')
  [void]$sb.AppendLine('</svg>')
  $dir = Join-Path $PSScriptRoot '..\icons'
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory $dir | Out-Null }
  [IO.File]::WriteAllText((Join-Path $dir $name), $sb.ToString(), (New-Object Text.UTF8Encoding $false))
  $script:shapes.Clear()
}

# =====================================================================
# 1. Éléments : poutre sur deux appuis, charge répartie
# =====================================================================
foreach ($xa in 10, 80) {
  # appui triangulaire (prisme selon y) : face rampante droite puis face avant
  Poly @(@(($xa + 7), 0, 2), @(($xa + 7), 10, 2), @($xa, 10, 15), @($xa, 0, 15)) $TOP
  Poly @(@(($xa - 7), 10, 2), @(($xa + 7), 10, 2), @($xa, 10, 15)) $SIDE
}
Box 0 90 0 10 15 26
foreach ($x in 18, 45, 72) { LoadArrow $x 5 26 16 }
Save 'IconElements.svg' '&#201;l&#233;ments'

# =====================================================================
# 2. Typologies structurelles : arc à 3 articulations en lamellé-collé
# =====================================================================
$span = 96; $rise = 56; $th = 11; $w = 11
function ArcPt([double]$x) { $rise * (1 - [math]::Pow(($x - $span / 2) / ($span / 2), 2)) }
function ArcHalf([double]$xa, [double]$xb) {
  $n = 24; $cen = @(); $nor = @()
  for ($i = 0; $i -le $n; $i++) {
    $x = $xa + ($xb - $xa) * $i / $n; $z = ArcPt $x
    $dz = -2 * $rise * ($x - $span / 2) / [math]::Pow($span / 2, 2)
    $l = [math]::Sqrt(1 + $dz * $dz); $cen += , @($x, $z); $nor += , @((-$dz / $l), (1 / $l))
  }
  $out0 = @(); $outW = @(); $inW = @()
  for ($i = 0; $i -le $n; $i++) {
    $ox = $cen[$i][0] + $nor[$i][0] * $th / 2; $oz = $cen[$i][1] + $nor[$i][1] * $th / 2
    $ix = $cen[$i][0] - $nor[$i][0] * $th / 2; $iz = $cen[$i][1] - $nor[$i][1] * $th / 2
    $out0 += , @($ox, 0, $oz); $outW += , @($ox, $w, $oz); $inW += , @($ix, $w, $iz)
  }
  # extrados (dessus) puis face vue (côté)
  $strip = @(); $strip += $out0; for ($i = $n; $i -ge 0; $i--) { $strip += , $outW[$i] }
  Poly $strip $TOP
  $face = @(); $face += $outW; for ($i = $n; $i -ge 0; $i--) { $face += , $inW[$i] }
  Poly $face $SIDE
  # lamelles : lignes fines parallèles à l'arc
  foreach ($f in -0.25, 0, 0.25) {
    $ln = @(); for ($i = 0; $i -le $n; $i++) { $ln += , @(($cen[$i][0] + $nor[$i][0] * $th * $f), $w, ($cen[$i][1] + $nor[$i][1] * $th * $f)) }
    Line3 $ln $INK 0.6
  }
}
# sol sous les pieds
Line3 @(@(-6, $w, -4), @(8, $w, -4)) $INK 1.5
Line3 @(@(($span - 8), $w, -4), @(($span + 6), $w, -4)) $INK 1.5
ArcHalf 0 ($span / 2)
ArcHalf ($span / 2) $span
foreach ($p in @(@(0, 0), @(($span / 2), ($rise)), @($span, 0))) { Dot3 $p[0] $w $p[1] 2.6 $Accent }
Save 'IconTypologies.svg' 'Typologies structurelles'

# =====================================================================
# 3. Assemblages : nœud poutre / poteau en éclaté, plat et broches
# =====================================================================
Box 0 16 0 16 0 60
# fente du plat dans la tête du poteau
Poly @(@(2, 7, 60), @(14, 7, 60), @(14, 9, 60), @(2, 9, 60)) $INK 1
# plat (visible entre le poteau et la poutre)
Box 2 14 7 9 60 84 $Accent $Accent
Box -26 42 0 16 72 92
# fente dans la sous-face de la poutre : non visible ; broches (extrémités sur la face vue)
foreach ($p in @(@(4, 86), @(12, 86), @(8, 78))) { Dot3 $p[0] 16 $p[1] 1.7 $Accent }
foreach ($p in @(@(5, 50), @(11, 50))) { Dot3 $p[0] 16 $p[1] 1.7 $Accent }
Save 'IconAssemblages.svg' 'Assemblages'

# =====================================================================
# 4. Fabrication : grume → lamelles collées
# =====================================================================
$r = 12; $cx = 12; $cz = 12; $L = 34
$back = CirclePts $cx 0 $cz $r; $front = CirclePts $cx $L $cz $r
# silhouette : points extrêmes perpendiculairement à l'axe projeté
$nx = 0.5; $ny = $C30
$best = @{ min = 1e9; max = -1e9; imin = 0; imax = 0 }
for ($i = 0; $i -lt $back.Count; $i++) {
  $q = Proj $back[$i][0] $back[$i][1] $back[$i][2]; $d = $q[0] * $nx + $q[1] * $ny
  if ($d -lt $best.min) { $best.min = $d; $best.imin = $i }; if ($d -gt $best.max) { $best.max = $d; $best.imax = $i }
}
Poly $back $SIDE
Poly @($back[$best.imin], $front[$best.imin], $front[$best.imax], $back[$best.imax]) $SIDE
Poly $front $TOP
foreach ($rr in 3.5, 6.5, 9.3) { $ring = CirclePts $cx $L $cz $rr; $ring += , $ring[0]; Line3 $ring $INK 0.6 }
Dot3 $cx $L $cz 0.5 $INK
# flèche de transformation
Line3 @(@(30, $L, 12), @(44, $L, 12)) $INK 1.5
Line3 @(@(40.5, ($L - 3), 12), @(44, $L, 12), @(40.5, ($L + 3), 12)) $INK 1.5
# pile de 4 lamelles légèrement décalées
for ($k = 0; $k -lt 4; $k++) {
  $dx = @(0, 2.5, 0.8, 3.2)[$k]
  Box (50 + $dx) (92 + $dx) 18 ($L) (2 + 5 * $k) (6.2 + 5 * $k)
}
Save 'IconFabrication.svg' 'Fabrication'
Write-Host 'Icons written to icons/'
