<?php
declare(strict_types=1);

/** Wedstrijden van één speeldag (uit de cache van all_matches). */
function evening_matches(int $eveningId): array
{
    return array_values(array_filter(all_matches(), fn($m) => $m['evening_id'] === $eveningId));
}

function evening_players(int $eveningId): array
{
    $st = db()->prepare('SELECT player_id FROM evening_players WHERE evening_id = ?');
    $st->execute([$eveningId]);
    $ids = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    usort($ids, fn($a, $b) => strcasecmp(pname($a), pname($b)));
    return $ids;
}

/** Punten per speler op één avond. */
function evening_table(int $eveningId): array
{
    $t = [];
    foreach (evening_players($eveningId) as $p) $t[$p] = ['id' => $p, 'played' => 0, 'won' => 0, 'legs_for' => 0, 'legs_against' => 0, 'points' => 0, 'bonus' => 0, 'todo' => 0, 'written' => 0];
    foreach (evening_matches($eveningId) as $m) {
        if ($m['writer_id'] && isset($t[$m['writer_id']])) $t[$m['writer_id']]['written']++;
        foreach ([[$m['player1_id'], $m['legs1'], $m['legs2']], [$m['player2_id'], $m['legs2'], $m['legs1']]] as [$p, $own, $opp]) {
            if (!isset($t[$p])) $t[$p] = ['id' => $p, 'played' => 0, 'won' => 0, 'legs_for' => 0, 'legs_against' => 0, 'points' => 0, 'bonus' => 0, 'todo' => 0, 'written' => 0];
            if ($m['status'] !== 'gespeeld') { $t[$p]['todo']++; continue; }
            $t[$p]['played']++;
            if ($own > $opp) $t[$p]['won']++;
            $t[$p]['legs_for'] += $own;
            $t[$p]['legs_against'] += $opp;
            $t[$p]['points'] += $m['points'][$p]['total'];
            $t[$p]['bonus'] += $m['points'][$p]['bonus'];
        }
    }
    uasort($t, fn($a, $b) => [$b['points'], $b['won'], $b['legs_for'] - $b['legs_against']] <=> [$a['points'], $a['won'], $a['legs_for'] - $a['legs_against']]);
    return $t;
}

/** Leg-details als kleine tekst: "L1: Jan 18p · 121" */
function legs_summary(array $m): string
{
    $parts = [];
    foreach ($m['legs'] as $l) {
        $bits = [];
        if ($l['darts']) $bits[] = $l['darts'] . ' pijlen';
        if ($l['finish']) $bits[] = 'finish ' . $l['finish'];
        $parts[] = '<span title="Leg ' . $l['leg_no'] . '">' . h(pname($l['winner'])) . ($bits ? ' <small>(' . h(implode(', ', $bits)) . ')</small>' : '') . '</span>';
    }
    return implode(' · ', $parts);
}

/**
 * Schema per ronde. $admin = links naar uitslag invoeren.
 */
function render_schedule(int $eveningId, bool $admin = false): void
{
    $matches = evening_matches($eveningId);
    if (!$matches) {
        echo '<p class="muted">Nog geen wedstrijden geloot.</p>';
        return;
    }
    $rounds = [];
    foreach ($matches as $m) $rounds[$m['round']][] = $m;
    ksort($rounds);
    $playerHref = fn(int $id) => $admin ? h(pname($id)) : player_link($id);
    echo '<div class="rounds">';
    foreach ($rounds as $r => $list) {
        usort($list, fn($a, $b) => $a['board'] <=> $b['board']);
        $done = count(array_filter($list, fn($m) => $m['status'] === 'gespeeld'));
        $live = count(array_filter($list, fn($m) => $m['status'] === 'bezig'));
        $cls = $done === count($list) ? 'round-done' : ($live || $done ? 'round-live' : '');
        echo '<section class="round ' . $cls . '"><h3>Ronde ' . (int)$r . ' <small>' . $done . '/' . count($list) . '</small></h3>';
        foreach ($list as $m) {
            $w1 = $m['status'] === 'gespeeld' && $m['legs1'] > $m['legs2'];
            $w2 = $m['status'] === 'gespeeld' && $m['legs2'] > $m['legs1'];
            $tag = $admin ? 'a href="wedstrijd.php?id=' . $m['id'] . '"' : 'div';
            $endTag = $admin ? 'a' : 'div';
            echo '<' . $tag . ' class="match match-' . h($m['status']) . '">';
            echo '<span class="board">Bord ' . (int)$m['board'] . '</span>';
            echo '<span class="p p1' . ($w1 ? ' win' : '') . '">' . $playerHref($m['player1_id']);
            if ($m['status'] === 'gespeeld') echo ' <em class="pts">+' . $m['points'][$m['player1_id']]['total'] . '</em>';
            echo '</span>';
            echo '<span class="score">' . ($m['status'] === 'gepland' ? 'vs' : h(score_text($m))) . '</span>';
            echo '<span class="p p2' . ($w2 ? ' win' : '') . '">' . $playerHref($m['player2_id']);
            if ($m['status'] === 'gespeeld') echo ' <em class="pts">+' . $m['points'][$m['player2_id']]['total'] . '</em>';
            echo '</span>';
            echo '<span class="writer">✎ ' . h(pname($m['writer_id'])) . '</span>';
            if ($m['status'] === 'bezig') echo '<span class="livedot">live</span>';
            echo '</' . $endTag . '>';
        }
        echo '</section>';
    }
    echo '</div>';
}

