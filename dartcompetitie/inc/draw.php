<?php
declare(strict_types=1);

/**
 * Loting: wie speelt tegen wie, en in welke ronde / op welk bord / met welke schrijver.
 */

function rnd(): float
{
    return mt_rand() / mt_getrandmax();
}

function pair_key(int $a, int $b): string
{
    return min($a, $b) . '-' . max($a, $b);
}

/**
 * Maakt de koppelingen zodat iedere speler (bij voorkeur) $k wedstrijden speelt,
 * zonder dubbele tegenstanders op één avond en met zo min mogelijk herhaling over het seizoen.
 * @return array<array{0:int,1:int}>
 */
function draw_pairings(array $players, int $k, array $history = []): array
{
    $n = count($players);
    if ($n < 2) return [];
    $best = null;
    $bestCost = INF;

    for ($attempt = 0; $attempt < 600; $attempt++) {
        $rem = array_fill_keys($players, $k);
        if (($n * $k) % 2 === 1) {
            // Oneven totaal: één willekeurige speler speelt één wedstrijd minder
            $rem[$players[array_rand($players)]]--;
        }
        $cnt = [];
        $pairs = [];
        $stuck = 0;
        while (true) {
            $open = array_keys(array_filter($rem, fn($r) => $r > 0));
            if (count($open) === 0) break;
            // speler met de meeste resterende wedstrijden eerst
            usort($open, fn($x, $y) => [$rem[$y], rnd()] <=> [$rem[$x], rnd()]);
            $a = $open[0];
            $opts = array_values(array_filter($open, fn($b) => $b !== $a));
            if (!$opts) { $stuck += $rem[$a]; $rem[$a] = 0; continue; }
            $scored = [];
            foreach ($opts as $b) {
                $key = pair_key($a, $b);
                $scored[] = [($cnt[$key] ?? 0) * 1000 + ($history[$key] ?? 0) * 3 - $rem[$b] * 2 + rnd() * 2.5, $b];
            }
            usort($scored, fn($x, $y) => $x[0] <=> $y[0]);
            $b = $scored[0][1];
            $key = pair_key($a, $b);
            $cnt[$key] = ($cnt[$key] ?? 0) + 1;
            $rem[$a]--; $rem[$b]--;
            $pairs[] = rnd() < 0.5 ? [$a, $b] : [$b, $a];
        }
        $cost = $stuck * 10000;
        foreach ($cnt as $key => $c) $cost += ($c - 1) * 1000 + ($history[$key] ?? 0) * $c;
        if ($cost < $bestCost) { $bestCost = $cost; $best = $pairs; }
    }
    return $best ?? [];
}

/**
 * Verdeelt wedstrijden over rondes en borden en loot schrijvers.
 * @param array $matches lijst van ['p1'=>int,'p2'=>int, ...]
 * @param array $writeCounts eerder aantal schrijfbeurten deze avond (voor herplanning)
 * @return array zelfde wedstrijden met 'round', 'board', 'writer'
 */
function schedule_matches(array $matches, array $players, int $boards, bool $useWriters, int $startRound = 1, array $writeCounts = []): array
{
    $n = count($players);
    $perPerson = $useWriters ? 3 : 2;
    $boards = max(1, min($boards, intdiv($n, $perPerson) ?: 1));
    $canWrite = $useWriters && $n >= 3;

    $best = null;
    $bestCost = INF;
    for ($attempt = 0; $attempt < 250; $attempt++) {
        $remaining = $matches;
        shuffle($remaining);
        $left = array_fill_keys($players, 0);
        foreach ($remaining as $m) { $left[$m['p1']]++; $left[$m['p2']]++; }
        $writes = [];
        foreach ($players as $p) $writes[$p] = $writeCounts[$p] ?? 0;
        $lastPlay = array_fill_keys($players, -99);
        $lastWrite = array_fill_keys($players, -99);
        $out = [];
        $round = $startRound;
        $consecutive = 0;

        while ($remaining) {
            // Prioriteit: spelers met nog veel wedstrijden en die het langst rust hebben gehad
            $scored = [];
            foreach ($remaining as $i => $m) {
                $rest = min($round - $lastPlay[$m['p1']], $round - $lastPlay[$m['p2']]);
                $scored[] = [-($left[$m['p1']] + $left[$m['p2']]) * 2 - min($rest, 3) * 3 + rnd() * 2, $i];
            }
            usort($scored, fn($x, $y) => $x[0] <=> $y[0]);
            $busy = [];
            $chosen = [];
            foreach ($scored as [, $i]) {
                if (count($chosen) >= $boards) break;
                $m = $remaining[$i];
                if (isset($busy[$m['p1']]) || isset($busy[$m['p2']]) || $m['p1'] === $m['p2']) continue;
                if ($canWrite && (count($chosen) + 1) * 3 > $n) break;
                $chosen[] = $i;
                $busy[$m['p1']] = $busy[$m['p2']] = true;
            }
            $board = 1;
            foreach ($chosen as $i) {
                $m = $remaining[$i];
                $writer = null;
                if ($canWrite) {
                    $cands = [];
                    foreach ($players as $p) {
                        if (isset($busy[$p])) continue;
                        // zo eerlijk mogelijk verdelen; liever niet twee keer achter elkaar
                        $cands[] = [$writes[$p] * 10 + ($lastWrite[$p] === $round - 1 ? 4 : 0) + rnd() * 3, $p];
                    }
                    if ($cands) {
                        usort($cands, fn($x, $y) => $x[0] <=> $y[0]);
                        $writer = $cands[0][1];
                        $busy[$writer] = true;
                        $writes[$writer]++;
                        $lastWrite[$writer] = $round;
                    }
                }
                foreach ([$m['p1'], $m['p2']] as $p) {
                    if ($lastPlay[$p] === $round - 1) $consecutive++;
                    $lastPlay[$p] = $round;
                    $left[$p]--;
                }
                $m['round'] = $round;
                $m['board'] = $board++;
                $m['writer'] = $writer;
                $out[] = $m;
                unset($remaining[$i]);
            }
            $round++;
            if ($round > $startRound + 500) break; // veiligheidsklep
        }
        $rounds = $round - $startRound;
        $wvals = $canWrite ? array_values($writes) : [0];
        $cost = $rounds * 1000 + (max($wvals) - min($wvals)) * 30 + $consecutive * 4;
        if ($cost < $bestCost) { $bestCost = $cost; $best = $out; }
    }
    return $best ?? [];
}

