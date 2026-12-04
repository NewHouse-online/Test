<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
require_admin();
$pdo = db();
$startFields = [
    'start_points' => 'Punten', 'start_played' => 'Gespeeld', 'start_won' => 'Gewonnen', 'start_lost' => 'Verloren',
    'start_legs_for' => 'Legs voor', 'start_legs_against' => 'Legs tegen', 'start_180' => '180\'s', 'start_hf' => 'Finishes 100+',
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    try {
        if ($action === 'add') {
            $names = array_filter(array_map('trim', preg_split('/\r?\n/', (string)$_POST['names'])));
            $ins = $pdo->prepare('INSERT OR IGNORE INTO players(name) VALUES(?)');
            $n = 0;
            foreach ($names as $name) { $ins->execute([mb_substr($name, 0, 60)]); $n += $ins->rowCount(); }
            flash("$n speler(s) toegevoegd." . (count($names) > $n ? ' (Bestaande namen overgeslagen.)' : ''));
        } elseif ($action === 'edit') {
            $pid = (int)$_POST['id'];
            $name = trim((string)$_POST['name']);
            if ($name === '') throw new RuntimeException('Naam mag niet leeg zijn.');
            $vals = [$name, isset($_POST['active']) ? 1 : 0];
            foreach (array_keys($startFields) as $f) $vals[] = (int)($_POST[$f] ?? 0);
            $vals[] = $pid;
            $pdo->prepare('UPDATE players SET name = ?, active = ?, ' . implode(', ', array_map(fn($f) => "$f = ?", array_keys($startFields))) . ' WHERE id = ?')->execute($vals);
            flash('Speler opgeslagen.');
        } elseif ($action === 'delete') {
            $pid = (int)$_POST['id'];
            $used = (int)$pdo->query("SELECT COUNT(*) FROM matches WHERE player1_id = $pid OR player2_id = $pid")->fetchColumn();
            if ($used) {
                $pdo->exec("UPDATE players SET active = 0 WHERE id = $pid");
                flash('Deze speler heeft al wedstrijden gespeeld en is daarom op inactief gezet (verdwijnt uit de loting).', 'warn');
            } else {
                $pdo->exec("UPDATE matches SET writer_id = NULL WHERE writer_id = $pid");
                $pdo->exec("DELETE FROM players WHERE id = $pid");
                flash('Speler verwijderd.');
            }
        }
    } catch (PDOException $e) {
        flash(str_contains($e->getMessage(), 'UNIQUE') ? 'Er bestaat al een speler met die naam.' : $e->getMessage(), 'err');
    } catch (Throwable $e) {
        flash($e->getMessage(), 'err');
    }
    redirect('spelers.php' . (isset($_POST['id']) && $action === 'edit' ? '#p' . (int)$_POST['id'] : ''));
}

$players = $pdo->query('SELECT * FROM players ORDER BY active DESC, name COLLATE NOCASE')->fetchAll();
$st = standings();
page_header('Spelers', true, 'spelers');
?>
<div class="grid grid-side-r">
  <section class="card">
    <h2>Spelers <small class="muted"><?= count($players) ?></small></h2>
    <p class="muted small">Startwaarden zijn de punten en statistieken van vóór dit systeem (bijvoorbeeld uit je Excel). Ze tellen mee in de stand.</p>
    <?php if (!$players): ?><p>Nog geen spelers. Voeg ze rechts toe of <a href="excel.php">importeer uit Excel</a>.</p><?php endif; ?>
    <div class="plist">
    <?php foreach ($players as $p): $s = $st[(int)$p['id']] ?? null; ?>
      <details class="pitem <?= $p['active'] ? '' : 'inactive' ?>" id="p<?= (int)$p['id'] ?>">
        <summary>
          <strong><?= h($p['name']) ?></strong>
          <?= $p['active'] ? '' : '<span class="badge">inactief</span>' ?>
          <span class="muted small"><?= $s ? $s['total'] . ' pnt · ' . $s['played'] . ' gesp.' : '' ?><?= $p['start_points'] ? ' · start ' . (int)$p['start_points'] : '' ?></span>
        </summary>
        <form method="post" class="form">
          <?= csrf_field() ?><input type="hidden" name="action" value="edit"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>">
          <div class="row2">
            <label>Naam<input name="name" value="<?= h($p['name']) ?>" required></label>
            <label class="check"><input type="checkbox" name="active" <?= $p['active'] ? 'checked' : '' ?>> Actief (doet mee in loting)</label>
          </div>
          <div class="row4">
            <?php foreach ($startFields as $f => $label): ?>
              <label><?= h($label) ?><input type="number" name="<?= $f ?>" value="<?= (int)$p[$f] ?>"></label>
            <?php endforeach; ?>
          </div>
          <div class="btns">
            <button class="btn btn-primary">Opslaan</button>
            <a class="btn" href="../speler.php?id=<?= (int)$p['id'] ?>" target="_blank">Statistieken ↗</a>
          </div>
        </form>
        <form method="post" onsubmit="return confirm('Speler verwijderen?')" class="right">
          <?= csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>">
          <button class="btn btn-sm btn-danger">Verwijderen</button>
        </form>
      </details>
    <?php endforeach; ?>
    </div>
  </section>
  <section class="card">
    <h2>Spelers toevoegen</h2>
    <form method="post" class="form">
      <?= csrf_field() ?><input type="hidden" name="action" value="add">
      <label>Eén naam per regel<textarea name="names" rows="8" placeholder="Jan de Vries&#10;Piet Jansen"></textarea></label>
      <button class="btn btn-primary">Toevoegen</button>
    </form>
    <p class="muted small">Of importeer een complete lijst met tussenstand via <a href="excel.php">Excel</a>.</p>
  </section>
</div>
<?php page_footer();
