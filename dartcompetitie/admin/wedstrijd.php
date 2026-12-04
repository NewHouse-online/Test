<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
require_admin();
$pdo = db();

$id = (int)($_GET['id'] ?? 0);
$all = all_matches();
if (!isset($all[$id])) redirect('index.php');
$m = $all[$id];
$p1 = $m['player1_id'];
$p2 = $m['player2_id'];
$W = legs_to_win();
$maxLegs = 2 * $W - 1;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? 'save';
    try {
        if ($action === 'reset') {
            $pdo->beginTransaction();
            $pdo->prepare('DELETE FROM legs WHERE match_id = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM match_180s WHERE match_id = ?')->execute([$id]);
            $pdo->prepare("UPDATE matches SET legs1 = 0, legs2 = 0, status = 'gepland', updated_at = CURRENT_TIMESTAMP WHERE id = ?")->execute([$id]);
            $pdo->commit();
            flash('Uitslag gewist.');
            redirect('wedstrijd.php?id=' . $id);
        }

        $legs = [];
        $w1 = $w2 = 0;
        $finished = false;
        for ($i = 1; $i <= $maxLegs; $i++) {
            $win = (int)($_POST['winner'][$i] ?? 0);
            $darts = trim((string)($_POST['darts'][$i] ?? ''));
            $finish = trim((string)($_POST['finish'][$i] ?? ''));
            if (!$win) {
                if ($darts !== '' || $finish !== '') throw new RuntimeException("Leg $i: kies wie de leg gewonnen heeft.");
                continue;
            }
            if ($win !== $p1 && $win !== $p2) throw new RuntimeException("Leg $i: ongeldige winnaar.");
            if ($finished) throw new RuntimeException("Leg $i: de wedstrijd was al beslist.");
            $d = $darts === '' ? null : (int)$darts;
            $f = $finish === '' ? null : (int)$finish;
            if ($d !== null && ($d < 9 || $d > 150)) throw new RuntimeException("Leg $i: aantal pijlen moet tussen 9 en 150 liggen.");
            if ($f !== null && !valid_finish($f)) throw new RuntimeException("Leg $i: $f is geen geldige finish.");
            $legs[] = [count($legs) + 1, $win, $d, $f];
            $win === $p1 ? $w1++ : $w2++;
            if ($w1 >= $W || $w2 >= $W) $finished = true;
        }
        $s180 = [$p1 => max(0, (int)($_POST['s180'][$p1] ?? 0)), $p2 => max(0, (int)($_POST['s180'][$p2] ?? 0))];
        $writer = (int)($_POST['writer'] ?? 0) ?: null;
        if ($writer === $p1 || $writer === $p2) throw new RuntimeException('De schrijver kan niet zelf meespelen.');
        $board = max(1, (int)($_POST['board'] ?? $m['board']));
        $round = max(1, (int)($_POST['round'] ?? $m['round']));

        if ($finished) $status = 'gespeeld';
        elseif ($legs || $action === 'start' || array_sum($s180) > 0) $status = 'bezig';
        else $status = 'gepland';

        $pdo->beginTransaction();
        $pdo->prepare('DELETE FROM legs WHERE match_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO legs(match_id, leg_no, winner_id, darts, finish) VALUES(?,?,?,?,?)');
        foreach ($legs as $l) $ins->execute([$id, ...$l]);
        $pdo->prepare('DELETE FROM match_180s WHERE match_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO match_180s(match_id, player_id, count) VALUES(?,?,?)');
        foreach ($s180 as $pid => $c) if ($c > 0) $ins->execute([$id, $pid, $c]);
        $pdo->prepare('UPDATE matches SET legs1 = ?, legs2 = ?, status = ?, writer_id = ?, board = ?, round = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            ->execute([$w1, $w2, $status, $writer, $board, $round, $id]);
        $pdo->commit();

        if ($status === 'gespeeld') {
            $mm = $m; $mm['legs'] = array_map(fn($l) => ['leg_no' => $l[0], 'winner' => $l[1], 'darts' => $l[2], 'finish' => $l[3]], $legs);
            $mm['legs1'] = $w1; $mm['legs2'] = $w2; $mm['status'] = 'gespeeld'; $mm['s180'] = $s180;
            $pt = match_points($mm);
            flash(sprintf('%s %d-%d %s opgeslagen: %s +%d, %s +%d punten.', pname($p1), $w1, $w2, pname($p2), pname($p1), $pt[$p1]['total'], pname($p2), $pt[$p2]['total']));
            redirect('speeldag.php?id=' . $m['evening_id']);
        }
        flash($status === 'bezig' ? 'Tussenstand opgeslagen (live zichtbaar op de openbare pagina).' : 'Opgeslagen.');
        redirect('wedstrijd.php?id=' . $id);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        flash($e->getMessage(), 'err');
        redirect('wedstrijd.php?id=' . $id);
    }
}

