<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
require_admin();
$pdo = db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $section = $_POST['section'] ?? '';
    try {
        if ($section === 'general') {
            save_setting('club_name', trim((string)$_POST['club_name']) ?: 'Dartvereniging');
            save_setting('competition_name', trim((string)$_POST['competition_name']));
            save_setting('refresh_seconds', max(5, (int)$_POST['refresh_seconds']));
            save_setting('public_show_today', isset($_POST['public_show_today']) ? 1 : 0);
            save_setting('matches_per_player', max(1, (int)$_POST['matches_per_player']));
            save_setting('default_boards', max(1, (int)$_POST['default_boards']));
            save_setting('use_writers', isset($_POST['use_writers']) ? 1 : 0);
            flash('Instellingen opgeslagen.');
        } elseif ($section === 'tv') {
            $mode = (string)($_POST['tv_mode'] ?? 'wissel');
            save_setting('tv_mode', in_array($mode, ['wissel', 'wedstrijden', 'stand'], true) ? $mode : 'wissel');
            save_setting('tv_seconds', max(5, min(600, (int)$_POST['tv_seconds'])));
            save_setting('tv_results', max(0, min(30, (int)$_POST['tv_results'])));
            flash('TV-instellingen opgeslagen. Het TV-scherm neemt ze binnen enkele seconden over.');
        } elseif ($section === 'points') {
            $W = max(1, min(10, (int)$_POST['legs_to_win']));
            $rp = [];
            foreach ((array)($_POST['rp'] ?? []) as $k => $v) {
                if (preg_match('/^\d+-\d+$/', (string)$k)) $rp[$k] = (int)$v;
            }
            save_setting('result_points', $rp);
            if ($W !== legs_to_win()) {
                save_setting('legs_to_win', $W);
                flash('Aantal legs gewijzigd: controleer hieronder de punten per uitslag.', 'warn');
            }
            $rows = function (string $a, string $b, string $ka, string $kb) {
                $out = [];
                foreach ((array)($_POST[$a] ?? []) as $i => $x) {
                    $y = $_POST[$b][$i] ?? '';
                    if ($x === '' || $y === '') continue;
                    $out[] = [$ka => (int)$x, $kb => (int)$y];
                }
                usort($out, fn($p, $q) => $p[$ka] <=> $q[$ka]);
                return $out;
            };
            save_setting('short_leg_bonus', $rows('sl_darts', 'sl_points', 'max_darts', 'points'));
            save_setting('finish_bonus', $rows('fb_min', 'fb_points', 'min', 'points'));
            save_setting('points_per_180', (int)$_POST['points_per_180']);
            save_setting('high_finish_min', max(2, (int)$_POST['high_finish_min']));
            flash('Puntentelling opgeslagen. De stand is direct herberekend.');
        } elseif ($section === 'password') {
            if (!password_verify((string)$_POST['current'], (string)setting('admin_password_hash'))) throw new RuntimeException('Huidig wachtwoord klopt niet.');
            if (mb_strlen((string)$_POST['new']) < 6) throw new RuntimeException('Nieuw wachtwoord moet minimaal 6 tekens zijn.');
            if ($_POST['new'] !== $_POST['new2']) throw new RuntimeException('De nieuwe wachtwoorden zijn niet gelijk.');
            save_setting('admin_password_hash', password_hash((string)$_POST['new'], PASSWORD_DEFAULT));
            save_setting('admin_password_default', 0);
            flash('Wachtwoord gewijzigd.');
        } elseif ($section === 'reset') {
            if (($_POST['confirm'] ?? '') !== 'NIEUW SEIZOEN') throw new RuntimeException('Typ NIEUW SEIZOEN om te bevestigen.');
            $pdo->exec('DELETE FROM evenings');
            if (isset($_POST['reset_start'])) {
                $pdo->exec('UPDATE players SET start_points=0, start_played=0, start_won=0, start_lost=0, start_legs_for=0, start_legs_against=0, start_180=0, start_hf=0');
            }
            flash('Alle speeldagen en uitslagen zijn verwijderd. Spelers zijn behouden.');
        }
    } catch (Throwable $e) {
        flash($e->getMessage(), 'err');
    }
    redirect('instellingen.php' . ($section ? '#' . $section : ''));
}

