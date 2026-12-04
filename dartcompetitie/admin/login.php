<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
csrf_check();

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // eenvoudige rem op raden van wachtwoorden
    $_SESSION['tries'] = ($_SESSION['tries'] ?? 0) + 1;
    if ($_SESSION['tries'] > 5) sleep(2);
    if (password_verify((string)($_POST['password'] ?? ''), (string)setting('admin_password_hash'))) {
        session_regenerate_id(true);
        $_SESSION['admin'] = true;
        $_SESSION['tries'] = 0;
        redirect('index.php');
    }
    $error = 'Onjuist wachtwoord.';
}
page_header('Inloggen');
?>
<section class="card narrow">
  <h1>Beheer inloggen</h1>
  <?php if ($error): ?><div class="flash flash-err"><?= h($error) ?></div><?php endif; ?>
  <form method="post" class="form">
    <?= csrf_field() ?>
    <label>Wachtwoord<input type="password" name="password" autofocus required></label>
    <button class="btn btn-primary">Inloggen</button>
  </form>
  <?php if (setting('admin_password_default')): ?>
    <p class="muted small">Eerste keer? Het standaardwachtwoord is <code>darts</code>. Wijzig dit direct bij Instellingen.</p>
  <?php endif; ?>
</section>
<?php page_footer();
