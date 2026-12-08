# Installation für Einsteiger

Von Hand ausgeführt wurden die Befehle nur unter Windows. Unter Ubuntu laufen die Prüfprogramme in der
automatischen Prüfung. **Die Schritte für Linux und macOS in dieser Anleitung sind nicht erprobt.** Auch auf einem fremden, leeren Rechner wurde die Einrichtung noch nicht durchgespielt.

Es gibt zwei Stufen:

- **Stufe 1** (Einstiegslabor und die meisten Prüfungen): Node.js und PGlite. Kein Datenbankserver.
- **Stufe 2** (alle 453 Prüfungen): zusätzlich die Programme eines PostgreSQL 19 und `openssl`.

## 1. Node.js 24 installieren

Von <https://nodejs.org> die Fassung 24 laden und installieren. Danach ein **neues** Terminalfenster
öffnen (Windows: „Eingabeaufforderung“) und eingeben:

```
node --version
```

Die Antwort muss mit `v24` beginnen.

## 2. Paket entpacken

Das ZIP entpacken (Windows: Rechtsklick, „Alle extrahieren“). Ein kurzer Pfad ohne Sonderzeichen
vermeidet Ärger. Im entpackten Hauptordner, in dem `VERSION` liegt, eine Eingabeaufforderung öffnen:
im Explorer in die Adresszeile `cmd` schreiben und Eingabetaste drücken.

Prüfsummen vergleichen (am besten vor dem ersten Lauf):

```
node werkzeuge/pruefsummen-pruefen.mjs
```

Die letzte Zeile muss `0 abweichend` enthalten. Das ZIP selbst lässt sich mit der Datei
`…zip.sha256` vergleichen, die neben ihm liegt.

## 3. PGlite 0.6.1 holen (Internetverbindung nötig)

Entweder:

```
npm ci
```

Oder wie im Buch (Abschnitt 1.6), Windows:

```
npm pack @electric-sql/pglite@0.6.1
tar -xf electric-sql-pglite-0.6.1.tgz
xcopy /E /I package\dist vendor\pglite
```

Linux und macOS (nicht erprobt): die ersten beiden Zeilen wie oben, dann

```
mkdir -p vendor && cp -r package/dist vendor/pglite
```

## 4. Einstiegslabor

Windows: `starte-einstieg.cmd` (auch per Doppelklick). Linux und macOS: `sh starte-einstieg.sh`.

Erscheint `sql>`, eingeben:

```
SELECT 1 + 1;
```

Die Antwort ist `2`. Jede Anweisung endet mit einem Semikolon am Zeilenende, `\q` beendet. Die Daten
liegen nur im Arbeitsspeicher. Zum Weitermachen: `testdaten/beispiel-kapitel-01.sql` abtippen oder
einfügen, dann die Anweisungen aus `sql/kapitel-01.sql` (Listing `lst:k01-labor`).

## 5. Prüfungen der Stufe 1

```
starte-alle.cmd
```

bzw. `sh starte-alle.sh`. Ohne Server-Programme endet der Lauf mit
`BESTANDEN MIT ÜBERSPRUNGENEN` (Rückgabewert 2). Das ist dann richtig.

## 6. Stufe 2: PostgreSQL 19

Die Programme brauchen nur den Ordner mit `initdb`, `pg_ctl`, `psql`, `pg_dump` und den weiteren
Werkzeugen. Sie legen eigene Wegwerf-Datenbanken im Temp-Ordner an und löschen sie wieder. Ein bereits
installierter Datenbankdienst wird nicht benutzt und nicht verändert.

Bezug: <https://www.postgresql.org/download/>. Die mitgelieferten Erweiterungen (contrib) müssen
dabei sein.

Windows (Eingabeaufforderung; den Pfad an die eigene Installation anpassen):

```
set PGBIN=C:\Program Files\PostgreSQL\19\bin
starte-alle.cmd
```

Linux (nicht erprobt):

```
export PGBIN=/usr/lib/postgresql/19/bin
sh starte-alle.sh
```

Der Pfad gilt für die Pakete der PostgreSQL-Projektquellen unter Debian und Ubuntu. Dort wird der
Start der Wegwerf-Server **voraussichtlich scheitern**, wenn der eigene Benutzer nicht in
`/var/run/postgresql` schreiben darf (Vorgabeort der Socket-Datei dieser Pakete). Das ist aus der
Paketvorgabe geschlossen und nicht ausgeführt.

macOS (nicht erprobt): `PGBIN` auf den Ordner setzen, in dem `initdb` liegt.

Als Administrator bzw. `root` nicht starten: `initdb` lehnt `root` ab.

## 7. openssl (für Kapitel 11)

`openssl version` muss eine Antwort geben. Fehlt der Befehl unter Windows, liegt er oft bei Git für
Windows; dann etwa:

```
set OPENSSL=C:\Program Files\Git\usr\bin\openssl.exe
```

## Aufruf und Ergebnis

- Nur einzelne Programme: Nummern anhängen, 1 bis 12 für die Kapitel, 13 Gesamtablauf, 14 Aufgaben,
  etwa `starte-alle.cmd 7 13`. Achtung: `protokolle/zusammenfassung.txt` enthält danach nur diese.
- Jede ausgeführte Prüfung schreibt `ID bestanden: …`, jede nicht ausgeführte `ID übersprungen: Grund`.
- `BESTANDEN` (Rückgabewert 0), `BESTANDEN MIT ÜBERSPRUNGENEN` (2), `GESCHEITERT` (1).
- Der vollständige Lauf mit allen Prüfungen dauerte auf dem gleichzeitig belasteten Prüfrechner knapp 28 Minuten,
  vor allem durch die Kapitel 7, 9, 10 und 11.

## Wenn etwas nicht klappt

| Meldung oder Verhalten | Ursache und Abhilfe |
|---|---|
| `PGlite nicht gefunden` | Schritt 3 fehlt, oder `PGLITE_DIR` zeigt nicht auf den Ordner mit `index.js` |
| `node` wird nicht erkannt | Node.js nicht installiert oder Fenster vor der Installation geöffnet |
| viele `übersprungen` | `PGBIN` nicht gesetzt oder ohne `initdb` |
| Start eines Servers scheitert | Port zwischen 54401 und 54414 belegt (etwa durch einen zweiten laufenden Prüflauf), oder Rechte im Temp-Ordner |
| `openssl nicht gefunden` | Schritt 7 |
| Prüfung scheitert mit PostgreSQL 16 bis 18 | erwartbar, siehe `kompatibilitaet/MATRIX.md` |

## Aufräumen

Das Paket schreibt nur in seinen eigenen Ordner (Protokolle) und in den Temp-Ordner des Systems. Zum
Entfernen genügt es, den Ordner zu löschen.
