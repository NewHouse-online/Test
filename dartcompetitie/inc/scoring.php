<?php
declare(strict_types=1);

/**
 * Puntentelling en statistieken.
 * Alle punten worden live berekend uit de ingevoerde legs en de huidige instellingen.
 */

function legs_to_win(): int
{
    return max(1, (int)setting('legs_to_win'));
}

/** Alle mogelijke uitslagen (vanuit eigen perspectief) met de ingestelde punten. */
function result_points_table(): array
{
    $w = legs_to_win();
    $stored = (array)setting('result_points');
    $t = [];
    for ($l = 0; $l < $w; $l++) {
        $k = "$w-$l";
        $t[$k] = isset($stored[$k]) ? (int)$stored[$k] : ($w + 1 - $l);
    }
    for ($l = $w - 1; $l >= 0; $l--) {
        $k = "$l-$w";
        $t[$k] = isset($stored[$k]) ? (int)$stored[$k] : $l;
    }
    return $t;
}

function result_points(int $own, int $opp): int
{
    return result_points_table()["$own-$opp"] ?? 0;
}

function short_leg_points(?int $darts): int
{
    if (!$darts) return 0;
    $best = 0;
    foreach ((array)setting('short_leg_bonus') as $row) {
        if ($darts <= (int)$row['max_darts']) $best = max($best, (int)$row['points']);
    }
    return $best;
}

function finish_points(?int $finish): int
{
    if (!$finish) return 0;
    $best = 0;
    foreach ((array)setting('finish_bonus') as $row) {
        if ($finish >= (int)$row['min']) $best = max($best, (int)$row['points']);
    }
    return $best;
}

/** Onmogelijke finishes boven de 158 en alles boven 170. */
function valid_finish(int $f): bool
{
    return $f >= 2 && $f <= 170 && !in_array($f, [159, 162, 163, 165, 166, 168, 169], true);
}

/**
 * Laadt alle wedstrijden met legs, 180's en berekende punten.
 */
function all_matches(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;
    $pdo = db();
    $matches = [];
    $sql = 'SELECT m.*, e.date FROM matches m JOIN evenings e ON e.id = m.evening_id ORDER BY e.date, m.round, m.board, m.id';
    foreach ($pdo->query($sql) as $m) {
        $m['id'] = (int)$m['id'];
        foreach (['evening_id', 'round', 'board', 'player1_id', 'player2_id', 'legs1', 'legs2'] as $k) $m[$k] = (int)$m[$k];
        $m['writer_id'] = $m['writer_id'] ? (int)$m['writer_id'] : null;
        $m['legs'] = [];
        $m['s180'] = [$m['player1_id'] => 0, $m['player2_id'] => 0];
        $matches[$m['id']] = $m;
    }
    foreach ($pdo->query('SELECT * FROM legs ORDER BY match_id, leg_no') as $l) {
        $mid = (int)$l['match_id'];
        if (!isset($matches[$mid])) continue;
        $matches[$mid]['legs'][] = [
            'leg_no' => (int)$l['leg_no'],
            'winner' => (int)$l['winner_id'],
            'darts' => $l['darts'] !== null ? (int)$l['darts'] : null,
            'finish' => $l['finish'] !== null ? (int)$l['finish'] : null,
        ];
    }
    foreach ($pdo->query('SELECT * FROM match_180s') as $r) {
        $mid = (int)$r['match_id'];
        if (isset($matches[$mid])) $matches[$mid]['s180'][(int)$r['player_id']] = (int)$r['count'];
    }
    foreach ($matches as &$m) $m['points'] = match_points($m);
    unset($m);
    $cache = $matches;
    return $matches;
}

/** Punten per speler voor één wedstrijd. */
function match_points(array $m): array
{
    $out = [];
    $p180 = (int)setting('points_per_180');
    foreach ([[$m['player1_id'], $m['legs1'], $m['legs2']], [$m['player2_id'], $m['legs2'], $m['legs1']]] as [$pid, $own, $opp]) {
        $short = $fin = 0;
        foreach ($m['legs'] as $l) {
            if ($l['winner'] !== $pid) continue;
            $short += short_leg_points($l['darts']);
            $fin += finish_points($l['finish']);
        }
        $b180 = ($m['s180'][$pid] ?? 0) * $p180;
        $res = $m['status'] === 'gespeeld' ? result_points($own, $opp) : 0;
        $out[$pid] = [
            'match' => $res,
            'short' => $short,
            'finish' => $fin,
            's180' => $b180,
            'bonus' => $short + $fin + $b180,
            'total' => $res + $short + $fin + $b180,
        ];
    }
    return $out;
}

