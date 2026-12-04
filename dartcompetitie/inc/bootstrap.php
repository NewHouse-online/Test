<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (session_status() === PHP_SESSION_NONE) {
    session_name('dartcomp');
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
    session_start();
}

if (!defined('BASE')) define('BASE', '');

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $dir = dirname(DB_PATH);
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    $pdo = new PDO('sqlite:' . DB_PATH);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA journal_mode = WAL');
    migrate($pdo);
    return $pdo;
}

function migrate(PDO $pdo): void
{
    $pdo->exec("
    CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
    );
    CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        active INTEGER NOT NULL DEFAULT 1,
        start_points INTEGER NOT NULL DEFAULT 0,
        start_played INTEGER NOT NULL DEFAULT 0,
        start_won INTEGER NOT NULL DEFAULT 0,
        start_lost INTEGER NOT NULL DEFAULT 0,
        start_legs_for INTEGER NOT NULL DEFAULT 0,
        start_legs_against INTEGER NOT NULL DEFAULT 0,
        start_180 INTEGER NOT NULL DEFAULT 0,
        start_hf INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS evenings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        boards INTEGER NOT NULL DEFAULT 2,
        matches_per_player INTEGER NOT NULL DEFAULT 4,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS evening_players (
        evening_id INTEGER NOT NULL REFERENCES evenings(id) ON DELETE CASCADE,
        player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        PRIMARY KEY (evening_id, player_id)
    );
    CREATE TABLE IF NOT EXISTS matches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        evening_id INTEGER NOT NULL REFERENCES evenings(id) ON DELETE CASCADE,
        round INTEGER NOT NULL DEFAULT 1,
        board INTEGER NOT NULL DEFAULT 1,
        player1_id INTEGER NOT NULL REFERENCES players(id),
        player2_id INTEGER NOT NULL REFERENCES players(id),
        writer_id INTEGER REFERENCES players(id),
        legs1 INTEGER NOT NULL DEFAULT 0,
        legs2 INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'gepland',
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS legs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        leg_no INTEGER NOT NULL,
        winner_id INTEGER NOT NULL REFERENCES players(id),
        darts INTEGER,
        finish INTEGER
    );
    CREATE TABLE IF NOT EXISTS match_180s (
        match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        player_id INTEGER NOT NULL REFERENCES players(id),
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (match_id, player_id)
    );
    CREATE INDEX IF NOT EXISTS idx_matches_evening ON matches(evening_id);
    CREATE INDEX IF NOT EXISTS idx_legs_match ON legs(match_id);
    ");
}

/* ---------- Instellingen ---------- */

function setting_defaults(): array
{
    return [
        'club_name' => 'Dartvereniging',
        'competition_name' => 'Vrijdagcompetitie',
        'matches_per_player' => 4,
        'legs_to_win' => 2,
        'result_points' => ['2-0' => 3, '2-1' => 2, '1-2' => 1, '0-2' => 0],
        'short_leg_bonus' => [['max_darts' => 20, 'points' => 1]],
        'finish_bonus' => [
            ['min' => 100, 'points' => 1],
            ['min' => 110, 'points' => 2],
            ['min' => 120, 'points' => 3],
            ['min' => 130, 'points' => 4],
            ['min' => 140, 'points' => 5],
            ['min' => 150, 'points' => 6],
            ['min' => 160, 'points' => 7],
            ['min' => 170, 'points' => 8],
        ],
        'points_per_180' => 0,
        'high_finish_min' => 100,
        'use_writers' => 1,
        'default_boards' => 2,
        'refresh_seconds' => 30,
        'public_show_today' => 1,
        'tv_mode' => 'wissel',
        'tv_seconds' => 20,
        'tv_results' => 8,
        'admin_password_hash' => '',
    ];
}

function settings(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;
    $s = setting_defaults();
    foreach (db()->query('SELECT key, value FROM settings') as $row) {
        $v = json_decode((string)$row['value'], true);
        $s[$row['key']] = ($v === null && $row['value'] !== 'null') ? $row['value'] : $v;
    }
    if ($s['admin_password_hash'] === '') {
        // Standaardwachtwoord bij eerste gebruik
        $s['admin_password_hash'] = password_hash('darts', PASSWORD_DEFAULT);
        save_setting('admin_password_hash', $s['admin_password_hash']);
        save_setting('admin_password_default', 1);
    }
    $cache = $s;
    return $s;
}

function setting(string $key)
{
    return settings()[$key] ?? null;
}

function save_setting(string $key, $value): void
{
    $st = db()->prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
    $st->execute([$key, json_encode($value)]);
}

/* ---------- Helpers ---------- */

function h($s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

function redirect(string $url): void
{
    header('Location: ' . $url);
    exit;
}

function flash(?string $msg = null, string $type = 'ok')
{
    if ($msg !== null) {
        $_SESSION['flash'][] = [$type, $msg];
        return null;
    }
    $f = $_SESSION['flash'] ?? [];
    unset($_SESSION['flash']);
    return $f;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    return $_SESSION['csrf'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . h(csrf_token()) . '">';
}

function csrf_check(): void
{
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!hash_equals(csrf_token(), (string)($_POST['csrf'] ?? ''))) {
            http_response_code(400);
            exit('Ongeldige sessie, ga terug en probeer opnieuw.');
        }
    }
}

function is_admin(): bool
{
    return !empty($_SESSION['admin']);
}

function require_admin(): void
{
    if (!is_admin()) redirect(BASE . 'admin/login.php');
    csrf_check();
}

function nl_date(string $ymd, bool $withDay = true): string
{
    $days = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
    $months = ['', 'januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
    $t = strtotime($ymd);
    if (!$t) return $ymd;
    $s = (int)date('j', $t) . ' ' . $months[(int)date('n', $t)] . ' ' . date('Y', $t);
    return $withDay ? $days[(int)date('w', $t)] . ' ' . $s : $s;
}

function short_date(string $ymd): string
{
    $t = strtotime($ymd);
    return $t ? date('d-m-Y', $t) : $ymd;
}

function players_map(): array
{
    static $map = null;
    if ($map === null) {
        $map = [];
        foreach (db()->query('SELECT * FROM players ORDER BY name') as $p) $map[(int)$p['id']] = $p;
    }
    return $map;
}

function pname(?int $id): string
{
    if (!$id) return '—';
    return players_map()[$id]['name'] ?? '?';
}

require_once __DIR__ . '/scoring.php';
require_once __DIR__ . '/layout.php';
require_once __DIR__ . '/views.php';
