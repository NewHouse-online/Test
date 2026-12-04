<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
require __DIR__ . '/../inc/xlsx.php';
require_admin();
$pdo = db();

// Kolomnamen die we herkennen bij import (kleine letters, zonder spaties/tekens)
$columns = [
    'name' => ['naam', 'speler', 'spelersnaam', 'name', 'player', 'spelers'],
    'start_points' => ['punten', 'pnt', 'pts', 'totaal', 'points', 'totaalpunten', 'puntentotaal', 'stand'],
    'start_played' => ['gespeeld', 'gesp', 'wedstrijden', 'played', 'gs', 'aantalwedstrijden'],
    'start_won' => ['gewonnen', 'gew', 'winst', 'won', 'w', 'wins'],
    'start_lost' => ['verloren', 'verl', 'verlies', 'lost', 'v', 'l'],
    'start_legs_for' => ['legsvoor', 'legsgewonnen', 'legsplus', 'lv', 'legsfor', 'legs'],
    'start_legs_against' => ['legstegen', 'legsverloren', 'legsmin', 'lt', 'legsagainst'],
    'start_180' => ['180', '180s', 'aantal180', '180en'],
    'start_hf' => ['finishes', 'hogefinishes', 'highfinishes', '100finishes', '100', 'uitgooiers', 'hf', 'finishes100'],
];
$labels = ['name' => 'Naam', 'start_points' => 'Punten', 'start_played' => 'Gespeeld', 'start_won' => 'Gewonnen', 'start_lost' => 'Verloren',
    'start_legs_for' => 'Legs voor', 'start_legs_against' => 'Legs tegen', 'start_180' => '180', 'start_hf' => 'Finishes'];
$norm = fn($s) => preg_replace('/[^a-z0-9]/', '', mb_strtolower((string)$s));

$action = $_GET['action'] ?? $_POST['action'] ?? '';

if ($action === 'template') {
    xlsx_download('spelers-import-voorbeeld.xlsx', ['Spelers' => [
        array_values($labels),
        ['Jan de Vries', 42, 16, 11, 5, 25, 13, 2, 3],
        ['Piet Jansen', 30, 16, 8, 8, 19, 18, 0, 1],
    ]]);
}

