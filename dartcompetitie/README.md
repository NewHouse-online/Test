# Dartcompetitie

Systeem voor de vrijdagcompetitie: loting per speeldag (spelers + schrijvers + borden), uitslagen invoeren,
automatische stand met bonuspunten, openbare live-stand met spelerstatistieken en Excel import/export.

## Lokaal draaien

```bash
cd dartcompetitie
php -S localhost:8000
```

- Openbare stand: http://localhost:8000/
- Beheer: http://localhost:8000/admin/ — standaardwachtwoord **darts** (direct wijzigen bij Instellingen)

## Online zetten (gewone PHP-webhosting)

1. Upload de hele map `dartcompetitie/` (bv. naar `/competitie/` op de website) via FTP.
2. Zorg dat de map `data/` schrijfbaar is voor de webserver (meestal al zo; anders chmod 775).
3. Ga naar `/competitie/admin/`, log in en wijzig het wachtwoord.

Vereisten: PHP 8.1+ met `pdo_sqlite`, `zip` en `simplexml` (standaard bij vrijwel elke hoster).
De database is één bestand (`data/competitie.sqlite`); de map `data/` is via `.htaccess` afgeschermd.
Op een nginx-server: zet de database liever buiten de webroot (zie `config.php`).

## Automatisch online zetten (GitHub → mijndomein.nl)

De workflow `.github/workflows/deploy-dartcompetitie.yml` zet de map `dartcompetitie/` via FTP op de hosting
zodra er iets op `main` verandert (of handmatig via Actions → "Run workflow").
De database (`data/*.sqlite`) wordt nooit overschreven.

Eenmalig instellen in GitHub: Settings → Secrets and variables → Actions → New repository secret:

| Secret | Voorbeeld |
|---|---|
| `FTP_SERVER` | ftp-server uit het mijndomein-controlepaneel |
| `FTP_USERNAME` | FTP-gebruikersnaam |
| `FTP_PASSWORD` | FTP-wachtwoord |
| `FTP_SERVER_DIR` | doelmap, eindigend op `/`, bv. `/public_html/competitie/` |

Werkt FTPS niet bij de hoster, zet in de workflow `protocol: ftp`.

## Werkwijze op een vrijdag

1. **Speeldagen** → datum (standaard vandaag), aantal borden, aanwezige spelers aanvinken → **Loten!**
2. Iedere speler krijgt (standaard) 4 wedstrijden, zonder dubbele tegenstanders op één avond en met zo min
   mogelijk herhaling over het seizoen. Per wedstrijd wordt een schrijver geloot die die ronde niet speelt;
   schrijfbeurten worden eerlijk verdeeld.
3. Aantal borden aanpassen kan altijd: de nog niet gespeelde wedstrijden worden opnieuw ingepland.
4. Klik op een wedstrijd om per leg de winnaar, het aantal pijlen en de finish in te vullen (+ 180's).
   Een tussenstand opslaan maakt de wedstrijd "live" op de openbare pagina.

## TV-scherm (narrowcasting)

Open `tv.php` op de TV in de kantine (klik één keer voor volledig scherm). Twee schermen:

- **Wedstrijden**: nu bezig (of de ronde die aan de beurt is), straks per ronde/bord en gespeelde uitslagen met punten
- **Stand**: live stand met de punten van vandaag

Bij Instellingen → TV-scherm kies je *afwisselen* (met aantal seconden per scherm) of één vast scherm.
Per TV overschrijven kan met `tv.php?scherm=stand` of `tv.php?scherm=wedstrijden`.
Gegevens verversen elke 10 seconden; wijzigingen in de instellingen worden automatisch overgenomen.

## Puntentelling (alles aan te passen bij Instellingen)

| Uitslag | Punten |
|---|---|
| 2-0 winst | 3 |
| 2-1 winst | 2 |
| 1-2 verlies | 1 |
| 0-2 verlies | 0 |

- Bonus snelle leg: leg gewonnen in max. 20 pijlen (= minder dan 21) → +1
- Bonus finish: per 10 oplopend: 100-109 → 1, 110-119 → 2, 120-129 → 3, 130-139 → 4, 140-149 → 5, 150-159 → 6, 160-169 → 7, 170 → 8
- Optioneel: bonuspunten per 180 (standaard 0)

Punten worden altijd live berekend met de huidige instellingen.

## Excel

- **Import** (Excel → Spelers): kolommen Naam, Punten, Gespeeld, Gewonnen, Verloren, Legs voor, Legs tegen, 180, Finishes.
  De stand tot nu toe wordt als startwaarden overgenomen. Er is een voorbeeldbestand te downloaden.
- **Export**: stand, alle wedstrijden, alle legs en een spelerslijst in importformaat.