/**
 * Volledige loting voor een speeldag (verwijdert bestaande wedstrijden).
 */
function draw_evening(int $eveningId): void
{
    $pdo = db();
    $ev = $pdo->query('SELECT * FROM evenings WHERE id = ' . $eveningId)->fetch();
    $players = array_map('intval', $pdo->query('SELECT player_id FROM evening_players WHERE evening_id = ' . $eveningId)->fetchAll(PDO::FETCH_COLUMN));
    if (count($players) < 2) throw new RuntimeException('Er zijn minimaal 2 spelers nodig.');

    $pdo->beginTransaction();
    $pdo->exec('DELETE FROM matches WHERE evening_id = ' . $eveningId);
    $pdo->commit();

    // Historie zonder deze avond
    $history = meeting_history_excluding($eveningId);
    $pairs = draw_pairings($players, (int)$ev['matches_per_player'], $history);
    $list = array_map(fn($p) => ['p1' => $p[0], 'p2' => $p[1]], $pairs);
    $sched = schedule_matches($list, $players, (int)$ev['boards'], (bool)setting('use_writers'));

    $pdo->beginTransaction();
    $ins = $pdo->prepare('INSERT INTO matches(evening_id, round, board, player1_id, player2_id, writer_id, status) VALUES(?,?,?,?,?,?,\'gepland\')');
    foreach ($sched as $m) $ins->execute([$eveningId, $m['round'], $m['board'], $m['p1'], $m['p2'], $m['writer']]);
    $pdo->commit();
}

/**
 * Herplant de nog niet begonnen wedstrijden (bv. na wijzigen aantal borden).
 */
function reschedule_evening(int $eveningId): void
{
    $pdo = db();
    $ev = $pdo->query('SELECT * FROM evenings WHERE id = ' . $eveningId)->fetch();
    $players = array_map('intval', $pdo->query('SELECT player_id FROM evening_players WHERE evening_id = ' . $eveningId)->fetchAll(PDO::FETCH_COLUMN));
    $rows = $pdo->query('SELECT * FROM matches WHERE evening_id = ' . $eveningId)->fetchAll();
    $open = [];
    $maxRound = 0;
    $writeCounts = [];
    foreach ($rows as $r) {
        if ($r['status'] === 'gepland') {
            $open[] = ['id' => (int)$r['id'], 'p1' => (int)$r['player1_id'], 'p2' => (int)$r['player2_id']];
        } else {
            $maxRound = max($maxRound, (int)$r['round']);
            if ($r['writer_id']) $writeCounts[(int)$r['writer_id']] = ($writeCounts[(int)$r['writer_id']] ?? 0) + 1;
        }
    }
    if (!$open) return;
    // spelers die in de planning voorkomen maar niet (meer) aanwezig zijn, toch meenemen
    foreach ($open as $m) foreach ([$m['p1'], $m['p2']] as $p) if (!in_array($p, $players, true)) $players[] = $p;
    $sched = schedule_matches($open, $players, (int)$ev['boards'], (bool)setting('use_writers'), $maxRound + 1, $writeCounts);
    $pdo->beginTransaction();
    $up = $pdo->prepare('UPDATE matches SET round = ?, board = ?, writer_id = ? WHERE id = ?');
    foreach ($sched as $m) $up->execute([$m['round'], $m['board'], $m['writer'], $m['id']]);
    $pdo->commit();
}

function meeting_history_excluding(int $eveningId): array
{
    $h = [];
    $st = db()->prepare('SELECT player1_id, player2_id FROM matches WHERE evening_id <> ?');
    $st->execute([$eveningId]);
    foreach ($st as $m) {
        $k = pair_key((int)$m['player1_id'], (int)$m['player2_id']);
        $h[$k] = ($h[$k] ?? 0) + 1;
    }
    return $h;
}
