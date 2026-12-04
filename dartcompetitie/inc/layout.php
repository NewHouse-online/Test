<?php
declare(strict_types=1);

function page_header(string $title, bool $admin = false, string $active = ''): void
{
    $club = setting('club_name');
    $comp = setting('competition_name');
    ?>
<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= h($title) ?> · <?= h($club) ?></title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="<?= BASE ?>assets/style.css?v=5">
<meta name="theme-color" content="#d1101a">
</head>
<body class="<?= $admin ? 'is-admin' : 'is-public' ?>">
<header class="topbar">
  <div class="wrap topbar-inner">
    <a class="brand" href="<?= BASE ?><?= $admin ? 'admin/' : '' ?>">
      <span class="brand-mark" aria-hidden="true"></span>
      <span><strong><?= h($club) ?></strong><small><?= h($comp) ?><?= $admin ? ' · beheer' : '' ?></small></span>
    </a>
    <nav class="nav">
    <?php if ($admin): ?>
      <a href="<?= BASE ?>admin/" class="<?= $active === 'dash' ? 'on' : '' ?>">Speeldagen</a>
      <a href="<?= BASE ?>admin/spelers.php" class="<?= $active === 'spelers' ? 'on' : '' ?>">Spelers</a>
      <a href="<?= BASE ?>admin/excel.php" class="<?= $active === 'excel' ? 'on' : '' ?>">Excel</a>
      <a href="<?= BASE ?>admin/instellingen.php" class="<?= $active === 'inst' ? 'on' : '' ?>">Instellingen</a>
      <a href="<?= BASE ?>" target="_blank">Openbare stand ↗</a>
      <a href="<?= BASE ?>tv.php" target="_blank">TV ↗</a>
      <a href="<?= BASE ?>admin/logout.php">Uitloggen</a>
    <?php else: ?>
      <a href="<?= BASE ?>" class="<?= $active === 'stand' ? 'on' : '' ?>">Stand</a>
      <a href="<?= BASE ?>uitslagen.php" class="<?= $active === 'uitslagen' ? 'on' : '' ?>">Uitslagen</a>
    <?php endif; ?>
    </nav>
  </div>
</header>
<main class="wrap anim">
<?php foreach (flash() as [$type, $msg]): ?>
  <div class="flash flash-<?= h($type) ?>"><?= h($msg) ?></div>
<?php endforeach;
}

function page_footer(string $extraJs = ''): void
{
    ?>
</main>
<footer class="foot wrap">
  <span><?= h(setting('club_name')) ?></span>
  <?php if (!is_admin()): ?><a href="<?= BASE ?>admin/">Beheer</a><?php endif; ?>
</footer>
<script src="<?= BASE ?>assets/app.js?v=2"></script>
<?= $extraJs ?>
</body>
</html>
<?php
}

function status_badge(string $status): string
{
    $labels = ['gepland' => 'Gepland', 'bezig' => 'Bezig', 'gespeeld' => 'Gespeeld'];
    return '<span class="badge badge-' . h($status) . '">' . h($labels[$status] ?? $status) . '</span>';
}

function player_link(int $id, bool $public = true): string
{
    return '<a href="' . BASE . 'speler.php?id=' . $id . '">' . h(pname($id)) . '</a>';
}
