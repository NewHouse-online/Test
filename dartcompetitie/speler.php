<?php
require __DIR__ . '/inc/bootstrap.php';

$id = (int)($_GET['id'] ?? 0);
$players = players_map();
if (!isset($players[$id])) {
    http_response_code(404);
    page_header('Speler niet gevonden');
    echo '<div class="card"><p>Deze speler bestaat niet. <a href="' . BASE . '">Terug naar de stand</a></p></div>';
    page_footer();
    exit;
}
$all = standings();
$s = $all[$id] ?? empty_stats($players[$id]) + ['rank' => '-', 'saldo' => 0];
$hfMin = (int)setting('high_finish_min');

// Wedstrijden van deze speler
$mine = [];
$opp = [];
$finishes = [];
$fastLegs = [];
foreach (all_matches() as $m) {
    if ($m['player1_id'] !== $id && $m['player2_id'] !== $id) continue;
    if ($m['status'] !== 'gespeeld') continue;
    $isP1 = $m['player1_id'] === $id;
    $o = $isP1 ? $m['player2_id'] : $m['player1_id'];
    $own = $isP1 ? $m['legs1'] : $m['legs2'];
    $ag = $isP1 ? $m['legs2'] : $m['legs1'];
    $mine[] = ['m' => $m, 'opp' => $o, 'own' => $own, 'ag' => $ag, 'pts' => $m['points'][$id]];
    $opp[$o] ??= ['id' => $o, 'played' => 0, 'won' => 0, 'lost' => 0, 'lf' => 0, 'la' => 0];
    $opp[$o]['played']++;
    $own > $ag ? $opp[$o]['won']++ : $opp[$o]['lost']++;
    $opp[$o]['lf'] += $own;
    $opp[$o]['la'] += $ag;
    foreach ($m['legs'] as $l) {
        if ($l['winner'] !== $id) continue;
        if ($l['finish'] && $l['finish'] >= $hfMin) $finishes[] = ['v' => $l['finish'], 'date' => $m['date'], 'opp' => $o];
        if ($l['darts']) $fastLegs[] = ['v' => $l['darts'], 'date' => $m['date'], 'opp' => $o];
    }
}
$recent = array_reverse($mine);
usort($finishes, fn($a, $b) => $b['v'] <=> $a['v']);
usort($fastLegs, fn($a, $b) => $a['v'] <=> $b['v']);

$pick = function (string $key) use ($opp) {
    $max = 0;
    foreach ($opp as $o) $max = max($max, $o[$key]);
    if ($max === 0) return null;
    $names = [];
    foreach ($opp as $o) if ($o[$key] === $max) $names[] = $o['id'];
    return ['ids' => $names, 'n' => $max];
};
$nemesisWin = $pick('won');
$nemesisLoss = $pick('lost');
uasort($opp, fn($a, $b) => [$b['played'], $b['won']] <=> [$a['played'], $a['won']]);

$winPct = $s['played'] ? round($s['won'] / $s['played'] * 100) : 0;
$avg = $mine ? number_format(($s['total'] - $s['start_points']) / count($mine), 2, ',', '') : '–';
$names = fn($r) => implode(', ', array_map(fn($i) => player_link($i), $r['ids']));

page_header($s['name']);
?>
<p class="crumbs"><a href="<?= BASE ?>">← Stand</a></p>
<section class="card hero">
  <div class="hero-rank"><span><?= h((string)$s['rank']) ?></span><small>positie</small></div>
  <div class="hero-main">
    <h1><?= h($s['name']) ?></h1>
    <p class="muted"><?= $s['played'] ?> wedstrijden · <?= $s['won'] ?> gewonnen · <?= $s['lost'] ?> verloren · <?= $winPct ?>% winst</p>
  </div>
  <div class="hero-total"><span data-count="<?= $s['total'] ?>"><?= $s['total'] ?></span><small>punten</small></div>
</section>

<div class="kpis">
  <div class="kpi"><span><?= $s['legs_for'] ?>-<?= $s['legs_against'] ?></span><small>Legs (saldo <?= $s['saldo'] > 0 ? '+' : '' ?><?= $s['saldo'] ?>)</small></div>
  <div class="kpi"><span><?= $s['bonus'] ?></span><small>Bonuspunten</small></div>
  <div class="kpi"><span><?= $s['n180'] ?></span><small>Keer 180</small></div>
  <div class="kpi"><span><?= $s['hf'] ?></span><small>Finishes <?= $hfMin ?>+</small></div>
  <div class="kpi"><span><?= $s['highest_finish'] ?? '–' ?></span><small>Hoogste finish</small></div>
  <div class="kpi"><span><?= $s['best_leg'] ?? '–' ?></span><small>Beste leg (pijlen)</small></div>
  <div class="kpi"><span><?= $s['short_legs'] ?></span><small>Snelle legs</small></div>
  <div class="kpi"><span><?= $avg ?></span><small>Gem. punten/wedstrijd</small></div>