$s = settings();
$rpt = result_points_table();
page_header('Instellingen', true, 'inst');
?>
<div class="grid grid-2">
  <section class="card" id="points">
    <h2>Puntentelling</h2>
    <form method="post" class="form">
      <?= csrf_field() ?><input type="hidden" name="section" value="points">
      <label>Legs nodig om te winnen <input type="number" name="legs_to_win" min="1" max="10" value="<?= legs_to_win() ?>" class="w-sm">
        <small class="muted">2 = best of 3</small></label>

      <h3>Punten per uitslag</h3>
      <div class="rowauto">
        <?php foreach ($rpt as $k => $v): [$a, $b] = explode('-', $k); ?>
          <label><?= (int)$a > (int)$b ? 'Winst' : 'Verlies' ?> <?= h(str_replace('-', '-', $k)) ?><input type="number" name="rp[<?= h($k) ?>]" value="<?= (int)$v ?>"></label>
        <?php endforeach; ?>
      </div>

      <h3>Bonus snelle leg</h3>
      <p class="muted small">Leg gewonnen in maximaal X pijlen → bonuspunten. Bij meerdere regels telt de hoogste bonus. ("minder dan 21 pijlen" = max. 20)</p>
      <table class="tbl compact edit">
        <thead><tr><th>Max. pijlen</th><th>Bonuspunten</th></tr></thead>
        <tbody>
        <?php foreach (array_merge((array)$s['short_leg_bonus'], array_fill(0, 2, ['max_darts' => '', 'points' => ''])) as $r): ?>
          <tr><td><input type="number" name="sl_darts[]" value="<?= h($r['max_darts']) ?>" min="9"></td><td><input type="number" name="sl_points[]" value="<?= h($r['points']) ?>"></td></tr>
        <?php endforeach; ?>
        </tbody>
      </table>

      <h3>Bonus hoge finish</h3>
      <p class="muted small">Finish vanaf X → bonuspunten. De hoogste passende regel telt. Leeg laten = regel verwijderen.</p>
      <table class="tbl compact edit">
        <thead><tr><th>Finish vanaf</th><th>Bonuspunten</th></tr></thead>
        <tbody>
        <?php foreach (array_merge((array)$s['finish_bonus'], array_fill(0, 3, ['min' => '', 'points' => ''])) as $r): ?>
          <tr><td><input type="number" name="fb_min[]" value="<?= h($r['min']) ?>" min="2" max="170"></td><td><input type="number" name="fb_points[]" value="<?= h($r['points']) ?>"></td></tr>
        <?php endforeach; ?>
        </tbody>
      </table>

      <div class="row2">
        <label>Bonuspunten per 180<input type="number" name="points_per_180" value="<?= (int)$s['points_per_180'] ?>"></label>
        <label>"Hoge finish" in statistieken vanaf<input type="number" name="high_finish_min" value="<?= (int)$s['high_finish_min'] ?>"></label>
      </div>
      <button class="btn btn-primary">Puntentelling opslaan</button>
      <p class="muted small">Let op: punten worden altijd opnieuw berekend met deze instellingen, ook voor al gespeelde wedstrijden.</p>
    </form>
  </section>

  <div>
    <section class="card" id="general">
      <h2>Algemeen</h2>
      <form method="post" class="form">
        <?= csrf_field() ?><input type="hidden" name="section" value="general">
        <label>Naam vereniging<input name="club_name" value="<?= h($s['club_name']) ?>"></label>
        <label>Naam competitie<input name="competition_name" value="<?= h($s['competition_name']) ?>"></label>
        <div class="row2">
          <label>Wedstrijden per speler per avond<input type="number" name="matches_per_player" min="1" value="<?= (int)$s['matches_per_player'] ?>"></label>
          <label>Standaard aantal borden<input type="number" name="default_boards" min="1" value="<?= (int)$s['default_boards'] ?>"></label>
        </div>
        <label class="check"><input type="checkbox" name="use_writers" <?= $s['use_writers'] ? 'checked' : '' ?>> Schrijvers loten per wedstrijd</label>
        <label class="check"><input type="checkbox" name="public_show_today" <?= $s['public_show_today'] ? 'checked' : '' ?>> Schema en live scores van vandaag tonen op de openbare pagina</label>
        <label>Openbare pagina ververst elke (seconden)<input type="number" name="refresh_seconds" min="5" value="<?= (int)$s['refresh_seconds'] ?>" class="w-sm"></label>
        <button class="btn btn-primary">Opslaan</button>
      </form>
    </section>

    <section class="card" id="tv">
      <h2>TV-scherm (narrowcasting)</h2>
      <p class="small">Open deze pagina op de TV in de kantine: <a href="../tv.php" target="_blank"><strong>tv.php</strong> ↗</a> (klik op het scherm voor volledig scherm).</p>
      <form method="post" class="form">
        <?= csrf_field() ?><input type="hidden" name="section" value="tv">
        <label>Wat tonen?
          <select name="tv_mode">
            <option value="wissel" <?= $s['tv_mode'] === 'wissel' ? 'selected' : '' ?>>Afwisselen: wedstrijden en stand om en om</option>
            <option value="wedstrijden" <?= $s['tv_mode'] === 'wedstrijden' ? 'selected' : '' ?>>Vast: wedstrijden (bezig, straks, gespeeld)</option>
            <option value="stand" <?= $s['tv_mode'] === 'stand' ? 'selected' : '' ?>>Vast: stand</option>
          </select>
        </label>
        <div class="row2">
          <label>Seconden per scherm (bij afwisselen)<input type="number" name="tv_seconds" min="5" max="600" value="<?= (int)$s['tv_seconds'] ?>"></label>
          <label>Aantal gespeelde uitslagen tonen<input type="number" name="tv_results" min="0" max="30" value="<?= (int)$s['tv_results'] ?>"></label>
        </div>
        <button class="btn btn-primary">Opslaan</button>
        <p class="muted small">Tip: met <code>tv.php?scherm=stand</code> of <code>tv.php?scherm=wedstrijden</code> zet je één TV vast op een scherm, los van deze instelling.</p>
      </form>
    </section>

    <section class="card" id="wachtwoord">
      <h2>Wachtwoord beheer</h2>
      <form method="post" class="form" id="password">
        <?= csrf_field() ?><input type="hidden" name="section" value="password">
        <label>Huidig wachtwoord<input type="password" name="current" required autocomplete="current-password"></label>
        <div class="row2">
          <label>Nieuw wachtwoord<input type="password" name="new" required minlength="6" autocomplete="new-password"></label>
          <label>Herhaal nieuw<input type="password" name="new2" required minlength="6" autocomplete="new-password"></label>
        </div>
        <button class="btn btn-primary">Wachtwoord wijzigen</button>
      </form>
    </section>

    <details class="card" id="reset">
      <summary><strong>Nieuw seizoen starten</strong></summary>
      <p class="muted small">Verwijdert alle speeldagen en uitslagen. Spelers blijven bestaan. Maak eerst een <a href="excel.php?action=export">Excel-export</a> als back-up.</p>
      <form method="post" class="form">
        <?= csrf_field() ?><input type="hidden" name="section" value="reset">
        <label class="check"><input type="checkbox" name="reset_start" checked> Ook startpunten/startstatistieken op 0 zetten</label>
        <label>Typ NIEUW SEIZOEN<input name="confirm" autocomplete="off"></label>
        <button class="btn btn-danger">Alles wissen</button>
      </form>
    </details>
  </div>
</div>
<?php page_footer();
