-- SQL-Listings aus kapitel-08.tex, Buch „Datenbanken richtig entwerfen“ (B.Eng. Arthur Hardy Kotsch),
-- Begleitpaket 1.1.0 vom 5.12.2026. Wortlaut und Reihenfolge wie gedruckt.
-- KEIN Skript zum Durchlaufen: Manche Listings setzen Tabellen oder Daten aus früheren Stellen
-- voraus, manche zeigen absichtlich Fehler oder verworfene Lösungen. Einzeln und mit dem Buch
-- daneben ausführen. Die Prüfprogramme zeigen, in welcher Umgebung ein Listing läuft.

-- ---- lst:k08-ueberfaellig: Überfällige Ausleihen am Stichtag
SELECT m.name, e.signatur, a.faellig
FROM ausleihe AS a
JOIN mitglied AS m ON m.mitglied_id = a.mitglied_id
JOIN exemplar AS e ON e.exemplar_id = a.exemplar_id
WHERE a.rueckgabe IS NULL
  AND a.faellig < '2026-12-04'
ORDER BY a.faellig, a.ausleihe_id;

-- ---- lst:k08-nichtda: Werke ohne verfügbares Exemplar
SELECT w.titel
FROM werk AS w
WHERE NOT EXISTS (
  SELECT 1 FROM exemplar AS e
  WHERE e.werk_id = w.werk_id
    AND NOT e.praesenz
    AND NOT EXISTS (
      SELECT 1 FROM ausleihe AS a
      WHERE a.exemplar_id = e.exemplar_id
        AND a.rueckgabe IS NULL))
ORDER BY w.werk_id;

-- ---- lst:k08-amtag: Werke ohne verfügbares Exemplar an einem früheren Tag
SELECT w.titel
FROM werk AS w
WHERE NOT EXISTS (
  SELECT 1 FROM exemplar AS e
  WHERE e.werk_id = w.werk_id
    AND NOT e.praesenz
    AND NOT EXISTS (
      SELECT 1 FROM ausleihe AS a
      WHERE a.exemplar_id = e.exemplar_id
        AND a.von <= '2026-10-20'
        AND (a.von = '2026-10-20'
             OR a.rueckgabe IS NULL
             OR a.rueckgabe > '2026-10-20')))
ORDER BY w.werk_id;

-- ---- lst:k08-on: Alle Mitglieder mit der Zahl ihrer überfälligen Ausleihen
SELECT m.name, count(a.ausleihe_id) AS ueberfaellig
FROM mitglied AS m
LEFT JOIN ausleihe AS a
  ON a.mitglied_id = m.mitglied_id
 AND a.rueckgabe IS NULL
 AND a.faellig < '2026-12-04'
GROUP BY m.mitglied_id, m.name
ORDER BY m.mitglied_id;

-- ---- lst:k08-filter: Mehrere Anzahlen in einem Durchgang
SELECT m.name,
  count(a.ausleihe_id) AS alle,
  count(a.ausleihe_id)
    FILTER (WHERE a.rueckgabe IS NULL) AS offen,
  count(a.ausleihe_id)
    FILTER (WHERE a.rueckgabe IS NULL
              AND a.faellig < '2026-12-04') AS ueberfaellig
FROM mitglied AS m
LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
GROUP BY m.mitglied_id, m.name
ORDER BY m.mitglied_id;

-- ---- lst:k08-fanout: Fehlerhafte Übersicht: zwei unabhängige Verbindungen
SELECT m.name,
       count(a.ausleihe_id) AS ausleihen,
       sum(g.betrag)        AS gebuehren
FROM mitglied AS m
LEFT JOIN ausleihe   AS a ON a.mitglied_id = m.mitglied_id
LEFT JOIN gebuehr    AS g ON g.ausleihe_id = a.ausleihe_id
LEFT JOIN vormerkung AS v ON v.mitglied_id = m.mitglied_id
GROUP BY m.mitglied_id, m.name
ORDER BY m.mitglied_id;

-- ---- lst:k08-probe: Zeilen gegen verschiedene Schlüssel zählen
SELECT count(*)                      AS zeilen,
       count(DISTINCT a.ausleihe_id) AS ausleihen,
       count(g.gebuehr_id)           AS mit_gebuehr,
       count(DISTINCT g.gebuehr_id)  AS gebuehren
FROM mitglied AS m
LEFT JOIN ausleihe   AS a ON a.mitglied_id = m.mitglied_id
LEFT JOIN gebuehr    AS g ON g.ausleihe_id = a.ausleihe_id
LEFT JOIN vormerkung AS v ON v.mitglied_id = m.mitglied_id
WHERE m.mitglied_id = 1;      -- Ada Berg

-- ---- lst:k08-vorab: Erst je Mitglied zusammenfassen, dann verbinden
WITH je_ausleihe AS (
  SELECT mitglied_id, count(*) AS ausleihen
  FROM ausleihe GROUP BY mitglied_id),
je_gebuehr AS (
  SELECT a.mitglied_id, sum(g.betrag) AS gebuehren
  FROM gebuehr AS g
  JOIN ausleihe AS a ON a.ausleihe_id = g.ausleihe_id
  GROUP BY a.mitglied_id),
je_vormerkung AS (
  SELECT mitglied_id, count(*) AS vormerkungen
  FROM vormerkung GROUP BY mitglied_id)
SELECT m.name,
       coalesce(x.ausleihen, 0)    AS ausleihen,
       coalesce(y.gebuehren, 0)    AS gebuehren,
       coalesce(z.vormerkungen, 0) AS vormerkungen
FROM mitglied AS m
LEFT JOIN je_ausleihe   AS x ON x.mitglied_id = m.mitglied_id
LEFT JOIN je_gebuehr    AS y ON y.mitglied_id = m.mitglied_id
LEFT JOIN je_vormerkung AS z ON z.mitglied_id = m.mitglied_id
ORDER BY m.mitglied_id;

-- ---- lst:k08-warteliste: Warteliste mit Platznummer
SELECT w.titel, m.name,
       row_number() OVER (
         PARTITION BY v.werk_id
         ORDER BY v.erfasst, v.vormerkung_id) AS platz
FROM vormerkung AS v
JOIN werk AS w     ON w.werk_id = v.werk_id
JOIN mitglied AS m ON m.mitglied_id = v.mitglied_id
ORDER BY v.werk_id, platz;

-- ---- lst:k08-platz: Erst nummerieren, dann auswählen
WITH liste AS (
  SELECT mitglied_id,
         row_number() OVER (
           ORDER BY erfasst, vormerkung_id) AS platz
  FROM vormerkung
  WHERE werk_id = 2)          -- Das Meer
SELECT platz FROM liste
WHERE mitglied_id = 5;        -- Eli Sommer

-- ---- lst:k08-vergleich: Was die erste Abfrage findet und die zweite nicht
SELECT m.mitglied_id
FROM mitglied AS m
WHERE NOT EXISTS (SELECT 1 FROM ausleihe AS a
                  WHERE a.mitglied_id = m.mitglied_id)
EXCEPT ALL
SELECT m.mitglied_id
FROM mitglied AS m
LEFT JOIN ausleihe AS a ON a.mitglied_id = m.mitglied_id
WHERE a.ausleihe_id IS NULL;
