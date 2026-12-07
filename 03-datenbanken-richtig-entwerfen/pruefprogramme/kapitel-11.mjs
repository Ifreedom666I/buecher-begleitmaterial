// Prüfprogramm zu Kapitel 11. Aufruf im Ordner manuskript:
//   node pruefprogramme/kapitel-11.mjs
// Läuft mit PostgreSQL 19 (PGlite), SQLite (node:sqlite) und, für alles, was einen Server
// braucht, mit Wegwerf-Clustern eines lokal installierten PostgreSQL (geprüft mit 19.0 nativ; nur
// 127.0.0.1, werden am Ende gestoppt). K41 bis K44 brauchen zusätzlich openssl (OPENSSL oder Suchpfad).
// PG_BIN (oder PG16_BIN): Ordner der Server-Programme. PG_ARBEIT: Ordner für den Cluster (Vorgabe: Temp-Ordner).
// PG_PORT: Port des Wegwerf-Clusters (Vorgabe 54311).
// Alle Personen, Daten und Kennwörter sind erfunden bzw. zufällig erzeugt.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);
const schema = fs.readFileSync(new URL('./buecherei.sql', import.meta.url), 'utf8');
const daten = `
INSERT INTO werk (titel, isbn, jahr) VALUES ('Der Garten', NULL, 2019), ('Das Meer', NULL, 2021),
  ('Der Berg', NULL, 2015);
INSERT INTO exemplar (werk_id, signatur) VALUES (1,'G-1'), (1,'G-2'), (2,'M-1'), (3,'B-1');
INSERT INTO mitglied (name, anschrift, eintritt) VALUES
  ('Ada Berg', 'Hauptstr. 3', '2025-01-10'), ('Ben Roth', 'Am Markt 1', '2025-03-02'),
  ('Cem Kaya', 'Ringweg 7', '2026-02-15');
INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe) VALUES
  (1, 1, '2025-10-01', '2025-10-29', '2025-10-20'),
  (3, 1, '2026-09-01', '2026-09-29', '2026-10-05'),
  (2, 2, '2026-11-01', '2026-11-29', NULL),
  (4, 3, '2025-11-03', '2025-12-01', '2025-11-30');
INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (2, 3);
INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt) VALUES (2, 1.50, '2026-10-05', NULL);
`;
const TABELLEN = ['werk', 'person', 'werk_person', 'exemplar', 'mitglied', 'ausleihe',
  'vormerkung', 'gebuehr'];
// Je Tabelle: Zeilenzahl und Prüfsumme über alle Zeilen in fester Reihenfolge.
const ABGLEICH = TABELLEN.map((t) => `SELECT '${t}' AS tabelle, count(*) AS zeilen,
  md5(coalesce(string_agg(x::text, E'\\n' ORDER BY x::text), '')) AS summe FROM ${t} x`)
  .join(' UNION ALL ') + ' ORDER BY 1';

// Die Listings werden aus dem Kapitel gelesen und so ausgeführt, wie sie gedruckt sind.
const tex = (await import('./umgebung.mjs')).kapitelText(11).replaceAll('\r', '');
const listing = (name) => {
  const m = tex.match(new RegExp(`label=\\{lst:k11-${name}\\},float=htb[^\n]*\\]\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`));
  assert.ok(m, `Listing ${name} fehlt`);
  return m[1];
};

// ---------------------------------------------------------------- PostgreSQL 19 (PGlite)
const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const pg = await PGlite.create();
const q = async (s) => (await pg.query(s)).rows;
const x = (s) => pg.exec(s);
const scheitert = async (s, muster) => assert.rejects(x(s), (f) => {
  console.log(`   PostgreSQL 19: ${f.message}`);
  return muster.test(f.message);
});
console.log((await q('SELECT version() AS v'))[0].v.split(' ').slice(0, 2).join(' ')
  + `, SQLite ${new DatabaseSync(':memory:').prepare('SELECT sqlite_version() v').get().v}`);
await x(schema);
await x(daten);

// K1: Rechte. Eigentümer ohne Anmeldung, Programm ohne Verwalterrechte.
await x('GRANT CREATE, USAGE ON SCHEMA public TO PUBLIC; REVOKE CREATE ON SCHEMA public FROM PUBLIC;');
await x(listing('rechte'));
// "ebenso die übrigen": Eigentum an allen Tabellen; bib_besitzer darf im Schema anlegen.
await x(`GRANT CREATE ON SCHEMA public TO bib_besitzer;
  ${TABELLEN.map((t) => `ALTER TABLE ${t} OWNER TO bib_besitzer;`).join('\n')}`);
const als = async (rolle, tat) => {
  await x(`SET ROLE ${rolle}`);
  try { return await tat(); } finally { await x('RESET ROLE'); }
};
await als('bib_programm', async () => {
  assert.equal((await q('SELECT count(*)::int n FROM ausleihe'))[0].n, 4);
  await x("INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (3, 2)");
  await x('DELETE FROM vormerkung WHERE werk_id = 3 AND mitglied_id = 2');
  await scheitert('DELETE FROM mitglied WHERE mitglied_id = 3', /permission denied/);
  await scheitert('TRUNCATE ausleihe', /permission denied/);
  await scheitert('DROP TABLE ausleihe', /must be owner/);
  await scheitert('ALTER TABLE mitglied ADD COLUMN notiz text', /must be owner/);
  await scheitert('CREATE TABLE merker (a int)', /permission denied/);
});
// Der Trigger zu R2 (Kapitel 7) läuft mit den Rechten des Aufrufers und schreibt mitglied:
// Ausleihen gelingen mit dem Listing, ohne UPDATE auf mitglied scheitern sie.
const neueAusleihe = "INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig) VALUES (1, 3, '2026-12-01', '2026-12-29')";
await als('bib_programm', () => x(neueAusleihe));
await x('DELETE FROM ausleihe WHERE exemplar_id = 1 AND rueckgabe IS NULL');
await x('REVOKE UPDATE ON mitglied FROM bib_programm');
await als('bib_programm', () => scheitert(neueAusleihe, /permission denied for table mitglied/));
await x('GRANT UPDATE ON mitglied TO bib_programm');
// Nummernfolge zurücksetzen, damit die folgenden Prüfungen dieselben Ausleihnummern sehen.
await x('ALTER TABLE ausleihe ALTER COLUMN ausleihe_id RESTART WITH 5');
assert.equal((await q('SELECT count(*)::int n FROM ausleihe'))[0].n, 4);
ok('K1', 'Listing Rechte: bib_programm löscht nur Vormerkungen und ändert das Schema nicht; '
  + 'es leiht aus, weil es UPDATE auf mitglied für den Trigger zu R2 hat, ohne dieses Recht nicht');

// K2: Rechte auf Spalten und eine Sicht ohne Personenbezug.
await x(`CREATE VIEW ausleihen_je_monat AS
    SELECT date_trunc('month', von)::date AS monat, count(*)::int AS ausleihen
    FROM ausleihe GROUP BY 1;
  ALTER VIEW ausleihen_je_monat OWNER TO bib_besitzer;
  GRANT SELECT ON ausleihen_je_monat TO bib_bericht;`);
await als('bib_bericht', async () => {
  assert.equal((await q('SELECT name FROM mitglied')).length, 3);
  await scheitert('SELECT anschrift FROM mitglied', /permission denied/);
  await scheitert('SELECT * FROM mitglied', /permission denied/);
  assert.equal((await q('SELECT * FROM ausleihen_je_monat')).length, 4);
  await scheitert('SELECT * FROM ausleihe', /permission denied/);
});
ok('K2', 'Spaltenrecht verbirgt die Anschrift; die Sicht liefert Zahlen ohne Zugriff auf ausleihe');

// K3: Neue Tabellen sind nicht automatisch freigegeben.
await als('bib_besitzer', () => x('CREATE TABLE standort (standort_id int PRIMARY KEY)'));
await als('bib_programm', () => scheitert('SELECT * FROM standort', /permission denied/));
await x('ALTER DEFAULT PRIVILEGES FOR ROLE bib_besitzer IN SCHEMA public '
  + 'GRANT SELECT ON TABLES TO bib_programm');
await als('bib_besitzer', () => x('CREATE TABLE regal (regal_id int PRIMARY KEY)'));
await als('bib_programm', async () => {
  await q('SELECT * FROM regal');
  await scheitert('SELECT * FROM standort', /permission denied/);
});
ok('K3', 'Vorgabe-Rechte gelten nur für Tabellen, die danach angelegt werden');

// K4: Zugriff je Zeile. Erst das Listing bis zur ersten Richtlinie.
const rls = listing('rls');
const schnitt = rls.indexOf('CREATE POLICY');
await x(rls.slice(0, schnitt));
const portal = () => als('bib_portal', async () =>
  (await q('SELECT ausleihe_id FROM ausleihe ORDER BY 1')).map((z) => z.ausleihe_id));
assert.deepEqual(await portal(), []);
ok('K4', 'Zeilenschutz ohne Richtlinie: das Portal sieht keine Zeile');

await x(rls.slice(schnitt));
assert.deepEqual(await portal(), []);
await x("SET buecherei.mitglied = '1'");
assert.deepEqual(await portal(), [1, 2]);
await x("SET buecherei.mitglied = '2'");
assert.deepEqual(await portal(), [3]);
ok('K5', 'mit Richtlinie sieht das Portal nur die Zeilen der eingestellten Mitgliedsnummer');
await als('bib_portal', async () => {
  await x("SET buecherei.mitglied = '3'");
  assert.equal((await q('SELECT * FROM ausleihe')).length, 1);
});
await als('bib_portal', async () => {
  await x("SET buecherei.mitglied = 'abc'");
  await assert.rejects(q('SELECT * FROM ausleihe'), /invalid input syntax for type integer/);
});
ok('K6', 'die Einstellung kann die Sitzung selbst ändern: kein Schutz gegen ein übernommenes Programm; ein ungültiger Wert führt zum Fehler');

await als('bib_besitzer', async () =>
  assert.equal((await q('SELECT * FROM ausleihe')).length, 4));
await x('ALTER TABLE ausleihe FORCE ROW LEVEL SECURITY');
await als('bib_besitzer', async () =>
  assert.equal((await q('SELECT * FROM ausleihe')).length, 0));
assert.equal((await q('SELECT * FROM ausleihe')).length, 4); // Superuser
await x('ALTER TABLE ausleihe NO FORCE ROW LEVEL SECURITY');
await x('CREATE ROLE pruef_umgeher BYPASSRLS; GRANT SELECT ON ausleihe TO pruef_umgeher');
await x('ALTER TABLE ausleihe FORCE ROW LEVEL SECURITY');
await als('pruef_umgeher', async () => assert.equal((await q('SELECT * FROM ausleihe')).length, 4));
await x('ALTER TABLE ausleihe NO FORCE ROW LEVEL SECURITY');
ok('K7', 'Eigentümer umgeht den Zeilenschutz, mit FORCE nicht; Superuser und BYPASSRLS immer');

// K8: Sichten prüfen mit den Rechten ihres Eigentümers.
await x(`CREATE VIEW offene AS SELECT ausleihe_id, mitglied_id FROM ausleihe;
  ALTER VIEW offene OWNER TO bib_besitzer;
  GRANT SELECT ON offene TO bib_portal;
  SET buecherei.mitglied = '2';`);
