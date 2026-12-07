-- Testbestand aus Kapitel 8 (Tabelle "Der Bestand" und Prüfung F1), Begleitpaket 1.2.0.
-- Alle Personen und Daten sind erfunden. Voraussetzung: schema/buecherei.sql in einer leeren
-- PostgreSQL-Datenbank. Ausleihe A7 beginnt und endet am selben Tag.
-- Aufruf etwa: psql -d bib -f schema/buecherei.sql -f testdaten/bestand-kapitel-08.sql

INSERT INTO werk (titel, jahr) VALUES
  ('Der Garten', 2001), ('Das Meer', 2010),
  ('Nordlicht', 2015), ('Die Brücke', 2020);
INSERT INTO person (name) VALUES ('Mira Holt'), ('Jon Falk'), ('Eva Lind');
INSERT INTO werk_person VALUES
  (1,1,'Autor'), (1,2,'Illustration'), (2,2,'Autor'),
  (3,1,'Autor'), (3,3,'Autor'), (4,3,'Autor');
INSERT INTO exemplar (werk_id, signatur, praesenz) VALUES
  (1,'G-1',false), (1,'G-2',false), (2,'M-1',false), (3,'N-1',false),
  (3,'N-2',false), (2,'M-2',true);
INSERT INTO mitglied (name, anschrift, eintritt) VALUES
  ('Ada Berg','Hauptstr. 3','2025-01-10'),
  ('Ben Roth','Am Markt 1','2025-03-02'),
  ('Cem Kaya','Ring 2','2025-06-15'),
  ('Dana Wolf','Weg 4','2026-02-01'),
  ('Eli Sommer','Hof 5','2026-10-01');
INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe) VALUES
  (1,1,'2026-10-01','2026-10-29','2026-10-25'),
  (1,2,'2026-10-25','2026-11-22',NULL),
  (2,3,'2026-11-13','2026-12-11',NULL),
  (3,1,'2026-09-24','2026-10-22','2026-10-29'),
  (3,4,'2026-11-06','2026-12-04',NULL),
  (4,1,'2026-10-26','2026-11-23',NULL),
  (2,3,'2026-10-20','2026-11-17','2026-10-20');
INSERT INTO vormerkung (werk_id, mitglied_id, erfasst) VALUES
  (1,4,'2026-11-05 10:00+01'), (1,5,'2026-11-10 10:00+01'),
  (2,3,'2026-11-20 09:00+01'), (2,5,'2026-11-20 09:00+01'),
  (2,2,'2026-11-25 10:00+01'), (2,1,'2026-11-28 10:00+01'),
  (4,1,'2026-11-30 10:00+01');
INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt) VALUES
  (4,1.50,'2026-10-29','2026-11-30'), (4,0.50,'2026-10-29',NULL),
  (6,1.50,'2026-11-24',NULL), (2,1.00,'2026-11-23',NULL);