</div>

<div class="grid grid-2">
  <section class="card">
    <h2>Laatste wedstrijden</h2>
    <?php if (!$recent): ?><p class="muted">Nog geen wedstrijden gespeeld in dit systeem.</p><?php else: ?>
    <table class="tbl compact">
      <thead><tr><th>Datum</th><th>Tegenstander</th><th class="n">Uitslag</th><th class="n">Punten</th></tr></thead>
      <tbody>
      <?php foreach (array_slice($recent, 0, 15) as $r): ?>
        <tr>
          <td><?= h(short_date($r['m']['date'])) ?></td>
          <td><?= player_link($r['opp']) ?></td>
          <td class="n"><span class="res <?= $r['own'] > $r['ag'] ? 'res-w' : 'res-l' ?>"><?= $r['own'] ?>-<?= $r['ag'] ?></span></td>
          <td class="n"><strong><?= $r['pts']['total'] ?></strong><?= $r['pts']['bonus'] ? ' <small class="muted">(+' . $r['pts']['bonus'] . ' bonus)</small>' : '' ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
    <?php endif; ?>
  </section>

  <section class="card">
    <h2>Tegenstanders</h2>
    <div class="duo">
      <div class="duo-item good"><small>Wint het vaakst van</small><strong><?= $nemesisWin ? $names($nemesisWin) : '–' ?></strong><?= $nemesisWin ? '<small>' . $nemesisWin['n'] . '× gewonnen</small>' : '' ?></div>
      <div class="duo-item bad"><small>Verliest het vaakst van</small><strong><?= $nemesisLoss ? $names($nemesisLoss) : '–' ?></strong><?= $nemesisLoss ? '<small>' . $nemesisLoss['n'] . '× verloren</small>' : '' ?></div>
    </div>
    <?php if ($opp): ?>
    <table class="tbl compact">
      <thead><tr><th>Tegenstander</th><th class="n">Gesp.</th><th class="n">W</th><th class="n">V</th><th class="n">Legs</th></tr></thead>
      <tbody>
      <?php foreach ($opp as $o): ?>
        <tr><td><?= player_link($o['id']) ?></td><td class="n"><?= $o['played'] ?></td><td class="n"><?= $o['won'] ?></td><td class="n"><?= $o['lost'] ?></td><td class="n"><?= $o['lf'] ?>-<?= $o['la'] ?></td></tr>
      <?php endforeach; ?>
      </tbody>
    </table>
    <?php endif; ?>
  </section>

  <section class="card">
    <h2>Hoge finishes (<?= $hfMin ?>+)</h2>
    <?php if (!$finishes): ?><p class="muted">Nog geen hoge finishes geregistreerd.</p><?php else: ?>
    <ul class="chips">
      <?php foreach ($finishes as $f): ?>
        <li><strong><?= $f['v'] ?></strong> <small><?= h(short_date($f['date'])) ?> tegen <?= h(pname($f['opp'])) ?></small></li>
      <?php endforeach; ?>
    </ul>
    <?php endif; ?>
  </section>

  <section class="card">
    <h2>Snelste legs</h2>
    <?php if (!$fastLegs): ?><p class="muted">Nog geen legs met aantal pijlen geregistreerd.</p><?php else: ?>
    <ul class="chips">
      <?php foreach (array_slice($fastLegs, 0, 10) as $f): ?>
        <li><strong><?= $f['v'] ?></strong> pijlen <small><?= h(short_date($f['date'])) ?> tegen <?= h(pname($f['opp'])) ?></small></li>
      <?php endforeach; ?>
    </ul>
    <?php endif; ?>
    <h3 class="mt">Puntenopbouw</h3>
    <table class="tbl compact">
      <tbody>
        <?php if ($s['start_points']): ?><tr><td>Startpunten (geïmporteerd)</td><td class="n"><?= $s['start_points'] ?></td></tr><?php endif; ?>
        <tr><td>Wedstrijdpunten</td><td class="n"><?= $s['match_points'] ?></td></tr>
        <tr><td>Bonus snelle legs</td><td class="n"><?= $s['bonus_short'] ?></td></tr>
        <tr><td>Bonus finishes</td><td class="n"><?= $s['bonus_finish'] ?></td></tr>
        <?php if ($s['bonus_180']): ?><tr><td>Bonus 180's</td><td class="n"><?= $s['bonus_180'] ?></td></tr><?php endif; ?>
        <tr class="sum"><td>Totaal</td><td class="n"><?= $s['total'] ?></td></tr>
      </tbody>
    </table>
    <p class="muted small">Uitslagen: <?php
      $res = $s['results']; krsort($res);
      echo $res ? h(implode(' · ', array_map(fn($k, $v) => "$k: {$v}×", array_keys($res), $res))) : '–';
    ?> · <?= $s['written'] ?>× geschreven</p>
  </section>
</div>
<?php page_footer();