if ($action === 'export') {
    $st = standings();
    $hfMin = (int)setting('high_finish_min');
    $stand = [['Positie', 'Naam', 'Gespeeld', 'Gewonnen', 'Verloren', 'Legs voor', 'Legs tegen', 'Saldo', 'Startpunten', 'Wedstrijdpunten', 'Bonus snelle legs', 'Bonus finishes', 'Bonus 180', 'Totaal bonus', '180\'s', "Finishes $hfMin+", 'Hoogste finish', 'Beste leg', 'Speeldagen', 'Totaal punten']];
    foreach ($st as $s) {
        $stand[] = [$s['rank'], $s['name'], $s['played'], $s['won'], $s['lost'], $s['legs_for'], $s['legs_against'], $s['saldo'], $s['start_points'], $s['match_points'],
            $s['bonus_short'], $s['bonus_finish'], $s['bonus_180'], $s['bonus'], $s['n180'], $s['hf'], $s['highest_finish'], $s['best_leg'], $s['evenings'], $s['total']];
    }
    $wed = [['Datum', 'Ronde', 'Bord', 'Speler 1', 'Speler 2', 'Schrijver', 'Legs 1', 'Legs 2', 'Status', 'Punten 1', 'Bonus 1', 'Punten 2', 'Bonus 2', '180 speler 1', '180 speler 2']];
    $legs = [['Datum', 'Speler 1', 'Speler 2', 'Leg', 'Winnaar', 'Pijlen', 'Finish', 'Bonus snelle leg', 'Bonus finish']];
    foreach (all_matches() as $m) {
        $a = $m['player1_id']; $b = $m['player2_id'];
        $wed[] = [short_date($m['date']), $m['round'], $m['board'], pname($a), pname($b), $m['writer_id'] ? pname($m['writer_id']) : '', $m['legs1'], $m['legs2'], $m['status'],
            $m['points'][$a]['total'], $m['points'][$a]['bonus'], $m['points'][$b]['total'], $m['points'][$b]['bonus'], $m['s180'][$a] ?? 0, $m['s180'][$b] ?? 0];
        foreach ($m['legs'] as $l) {
            $legs[] = [short_date($m['date']), pname($a), pname($b), $l['leg_no'], pname($l['winner']), $l['darts'], $l['finish'], short_leg_points($l['darts']), finish_points($l['finish'])];
        }
    }
    // Zelfde opzet als de import, handig voor een nieuw seizoen of back-up
    $imp = [array_values($labels)];
    foreach ($st as $s) $imp[] = [$s['name'], $s['total'], $s['played'], $s['won'], $s['lost'], $s['legs_for'], $s['legs_against'], $s['n180'], $s['hf']];
    xlsx_download('stand-' . date('Y-m-d') . '.xlsx', ['Stand' => $stand, 'Wedstrijden' => $wed, 'Legs' => $legs, 'Spelers (import)' => $imp]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'upload') {
    try {
        if (empty($_FILES['file']['tmp_name']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) throw new RuntimeException('Geen bestand ontvangen.');
        $ext = strtolower(pathinfo($_FILES['file']['name'], PATHINFO_EXTENSION));
        if ($ext === 'xls') throw new RuntimeException('Oud .xls-formaat wordt niet ondersteund. Open het bestand in Excel en kies "Opslaan als" → Excel-werkmap (.xlsx).');
        $rows = $ext === 'csv' ? csv_read($_FILES['file']['tmp_name']) : xlsx_read($_FILES['file']['tmp_name']);
        // kopregel zoeken
        $headerRow = null; $map = [];
        foreach (array_slice($rows, 0, 15, true) as $ri => $row) {
            $m = [];
            foreach ($row as $ci => $cell) {
                $n = $norm($cell);
                foreach ($columns as $field => $syn) {
                    if (!isset($m[$field]) && in_array($n, $syn, true)) { $m[$field] = $ci; break; }
                }
            }
            if (isset($m['name'])) { $headerRow = $ri; $map = $m; break; }
        }
        if ($headerRow === null) throw new RuntimeException('Geen kolom "Naam" (of "Speler") gevonden in de eerste regels van het bestand.');
        $data = [];
        foreach (array_slice($rows, $headerRow + 1) as $row) {
            $name = trim((string)($row[$map['name']] ?? ''));
            if ($name === '' || is_numeric($name)) continue;
            $rec = ['name' => mb_substr($name, 0, 60)];
            foreach ($map as $field => $ci) {
                if ($field === 'name') continue;
                $v = str_replace(',', '.', (string)($row[$ci] ?? ''));
                $rec[$field] = is_numeric($v) ? (int)round((float)$v) : 0;
            }
            $data[] = $rec;
        }
        if (!$data) throw new RuntimeException('Geen spelers gevonden onder de kopregel.');
        $_SESSION['import'] = ['map' => array_keys($map), 'rows' => $data, 'file' => $_FILES['file']['name']];
    } catch (Throwable $e) {
        flash($e->getMessage(), 'err');
    }
    redirect('excel.php');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'confirm' && !empty($_SESSION['import'])) {
    $imp = $_SESSION['import'];
    $fields = array_values(array_filter($imp['map'], fn($f) => $f !== 'name'));
    $new = $upd = 0;
    $pdo->beginTransaction();
    $find = $pdo->prepare('SELECT id FROM players WHERE name = ? COLLATE NOCASE');
    foreach ($imp['rows'] as $r) {
        $find->execute([$r['name']]);
        $pid = $find->fetchColumn();
        if (!$pid) {
            $pdo->prepare('INSERT INTO players(name) VALUES(?)')->execute([$r['name']]);
            $pid = $pdo->lastInsertId();
            $new++;
        } else {
            $upd++;
        }
        if (isset($_POST['with_stats']) && $fields) {
            $sets = implode(', ', array_map(fn($f) => "$f = ?", $fields));
            $vals = array_map(fn($f) => $r[$f] ?? 0, $fields);
            $vals[] = $pid;
            $pdo->prepare("UPDATE players SET $sets, active = 1 WHERE id = ?")->execute($vals);
        }
    }
    $pdo->commit();
    unset($_SESSION['import']);
    flash("Import klaar: $new nieuwe speler(s), $upd bestaande bijgewerkt.");
    redirect('spelers.php');
}

if ($action === 'cancel') {
    unset($_SESSION['import']);
    redirect('excel.php');
}

$imp = $_SESSION['import'] ?? null;
page_header('Excel', true, 'excel');
?>
<div class="grid grid-2">
  <section class="card">
    <h2>Importeren</h2>
    <?php if ($imp): ?>
      <p>Voorbeeld van <strong><?= h($imp['file']) ?></strong>: <?= count($imp['rows']) ?> spelers gevonden. Herkende kolommen:
        <?= h(implode(', ', array_map(fn($f) => $labels[$f], $imp['map']))) ?>.</p>
      <div class="tbl-wrap">
      <table class="tbl compact">
        <thead><tr><?php foreach ($imp['map'] as $f) echo '<th>' . h($labels[$f]) . '</th>'; ?><th>Status</th></tr></thead>
        <tbody>
        <?php
        $existing = array_map(fn($p) => mb_strtolower($p['name']), players_map());
        foreach ($imp['rows'] as $r): ?>
          <tr><?php foreach ($imp['map'] as $f) echo '<td>' . h($r[$f] ?? '') . '</td>'; ?>
            <td><?= in_array(mb_strtolower($r['name']), $existing, true) ? '<span class="badge">bijwerken</span>' : '<span class="badge badge-gespeeld">nieuw</span>' ?></td></tr>
        <?php endforeach; ?>
        </tbody>
      </table>
      </div>
      <form method="post" class="form">
        <?= csrf_field() ?><input type="hidden" name="action" value="confirm">
        <label class="check"><input type="checkbox" name="with_stats" checked> Punten en statistieken overnemen als startwaarden (de stand tot nu toe)</label>
        <div class="btns">
          <button class="btn btn-primary">Importeren</button>
          <a class="btn" href="?action=cancel">Annuleren</a>
        </div>
      </form>
    <?php else: ?>
      <p>Upload een Excel-bestand (.xlsx) of CSV met je spelers en de tussenstand tot nu toe. De eerste rij moet kopjes bevatten. Herkende kolommen:</p>
      <p class="small"><strong>Naam</strong> (verplicht), Punten, Gespeeld, Gewonnen, Verloren, Legs voor, Legs tegen, 180, Finishes</p>
      <form method="post" enctype="multipart/form-data" class="form">
        <?= csrf_field() ?><input type="hidden" name="action" value="upload">
        <input type="file" name="file" accept=".xlsx,.csv" required>
        <button class="btn btn-primary">Bestand inlezen</button>
      </form>
      <p class="small"><a href="?action=template">⬇ Download een voorbeeldbestand</a></p>
      <p class="muted small">Bestaande spelers (zelfde naam) worden bijgewerkt, nieuwe worden toegevoegd. Je krijgt eerst een voorbeeld te zien.</p>
    <?php endif; ?>
  </section>
  <section class="card">
    <h2>Exporteren</h2>
    <p>Download de complete stand en alle uitslagen als Excel-bestand met de tabbladen:</p>
    <ul class="small">
      <li><strong>Stand</strong>: positie, punten, bonuspunten, legs, 180's, finishes</li>
      <li><strong>Wedstrijden</strong>: alle wedstrijden met uitslag en punten</li>
      <li><strong>Legs</strong>: per leg de winnaar, pijlen en finish</li>
      <li><strong>Spelers (import)</strong>: zelfde opzet als de import (back-up of nieuw seizoen)</li>
    </ul>
    <a class="btn btn-primary" href="?action=export">⬇ Download stand (.xlsx)</a>
  </section>
</div>
<?php page_footer();
