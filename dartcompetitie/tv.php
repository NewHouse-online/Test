<?php
require __DIR__ . '/inc/bootstrap.php';

/**
 * Narrowcasting-scherm voor de TV in de kantine.
 * Scherm 1: wedstrijden (bezig / straks / gespeeld), scherm 2: stand.
 * Instelbaar: afwisselen of één vast scherm. Overschrijven kan met ?scherm=stand|wedstrijden|wissel
 */

$mode = (string)setting('tv_mode');
if (isset($_GET['scherm']) && in_array($_GET['scherm'], ['wissel', 'wedstrijden', 'stand'], true)) $mode = $_GET['scherm'];
$seconds = max(5, (int)setting('tv_seconds'));

$ev = db()->query("SELECT * FROM evenings WHERE date = '" . date('Y-m-d') . "' OR status = 'open' ORDER BY date DESC LIMIT 1")->fetch() ?: null;
$matches = $ev ? evening_matches((int)$ev['id']) : [];

function tv_match_card(array $m, string $kind): string
{
    $a = $m['player1_id']; $b = $m['player2_id'];
    $played = $m['status'] === 'gespeeld';
    $h = '<div class="tm tm-' . $kind . '">';
    $h .= '<div class="tm-board">' . ($kind === 'done' ? 'R' . $m['round'] : '<small>Bord</small>' . $m['board']) . '</div>';
    $h .= '<div class="tm-rows">';
    foreach ([[$a, $m['legs1'], $m['legs2']], [$b, $m['legs2'], $m['legs1']]] as [$p, $own, $opp]) {
        $win = $played && $own > $opp;
        $h .= '<div class="tm-row' . ($win ? ' win' : '') . '"><span class="tm-name">' . h(pname($p)) . '</span>';
        if ($played) $h .= '<em>+' . $m['points'][$p]['total'] . '</em>';
        $h .= '<b>' . ($m['status'] === 'gepland' ? '' : $own) . '</b></div>';
    }
    $h .= '</div>';
    if ($kind !== 'done' && $m['writer_id']) $h .= '<div class="tm-writer">✎ ' . h(pname($m['writer_id'])) . '</div>';
    $h .= '</div>';
    return $h;
}