await als('bib_portal', async () => assert.equal((await q('SELECT * FROM offene')).length, 4));
await x('ALTER VIEW offene SET (security_invoker = true)');
await als('bib_portal', async () => assert.equal((await q('SELECT * FROM offene')).length, 1));
ok('K8', 'Sicht ohne security_invoker zeigt 4 Zeilen, mit security_invoker 1');
await x('DROP VIEW offene; ALTER TABLE ausleihe DISABLE ROW LEVEL SECURITY');

// K9: Auskunft. Welche Tabellen verweisen auf ein Mitglied?
const verweise = (await q(`WITH RECURSIVE v AS (
    SELECT conrelid FROM pg_constraint WHERE contype = 'f' AND confrelid = 'mitglied'::regclass
    UNION
    SELECT c.conrelid FROM pg_constraint c JOIN v ON c.confrelid = v.conrelid WHERE c.contype = 'f')
  SELECT conrelid::regclass::text AS t FROM v ORDER BY 1`)).map((z) => z.t);
assert.deepEqual(verweise, ['ausleihe', 'gebuehr', 'vormerkung']);
const auskunft = (await q(`SELECT jsonb_build_object(
    'mitglied', (SELECT to_jsonb(m) FROM mitglied m WHERE mitglied_id = 1),
    'ausleihen', (SELECT coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('titel', w.titel)
        ORDER BY a.von), '[]') FROM ausleihe a JOIN exemplar e USING (exemplar_id)
        JOIN werk w USING (werk_id) WHERE a.mitglied_id = 1),
    'vormerkungen', (SELECT coalesce(jsonb_agg(to_jsonb(v)), '[]')
        FROM vormerkung v WHERE mitglied_id = 1),
    'gebuehren', (SELECT coalesce(jsonb_agg(to_jsonb(g)), '[]') FROM gebuehr g
        JOIN ausleihe a USING (ausleihe_id) WHERE a.mitglied_id = 1)) AS d`))[0].d;
assert.equal(auskunft.ausleihen.length, 2);
assert.equal(auskunft.gebuehren.length, 1);
assert.equal(auskunft.ausleihen[0].titel, 'Der Garten');
ok('K9', 'drei Tabellen hängen an mitglied; die Auskunft zu Mitglied 1 sammelt alle');

