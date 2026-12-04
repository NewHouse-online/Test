<?php
// Basisconfiguratie. Alle competitie-instellingen staan in het beheer (Instellingen).

// Locatie van de database (SQLite). De map moet schrijfbaar zijn voor de webserver.
// Tip: zet de database bij voorkeur buiten de webroot, bv. __DIR__ . '/../dartdata/competitie.sqlite'
define('DB_PATH', __DIR__ . '/data/competitie.sqlite');

// Tijdzone
date_default_timezone_set('Europe/Amsterdam');