function render_evening_table(int $eveningId, bool $links = true): void
{
    $t = evening_table($eveningId);
    echo '<table class="tbl compact"><thead><tr><th>Speler</th><th class="n">Gesp.</th><th class="n">Gew.</th><th class="n">Legs</th><th class="n">Bonus</th><th class="n">Punten</th><th class="n hide-sm">Schrijft</th></tr></thead><tbody>';
    foreach ($t as $r) {
        echo '<tr><td>' . ($links ? player_link($r['id']) : h(pname($r['id']))) . ($r['todo'] ? ' <small class="muted">(' . $r['todo'] . ' te gaan)</small>' : '') . '</td>';
        echo '<td class="n">' . $r['played'] . '</td><td class="n">' . $r['won'] . '</td><td class="n">' . $r['legs_for'] . '-' . $r['legs_against'] . '</td>';
        echo '<td class="n">' . $r['bonus'] . '</td><td class="n"><strong>' . $r['points'] . '</strong></td><td class="n hide-sm">' . $r['written'] . '</td></tr>';
    }
    echo '</tbody></table>';
}

function render_standings(bool $links = true): void
{
    $rows = standings();
    if (!$rows) {
        echo '<p class="muted">Nog geen spelers.</p>';
        return;
    }
    $hfMin = (int)setting('high_finish_min');
    ?>
    <div class="tbl-wrap">
    <table class="tbl standings anim-rows">
      <thead><tr>
        <th class="n">#</th><th>Speler</th>
        <th class="n">Gesp.</th><th class="n">W</th><th class="n">V</th>
        <th class="n hide-sm">Legs</th><th class="n hide-sm">Saldo</th>
        <th class="n hide-sm">Bonus</th><th class="n hide-sm" title="Aantal 180's">180</th><th class="n hide-sm" title="Finishes vanaf <?= $hfMin ?>"><?= $hfMin ?>+</th>
        <th class="n">Punten</th>
      </tr></thead>
      <tbody>
      <?php foreach ($rows as $s): ?>
        <tr class="<?= $s['rank'] <= 3 ? 'top' . $s['rank'] : '' ?>" data-id="<?= $s['id'] ?>" data-total="<?= $s['total'] ?>" style="animation-delay: <?= min(1.2, $s['rank'] * 0.04) ?>s">
          <td class="n rank"><?= $s['rank'] ?></td>
          <td class="name"><?= $links ? '<a href="' . BASE . 'speler.php?id=' . $s['id'] . '">' . h($s['name']) . '</a>' : h($s['name']) ?></td>
          <td class="n"><?= $s['played'] ?></td>
          <td class="n"><?= $s['won'] ?></td>
          <td class="n"><?= $s['lost'] ?></td>
          <td class="n hide-sm"><?= $s['legs_for'] ?>-<?= $s['legs_against'] ?></td>
          <td class="n hide-sm"><?= $s['saldo'] > 0 ? '+' : '' ?><?= $s['saldo'] ?></td>
          <td class="n hide-sm"><?= $s['bonus'] ?></td>
          <td class="n hide-sm"><?= $s['n180'] ?></td>
          <td class="n hide-sm"><?= $s['hf'] ?></td>
          <td class="n total"><?= $s['total'] ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
    </div>
    <?php
}

function render_podium(): void
{
    $rows = array_slice(array_values(standings()), 0, 3);
    if (count($rows) < 3 || $rows[0]['total'] === 0) return;
    echo '<div class="podium">';
    foreach ([1, 0, 2] as $i) {
        $s = $rows[$i];
        $pos = $i + 1;
        echo '<a class="pod pod-' . $pos . '" href="' . BASE . 'speler.php?id=' . $s['id'] . '">';
        echo '<span class="pod-medal">' . $s['rank'] . '</span>';
        echo '<span class="pod-name">' . h($s['name']) . '</span>';
        echo '<span class="pod-pts" data-count="' . $s['total'] . '">' . $s['total'] . '<small>pnt</small></span>';
        echo '</a>';
    }
    echo '</div>';
}