// K10: Löschfrist für den Ausleihverlauf (180 Tage sind ein Rechenwert, keine Rechtsaussage).
await scheitert('DELETE FROM ausleihe WHERE ausleihe_id = 2', /foreign key/);
// Zwei längst abgelaufene Ausleihen mit Gebühr: Nr. 5 bezahlt, Nr. 6 offen.
await x(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe)
    VALUES (3, 2, '2025-09-01', '2025-09-29', '2025-10-02'),
           (4, 2, '2025-09-01', '2025-09-29', '2025-10-03');
  INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt)
    VALUES (5, 0.50, '2025-10-02', '2025-10-02'), (6, 0.50, '2025-10-03', NULL);`);
assert.equal(listing('frist').split('current_date').length - 1, 2);
const frist = listing('frist').replaceAll('current_date', "DATE '2026-12-04'");
const ohne = frist.replace(/\s+AND NOT EXISTS \(SELECT 1 FROM gebuehr g[\s\S]*?a\.ausleihe_id\)/, '');
assert.notEqual(ohne, frist);
await scheitert(ohne, /foreign key/);
await x('ROLLBACK');
await x(frist);
const ids = async () => (await q('SELECT ausleihe_id FROM ausleihe ORDER BY 1')).map((z) => z.ausleihe_id);
assert.deepEqual(await ids(), [2, 3, 6]);
assert.deepEqual((await q('SELECT ausleihe_id FROM gebuehr ORDER BY 1')).map((z) => z.ausleihe_id), [2, 6]);
assert.equal((await q('SELECT sum(anzahl)::int n FROM ausleih_statistik'))[0].n, 3);
await x(frist);
assert.equal((await q('SELECT sum(anzahl)::int n FROM ausleih_statistik'))[0].n, 3);
ok('K10', 'Listing Frist: bezahlte Gebühr und erledigte Ausleihen weg, gezählt; offene Gebühr bleibt (ohne die Bedingung Fehler); zweiter Lauf ändert nichts');

// K34: Nach der Frist ist ein Mitglied ohne offene Ausleihe und offene Gebühr löschbar.
await scheitert('DELETE FROM mitglied WHERE mitglied_id = 3', /vormerkung/); // erst die Vormerkung
await x('BEGIN');
await x('DELETE FROM vormerkung WHERE mitglied_id = 3; DELETE FROM mitglied WHERE mitglied_id = 3;');
assert.equal((await q('SELECT count(*)::int n FROM mitglied WHERE mitglied_id = 3'))[0].n, 0);
await x('ROLLBACK');
await scheitert('DELETE FROM mitglied WHERE mitglied_id = 1', /foreign key/); // offene Gebühr
await scheitert('DELETE FROM mitglied WHERE mitglied_id = 2', /foreign key/); // offene Ausleihe
const regeln = await q(`SELECT count(*)::int n FROM pg_constraint
  WHERE contype = 'f' AND confdeltype <> 'a'`);
assert.equal(regeln[0].n, 0);
ok('K34', 'nach der Frist ist Mitglied 3 löschbar; offene Gebühr und offene Ausleihe verhindern es; kein Fremdschlüssel mit Kaskade oder SET NULL');

// K11: Eine Löschmarke löscht nichts.
await x(`ALTER TABLE mitglied ADD COLUMN geloescht_am timestamptz;
  UPDATE mitglied SET geloescht_am = now() WHERE mitglied_id = 3;
  CREATE VIEW aktives_mitglied AS SELECT * FROM mitglied WHERE geloescht_am IS NULL;`);
assert.equal((await q('SELECT * FROM aktives_mitglied')).length, 2);
assert.equal((await q("SELECT anschrift FROM mitglied WHERE name = 'Cem Kaya'"))[0].anschrift,
  'Ringweg 7');
await x(`ALTER TABLE mitglied ADD COLUMN email text UNIQUE;
  UPDATE mitglied SET email = 'cem@example.org' WHERE mitglied_id = 3;`);
await scheitert(`INSERT INTO mitglied (name, anschrift, eintritt, email)
  VALUES ('Cem Kaya', 'Ringweg 7', '2026-12-01', 'cem@example.org')`, /duplicate key/);
await x(`ALTER TABLE mitglied DROP CONSTRAINT mitglied_email_key;
  CREATE UNIQUE INDEX email_nur_aktive ON mitglied (email) WHERE geloescht_am IS NULL;
  INSERT INTO mitglied (name, anschrift, eintritt, email)
  VALUES ('Cem Kaya', 'Ringweg 7', '2026-12-01', 'cem@example.org');`);
ok('K11', 'markierte Zeile bleibt lesbar und sperrt UNIQUE; Teilindex gilt nur für aktive Zeilen');

// K12: Pseudonym ist nicht anonym.
await x(`CREATE TABLE export_roh (mitglied_id int, titel text, monat text);
  INSERT INTO export_roh VALUES (1,'Der Garten','2025-10'), (1,'Das Meer','2026-09'),
    (2,'Der Garten','2026-11'), (3,'Der Berg','2025-11');
  CREATE TABLE export_pseudo AS SELECT md5(mitglied_id::text) AS kennung, titel, monat
    FROM export_roh;`);
const bekannt = await q(`SELECT titel FROM export_pseudo WHERE kennung =
  (SELECT kennung FROM export_pseudo WHERE titel = 'Der Garten' AND monat = '2025-10')
  ORDER BY monat`);
assert.deepEqual(bekannt.map((z) => z.titel), ['Der Garten', 'Das Meer']);
const zurueck = await q(`SELECT DISTINCT g.n FROM export_pseudo p
  JOIN generate_series(1, 10000) AS g(n) ON md5(g.n::text) = p.kennung ORDER BY 1`);
assert.deepEqual(zurueck.map((z) => z.n), [1, 2, 3]);
const einzeln = await q(`SELECT count(*)::int n FROM (SELECT titel, monat FROM export_pseudo
  GROUP BY titel, monat HAVING count(*) = 1) s`);
assert.equal(einzeln[0].n, 4);
ok('K12', 'eine bekannte Ausleihe verrät die übrigen; md5 der Nummer ist durch Probieren umkehrbar; 4 von 4 Kombinationen sind einmalig');

// K13: Testdaten erzeugen, ohne echte Personen.
await x(`CREATE TABLE test_mitglied AS
  SELECT n AS mitglied_id, 'Testperson ' || n AS name, 'Testweg ' || (n % 50 + 1) AS anschrift,
         'person' || n || '@example.org' AS email
  FROM generate_series(1, 1000) AS g(n)`);
const t = (await q(`SELECT count(*)::int n, count(DISTINCT email)::int e,
  count(*) FILTER (WHERE email LIKE '%@example.org')::int d FROM test_mitglied`))[0];
assert.deepEqual([t.n, t.e, t.d], [1000, 1000, 1000]);
ok('K13', '1000 erkennbar erfundene Testpersonen mit Adressen unter example.org');

// K27: Lösung zu Aufgabe 2, Rolle für eine Aushilfe.
await x(`CREATE ROLE bib_aushilfe LOGIN;
  GRANT SELECT ON werk TO bib_aushilfe;
  GRANT SELECT (mitglied_id, name) ON mitglied TO bib_aushilfe;
  GRANT INSERT ON vormerkung TO bib_aushilfe;`);
await als('bib_aushilfe', async () => {
  await q('SELECT mitglied_id, name FROM mitglied');
  await q('SELECT werk_id, titel FROM werk');
  await x('INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (1, 1)');
  await scheitert('SELECT anschrift FROM mitglied', /permission denied/);
  await scheitert('SELECT * FROM ausleihe', /permission denied/);
  await scheitert('DELETE FROM vormerkung', /permission denied/);
});
ok('K27', 'die Aushilfe erfasst Vormerkungen, liest aber weder Anschriften noch Ausleihen');
// K28: Die Prüfsumme (Listing) hängt bei timestamptz von der Zeitzone der Sitzung ab.
const summe = listing('summe').replace('FROM ausleihe x', 'FROM vormerkung x');
assert.notEqual(summe, listing('summe'));
await x("SET TIME ZONE 'UTC'");
const s1 = (await q(summe))[0].md5;
await x("SET TIME ZONE 'Europe/Berlin'");
const s2 = (await q(summe))[0].md5;
assert.notEqual(s1, s2);
await x("SET DateStyle = 'German, DMY'");
assert.notEqual((await q(summe))[0].md5, s2);
await x('RESET DateStyle');
ok('K28', 'gleiche Zeilen, andere Zeitzone oder anderes Datumsformat: andere Prüfsumme');

// K30: Einstellung nur für die laufende Transaktion (Verbindungspool).
await x(`ALTER TABLE ausleihe ENABLE ROW LEVEL SECURITY; RESET buecherei.mitglied;`);
const sieht = async () => (await q('SELECT count(*)::int n FROM ausleihe'))[0].n;
for (const ende of ['COMMIT', 'ROLLBACK']) {
  await x('SET ROLE bib_portal');
  await x('BEGIN');
  await q("SELECT set_config('buecherei.mitglied', '1', true)");
  assert.equal(await sieht(), 1);
  await x(ende);
  assert.equal(await sieht(), 0);
  await x('RESET ROLE');
}
await x('SET ROLE bib_portal');
await x("BEGIN; SET buecherei.mitglied = '1'; COMMIT");
assert.equal(await sieht(), 1); // ohne LOCAL bleibt der Wert an der Verbindung
await x('RESET ROLE; RESET buecherei.mitglied');
ok('K30', 'mit set_config(…, true) fällt die Einstellung am Ende der Transaktion zurück, mit SET bleibt sie in der Sitzung');

// K35: Eine Richtlinie über current_user; ohne Mitgliedschaft kein Rollenwechsel.
await x(`CREATE ROLE portal_m1 LOGIN; CREATE ROLE portal_m2 LOGIN;
  CREATE TABLE konto (rolle name PRIMARY KEY, mitglied_id int);
  INSERT INTO konto VALUES ('portal_m1', 1), ('portal_m2', 2);
  GRANT SELECT ON konto, ausleihe TO portal_m1, portal_m2;
  CREATE POLICY je_rolle ON ausleihe FOR SELECT TO portal_m1, portal_m2
    USING (mitglied_id = (SELECT mitglied_id FROM konto WHERE rolle = current_user));`);
await x('SET SESSION AUTHORIZATION portal_m1');
await x("SET buecherei.mitglied = '2'");
assert.deepEqual((await q('SELECT DISTINCT mitglied_id FROM ausleihe')).map((z) => z.mitglied_id), [1]);
await scheitert('SET ROLE portal_m2', /permission denied/);
await x('SET SESSION AUTHORIZATION postgres'); // PGlite: RESET wirkt hier nicht
await x('RESET buecherei.mitglied');
await x('ALTER TABLE ausleihe DISABLE ROW LEVEL SECURITY');
ok('K35', 'eigene Rolle je Mitglied: die Richtlinie über current_user lässt sich nicht durch eine Einstellung umlenken');

// K31: Migrationskonto, SET ROLE und Vorgaberechte.
await x('CREATE ROLE bib_migration LOGIN; GRANT bib_besitzer TO bib_migration');
const eigner = async (t) => (await q(`SELECT tableowner FROM pg_tables WHERE tablename = '${t}'`))[0].tableowner;
await x('GRANT CREATE ON SCHEMA public TO bib_migration');
await x('SET SESSION AUTHORIZATION bib_migration; CREATE TABLE ohne_wechsel (a int)');
await x('SET ROLE bib_besitzer; CREATE TABLE mit_wechsel (a int)');
await x('RESET ROLE');
await x('SET SESSION AUTHORIZATION postgres'); // PGlite: RESET wirkt hier nicht
assert.equal(await eigner('ohne_wechsel'), 'bib_migration');
assert.equal(await eigner('mit_wechsel'), 'bib_besitzer');
await als('bib_programm', async () => {
  await q('SELECT * FROM mit_wechsel');
  await scheitert('SELECT * FROM ohne_wechsel', /permission denied/);
});
ok('K31', 'ohne SET ROLE gehört die neue Tabelle dem Migrationskonto und erhält keine Vorgaberechte, mit SET ROLE gehört sie bib_besitzer');
await pg.close();

// ---------------------------------------------------------------- Angriffe und Spuren (PGlite, neue Datenbank)
const pn = await PGlite.create();
const qn = async (s, p) => (await pn.query(s, p)).rows;
const xn = (s) => pn.exec(s);
const scheitertN = async (f, muster) => assert.rejects(f, (e) => {
  console.log(`   PostgreSQL 19: ${e.message}`);
  return muster.test(e.message);
});
await xn(schema);
await xn(daten);
await xn(listing('rechte'));
await xn(`GRANT CREATE ON SCHEMA public TO bib_besitzer;
  ${TABELLEN.map((n) => `ALTER TABLE ${n} OWNER TO bib_besitzer;`).join('\n')}`);
const angriff = "x' OR '1'='1";
const namen = async (rows) => rows.map((z) => z.name);

// K37: Eingabe als Text wird Befehl; als Parameter bleibt sie Wert (Listing Injektion).
const inj = listing('injektion');
assert.match(inj, /WHERE name = '"\n\s+\+ eingabe \+ "'"\)/);
assert.match(inj, /WHERE name = \$1',\n\s+\[eingabe\]\)/);
const zusammen = await qn("SELECT name, anschrift FROM mitglied WHERE name = '" + angriff + "'");
assert.equal(zusammen.length, 3);
assert.equal((await qn('SELECT name, anschrift FROM mitglied WHERE name = $1', [angriff])).length, 0);
// Zeilenschutz an einer Sitzungseinstellung: eine eingeschleuste Bedingung stellt ihn um.
await xn(listing('rls'));
await xn('SET ROLE bib_portal');
await qn("SELECT set_config('buecherei.mitglied', '1', false)");
const sichtbar = async () => (await qn('SELECT DISTINCT mitglied_id FROM ausleihe ORDER BY 1')).map((z) => z.mitglied_id);
assert.deepEqual(await sichtbar(), [1]);
const listeneingabe = "2000-01-01' AND set_config('buecherei.mitglied', '2', false) IS NOT NULL AND '1'='1";
await qn("SELECT ausleihe_id FROM ausleihe WHERE faellig > '" + listeneingabe + "'");
assert.deepEqual(await sichtbar(), [2]);
await xn('RESET ROLE; RESET buecherei.mitglied');
ok('K37', 'zusammengesetzt: alle 3 Mitglieder samt Anschrift, als Parameter keines; eingeschleustes set_config stellt den Zeilenschutz auf Mitglied 2 um');

// K38: Zweite Anweisung: im einfachen Protokoll ausgeführt, im erweiterten abgewiesen.
const zweite = "x'; DELETE FROM vormerkung; --";
assert.equal((await qn('SELECT count(*)::int n FROM vormerkung'))[0].n, 1);
await xn("SELECT name FROM mitglied WHERE name = '" + zweite + "'");
assert.equal((await qn('SELECT count(*)::int n FROM vormerkung'))[0].n, 0);
await xn('INSERT INTO vormerkung (werk_id, mitglied_id) VALUES (2, 3)');
await scheitertN(qn("SELECT name FROM mitglied WHERE name = '" + zweite + "'"), /multiple commands/);
assert.equal((await qn('SELECT count(*)::int n FROM vormerkung'))[0].n, 1);
ok('K38', 'angehängtes DELETE: im einfachen Protokoll alle Vormerkungen gelöscht, im erweiterten Protokoll abgewiesen');

// K39: Ein Parameter ist kein Spaltenname; die Wahl kommt aus einer festen Liste.
const nachParam = async (w) => namen(await qn('SELECT name FROM mitglied ORDER BY $1', [w]));
const echt = await namen(await qn('SELECT name FROM mitglied ORDER BY anschrift'));
assert.deepEqual(echt, ['Ben Roth', 'Ada Berg', 'Cem Kaya']);
assert.deepEqual(await nachParam('anschrift'), await nachParam('name'));
assert.notDeepEqual(await nachParam('anschrift'), echt);
const SORTIERUNG = { Name: 'name', Eintritt: 'eintritt' };
const sortiere = async (wahl) => {
  if (!Object.hasOwn(SORTIERUNG, wahl)) throw new Error(`Sortierung ${wahl} ist nicht vorgesehen`);
  return namen(await qn(`SELECT name FROM mitglied ORDER BY ${SORTIERUNG[wahl]}`));
};
assert.deepEqual(await sortiere('Eintritt'), ['Ada Berg', 'Ben Roth', 'Cem Kaya']);
await assert.rejects(sortiere('name; DROP TABLE ausleihe'), /nicht vorgesehen/);
ok('K39', 'ORDER BY $1 läuft ohne Fehler und sortiert nicht; feste Liste für die Sortierspalte (Lösung Aufgabe 5)');

// K40: Dynamisches SQL (Listing): Liste, format %I und USING; die Fassung mit || zählt alle.
await xn(listing('dynamisch'));
await xn(`CREATE FUNCTION zaehle_name_schlecht(t text) RETURNS bigint LANGUAGE plpgsql AS $$
  DECLARE n bigint; BEGIN
  EXECUTE 'SELECT count(*) FROM mitglied WHERE name = ''' || t || '''' INTO n; RETURN n; END $$;
  INSERT INTO person (name) VALUES ('Ada Berg');`);
const zaehle = async (t, w) => (await qn('SELECT zaehle_name($1, $2)::int n', [t, w]))[0].n;
assert.equal((await qn('SELECT zaehle_name_schlecht($1)::int n', [angriff]))[0].n, 3);
assert.equal(await zaehle('mitglied', angriff), 0);
assert.equal(await zaehle('mitglied', 'Ada Berg'), 1);
assert.equal(await zaehle('person', 'Ada Berg'), 1);
await scheitertN(qn('SELECT zaehle_name($1, $2)', ['ausleihe; DROP TABLE werk', 'x']), /nicht vorgesehen/);
const fmt = (await qn("SELECT format('%I', $1::text) i, format('%L', $2::text) l", ['name; DROP TABLE ausleihe', angriff]))[0];
assert.equal(fmt.i, '"name; DROP TABLE ausleihe"');
assert.equal(fmt.l, "'x'' OR ''1''=''1'");
ok('K40', 'Listing dynamisch: Angriffstext zählt 0 statt 3 (Fassung mit ||); nicht vorgesehene Tabelle abgewiesen; %I und %L maskieren');

// K36: Löschlauf mit eigenem Konto bei eingeschaltetem Zeilenschutz (Listings Frist und Löschkonto).
const fristText = listing('frist').replaceAll('current_date', "DATE '2026-12-04'");
const [anlage, laufRest] = fristText.split(/\n(?=BEGIN;)/);
assert.ok(laufRest && anlage.includes('CREATE TABLE'));
await xn(anlage);
await xn(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe)
    VALUES (3, 2, '2025-09-01', '2025-09-29', '2025-10-02');
  INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt) VALUES (5, 0.50, '2025-10-02', '2025-10-02');`);
const konto = listing('loeschkonto').replaceAll('current_date', "DATE '2026-12-04'");
const richtlinie = konto.match(/CREATE POLICY loeschen[\s\S]*?;\n/)[0];
const bestand = async () => (await qn('SELECT ausleihe_id FROM ausleihe ORDER BY 1')).map((z) => z.ausleihe_id);
await xn(listing('protokoll'));
await xn("UPDATE ausleihe SET faellig = faellig + 0"); // je Ausleihe ein Eintrag mit alten Werten
await xn(konto.replace(richtlinie, ''));
assert.deepEqual(await bestand(), [1, 2, 3, 4, 5]);
const lauf36 = async () => {
  await xn('SET ROLE bib_loeschlauf');
  const n = (await qn('SELECT loesche_abgelaufene() AS n'))[0].n;
  await xn('RESET ROLE');
  return n;
};
assert.equal(await lauf36(), 0); // läuft ohne Fehler und löscht nichts
assert.deepEqual(await bestand(), [1, 2, 3, 4, 5]);
await xn(richtlinie);
assert.equal(await lauf36(), 3);
assert.equal(await lauf36(), 0); // zweiter Lauf ändert nichts
assert.deepEqual(await bestand(), [2, 3]);
assert.deepEqual((await qn('SELECT ausleihe_id FROM gebuehr ORDER BY 1')).map((z) => z.ausleihe_id), [2]);
assert.equal((await qn('SELECT sum(anzahl)::int n FROM ausleih_statistik'))[0].n, 3);
await xn('SET ROLE bib_loeschlauf');
for (const direkt of ['SELECT * FROM ausleihe', 'DELETE FROM gebuehr', 'DELETE FROM ausleihe',
  'UPDATE ausleih_statistik SET anzahl = 0', 'DELETE FROM aenderung']) {
  await scheitertN(xn(direkt), /permission denied/);
}
await xn('RESET ROLE');
const spur36 = await qn(`SELECT vorgang, count(*)::int n, count(vorher)::int v, count(nachher)::int h
  FROM aenderung WHERE schluessel IN (1, 4, 5) GROUP BY vorgang`);
assert.deepEqual(spur36, [{ vorgang: 'DELETE', n: 3, v: 0, h: 0 }]);
ok('K36', 'Löschlauf: ohne Richtlinie 0 Zeilen; mit Richtlinie 3 abgelaufene Ausleihen samt bezahlter Gebühr, offene bleiben; '
  + 'das Konto darf nichts direkt; Protokoll behält je Ausleihe nur den Löscheintrag ohne Werte');
await xn('DROP TRIGGER ausleihe_protokoll ON ausleihe; DROP FUNCTION protokolliere(); DROP TABLE aenderung');

// K46: Die Richtlinie "alles" nennt keine Befehlsart; ein späteres GRANT DELETE wirkt auf alle Zeilen.
await xn('SET ROLE bib_programm');
await scheitertN(xn('DELETE FROM ausleihe WHERE ausleihe_id = 3'), /permission denied/);
await xn('RESET ROLE');
await xn('BEGIN; GRANT DELETE ON ausleihe TO bib_programm; SET LOCAL ROLE bib_programm');
assert.equal((await pn.query('DELETE FROM ausleihe WHERE ausleihe_id = 3')).affectedRows, 1);
await xn('ROLLBACK');
assert.deepEqual(await bestand(), [2, 3]);
ok('K46', 'Richtlinie ohne FOR gilt für alle Befehle: erst GRANT DELETE entscheidet, dann löscht das Programm');

// K45: Änderungsprotokoll (Listing): Anmeldung festgehalten, für das Programm unzugänglich.
await xn(listing('protokoll'));
await xn('SET SESSION AUTHORIZATION bib_programm');
assert.equal((await pn.query("UPDATE ausleihe SET rueckgabe = '2026-12-04' WHERE ausleihe_id = 3")).affectedRows, 1);
await scheitertN(qn('SELECT * FROM aenderung'), /permission denied/);
await scheitertN(xn('DELETE FROM aenderung'), /permission denied/);
await scheitertN(qn('SELECT protokolliere()'), /permission denied/);
await scheitertN(xn('ALTER TABLE ausleihe DISABLE TRIGGER ausleihe_protokoll'), /must be owner/);
await scheitertN(xn('TRUNCATE ausleihe'), /permission denied/);
await xn('SET SESSION AUTHORIZATION postgres'); // PGlite: RESET wirkt hier nicht
const eintraege = await qn("SELECT anmeldung, vorgang, schluessel, nachher->>'rueckgabe' AS r FROM aenderung");
assert.deepEqual(eintraege, [{ anmeldung: 'bib_programm', vorgang: 'UPDATE', schluessel: 3, r: '2026-12-04' }]);
await xn('TRUNCATE gebuehr, ausleihe');
assert.equal((await qn('SELECT count(*)::int n FROM aenderung'))[0].n, 1);
ok('K45', 'Listing Protokoll: Rückgabe mit Anmeldung bib_programm festgehalten; Programm kann Protokoll nicht lesen, löschen, Funktion nicht rufen, Trigger nicht abschalten; TRUNCATE ohne Eintrag');

// K50: Eigentum an Funktion und Tabelle ohne Superuser; der Eintrag zum Löschen
// enthält keine Werte der gelöschten Zeile.
await xn(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bib_besitzer') THEN CREATE ROLE bib_besitzer NOLOGIN; END IF;
  END $$;
  ALTER TABLE aenderung OWNER TO bib_besitzer; ALTER FUNCTION protokolliere() OWNER TO bib_besitzer;`);
assert.equal((await qn("SELECT r.rolsuper FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner WHERE p.proname = 'protokolliere'"))[0].rolsuper, false);
const neu50 = (await qn(`INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe)
  VALUES (1, 2, '2025-01-01', '2025-01-29', '2025-01-20') RETURNING ausleihe_id`))[0].ausleihe_id;
await xn(`DELETE FROM ausleihe WHERE ausleihe_id = ${neu50}`);
const rest50 = await qn(`SELECT vorgang, vorher IS NULL AS v, nachher->>'mitglied_id' AS m
  FROM aenderung WHERE schluessel = ${neu50} ORDER BY aenderung_id`);
assert.deepEqual(rest50, [{ vorgang: 'INSERT', v: true, m: '2' }, { vorgang: 'DELETE', v: true, m: null }]);
ok('K50', 'Funktion ohne Superuser als Eigentümer protokolliert weiter; der Eintrag zum Löschen enthält keine Werte, '
  + 'ältere Einträge tragen die Mitgliedsnummer, bis der Löschlauf sie entfernt');
await pn.close();

// K51 bis K54: Vorgaberechte, Fallen des Zeilenschutzes, Mandanten, LIKE.
const pr = await PGlite.create();
const xr = (s) => pr.exec(s);
const qr = async (s, w) => (await pr.query(s, w)).rows;
const ab = (tat, muster) => assert.rejects(tat, (f) => {
  console.log(`   PostgreSQL 19: ${f.message}`);
  return muster.test(f.message);
});

// K51: Funktionen darf zunächst jede Rolle ausführen.
await xr(`CREATE ROLE gast LOGIN;
  CREATE FUNCTION intern() RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS 'SELECT 42';
  SET ROLE gast`);
assert.equal((await qr('SELECT intern() n'))[0].n, 42);
await xr('RESET ROLE; REVOKE ALL ON FUNCTION intern() FROM PUBLIC; SET ROLE gast');
await ab(qr('SELECT intern()'), /permission denied/);
await xr('RESET ROLE');
ok('K51', 'neue Funktion: von jeder Rolle ausführbar, nach REVOKE ... FROM PUBLIC abgewiesen');

// K52: erlaubende Richtlinien wirken mit ODER, einschränkende mit UND; UNIQUE und TRUNCATE gehen vorbei.
await xr(`CREATE TABLE t (nr int PRIMARY KEY, art text);
  INSERT INTO t VALUES (1, 'eigen'), (2, 'offen');
  ALTER TABLE t ENABLE ROW LEVEL SECURITY;
  GRANT SELECT, INSERT, TRUNCATE ON t TO gast;
  CREATE POLICY eins ON t FOR SELECT TO gast USING (nr = 1);
  CREATE POLICY rein ON t FOR INSERT TO gast WITH CHECK (true);`);
const sieht52 = async () => {
  await xr('SET ROLE gast');
  try { return (await qr('SELECT nr FROM t ORDER BY nr')).map((z) => z.nr); } finally { await xr('RESET ROLE'); }
};
assert.deepEqual(await sieht52(), [1]);
await xr("CREATE POLICY zwei ON t FOR SELECT TO gast USING (art = 'offen')");
assert.deepEqual(await sieht52(), [1, 2]);
await xr('CREATE POLICY grenze ON t AS RESTRICTIVE FOR SELECT TO gast USING (nr <> 2)');
assert.deepEqual(await sieht52(), [1]);
await xr('SET ROLE gast');
await ab(xr("INSERT INTO t VALUES (2, 'x')"), /duplicate key/);
await xr('TRUNCATE t');
await xr('RESET ROLE');
assert.equal((await qr('SELECT count(*)::int n FROM t'))[0].n, 0);
ok('K52', 'zweite erlaubende Richtlinie öffnet die verborgene Zeile, einschränkende schließt sie; INSERT verrät den verborgenen Schlüssel; TRUNCATE leert trotz Zeilenschutz');

// K53: Der Zeilenschutz verhindert keinen Verweis auf die Zeile eines anderen Mandanten.
await xr(`CREATE ROLE app LOGIN;
  CREATE TABLE m (mitglied_id int PRIMARY KEY, mandant_id int NOT NULL, UNIQUE (mandant_id, mitglied_id));
  INSERT INTO m VALUES (10, 1), (20, 2);
  CREATE TABLE einfach (mandant_id int NOT NULL, mitglied_id int NOT NULL REFERENCES m);
  CREATE TABLE zusammen (mandant_id int NOT NULL, mitglied_id int NOT NULL,
    FOREIGN KEY (mandant_id, mitglied_id) REFERENCES m (mandant_id, mitglied_id));
  GRANT SELECT, INSERT ON m, einfach, zusammen TO app;
  ${['m', 'einfach', 'zusammen'].map((n) => `ALTER TABLE ${n} ENABLE ROW LEVEL SECURITY;
  CREATE POLICY mandant ON ${n} TO app USING (mandant_id = current_setting('app.mandant')::int)
    WITH CHECK (mandant_id = current_setting('app.mandant')::int);`).join('\n')}
  SET app.mandant = '1'; SET ROLE app`);
assert.deepEqual((await qr('SELECT mitglied_id FROM m')).map((z) => z.mitglied_id), [10]);
await xr('INSERT INTO einfach VALUES (1, 20)');
await ab(xr('INSERT INTO zusammen VALUES (1, 20)'), /foreign key/);
await xr('INSERT INTO zusammen VALUES (1, 10)');
await ab(xr('INSERT INTO zusammen VALUES (2, 20)'), /row-level security/);
await xr('RESET ROLE');
ok('K53', 'Mandant 1 legt mit einfachem Fremdschlüssel einen Verweis auf ein Mitglied von Mandant 2 an; der zusammengesetzte weist ihn ab');

// K54: Auch ein Parameter wird von LIKE als Muster gelesen.
await xr(schema + daten);
const anfang = async (w) => (await qr("SELECT name FROM mitglied WHERE name LIKE $1 || '%'", [w])).length;
const woertlich = (s) => s.replace(/[\\%_]/g, '\\$&');
assert.equal(await anfang('%'), 3);
assert.equal(await anfang(woertlich('%')), 0);
assert.equal(await anfang('_da'), 1);
assert.equal(await anfang(woertlich('_da')), 0);
assert.equal(await anfang(woertlich('Ada')), 1);
ok('K54', 'LIKE mit Parameter: % liefert alle 3 Namen, maskiert keinen; maskierte gewöhnliche Eingabe findet weiterhin');
await pr.close();

// ---------------------------------------------------------------- SQLite
const sq = fs.mkdtempSync(path.join(os.tmpdir(), 'k11-sqlite-'));
const datei = path.join(sq, 'b.db');
const db = new DatabaseSync(datei);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;
  CREATE TABLE mitglied (name text); INSERT INTO mitglied VALUES ('Ada Berg');
  PRAGMA wal_checkpoint(TRUNCATE);
  INSERT INTO mitglied VALUES ('Ben Roth');`);
fs.copyFileSync(datei, path.join(sq, 'kopie.db'));
db.exec(`VACUUM INTO '${path.join(sq, 'abzug.db').replaceAll('\\', '/')}'`);
const zahl = (d) => {
  const c = new DatabaseSync(path.join(sq, d));
  const n = c.prepare('SELECT count(*) n FROM mitglied').get().n;
  c.close();
  return n;
};
assert.equal(zahl('kopie.db'), 1);
assert.equal(zahl('abzug.db'), 2);
db.close();
ok('K14', 'Dateikopie ohne WAL-Datei enthält 1 von 2 Zeilen, VACUUM INTO beide');

const spur = (name, secure) => {
  const f = path.join(sq, name);
  const d = new DatabaseSync(f);
  d.exec(`PRAGMA secure_delete = ${secure}; CREATE TABLE m (name text);
    INSERT INTO m VALUES ('Zufallsname-Qvx'), ('Rest'); DELETE FROM m WHERE name <> 'Rest';`);
  const vorher = fs.readFileSync(f).includes('Zufallsname-Qvx');
  d.exec('VACUUM');
  const nachher = fs.readFileSync(f).includes('Zufallsname-Qvx');
  d.close();
  return [vorher, nachher];
};
assert.deepEqual(spur('s0.db', 'OFF'), [true, false]);
assert.deepEqual(spur('s1.db', 'ON'), [false, false]);
fs.rmSync(sq, { recursive: true, force: true });
ok('K15', 'SQLite: gelöschter Text bleibt in der Datei bis VACUUM; mit secure_delete=ON nicht');

// ---------------------------------------------------------------- PostgreSQL-Server (19.0)
const BIN = process.env.PG_BIN || process.env.PG16_BIN || 'C:/Program Files/PostgreSQL/19/bin';
const exe = (n) => path.join(BIN, process.platform === 'win32' ? `${n}.exe` : n);
if (!fs.existsSync(exe('initdb'))) {
  (await import('./umgebung.mjs')).ueberspringe(['K16', 'K17', 'K18', 'K19', 'K20', 'K21', 'K22', 'K23', 'K24', 'K25', 'K26', 'K29', 'K32', 'K33', 'K41', 'K42', 'K43', 'K44', 'K47', 'K48', 'K49'], 'Server-Programme nicht gefunden (PG_BIN); K45 nur ohne Server geprüft');
  await new Promise((r) => setTimeout(r, 200));
  process.exit();
}
const PORT = Number(process.env.PG_PORT || 54311);
const basis = process.env.PG_ARBEIT || fs.mkdtempSync(path.join(os.tmpdir(), 'k11-pg-'));
const arbeit = path.join(basis, 'lauf');
fs.rmSync(arbeit, { recursive: true, force: true });
fs.mkdirSync(path.join(arbeit, 'archiv'), { recursive: true });
const umg = { ...process.env, PGCLIENTENCODING: 'UTF8', LC_MESSAGES: 'C', PGHOST: '127.0.0.1',
  PGPORT: String(PORT), PGUSER: 'postgres' };
delete umg.PGPASSWORD;
delete umg.PGDATABASE;
const lauf = (prog, args, extra = {}) => {
  const r = spawnSync(exe(prog), args, { encoding: 'utf8', env: { ...umg, ...extra },
    maxBuffer: 1 << 26, ...(prog === 'pg_ctl' ? { stdio: 'ignore' } : {}) });
  return { code: r.status, aus: (r.stdout || '').trim(), fehler: (r.stderr || '').trim() };
};
const muss = (prog, args, extra) => {
  const r = lauf(prog, args, extra);
  assert.equal(r.code, 0, `${prog} ${args.join(' ')}: ${r.fehler}`);
  return r.aus;
};
const sql = (dbn, s) => muss('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d', dbn, '-c', s]);
const skript = (dbn, text) => {
  const f = path.join(arbeit, 'eingabe.sql');
  fs.writeFileSync(f, text);
  muss('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', dbn, '-f', f]);
};
const zeile1 = (s) => s.split(/\r?\n/).find((z) => /error|ERROR|FATAL/.test(z)) || s.split(/\r?\n/)[0];
const kurz = (s) => zeile1(s).replaceAll(arbeit, '<arbeit>').replaceAll(arbeit.replaceAll('\\', '/'), '<arbeit>')
  .replaceAll(BIN, '<bin>').replace(/^.*?(pg_\w+|psql)(\.exe)?:/, '$1:');
let laufend = null;
const start = (dir) => {
  const r = lauf('pg_ctl', ['-D', dir, '-l', `${dir}.log`, '-w', '-o',
    `-p ${PORT} -c listen_addresses=127.0.0.1`, 'start']);
  assert.equal(r.code, 0, 'Serverstart fehlgeschlagen, siehe Protokoll');
  laufend = dir;
};
const stopp = () => {
  if (laufend) lauf('pg_ctl', ['-D', laufend, '-m', 'fast', '-w', 'stop']);
  laufend = null;
};
const neu = (name) => {
  const dir = path.join(arbeit, name);
  muss('initdb', ['-D', dir, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  return dir;
};
const messungen = [];

try {
  const a = neu('a');
  const archiv = path.join(arbeit, 'archiv');
  const kopier = process.platform === 'win32'
    ? `copy "%p" "${archiv.replaceAll('/', '\\')}\\\\%f"` : `cp "%p" "${archiv}/%f"`;
  fs.appendFileSync(path.join(a, 'postgresql.conf'),
    `\nwal_level = replica\narchive_mode = on\narchive_command = '${kopier.replaceAll('\\', '\\\\')}'\n`
    + "password_encryption = 'scram-sha-256'\n");
  start(a);
  console.log(`Server: PostgreSQL ${sql('postgres', 'SHOW server_version').split(' ')[0]}`);
  muss('createdb', ['bib']);
  skript('bib', schema + daten);
  skript('postgres', 'CREATE ROLE bib_besitzer NOLOGIN; CREATE ROLE bib_programm LOGIN;');
  skript('bib', `${TABELLEN.map((n) => `ALTER TABLE ${n} OWNER TO bib_besitzer;`).join('\n')}
    GRANT SELECT, INSERT, UPDATE ON ${TABELLEN.join(', ')} TO bib_programm;`);

  // K29: Ohne Wechsel der Protokolldatei ist eine bestätigte Änderung noch nicht im Archiv.
  sql('postgres', 'SELECT pg_switch_wal()');
  sql('bib', "CREATE TABLE zeitprobe (a int); INSERT INTO zeitprobe VALUES (1)");
  const offen = sql('bib', 'SELECT pg_walfile_name(pg_current_wal_lsn())');
  sql('postgres', 'SELECT pg_sleep(3)');
  assert.ok(!fs.existsSync(path.join(archiv, offen)));
  sql('postgres', 'SELECT pg_switch_wal()');
  for (let i = 0; i < 100 && !fs.existsSync(path.join(archiv, offen)); i += 1) sql('postgres', 'SELECT pg_sleep(0.2)');
  assert.ok(fs.existsSync(path.join(archiv, offen)));
  sql('bib', 'DROP TABLE zeitprobe');
  ok('K29', 'bestätigte Änderung erst nach dem Wechsel der WAL-Datei im Archiv (archive_timeout nicht gesetzt)');

  // K16: Abzug, Rückspielen in eine neue Datenbank, Vergleich. Ausgeführt werden die Zeilen des
  // Listings; nur der Dateiname zeigt in den Arbeitsordner.
  const dump = path.join(arbeit, 'bib.dump');
  const befehle = listing('dump').trim().split('\n').filter((z) => !z.startsWith('#')).map((z) => z.trim().split(/\s+/));
  assert.deepEqual(befehle.map((b) => b[0]), ['pg_dump', 'createdb', 'pg_restore']);
  for (const [prog, ...args] of befehle) muss(prog, args.map((a) => (a === 'bib.dump' ? dump : a)));
  const soll = sql('bib', ABGLEICH);
  assert.match(sql('bib', listing('summe')), /^4\|[0-9a-f]{32}$/);
  assert.equal(sql('probe', ABGLEICH), soll);
  ok('K16', `Listing dump (pg_dump -Fc, createdb, pg_restore): ${TABELLEN.length} Tabellen mit gleicher Zeilenzahl und Prüfsumme`);

  // K48: Zeilenzahl und Prüfsumme sehen weder Regeln noch Sequenzstände.
  const STRUKTUR = "SELECT 'regeln' AS art, count(*)::text FROM pg_constraint WHERE connamespace = 'public'::regnamespace "
    + "UNION ALL SELECT 'trigger', count(*)::text FROM pg_trigger WHERE NOT tgisinternal "
    + "UNION ALL SELECT 'sequenzen', string_agg(sequencename || '=' || coalesce(last_value, 0), ',' ORDER BY sequencename) "
    + 'FROM pg_sequences ORDER BY 1';
  const struktur = sql('bib', STRUKTUR);
  assert.equal(sql('probe', STRUKTUR), struktur);
  sql('probe', "DO $$ DECLARE r record; BEGIN SELECT conrelid::regclass AS t, conname INTO STRICT r FROM pg_constraint "
    + "WHERE connamespace = 'public'::regnamespace AND contype = 'c' ORDER BY conname LIMIT 1; "
    + "EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname); END $$");
  sql('probe', "SELECT setval(pg_get_serial_sequence('mitglied', 'mitglied_id'), 1, false)");
  assert.equal(sql('probe', ABGLEICH), soll);
  assert.notEqual(sql('probe', STRUKTUR), struktur);
  ok('K48', 'nach entfernter CHECK-Regel und zurückgesetzter Sequenz bleiben Zeilenzahlen und Prüfsummen gleich; erst der Vergleich des Katalogs zeigt den Unterschied');

  // K17: Was nach dem Abzug entsteht, fehlt; gelöschte Zeilen kommen zurück.
  sql('bib', "INSERT INTO mitglied (name, anschrift, eintritt) VALUES ('Dana Wolf', 'Seeweg 2', '2026-12-04')");
  sql('bib', 'DELETE FROM vormerkung; DELETE FROM gebuehr; DELETE FROM ausleihe;');
  muss('createdb', ['-T', 'template0', 'zurueck']);
  muss('pg_restore', ['--exit-on-error', '-d', 'zurueck', dump]);
  assert.equal(sql('zurueck', 'SELECT count(*) FROM ausleihe'), '4');
  assert.equal(sql('zurueck', "SELECT count(*) FROM mitglied WHERE name = 'Dana Wolf'"), '0');
  ok('K17', 'die 4 gelöschten Ausleihen sind zurück, das danach angelegte Mitglied fehlt');

  // K18: Eine abgeschnittene Datei fällt erst beim Zurückspielen auf.
  const kaputt = path.join(arbeit, 'kaputt.dump');
  const bytes = fs.readFileSync(dump);
  fs.writeFileSync(kaputt, bytes.subarray(0, bytes.length - 400));
  muss('createdb', ['-T', 'template0', 'probe_kaputt']);
  const liste = lauf('pg_restore', ['-l', kaputt]);
  const k = lauf('pg_restore', ['--exit-on-error', '-d', 'probe_kaputt', kaputt]);
  assert.equal(liste.code, 0);
  assert.notEqual(k.code, 0);
  console.log(`   ${kurz(k.fehler)}`);
  ok('K18', 'abgeschnittener Abzug: pg_restore -l läuft ohne Fehler, das Zurückspielen scheitert');

  // K19: Ohne --exit-on-error läuft pg_restore weiter; --single-transaction macht alles oder nichts.
  for (const n of ['teil', 'ganz']) {
    muss('createdb', ['-T', 'template0', n]);
    sql(n, 'CREATE TABLE werk (anders int)');
  }
  const w = lauf('pg_restore', ['-d', 'teil', dump]);
  assert.notEqual(w.code, 0);
  assert.match(w.fehler, /errors ignored on restore/);
  console.log(`   ${w.fehler.split(/\r?\n/).pop().replace(/^.*?warning/, 'warning')}`);
  assert.equal(sql('teil', 'SELECT count(*) FROM mitglied'), '3');
  const g = lauf('pg_restore', ['--single-transaction', '-d', 'ganz', dump]);
  assert.notEqual(g.code, 0);
  assert.equal(sql('ganz', "SELECT to_regclass('mitglied') IS NULL"), 't');
  ok('K19', 'Standard: halb gefüllte Datenbank; --single-transaction: nichts angelegt');

  // K20: Rechte auf Zeilen und der Abzug.
  skript('bib', `CREATE ROLE sicherer LOGIN; GRANT pg_read_all_data TO sicherer;
    ALTER TABLE ausleihe ENABLE ROW LEVEL SECURITY;
    CREATE POLICY alle_programm ON ausleihe TO bib_programm USING (true) WITH CHECK (true);
    CREATE POLICY eine ON ausleihe FOR SELECT TO sicherer USING (mitglied_id = 1);
    INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig) VALUES
      (1, 1, '2026-12-01', '2026-12-29'), (3, 2, '2026-12-02', '2026-12-30');`);
  const r1 = lauf('pg_dump', ['-U', 'sicherer', '-a', '-t', 'ausleihe', 'bib']);
  assert.notEqual(r1.code, 0);
  console.log(`   ${kurz(r1.fehler)}`);
  const r2 = muss('pg_dump', ['-U', 'sicherer', '--enable-row-security', '--inserts', '-a', '-t', 'ausleihe', 'bib']);
  const imAbzug = (r2.match(/INSERT INTO public\.ausleihe/g) || []).length;
  assert.equal(imAbzug, 1);
  assert.equal(sql('bib', 'SELECT count(*) FROM ausleihe'), '2');
  ok('K20', 'pg_dump bricht bei Zeilenschutz ab; mit --enable-row-security fehlt 1 von 2 Zeilen ohne Fehlermeldung');
  sql('bib', 'ALTER TABLE ausleihe DISABLE ROW LEVEL SECURITY');

  // K21: Anmeldung mit Kennwort; Rechte wirken für die angemeldete Rolle.
  const geheim = randomBytes(18).toString('base64url');
  sql('postgres', `ALTER ROLE bib_programm PASSWORD '${geheim}'`);
  assert.match(sql('postgres', "SELECT rolpassword FROM pg_authid WHERE rolname = 'bib_programm'"),
    /^SCRAM-SHA-256\$/);
  const hba = path.join(a, 'pg_hba.conf');
  fs.writeFileSync(hba, 'host all bib_programm 127.0.0.1/32 scram-sha-256\n' + fs.readFileSync(hba, 'utf8'));
  sql('postgres', 'SELECT pg_reload_conf()');
  sql('postgres', 'SELECT pg_sleep(0.5)');
  const anm = (pw, befehl) => lauf('psql', ['-X', '-w', '-A', '-t', '-U', 'bib_programm', '-d', 'bib', '-c', befehl],
    pw ? { PGPASSWORD: pw } : {});
  assert.notEqual(anm('', 'SELECT 1').code, 0);
  assert.notEqual(anm('falsch', 'SELECT 1').code, 0);
  assert.equal(anm(geheim, 'SELECT current_user').aus, 'bib_programm');
  const d = anm(geheim, 'DELETE FROM mitglied');
  assert.match(d.fehler, /permission denied/);
  ok('K21', 'ohne oder mit falschem Kennwort keine Anmeldung; DELETE wird abgewiesen');

  // K22: Basissicherung prüfen.
  for (const n of ['probe_kaputt', 'teil', 'ganz']) muss('dropdb', [n]);
  const bsicherung = path.join(arbeit, 'basis');
  muss('pg_basebackup', ['-D', bsicherung, '--checkpoint=fast']);
  muss('pg_verifybackup', [bsicherung]);
  const probeKopie = path.join(arbeit, 'basis-defekt');
  fs.cpSync(bsicherung, probeKopie, { recursive: true });
  const opfer = path.join(probeKopie, 'PG_VERSION');
  fs.writeFileSync(opfer, '99\n');
  const v = lauf('pg_verifybackup', [probeKopie]);
  assert.notEqual(v.code, 0);
  console.log(`   ${kurz(v.fehler)}`);
  ok('K22', 'pg_verifybackup nimmt die Basissicherung an und meldet eine veränderte Datei');

  // K23: Wiederherstellung bis kurz vor den Fehler.
  sql('bib', "INSERT INTO mitglied (name, anschrift, eintritt) VALUES ('Emil Frank', 'Dorfstr. 9', '2026-12-04')");
  sql('bib', "SELECT pg_create_restore_point('vor_dem_fehler')");
  const vorher = sql('bib', ABGLEICH);
  sql('bib', 'DELETE FROM vormerkung; DELETE FROM gebuehr; DELETE FROM ausleihe;');
  const seg = sql('bib', 'SELECT pg_walfile_name(pg_switch_wal())');
  let da = false;
  for (let i = 0; i < 100 && !da; i += 1) {
    da = fs.existsSync(path.join(archiv, seg));
    if (!da) sql('postgres', 'SELECT pg_sleep(0.2)');
  }
  assert.ok(da, 'WAL-Datei nicht im Archiv');
  stopp();
  const ziel = path.join(arbeit, 'pitr');
  fs.cpSync(bsicherung, ziel, { recursive: true });
  fs.chmodSync(ziel, 0o700);
  fs.rmSync(path.join(ziel, 'pg_wal'), { recursive: true });
  fs.mkdirSync(path.join(ziel, 'pg_wal'));
  const holen = process.platform === 'win32'
    ? `copy "${archiv.replaceAll('/', '\\')}\\\\%f" "%p"` : `cp "${archiv}/%f" "%p"`;
  fs.appendFileSync(path.join(ziel, 'postgresql.conf'),
    `\narchive_mode = off\nrestore_command = '${holen.replaceAll('\\', '\\\\')}'\n`
    + "recovery_target_name = 'vor_dem_fehler'\nrecovery_target_action = 'promote'\n");
  fs.writeFileSync(path.join(ziel, 'recovery.signal'), '');
  start(ziel);
  for (let i = 0; i < 100 && sql('postgres', 'SELECT pg_is_in_recovery()') === 't'; i += 1) {
    sql('postgres', 'SELECT pg_sleep(0.2)');
  }
  assert.equal(sql('bib', ABGLEICH), vorher);
  assert.equal(sql('bib', "SELECT count(*) FROM mitglied WHERE name = 'Emil Frank'"), '1');
  ok('K23', 'PITR bis zum Wiederherstellungspunkt: Stand mit dem neuen Mitglied, vor dem Löschen');

  // K24: Rollen stehen nicht im Abzug einer Datenbank.
  muss('pg_dump', ['-Fc', '-f', dump, 'bib']);
  const rollen = path.join(arbeit, 'rollen.sql');
  muss('pg_dumpall', ['--globals-only', '-f', rollen]);
  stopp();
  start(neu('b'));
  muss('createdb', ['-T', 'template0', 'bib']);
  const o = lauf('pg_restore', ['--exit-on-error', '-d', 'bib', dump]);
  assert.notEqual(o.code, 0);
  assert.match(o.fehler, /role "bib_\w+" does not exist/);
  console.log(`   ${o.fehler.split(/\r?\n/).find((z) => z.includes('does not exist')).replace(/^.*?ERROR/, 'ERROR')}`);
  lauf('psql', ['-X', '-q', '-d', 'postgres', '-f', rollen]);
  muss('dropdb', ['bib']);
  muss('createdb', ['-T', 'template0', 'bib']);
  muss('pg_restore', ['--exit-on-error', '-d', 'bib', dump]);
  assert.equal(sql('bib', "SELECT has_table_privilege('bib_programm', 'mitglied', 'SELECT')"), 't');
  ok('K24', 'ohne Rollen scheitert das Zurückspielen; nach pg_dumpall --globals-only gelingt es');

  // K25: Eine alte Sicherung bringt gelöschte Personen zurück; ein Löschprotokoll räumt nach.
  muss('pg_dump', ['-Fc', '-f', dump, 'bib']);
  const protokoll = [];
  const loesche = (dbn, id) => sql(dbn, `DELETE FROM vormerkung WHERE mitglied_id = ${id};
    DELETE FROM ausleihe WHERE mitglied_id = ${id}; DELETE FROM mitglied WHERE mitglied_id = ${id};`);
  loesche('bib', 3);
  protokoll.push(3);
  muss('createdb', ['-T', 'template0', 'alt']);
  muss('pg_restore', ['--exit-on-error', '-d', 'alt', dump]);
  assert.equal(sql('alt', 'SELECT count(*) FROM mitglied WHERE mitglied_id = 3'), '1');
  protokoll.forEach((id) => loesche('alt', id));
  assert.equal(sql('alt', 'SELECT count(*) FROM mitglied WHERE mitglied_id = 3'), '0');
  ok('K25', 'Mitglied 3 ist nach dem Rückspielen wieder da und wird anhand des Protokolls erneut gelöscht');

  // K26: DELETE entfernt die Bytes in PostgreSQL nicht sofort.
  sql('bib', "CREATE TABLE spur (name text); INSERT INTO spur VALUES ('Zufallsname-Qvx'), ('Rest');");
  sql('bib', "DELETE FROM spur WHERE name <> 'Rest'; CHECKPOINT;");
  const heap = path.join(arbeit, 'b', sql('bib', "SELECT pg_relation_filepath('spur')"));
  assert.ok(fs.readFileSync(heap).includes('Zufallsname-Qvx'));
  assert.equal(sql('bib', "SELECT count(*) FROM spur WHERE name LIKE 'Zufall%'"), '0');
  ok('K26', 'nach DELETE und CHECKPOINT findet SELECT nichts, die Tabellendatei enthält den Text noch');

  // K33: Ob VACUUM die Bytes überschreibt, hängt von der Lage in der Seite ab; im WAL stehen sie.
  sql('bib', "CREATE TABLE spur2 (name text); INSERT INTO spur2 VALUES ('Rest'), ('Zufallsname-Wkz');"
    + "DELETE FROM spur2 WHERE name <> 'Rest';");
  sql('bib', 'VACUUM spur');
  sql('bib', 'VACUUM spur2');
  sql('bib', 'CHECKPOINT');
  const heap2 = path.join(arbeit, 'b', sql('bib', "SELECT pg_relation_filepath('spur2')"));
  console.log(`   nach VACUUM in der Tabellendatei: erste Anordnung ${fs.readFileSync(heap).includes('Zufallsname-Qvx')}, `
    + `zweite ${fs.readFileSync(heap2).includes('Zufallsname-Wkz')}`);
  assert.ok(fs.readFileSync(heap2).includes('Zufallsname-Wkz'));
  const wal = path.join(arbeit, 'b', 'pg_wal');
  assert.ok(fs.readdirSync(wal, { withFileTypes: true }).filter((e) => e.isFile())
    .some((e) => fs.readFileSync(path.join(wal, e.name)).includes('Zufallsname-Wkz')));
  ok('K33', 'auch nach VACUUM können die Bytes in der Tabellendatei stehen; im WAL stehen sie weiterhin');

  // Messung: Größe und Dauer für Abzug, Zurückspielen und Basissicherung.
  for (const n of [10000, 100000, 1000000]) {
    const name = `m${n}`;
    muss('createdb', ['-T', 'template0', name]);
    skript(name, schema + `
      INSERT INTO werk (titel) SELECT 'Werk ' || g FROM generate_series(1, 1000) g;
      INSERT INTO exemplar (werk_id, signatur) SELECT 1 + g % 1000, 'S-' || g FROM generate_series(1, 5000) g;
      INSERT INTO mitglied (name, anschrift, eintritt)
        SELECT 'Testperson ' || g, 'Testweg ' || g, DATE '2025-01-01' FROM generate_series(1, 2000) g;
      INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe)
        SELECT 1 + g % 5000, 1 + g % 2000, DATE '2000-01-01' + (g / 5000) * 30,
               DATE '2000-01-29' + (g / 5000) * 30, DATE '2000-01-20' + (g / 5000) * 30
        FROM generate_series(1, ${n}) g;`); // je Exemplar Ausleihen im Abstand von 30 Tagen, ohne Überschneidung
    const f = path.join(arbeit, `${name}.dump`);
    const dauer = (tat) => {
      const t0 = process.hrtime.bigint();
      tat();
      return Number(process.hrtime.bigint() - t0) / 1e9;
    };
    const sich = [];
    const rueck = [];
    for (let i = 0; i < 3; i += 1) {
      sich.push(dauer(() => muss('pg_dump', ['-Fc', '-f', f, name])));
      muss('createdb', ['-T', 'template0', `r${name}`]);
      rueck.push(dauer(() => muss('pg_restore', ['--exit-on-error', '-d', `r${name}`, f])));
      assert.equal(sql(`r${name}`, 'SELECT count(*) FROM ausleihe'), String(n));
      muss('dropdb', [`r${name}`]);
    }
    const mitte = (l) => [...l].sort((p, r) => p - r)[1];
    messungen.push({ n, db: Number(sql(name, `SELECT pg_database_size('${name}')`)) / 1048576,
      datei: fs.statSync(f).size / 1048576, dump: mitte(sich), restore: mitte(rueck),
      dumpVon: Math.min(...sich), dumpBis: Math.max(...sich),
      rueckVon: Math.min(...rueck), rueckBis: Math.max(...rueck) });
  }

  // K32: Während pg_dump läuft, wartet eine Änderung, die ACCESS EXCLUSIVE braucht.
  const gross = 'm1000000';
  const kind = spawn(exe('pg_dump'), ['-Fc', '-f', path.join(arbeit, 'nebenbei.dump'), gross],
    { env: { ...umg, PGAPPNAME: 'pg_dump' }, stdio: 'ignore' });
  const fertig = new Promise((auf) => kind.on('exit', auf));
  let haelt = false;
  for (let i = 0; i < 200 && !haelt; i += 1) {
    haelt = sql(gross, "SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a USING (pid) "
      + "WHERE a.application_name = 'pg_dump' AND l.mode = 'AccessShareLock' "
      + "AND l.relation = 'werk'::regclass AND l.granted") === '1';
  }
  assert.ok(haelt, 'Sperre von pg_dump nicht beobachtet');
  const warte = lauf('psql', ['-X', '-q', '-d', gross, '-v', 'ON_ERROR_STOP=1', '-c',
    "SET lock_timeout = '100ms'; ALTER TABLE werk ADD COLUMN neu int"]);
  assert.notEqual(warte.code, 0);
  assert.match(warte.fehler, /lock timeout/);
  assert.equal(sql(gross, "SELECT count(*) FROM werk WHERE titel = 'Werk 1'"), '1');
  sql(gross, "UPDATE werk SET jahr = 2020 WHERE werk_id = 1");
  assert.equal(kind.exitCode, null, 'Abzug war schon fertig');
  assert.equal(await fertig, 0);
  ok('K32', 'während pg_dump läuft, gehen Lesen und Schreiben weiter; ALTER TABLE läuft in lock_timeout');
  console.log('Messung (Median aus 3 Läufen): Ausleihen; Datenbank MiB; Abzug MiB; pg_dump s; pg_restore s');
  for (const m of messungen) {
    console.log(`   ${m.n}; ${m.db.toFixed(1)}; ${m.datei.toFixed(2)}; ${m.dump.toFixed(2)}; ${m.restore.toFixed(2)}`);
  }
  console.log('Spannweite der 3 Läufe: Ausleihen; pg_dump s von-bis; pg_restore s von-bis');
  for (const m of messungen) {
    console.log(`   ${m.n}; ${m.dumpVon.toFixed(2)}-${m.dumpBis.toFixed(2)}; ${m.rueckVon.toFixed(2)}-${m.rueckBis.toFixed(2)}`);
  }
  console.log(`   Rechner: Windows, ${os.cpus().length} logische Prozessoren, `
    + `${Math.round(os.totalmem() / 2 ** 30)} GiB Arbeitsspeicher`);

  // K49: Ein Standby spielt auch das Löschen nach und nimmt keine Schreibbefehle an.
  stopp();
  const p = neu('primaer');
  start(p);
  muss('createdb', ['bib']);
  sql('bib', 'CREATE TABLE ausleihe (nr int PRIMARY KEY)');
  const sby = path.join(arbeit, 'standby');
  muss('pg_basebackup', ['-D', sby, '-R', '--checkpoint=fast']);
  const PORT2 = PORT + 1;
  assert.equal(lauf('pg_ctl', ['-D', sby, '-l', `${sby}.log`, '-w', '-o',
    `-p ${PORT2} -c listen_addresses=127.0.0.1`, 'start']).code, 0, 'Start des Standby');
  try {
    const dort = (s) => lauf('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d', 'bib', '-c', s],
      { PGPORT: String(PORT2) });
    const warteAuf = (wert) => {
      for (let i = 0; i < 100; i += 1) {
        if (dort('SELECT count(*) FROM ausleihe').aus === wert) return true;
        sql('postgres', 'SELECT pg_sleep(0.1)');
      }
      return false;
    };
    assert.equal(dort('SELECT pg_is_in_recovery()').aus, 't');
    sql('bib', 'INSERT INTO ausleihe VALUES (1), (2), (3)');
    assert.ok(warteAuf('3'), 'Zeilen nicht auf dem Standby');
    assert.equal(sql('postgres', 'SELECT sync_state FROM pg_stat_replication'), 'async');
    sql('bib', 'DELETE FROM ausleihe');
    assert.ok(warteAuf('0'), 'Löschen nicht auf dem Standby');
    const schreib = dort('INSERT INTO ausleihe VALUES (4)');
    assert.notEqual(schreib.code, 0);
    assert.match(schreib.fehler, /read-only transaction/);
  } finally {
    lauf('pg_ctl', ['-D', sby, '-m', 'fast', '-w', 'stop']);
  }
  ok('K49', 'Standby (asynchron) erhält die Zeilen und danach ihr Löschen; Schreiben wird dort abgewiesen');

  // ---------------------------------------------- K41 bis K45: verschlüsselte Verbindungen, Protokoll
  // Eigener Cluster mit Kennwortanmeldung, TLS (selbst ausgestelltes Zertifikat, nur für diesen Lauf)
  // und Protokoll; nur 127.0.0.1. Braucht openssl (OPENSSL oder im Suchpfad).
  stopp();
  const OPENSSL = process.env.OPENSSL || 'openssl';
  const ossl = (args, cwd) => spawnSync(OPENSSL, args, { cwd, encoding: 'utf8' });
  assert.equal(ossl(['version']).status, 0, 'openssl nicht gefunden (OPENSSL setzen)');
  const t = path.join(arbeit, 'tls');
  const zert = path.join(arbeit, 'zert');
  fs.mkdirSync(zert);
  const zertifikat = (name, extra) => assert.equal(ossl(['req', '-new', '-x509', '-days', '2', '-nodes',
    '-subj', '/CN=localhost', ...extra, '-keyout', `${name}.key`, '-out', `${name}.crt`], zert).status, 0);
  zertifikat('server', ['-addext', 'subjectAltName=DNS:localhost']);
  zertifikat('fremd', []);
  const pwVerwalter = randomBytes(18).toString('base64url');
  fs.writeFileSync(path.join(arbeit, 'pw.txt'), pwVerwalter);
  muss('initdb', ['-D', t, '-U', 'postgres', '-A', 'scram-sha-256', `--pwfile=${path.join(arbeit, 'pw.txt')}`,
    '-E', 'UTF8', '--locale=C']);
  fs.rmSync(path.join(arbeit, 'pw.txt'));
  for (const e of ['crt', 'key']) fs.copyFileSync(path.join(zert, `server.${e}`), path.join(t, `server.${e}`));
  if (process.platform !== 'win32') fs.chmodSync(path.join(t, 'server.key'), 0o600);
  // Listing tls: Teil für postgresql.conf und Teil für pg_hba.conf.
  const [, tlsServer, tlsHba] = listing('tls').match(/# postgresql\.conf\n([\s\S]*?)# pg_hba\.conf\n([\s\S]*?)# Verbindungsangabe/);
  fs.appendFileSync(path.join(t, 'postgresql.conf'), `\n${tlsServer}log_connections = 'all'\nlog_statement = 'mod'\n`
    + "log_line_prefix = '%m [%p] %u@%d '\n");
  const hbaAlle = 'hostssl   all all 127.0.0.1/32 scram-sha-256\nhostnossl all all 127.0.0.1/32 reject\n';
  fs.writeFileSync(path.join(t, 'pg_hba.conf'), hbaAlle);
  start(t);
  const protokollText = () => fs.readFileSync(`${t}.log`, 'utf8');
  // Beim Namen localhost prüft verify-full den Namen im Zertifikat; verbunden wird über hostaddr
  // trotzdem mit 127.0.0.1, denn der Server lauscht nur dort (sonst versucht libpq zuerst ::1).
  const zu = (extra, wer = 'postgres', db = 'postgres', rechner = '127.0.0.1') =>
    `host=${rechner}${rechner === 'localhost' ? ' hostaddr=127.0.0.1' : ''} port=${PORT} user=${wer} dbname=${db} ${extra}`;
  const psqlT = (conn, befehl, pw = pwVerwalter) => lauf('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1',
    '-d', conn, '-c', befehl], { PGPASSWORD: pw, LC_ALL: 'C', LANG: 'C' });
  const sslStand = 'SELECT ssl, version FROM pg_stat_ssl WHERE pid = pg_backend_pid()';

  // K41: pg_hba.conf wie im Listing (Beispielnetz durch die Adresse des Prüfrechners ersetzt).
  assert.equal(psqlT(zu('sslmode=require'), 'CREATE DATABASE bib').code, 0);
  assert.ok(tlsHba.includes('192.0.2.0/24'));
  // Unter Windows liest jede neue Verbindung pg_hba.conf selbst; nachgeladen wird deshalb über bib,
  // das unter beiden Fassungen erreichbar ist.
  const neuLaden = (inhalt) => {
    fs.writeFileSync(path.join(t, 'pg_hba.conf'), inhalt);
    assert.equal(psqlT(zu('sslmode=require', 'postgres', 'bib'), 'SELECT pg_reload_conf()').aus, 't');
    psqlT(zu('sslmode=require', 'postgres', 'bib'), 'SELECT pg_sleep(0.5)');
  };
  neuLaden(tlsHba.replace('192.0.2.0/24', '127.0.0.1/32'));
  assert.equal(psqlT(zu('sslmode=require', 'postgres', 'bib'), 'SELECT 1').aus, '1');
  const ohneTls = psqlT(zu('sslmode=disable', 'postgres', 'bib'), 'SELECT 1');
  assert.notEqual(ohneTls.code, 0);
  assert.match(ohneTls.fehler, /rejects connection.*no encryption/);
  console.log(`   ${ohneTls.fehler.split(/\r?\n/)[0].replace(/^.*?FATAL/, 'FATAL')}`);
  neuLaden(hbaAlle);
  ok('K41', 'pg_hba.conf nach Listing tls: mit TLS Anmeldung an bib, ohne TLS durch die reject-Zeile abgewiesen');

  // K42: Stufen von sslmode.
  const sz = (r) => `${r.code === 0 ? r.aus : `Fehler: ${r.fehler.split(/\r?\n/).filter((z) => z.trim()).pop().trim()}`}`;
  const prefer = psqlT(zu('sslmode=prefer'), sslStand);
  const requ = psqlT(zu('sslmode=require'), sslStand);
  assert.match(prefer.aus, /^t\|TLS/);
  assert.match(requ.aus, /^t\|TLS/); // selbst ausgestelltes, nie gesehenes Zertifikat angenommen
  // In Verbindungsangaben gilt der Rückstrich als Maskierung: Pfad mit / und in Hochkommas.
  const alsWert = (p) => `'${p.replace(/\\/g, '/').replace(/'/g, "\\'")}'`;
  const serverCrt = alsWert(path.join(zert, 'server.crt'));
  const fremdCrt = alsWert(path.join(zert, 'fremd.crt'));
  const vfIp = psqlT(zu(`sslmode=verify-full sslrootcert=${serverCrt}`), 'SELECT 1');
  const vfName = psqlT(zu(`sslmode=verify-full sslrootcert=${serverCrt}`, 'postgres', 'postgres', 'localhost'), sslStand);
  const vcIp = psqlT(zu(`sslmode=verify-ca sslrootcert=${serverCrt}`), 'SELECT 1');
  const vfFremd = psqlT(zu(`sslmode=verify-full sslrootcert=${fremdCrt}`, 'postgres', 'postgres', 'localhost'), 'SELECT 1');
  const reqFremd = psqlT(zu(`sslmode=require sslrootcert=${fremdCrt}`), 'SELECT 1');
  for (const [n, r] of [['prefer', prefer], ['require', requ], ['verify-full, 127.0.0.1', vfIp],
    ['verify-full, localhost', vfName], ['verify-ca, 127.0.0.1', vcIp], ['verify-full, fremde Wurzel', vfFremd],
    ['require, fremde Wurzel', reqFremd]]) console.log(`   ${n}: ${sz(r)}`);
  assert.notEqual(vfIp.code, 0);
  assert.match(vfName.aus, /^t\|TLS/);
  assert.equal(vcIp.code, 0);
  assert.notEqual(vfFremd.code, 0);
  assert.notEqual(reqFremd.code, 0);
  ok('K42', 'prefer und require nehmen ein ungeprüftes Zertifikat; verify-full scheitert an falschem Namen und fremder Wurzel; require mit Wurzeldatei prüft wie verify-ca');

  // K43: pgcrypto im Server: Schlüssel im Protokoll, Geheimtext nicht vergleichbar.
  const tlsZiel = zu('sslmode=require');
  assert.equal(psqlT(tlsZiel, 'CREATE EXTENSION pgcrypto').code, 0);
  const krypt = lauf('psql', ['-X', '-q', '-A', '-t', '-d', tlsZiel, '-c', "SET log_statement = 'all'", '-c',
    "SELECT pgp_sym_decrypt(pgp_sym_encrypt('Hauptstr. 3', 'schluessel-XYZ'), 'schluessel-XYZ')"],
  { PGPASSWORD: pwVerwalter });
  assert.equal(krypt.aus, 'Hauptstr. 3');
  assert.ok(protokollText().includes('schluessel-XYZ'));
  assert.equal(psqlT(tlsZiel, "SELECT pgp_sym_encrypt('Hauptstr. 3', 'k') = pgp_sym_encrypt('Hauptstr. 3', 'k')").aus, 'f');
  ok('K43', 'pgcrypto: Schlüssel steht im Serverprotokoll (log_statement = all); gleicher Klartext ergibt verschiedene Geheimtexte');

  // K44: log_connections und log_statement = mod; Kennwort aus CREATE ROLE im Protokoll.
  const pwProgramm = `probe-${randomBytes(9).toString('hex')}`;
  const bibZiel = zu('sslmode=require', 'postgres', 'bib');
  const f = path.join(arbeit, 'tls-schema.sql');
  fs.writeFileSync(f, schema + daten + listing('protokoll')
    + `\nCREATE ROLE bib_programm LOGIN PASSWORD '${pwProgramm}';\nGRANT SELECT, UPDATE ON ausleihe TO bib_programm;\n`);
  const r44 = lauf('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', bibZiel, '-f', f], { PGPASSWORD: pwVerwalter });
  assert.equal(r44.code, 0, r44.fehler);
  const programm = lauf('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d',
    zu('sslmode=require', 'bib_programm', 'bib'), '-c', 'SELECT count(*) FROM ausleihe WHERE mitglied_id = 1',
    '-c', "UPDATE ausleihe SET rueckgabe = '2026-12-04' WHERE ausleihe_id = 3"], { PGPASSWORD: pwProgramm });
  assert.equal(programm.code, 0, programm.fehler);
  const zeilenProgramm = protokollText().split(/\r?\n/).filter((z) => z.includes('bib_programm@bib'));
  zeilenProgramm.forEach((z) => console.log(`   ${z.replace(/^\S+ \S+ \S+ \[\d+\] /, '').replace(/\(.*pg_hba\.conf:(\d+)\)/, '(pg_hba.conf:$1)').slice(0, 150)}`));
  assert.ok(zeilenProgramm.some((z) => /connection authenticated: identity="bib_programm" method=scram-sha-256/.test(z)));
  assert.ok(zeilenProgramm.some((z) => /connection authorized: user=bib_programm .*SSL enabled/.test(z)));
  assert.ok(zeilenProgramm.some((z) => /statement: UPDATE ausleihe SET rueckgabe = '2026-12-04'/.test(z)));
  assert.ok(!zeilenProgramm.some((z) => /statement: SELECT/.test(z)));
  assert.ok(protokollText().includes(pwProgramm), 'Kennwort nicht im Protokoll');
  ok('K44', 'log_statement = mod: Anmeldung, TLS und UPDATE im Protokoll, SELECT nicht; Kennwort aus CREATE ROLE im Klartext im Protokoll');

  // K45 (Server): Das Änderungsprotokoll nennt die angemeldete Rolle.
  const anmeldung = psqlT(bibZiel, "SELECT anmeldung, vorgang, schluessel FROM aenderung WHERE nachher->>'rueckgabe' = '2026-12-04'");
  assert.equal(anmeldung.aus, 'bib_programm|UPDATE|3');
  ok('K45', 'am Server mit Anmeldung über TLS: das Änderungsprotokoll nennt bib_programm');

  // K47: Anmeldeverfahren und Transportverschlüsselung getrennt. Ein Mithörer zwischen Programm
  // und Server (TCP-Weiterleitung in diesem Prozess) zeichnet alle Bytes auf. Ohne TLS: Mit dem
  // Verfahren password steht das Kennwort im Mitschnitt, mit scram-sha-256 nicht; Anweisung und
  // Ergebnis stehen in beiden Fällen lesbar darin. Mit TLS (require) steht nichts davon darin.
  const pwKlar = `klar-${randomBytes(9).toString('hex')}`;
  const pwScram = `scram-${randomBytes(9).toString('hex')}`;
  assert.equal(psqlT(tlsZiel, `CREATE ROLE probe_klar LOGIN PASSWORD '${pwKlar}';
    CREATE ROLE probe_scram LOGIN PASSWORD '${pwScram}'`).code, 0);
  fs.writeFileSync(path.join(t, 'pg_hba.conf'),
    'hostnossl all probe_klar  127.0.0.1/32 password\n'
    + 'hostnossl all probe_scram 127.0.0.1/32 scram-sha-256\n'
    + 'hostssl   all all 127.0.0.1/32 scram-sha-256\n'
    + 'hostnossl all all 127.0.0.1/32 reject\n');
  assert.equal(psqlT(tlsZiel, 'SELECT pg_reload_conf()').aus, 't');
  const net = await import('node:net');
  const mithoeren = async (wer, pw, modus) => {
    const mitschnitt = [];
    const weiter = net.createServer((ein) => {
      const aus = net.connect(PORT, '127.0.0.1');
      ein.on('data', (b) => { mitschnitt.push(b); aus.write(b); });
      aus.on('data', (b) => { mitschnitt.push(b); ein.write(b); });
      ein.on('end', () => aus.end()); aus.on('end', () => ein.end());
      ein.on('error', () => aus.destroy()); aus.on('error', () => ein.destroy());
    });
    await new Promise((r) => weiter.listen(0, '127.0.0.1', r));
    const kind = spawn(exe('psql'), ['-X', '-q', '-A', '-t', '-d',
      `host=127.0.0.1 port=${weiter.address().port} user=${wer} dbname=postgres sslmode=${modus}`,
      '-c', "SELECT 'Hauptstr. 3' AS anschrift"], { env: { ...umg, PGPASSWORD: pw } });
    let ausgabe = '';
    kind.stdout.on('data', (b) => { ausgabe += b; });
    const code = await new Promise((r) => kind.on('close', r));
    await new Promise((r) => weiter.close(r));
    const alles = Buffer.concat(mitschnitt).toString('latin1');
    return { code, ausgabe: ausgabe.trim(), kennwort: alles.includes(pw),
      anweisung: alles.includes("SELECT 'Hauptstr. 3'"), ergebnis: alles.includes('Hauptstr. 3'),
      scram: alles.includes('SCRAM-SHA-256') };
  };
  const klar = await mithoeren('probe_klar', pwKlar, 'disable');
  const scram = await mithoeren('probe_scram', pwScram, 'disable');
  const tls = await mithoeren('probe_scram', pwScram, 'require');
  for (const [n, r] of [['password, ohne TLS', klar], ['scram-sha-256, ohne TLS', scram],
    ['scram-sha-256, mit TLS', tls]]) {
    console.log(`   ${n}: Kennwort ${r.kennwort ? 'lesbar' : 'nicht lesbar'}, Anweisung ${
      r.anweisung ? 'lesbar' : 'nicht lesbar'}, Ergebnis ${r.ergebnis ? 'lesbar' : 'nicht lesbar'}`);
  }
  assert.deepEqual([klar.code, scram.code, tls.code], [0, 0, 0]);
  assert.deepEqual([klar.ausgabe, scram.ausgabe, tls.ausgabe], ['Hauptstr. 3', 'Hauptstr. 3', 'Hauptstr. 3']);
  assert.ok(klar.kennwort && klar.anweisung && klar.ergebnis);
  assert.ok(!scram.kennwort && scram.scram && scram.anweisung && scram.ergebnis);
  assert.ok(!tls.kennwort && !tls.anweisung && !tls.ergebnis);
  ok('K47', 'Mithörer ohne TLS: password zeigt das Kennwort, scram-sha-256 nicht; Anweisung und Ergebnis in beiden Fällen lesbar; mit TLS nichts davon');
} finally {
  stopp();
  fs.rmSync(arbeit, { recursive: true, force: true });
}
console.log('Alle Prüfungen bestanden, Server gestoppt.');
