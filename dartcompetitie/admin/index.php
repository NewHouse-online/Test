<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
require __DIR__ . '/../inc/draw.php';
require_admin();
$pdo = db();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'create') {
    $date = (string)($_POST['date'] ?? '');
    $ids = array_map('intval', (array)($_POST['players'] ?? []));
    $boards = max(1, (int)($_POST['boards'] ?? 1));
    $k = max(1, (int)($_POST['matches_per_player'] ?? setting('matches_per_player')));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        flash('Kies een geldige datum.', 'err');
    } elseif (count($ids) < 2) {
        flash('Selecteer minimaal 2 aanwezige spelers.', 'err');
    } else {
        $pdo->beginTransaction();
        $pdo->prepare('INSERT INTO evenings(date, boards, matches_per_player, status) VALUES(?,?,?,\'open\')')->execute([$date, $boards, $k]);
        $eid = (int)$pdo->lastInsertId();
        $ins = $pdo->prepare('INSERT INTO evening_players(evening_id, player_id) VALUES(?,?)');
        foreach (array_unique($ids) as $pid) $ins->execute([$eid, $pid]);
        $pdo->commit();
        draw_evening($eid);
        flash('Loting gedaan voor ' . nl_date($date) . '. Succes!');
        redirect('speeldag.php?id=' . $eid);
    }
    redirect('index.php');
}

$players = $pdo->query('SELECT * FROM players WHERE active = 1 ORDER BY name COLLATE NOCASE')->fetchAll();
$evenings = $pdo->query("SELECT e.*,
    (SELECT COUNT(*) FROM evening_players ep WHERE ep.evening_id = e.id) AS np,
    (SELECT COUNT(*) FROM matches m WHERE m.evening_id = e.id) AS nm,
    (SELECT COUNT(*) FROM matches m WHERE m.evening_id = e.id AND m.status = 'gespeeld') AS nd
    FROM evenings e ORDER BY e.date DESC, e.id DESC")->fetchAll();
// spelers van de vorige speeldag alvast aanvinken? Nee: standaard leeg, met knoppen.
$last = $evenings[0] ?? null;
$lastPlayers = $last ? array_map('intval', $pdo->query('SELECT player_id FROM evening_players WHERE evening_id = ' . (int)$last['id'])->fetchAll(PDO::FETCH_COLUMN)) : [];

page_header('Speeldagen', true, 'dash');
?>
<?php if (setting('admin_password_default')): ?>
  <div class="flash flash-warn">Je gebruikt nog het standaardwachtwoord. <a href="instellingen.php#wachtwoord">Wijzig het hier.</a></div>
<?php endif; ?>

<div class="grid grid-side-r">
  <section class="card">
    <h2>Nieuwe speeldag &amp; loting</h2>
    <?php if (count($players) < 2): ?>
      <p>Voeg eerst spelers toe via <a href="spelers.php">Spelers</a> of <a href="excel.php">importeer ze uit Excel</a>.</p>
    <?php else: ?>
    <form method="post" class="form" id="newday">
      <?= csrf_field() ?>
      <input type="hidden" name="action" value="create">
      <div class="row3">
        <label>Datum<input type="date" name="date" value="<?= date('Y-m-d') ?>" required></label>
        <label>Aantal borden<input type="number" name="boards" min="1" max="20" value="<?= (int)setting('default_boards') ?>" required></label>
        <label>Wedstrijden p.p.<input type="number" name="matches_per_player" min="1" max="20" value="<?= (int)setting('matches_per_player') ?>" required></label>
      </div>
      <div class="pick-head">
        <strong>Wie is er aanwezig? <span class="muted" id="pickcount">0 geselecteerd</span></strong>
        <span class="btns">
          <button type="button" class="btn btn-sm" data-pick="all">Iedereen</button>
          <?php if ($lastPlayers): ?><button type="button" class="btn btn-sm" data-pick="last" data-ids="<?= h(implode(',', $lastPlayers)) ?>">Zelfde als vorige keer</button><?php endif; ?>
          <button type="button" class="btn btn-sm" data-pick="none">Niemand</button>
        </span>
      </div>
      <div class="pick">
        <?php foreach ($players as $p): ?>
          <label class="pick-item"><input type="checkbox" name="players[]" value="<?= (int)$p['id'] ?>"><span><?= h($p['name']) ?></span></label>
        <?php endforeach; ?>
      </div>
      <p class="muted small" id="pickinfo"></p>
      <button class="btn btn-primary btn-lg">🎯 Loten!</button>
    </form>
    <?php endif; ?>
  </section>

  <section class="card">
    <h2>Speeldagen</h2>
    <?php if (!$evenings): ?><p class="muted">Nog geen speeldagen.</p><?php endif; ?>
    <ul class="daylist">
    <?php foreach ($evenings as $e): ?>
      <li>
        <a href="speeldag.php?id=<?= (int)$e['id'] ?>"><?= h(nl_date($e['date'])) ?></a>
        <small class="muted"><?= (int)$e['np'] ?> spelers · <?= (int)$e['nd'] ?>/<?= (int)$e['nm'] ?> gespeeld</small>
        <?= $e['status'] === 'open' ? '<span class="badge badge-bezig">open</span>' : '<span class="badge badge-gespeeld">afgerond</span>' ?>
      </li>
    <?php endforeach; ?>
    </ul>
  </section>
</div>
<?php page_footer();
