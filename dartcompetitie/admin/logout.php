<?php
define('BASE', '../');
require __DIR__ . '/../inc/bootstrap.php';
$_SESSION = [];
session_destroy();
header('Location: ../');