function tv_slides(?array $ev, array $matches, string $mode): string
{
    ob_start();
    $hasDay = $ev && $matches;

    // ---------- Scherm: wedstrijden ----------
    if ($mode !== 'stand' && ($hasDay || $mode === 'wedstrijden')) {
        echo '<section class="slide" data-slide="wedstrijden">';
        if (!$hasDay) {
            echo '<div class="tv-empty"><div class="tv-empty-mark"></div><h2>Vandaag geen speeldag</h2><p>Tot vrijdag!</p></div>';
        } else {
            $live = array_values(array_filter($matches, fn($m) => $m['status'] === 'bezig'));
            usort($live, fn($x, $y) => [$x['board'], $x['round']] <=> [$y['board'], $y['round']]);
            $planned = array_values(array_filter($matches, fn($m) => $m['status'] === 'gepland'));
            usort($planned, fn($x, $y) => [$x['round'], $x['board']] <=> [$y['round'], $y['board']]);
            $done = array_values(array_filter($matches, fn($m) => $m['status'] === 'gespeeld'));
            usort($done, fn($x, $y) => [(string)$y['updated_at'], $y['id']] <=> [(string)$x['updated_at'], $x['id']]);

            $nowTitle = 'Nu bezig';
            $now = $live;
            if (!$now && $planned) {
                // niets gemarkeerd als bezig: de eerstvolgende ronde is aan de beurt
                $r = $planned[0]['round'];
                $now = array_values(array_filter($planned, fn($m) => $m['round'] === $r));
                $planned = array_values(array_filter($planned, fn($m) => $m['round'] !== $r));
                $nowTitle = 'Nu aan de beurt';
            }
            $nDone = count($done);
            $nTotal = count($matches);
            $maxDone = (int)setting('tv_results');

            echo '<div class="tv-cols">';
            // kolom 1: nu
            echo '<div class="tv-col tv-col-now"><h2><span class="dot"></span>' . h($nowTitle) . '</h2>';
            if (!$now) echo '<p class="tv-muted">Alle wedstrijden zijn gespeeld. 🎯</p>';
            foreach ($now as $m) echo tv_match_card($m, $m['status'] === 'bezig' ? 'live' : 'now');
            echo '</div>';
            // kolom 2: straks
            echo '<div class="tv-col"><h2>Straks</h2>';
            if (!$planned) echo '<p class="tv-muted">Geen wedstrijden meer gepland.</p>';
            $lastRound = null; $shown = 0;
            foreach ($planned as $m) {
                if ($shown >= 5) { echo '<p class="tv-muted">+ ' . (count($planned) - $shown) . ' meer…</p>'; break; }
                if ($m['round'] !== $lastRound) { echo '<h3>Ronde ' . $m['round'] . '</h3>'; $lastRound = $m['round']; }
                echo tv_match_card($m, 'next');
                $shown++;
            }
            echo '</div>';
            // kolom 3: gespeeld
            echo '<div class="tv-col"><h2>Gespeeld <small>' . $nDone . ' / ' . $nTotal . '</small></h2>';
            if (!$done) echo '<p class="tv-muted">Nog geen uitslagen.</p>';
            foreach (array_slice($done, 0, $maxDone) as $m) echo tv_match_card($m, 'done');
            echo '</div>';
            echo '</div>';
            echo '<div class="tv-progress"><span style="width:' . ($nTotal ? round($nDone / $nTotal * 100) : 0) . '%"></span></div>';
        }
        echo '</section>';
    }

    // ---------- Scherm: stand ----------
    if ($mode !== 'wedstrijden') {
        $rows = array_values(standings());
        $today = $hasDay ? evening_table((int)$ev['id']) : [];
        $n = count($rows);
        $cols = $n <= 10 ? 1 : ($n <= 26 ? 2 : 3);
        $perCol = (int)ceil(max(1, $n) / $cols);
        $dense = $perCol > 10 ? ' dense' : '';
        echo '<section class="slide" data-slide="stand"><div class="tv-stand cols-' . $cols . $dense . '">';
        foreach (array_chunk($rows, max(1, $perCol)) as $chunk) {
            echo '<table class="tv-tbl"><thead><tr><th class="n">#</th><th>Speler</th><th class="n">Gesp</th><th class="n">W</th><th class="n">V</th><th class="n">Saldo</th><th class="n">Bonus</th>';
            if ($hasDay) echo '<th class="n">Vandaag</th>';
            echo '<th class="n">Punten</th></tr></thead><tbody>';
            foreach ($chunk as $s) {
                $td = $today[$s['id']]['points'] ?? null;
                echo '<tr class="' . ($s['rank'] <= 3 ? 'top top' . $s['rank'] : '') . '" style="animation-delay:' . round(0.05 * $s['rank'], 2) . 's">';
                echo '<td class="n rank">' . $s['rank'] . '</td><td class="name">' . h($s['name']) . '</td>';
                echo '<td class="n">' . $s['played'] . '</td><td class="n">' . $s['won'] . '</td><td class="n">' . $s['lost'] . '</td>';
                echo '<td class="n">' . ($s['saldo'] > 0 ? '+' : '') . $s['saldo'] . '</td><td class="n">' . $s['bonus'] . '</td>';
                if ($hasDay) echo '<td class="n today">' . ($td ? '+' . $td : ($td === 0 ? '0' : '')) . '</td>';
                echo '<td class="n total">' . $s['total'] . '</td></tr>';
            }
            echo '</tbody></table>';
        }
        if (!$rows) echo '<div class="tv-empty"><h2>Nog geen stand</h2></div>';
        echo '</div></section>';
    }
    return (string)ob_get_clean();
}

$slides = tv_slides($ev, $matches, $mode);
$titles = ['wedstrijden' => $ev && $ev['date'] === date('Y-m-d') ? 'Wedstrijden vandaag' : 'Wedstrijden', 'stand' => 'Stand ' . setting('competition_name')];

if (isset($_GET['partial'])) {
    header('Content-Type: application/json');
    echo json_encode(['html' => $slides, 'mode' => $mode, 'seconds' => $seconds, 'titles' => $titles]);
    exit;
}
?>
<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>TV · <?= h(setting('club_name')) ?></title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="assets/tv.css?v=4">
</head>
<body>
<div class="tv" id="tv" data-mode="<?= h($mode) ?>" data-seconds="<?= $seconds ?>" data-titles='<?= h(json_encode($titles)) ?>'
     data-src="tv.php?partial=1<?= isset($_GET['scherm']) ? '&scherm=' . h($mode) : '' ?>">
  <header class="tv-top">
    <div class="tv-brand"><span class="mark"></span><div><strong><?= h(setting('club_name')) ?></strong><small id="tv-title"></small></div></div>
    <div class="tv-dots" id="tv-dots"></div>
    <div class="tv-clock"><span id="tv-time"><?= date('H:i') ?></span><small><?= h(nl_date(date('Y-m-d'))) ?></small></div>
  </header>
  <main class="tv-slides" id="tv-slides"><?= $slides ?></main>
  <div class="tv-timer"><span id="tv-timer"></span></div>
  <div class="tv-hint" id="tv-hint">Klik voor volledig scherm</div>
</div>
<script src="assets/tv.js?v=2"></script>
</body>
</html>
