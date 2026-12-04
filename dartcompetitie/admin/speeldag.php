<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
require __DIR__ . '/../inc/draw.php';
require_admin();
$pdo = db();

$id = (int)($_GET['id'] ?? 0);
$ev = $pdo->query('SELECT * FROM evenings WHERE id = ' . $id)->fetch();
if (!$ev) redirect('index.php');

$started = (int)$pdo->query("SELECT COUNT(*) FROM matches WHERE evening_id = $id AND status <> 'gepland'")->fetchColumn();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    try {
        switch ($action) {
            case 'boards':
                $b = max(1, min(20, (int)$_POST['boards']));
                $pdo->prepare('UPDATE evenings SET boards = ? WHERE id = ?')->execute([$b, $id]);
                reschedule_evening($id);
                flash("Planning aangepast voor $b " . ($b === 1 ? 'bord' : 'borden') . '. Schrijvers van nog niet gespeelde wedstrijden zijn opnieuw geloot.');
                break;
            case 'redraw':
                if ($started) throw new RuntimeException('Er zijn al wedstrijden gestart; opnieuw loten kan niet meer.');
                if (isset($_POST['players'])) {
                    $ids = array_unique(array_map('intval', (array)$_POST['players']));
                    if (count($ids) < 2) throw new RuntimeException('Selecteer minimaal 2 spelers.');
                    $pdo->beginTransaction();
                    $pdo->exec('DELETE FROM evening_players WHERE evening_id = ' . $id);
                    $ins = $pdo->prepare('INSERT INTO evening_players(evening_id, player_id) VALUES(?,?)');
                    foreach ($ids as $pid) $ins->execute([$id, $pid]);
                    $k = max(1, (int)($_POST['matches_per_player'] ?? $ev['matches_per_player']));
                    $pdo->prepare('UPDATE evenings SET matches_per_player = ? WHERE id = ?')->execute([$k, $id]);
                    $pdo->commit();
                }
                draw_evening($id);
                flash('Opnieuw geloot.');
                break;
            case 'add_match':
                $p1 = (int)$_POST['p1']; $p2 = (int)$_POST['p2']; $w = (int)($_POST['writer'] ?? 0) ?: null;
                if (!$p1 || !$p2 || $p1 === $p2) throw new RuntimeException('Kies twee verschillende spelers.');
                if ($w === $p1 || $w === $p2) throw new RuntimeException('De schrijver kan niet zelf meespelen.');
                $r = (int)$pdo->query("SELECT COALESCE(MAX(round),0) FROM matches WHERE evening_id = $id")->fetchColumn() + 1;
                $pdo->prepare('INSERT INTO matches(evening_id, round, board, player1_id, player2_id, writer_id) VALUES(?,?,1,?,?,?)')->execute([$id, $r, $p1, $p2, $w]);
                foreach ([$p1, $p2] as $p) $pdo->prepare('INSERT OR IGNORE INTO evening_players(evening_id, player_id) VALUES(?,?)')->execute([$id, $p]);
                flash('Extra wedstrijd toegevoegd in ronde ' . $r . '.');
                break;
            case 'close':
                $pdo->prepare("UPDATE evenings SET status = 'afgerond' WHERE id = ?")->execute([$id]);
                flash('Speeldag afgerond.');
                break;
            case 'reopen':
                $pdo->prepare("UPDATE evenings SET status = 'open' WHERE id = ?")->execute([$id]);
                flash('Speeldag weer geopend.');
                break;
            case 'date':
                $d = (string)$_POST['date'];
                if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) throw new RuntimeException('Ongeldige datum.');
                $pdo->prepare('UPDATE evenings SET date = ? WHERE id = ?')->execute([$d, $id]);
                flash('Datum aangepast.');
                break;
            case 'delete':
                if (($_POST['confirm'] ?? '') !== 'VERWIJDER') throw new RuntimeException('Typ VERWIJDER om te bevestigen.');
                $pdo->prepare('DELETE FROM evenings WHERE id = ?')->execute([$id]);
                flash('Speeldag verwijderd.');
                redirect('index.php');
        }
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        flash($e->getMessage(), 'err');
    }
    redirect('speeldag.php?id=' . $id);
}

$present = evening_players($id);
$matches = evening_matches($id);
$n = count($present);
$useW = (bool)setting('use_writers');
$maxBoards = max(1, intdiv($n, $useW ? 3 : 2));
$rounds = $matches ? max(array_column($matches, 'round')) - min(array_column($matches, 'round')) + 1 : 0;
$done = count(array_filter($matches, fn($m) => $m['status'] === 'gespeeld'));
$allPlayers = $pdo->query('SELECT * FROM players WHERE active = 1 ORDER BY name COLLATE NOCASE')->fetchAll();