function empty_stats(array $p): array
{
    return [
        'id' => (int)$p['id'], 'name' => $p['name'], 'active' => (int)$p['active'],
        'played' => (int)$p['start_played'], 'won' => (int)$p['start_won'], 'lost' => (int)$p['start_lost'],
        'legs_for' => (int)$p['start_legs_for'], 'legs_against' => (int)$p['start_legs_against'],
        'start_points' => (int)$p['start_points'],
        'match_points' => 0, 'bonus' => 0, 'bonus_short' => 0, 'bonus_finish' => 0, 'bonus_180' => 0,
        'n180' => (int)$p['start_180'], 'hf' => (int)$p['start_hf'],
        'short_legs' => 0, 'best_leg' => null, 'highest_finish' => null, 'written' => 0,
        'evenings' => 0, 'results' => [],
        'total' => (int)$p['start_points'],
    ];
}

/** Stand van de competitie, gesorteerd. */
function standings(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;
    $hfMin = (int)setting('high_finish_min');
    $stats = [];
    foreach (players_map() as $id => $p) $stats[$id] = empty_stats($p);
    $eveningsPlayed = [];

    foreach (all_matches() as $m) {
        if ($m['writer_id'] && $m['status'] === 'gespeeld' && isset($stats[$m['writer_id']])) $stats[$m['writer_id']]['written']++;
        if ($m['status'] !== 'gespeeld') continue;
        foreach ([[$m['player1_id'], $m['legs1'], $m['legs2']], [$m['player2_id'], $m['legs2'], $m['legs1']]] as [$pid, $own, $opp]) {
            if (!isset($stats[$pid])) continue;
            $s = &$stats[$pid];
            $pt = $m['points'][$pid];
            $s['played']++;
            $own > $opp ? $s['won']++ : $s['lost']++;
            $s['legs_for'] += $own;
            $s['legs_against'] += $opp;
            $s['match_points'] += $pt['match'];
            $s['bonus_short'] += $pt['short'];
            $s['bonus_finish'] += $pt['finish'];
            $s['bonus_180'] += $pt['s180'];
            $s['bonus'] += $pt['bonus'];
            $s['total'] += $pt['total'];
            $s['n180'] += $m['s180'][$pid] ?? 0;
            $s['results']["$own-$opp"] = ($s['results']["$own-$opp"] ?? 0) + 1;
            $eveningsPlayed[$pid][$m['evening_id']] = true;
            foreach ($m['legs'] as $l) {
                if ($l['winner'] !== $pid) continue;
                if ($l['finish'] && $l['finish'] >= $hfMin) $s['hf']++;
                if ($l['finish'] && ($s['highest_finish'] === null || $l['finish'] > $s['highest_finish'])) $s['highest_finish'] = $l['finish'];
                if ($l['darts']) {
                    if (short_leg_points($l['darts']) > 0) $s['short_legs']++;
                    if ($s['best_leg'] === null || $l['darts'] < $s['best_leg']) $s['best_leg'] = $l['darts'];
                }
            }
            unset($s);
        }
    }
    foreach ($stats as $id => &$s) {
        $s['evenings'] = count($eveningsPlayed[$id] ?? []);
        $s['saldo'] = $s['legs_for'] - $s['legs_against'];
    }
    unset($s);

    // Alleen actieve spelers of spelers met resultaten tonen
    $stats = array_filter($stats, fn($s) => $s['active'] || $s['played'] > 0 || $s['total'] != 0);
    uasort($stats, function ($a, $b) {
        return [$b['total'], $b['won'], $b['saldo'], $a['name']] <=> [$a['total'], $a['won'], $a['saldo'], $b['name']];
    });
    $rank = 0; $i = 0; $prev = null;
    foreach ($stats as &$s) {
        $i++;
        $key = [$s['total'], $s['won'], $s['saldo']];
        if ($key !== $prev) $rank = $i;
        $s['rank'] = $rank;
        $prev = $key;
    }
    unset($s);
    $cache = $stats;
    return $stats;
}

/** Ontmoetingen tussen spelers dit seizoen (voor een gevarieerde loting). */
function meeting_history(): array
{
    $h = [];
    foreach (all_matches() as $m) {
        $a = min($m['player1_id'], $m['player2_id']);
        $b = max($m['player1_id'], $m['player2_id']);
        $h["$a-$b"] = ($h["$a-$b"] ?? 0) + 1;
    }
    return $h;
}

/** Uitslag als tekst, bv. "2 - 1". */
function score_text(array $m): string
{
    if ($m['status'] === 'gepland') return '–';
    return $m['legs1'] . ' - ' . $m['legs2'];
}
