<?php
require __DIR__ . '/inc/bootstrap.php';

// Speeldag van vandaag (of een nog lopende speeldag)
$today = db()->query("SELECT * FROM evenings WHERE date = '" . date('Y-m-d') . "' OR status = 'open' ORDER BY date DESC LIMIT 1")->fetch();
$showToday = $today && setting('public_show_today') && evening_matches((int)$today['id']);

function live_block($today, $showToday): void
{
    ?>
    <?php render_podium(); ?>
    <div class="grid <?= $showToday ? 'grid-2' : '' ?>">
      <section class="card">
        <div class="card-head">
          <h2>Stand</h2>
          <span class="muted small">Bijgewerkt <?= date('H:i') ?></span>
        </div>
        <?php render_standings(); ?>
        <p class="muted small legend">Klik op een naam voor de statistieken.</p>
      </section>
      <?php if ($showToday): ?>
      <section class="card">
        <div class="card-head">
          <h2><?= $today['date'] === date('Y-m-d') ? 'Vandaag' : 'Speeldag' ?> <small class="muted"><?= h(nl_date($today['date'])) ?></small></h2>
        </div>
        <?php render_schedule((int)$today['id']); ?>
        <h3 class="mt">Punten deze avond</h3>
        <?php render_evening_table((int)$today['id']); ?>
      </section>
      <?php endif; ?>
    </div>
    <?php
}

if (isset($_GET['partial'])) {
    live_block($today, $showToday);
    exit;
}

page_header('Stand', false, 'stand');
?>
<div class="pagehead">
  <h1>Stand</h1>
  <p><?= h(setting('competition_name')) ?> · live bijgewerkt</p>
</div>
<div id="live" data-refresh="<?= max(5, (int)setting('refresh_seconds')) ?>">
  <?php live_block($today, $showToday); ?>
</div>
<?php page_footer();
