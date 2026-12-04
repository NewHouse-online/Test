<?php
require __DIR__ . '/inc/bootstrap.php';

$evenings = db()->query('SELECT e.*, (SELECT COUNT(*) FROM matches m WHERE m.evening_id = e.id) AS n,
    (SELECT COUNT(*) FROM matches m WHERE m.evening_id = e.id AND m.status = \'gespeeld\') AS done
    FROM evenings e ORDER BY e.date DESC, e.id DESC')->fetchAll();
$evenings = array_values(array_filter($evenings, fn($e) => $e['n'] > 0));
$id = (int)($_GET['id'] ?? ($evenings[0]['id'] ?? 0));
$current = null;
foreach ($evenings as $e) if ((int)$e['id'] === $id) $current = $e;

page_header('Uitslagen', false, 'uitslagen');
?>
<div class="pagehead"><h1>Uitslagen</h1><p>Alle speeldagen van de <?= h(setting('competition_name')) ?></p></div>
<div class="grid grid-side">
  <aside class="card">
    <h2>Speeldagen</h2>
    <?php if (!$evenings): ?><p class="muted">Nog geen speeldagen.</p><?php endif; ?>
    <ul class="daylist">
      <?php foreach ($evenings as $e): ?>
        <li class="<?= (int)$e['id'] === $id ? 'on' : '' ?>">
          <a href="?id=<?= (int)$e['id'] ?>"><?= h(nl_date($e['date'])) ?></a>
          <small class="muted"><?= (int)$e['done'] ?>/<?= (int)$e['n'] ?> gespeeld</small>
        </li>
      <?php endforeach; ?>
    </ul>
  </aside>
  <?php if ($current): ?>
  <section class="card">
    <h2><?= h(nl_date($current['date'])) ?></h2>
    <?php render_schedule($id); ?>
    <h3 class="mt">Punten deze avond</h3>
    <?php render_evening_table($id); ?>
  </section>
  <?php endif; ?>
</div>
<?php page_footer();