page_header('Speeldag ' . short_date($ev['date']), true, 'dash');
?>
<p class="crumbs"><a href="index.php">← Speeldagen</a></p>
<section class="card">
  <div class="card-head">
    <h1><?= h(nl_date($ev['date'])) ?></h1>
    <span><?= $ev['status'] === 'open' ? '<span class="badge badge-bezig">open</span>' : '<span class="badge badge-gespeeld">afgerond</span>' ?></span>
  </div>
  <p class="muted"><?= $n ?> spelers · <?= count($matches) ?> wedstrijden (<?= $done ?> gespeeld) · <?= $rounds ?> rondes · <?= (int)$ev['matches_per_player'] ?> wedstrijden per speler</p>
  <p class="present"><?php foreach ($present as $p) echo '<span class="chip">' . h(pname($p)) . '</span> '; ?></p>

  <div class="toolbar">
    <form method="post" class="inline">
      <?= csrf_field() ?><input type="hidden" name="action" value="boards">
      <label>Borden <input type="number" name="boards" min="1" max="20" value="<?= (int)$ev['boards'] ?>" class="w-sm"></label>
      <button class="btn">Planning aanpassen</button>
    </form>
    <?php if ($ev['boards'] > $maxBoards): ?>
      <span class="muted small">Met <?= $n ?> spelers<?= $useW ? ' (incl. schrijvers)' : '' ?> kunnen er max. <?= $maxBoards ?> borden tegelijk gebruikt worden.</span>
    <?php endif; ?>
    <a class="btn" href="#" onclick="window.print();return false">🖨 Afdrukken</a>
    <?php if (!$started): ?>
    <form method="post" class="inline" onsubmit="return confirm('Opnieuw loten? De huidige indeling verdwijnt.')">
      <?= csrf_field() ?><input type="hidden" name="action" value="redraw">
      <button class="btn">🎲 Opnieuw loten</button>
    </form>
    <?php endif; ?>
  </div>
</section>

<div class="grid grid-2 grid-wide">
  <section class="card">
    <h2>Schema <small class="muted">klik op een wedstrijd om de uitslag in te vullen</small></h2>
    <?php render_schedule($id, true); ?>
  </section>
  <section class="card">
    <h2>Punten deze avond</h2>
    <?php render_evening_table($id, false); ?>
  </section>
</div>

<div class="grid grid-2 noprint">
  <?php if (!$started): ?>
  <details class="card">
    <summary><strong>Aanwezigen wijzigen &amp; opnieuw loten</strong></summary>
    <form method="post" class="form">
      <?= csrf_field() ?><input type="hidden" name="action" value="redraw">
      <label>Wedstrijden per speler <input type="number" name="matches_per_player" min="1" max="20" value="<?= (int)$ev['matches_per_player'] ?>" class="w-sm"></label>
      <div class="pick">
        <?php foreach ($allPlayers as $p): ?>
          <label class="pick-item"><input type="checkbox" name="players[]" value="<?= (int)$p['id'] ?>" <?= in_array((int)$p['id'], $present, true) ? 'checked' : '' ?>><span><?= h($p['name']) ?></span></label>
        <?php endforeach; ?>
      </div>
      <button class="btn btn-primary">Opslaan &amp; opnieuw loten</button>
    </form>
  </details>
  <?php endif; ?>

  <details class="card">
    <summary><strong>Extra wedstrijd toevoegen</strong></summary>
    <form method="post" class="form">
      <?= csrf_field() ?><input type="hidden" name="action" value="add_match">
      <div class="row3">
        <label>Speler 1<select name="p1" required><option value="">–</option><?php foreach ($allPlayers as $p) echo '<option value="' . (int)$p['id'] . '">' . h($p['name']) . '</option>'; ?></select></label>
        <label>Speler 2<select name="p2" required><option value="">–</option><?php foreach ($allPlayers as $p) echo '<option value="' . (int)$p['id'] . '">' . h($p['name']) . '</option>'; ?></select></label>
        <label>Schrijver<select name="writer"><option value="">–</option><?php foreach ($allPlayers as $p) echo '<option value="' . (int)$p['id'] . '">' . h($p['name']) . '</option>'; ?></select></label>
      </div>
      <button class="btn">Toevoegen</button>
    </form>
  </details>

  <details class="card">
    <summary><strong>Speeldag beheren</strong></summary>
    <form method="post" class="form inline">
      <?= csrf_field() ?><input type="hidden" name="action" value="date">
      <label>Datum <input type="date" name="date" value="<?= h($ev['date']) ?>"></label>
      <button class="btn">Wijzig datum</button>
    </form>
    <form method="post" class="form inline">
      <?= csrf_field() ?>
      <?php if ($ev['status'] === 'open'): ?>
        <input type="hidden" name="action" value="close"><button class="btn">✔ Speeldag afronden</button>
      <?php else: ?>
        <input type="hidden" name="action" value="reopen"><button class="btn">Speeldag heropenen</button>
      <?php endif; ?>
    </form>
    <form method="post" class="form inline">
      <?= csrf_field() ?><input type="hidden" name="action" value="delete">
      <label>Typ VERWIJDER <input name="confirm" class="w-md" autocomplete="off"></label>
      <button class="btn btn-danger">Speeldag verwijderen</button>
    </form>
  </details>
</div>
<?php page_footer();
