# Dartcompetitie

Systeem voor de vrijdagcompetitie: loting per speeldag (spelers + schrijvers + borden), uitslagen invoeren,
automatische stand met bonuspunten, openbare live-stand met spelerstatistieken, TV-scherm voor de kantine
en Excel import/export. Gebouwd met Next.js en Postgres (Neon), bedoeld voor Vercel.

## Lokaal draaien

```bash
cd dartcompetitie
npm install
npm run dev
```

Zonder `DATABASE_URL` gebruikt hij een ingebouwde lokale database in `./.data` (geen account nodig).

- Openbare stand: http://localhost:3000/
- TV-scherm: http://localhost:3000/tv
- Beheer: http://localhost:3000/admin — standaardwachtwoord **darts** (direct wijzigen bij Instellingen)

## Online zetten op Vercel

1. Vercel → **Add New… → Project** → importeer de GitHub-repository `NewHouse-online/Test`.
2. Zet **Root Directory** op `dartcompetitie` (framework wordt automatisch herkend als Next.js).
3. Na het aanmaken: tabblad **Storage → Create Database → Neon (Postgres)** en koppel die aan het project.
   Vercel zet dan zelf `DATABASE_URL`. De tabellen worden bij het eerste bezoek automatisch aangemaakt.
4. **Settings → Environment Variables**: voeg `SESSION_SECRET` toe met een lange willekeurige tekst
   (bijvoorbeeld 40 tekens). Hiermee wordt de beheer-login beveiligd.
5. **Deployments → Redeploy** (zodat de nieuwe variabelen actief zijn).
6. Eigen domein: **Settings → Domains** → bv. `darts.poulz.nl`. Vercel toont welk DNS-record
   (meestal een CNAME naar `cname.vercel-dns.com`) je bij mijndomein.nl moet toevoegen.
7. Ga naar `/admin`, log in met `darts` en wijzig direct het wachtwoord.

Elke push naar de gekoppelde branch zet Vercel automatisch online.

## Werkwijze op een vrijdag

1. **Speeldagen** → datum (standaard vandaag), aantal borden, aanwezige spelers aanvinken → **Loten!**
2. Iedere speler krijgt (standaard) 4 wedstrijden, zonder dubbele tegenstanders op één avond en met zo min
   mogelijk herhaling over het seizoen. Per wedstrijd wordt een schrijver geloot die die ronde niet speelt;
   schrijfbeurten worden eerlijk verdeeld.
3. Aantal borden aanpassen kan altijd: de nog niet gespeelde wedstrijden worden opnieuw ingepland.
4. Klik op een wedstrijd om per leg de winnaar te kiezen, een vinkje ⚡ te zetten bij een snelle leg
   (max. 20 pijlen) en eventueel een hoge finish in te vullen (+ 180's).
   Een tussenstand opslaan maakt de wedstrijd "live" op de openbare pagina en de TV.

## TV-scherm (narrowcasting)

Open `/tv` op de TV in de kantine (klik één keer voor volledig scherm). Twee schermen:

- **Wedstrijden**: nu bezig (of de ronde die aan de beurt is), straks per ronde/bord en gespeelde uitslagen
- **Stand**: live stand met de punten van vandaag

Bij Instellingen → TV-scherm kies je *afwisselen* (met seconden per scherm) of één vast scherm.
Per TV overschrijven: `/tv?scherm=stand` of `/tv?scherm=wedstrijden`. Gegevens verversen elke 10 seconden.

## Puntentelling (alles aan te passen bij Instellingen)

| Uitslag | Punten |
|---|---|
| 2-0 winst | 3 |
| 2-1 winst | 2 |
| 1-2 verlies | 1 |
| 0-2 verlies | 0 |

- Bonus snelle leg: leg gewonnen in max. 20 pijlen (= minder dan 21) → +1
- Bonus finish, per 10 oplopend: 100-109 → 1, 110-119 → 2, 120-129 → 3, … 160-169 → 7, 170 → 8
- Optioneel: bonuspunten per 180 (standaard 0)

Punten worden altijd live berekend met de huidige instellingen.

## Excel

- **Import** (Beheer → Excel): kolommen Naam, Punten, Gespeeld, Gewonnen, Verloren, Legs voor, Legs tegen, 180, Finishes.
  De stand tot nu toe wordt als startwaarden overgenomen. Er is een voorbeeldbestand te downloaden.
- **Export**: stand, alle wedstrijden, alle legs en een spelerslijst in importformaat.

## Opbouw

- `lib/scoring.ts` puntentelling · `lib/draw.ts` lotingsalgoritme · `lib/data.ts` stand en statistieken
- `lib/actions.ts` alle beheeracties (elk met login-controle) · `lib/db.ts` database (Neon of lokaal PGlite)
- `app/(site)` website en beheer · `app/(tv)/tv` TV-scherm