$present = evening_players($m['evening_id']);
$ev = $pdo->query('SELECT * FROM evenings WHERE id = ' . $m['evening_id'])->fetch();
$legsByNo = [];
foreach ($m['legs'] as $l) $legsByNo[$l['leg_no']] = $l;
$short = (array)setting('short_leg_bonus');
$fin = (array)setting('finish_bonus');

page_header('Uitslag invoeren', true, 'dash');
?>
<p class="crumbs"><a href="speeldag.php?id=<?= (int)$m['evening_id'] ?>">← <?= h(nl_date($ev['date'])) ?></a></p>
<section class="card result-card">
  <div class="card-head">
    <h1><?= h(pname($p1)) ?> <span class="muted">vs</span> <?= h(pname($p2)) ?></h1>
    <?= status_badge($m['status']) ?>
  </div>
  <p class="muted">Ronde <?= $m['round'] ?> · Bord <?= $m['board'] ?> · Schrijver: <?= h(pname($m['writer_id'])) ?> · Best of <?= $maxLegs ?> legs</p>

  <form method="post" class="form" id="resultform" data-p1="<?= $p1 ?>" data-p2="<?= $p2 ?>" data-w="<?= $W ?>"
        data-short='<?= h(json_encode($short)) ?>' data-finish='<?= h(json_encode($fin)) ?>' data-points='<?= h(json_encode(result_points_table())) ?>'
        data-n1="<?= h(pname($p1)) ?>" data-n2="<?= h(pname($p2)) ?>" data-p180="<?= (int)setting('points_per_180') ?>">
    <?= csrf_field() ?>
    <div class="legs">
      <?php for ($i = 1; $i <= $maxLegs; $i++): $l = $legsByNo[$i] ?? null; ?>
      <div class="leg" data-leg="<?= $i ?>">
        <div class="leg-no">Leg <?= $i ?></div>
        <div class="seg">
          <label><input type="radio" name="winner[<?= $i ?>]" value="<?= $p1 ?>" <?= $l && $l['winner'] === $p1 ? 'checked' : '' ?>><span><?= h(pname($p1)) ?></span></label>
          <label><input type="radio" name="winner[<?= $i ?>]" value="<?= $p2 ?>" <?= $l && $l['winner'] === $p2 ? 'checked' : '' ?>><span><?= h(pname($p2)) ?></span></label>
          <label class="seg-none"><input type="radio" name="winner[<?= $i ?>]" value="0" <?= !$l ? 'checked' : '' ?>><span>–</span></label>
        </div>
        <label class="small-field">Pijlen<input type="number" name="darts[<?= $i ?>]" min="9" max="150" inputmode="numeric" value="<?= $l['darts'] ?? '' ?>" placeholder="bv. 18"></label>
        <label class="small-field">Finish<input type="number" name="finish[<?= $i ?>]" min="2" max="170" inputmode="numeric" value="<?= $l['finish'] ?? '' ?>" placeholder="bv. 121"></label>
        <span class="leg-bonus"></span>
      </div>
      <?php endfor; ?>
    </div>

    <div class="row3">
      <label>180's <?= h(pname($p1)) ?><input type="number" name="s180[<?= $p1 ?>]" min="0" max="30" value="<?= $m['s180'][$p1] ?? 0 ?>" inputmode="numeric"></label>
      <label>180's <?= h(pname($p2)) ?><input type="number" name="s180[<?= $p2 ?>]" min="0" max="30" value="<?= $m['s180'][$p2] ?? 0 ?>" inputmode="numeric"></label>
      <label>Schrijver<select name="writer"><option value="">–</option>
        <?php foreach ($present as $pid): if ($pid === $p1 || $pid === $p2) continue; ?>
          <option value="<?= $pid ?>" <?= $pid === $m['writer_id'] ? 'selected' : '' ?>><?= h(pname($pid)) ?></option>
        <?php endforeach; ?>
      </select></label>
    </div>
    <div class="row3">
      <label>Ronde<input type="number" name="round" min="1" value="<?= $m['round'] ?>"></label>
      <label>Bord<input type="number" name="board" min="1" value="<?= $m['board'] ?>"></label>
      <div></div>
    </div>

    <div class="preview" id="preview"></div>

    <div class="btns">
      <button class="btn btn-primary btn-lg" name="action" value="save">Opslaan</button>
      <?php if ($m['status'] === 'gepland'): ?><button class="btn" name="action" value="start">▶ Markeer als bezig</button><?php endif; ?>
      <?php if ($m['status'] !== 'gepland'): ?><button class="btn btn-danger" name="action" value="reset" onclick="return confirm('Uitslag van deze wedstrijd wissen?')">Uitslag wissen</button><?php endif; ?>
    </div>
    <p class="muted small">Pijlen en finish zijn optioneel en gaan over de winnaar van de leg. Pijlen invullen = bonus bij een snelle leg; finish invullen = bonus bij een hoge finish.</p>
  </form>
</section>
<?php page_footer();
