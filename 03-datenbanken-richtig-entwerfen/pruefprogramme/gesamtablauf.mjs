// Gesamtablauf (Anlage "Vom leeren System bis zur Wiederherstellung"): ein einziger Lauf an einem
// echten PostgreSQL-Server, vom leeren Cluster über Schema, Rollen, Trigger, Änderungsprotokoll und
// Löschlauf bis zur Sicherung, zum Verlust des Clusters und zur geprüften Wiederherstellung in einem
// neuen Cluster. Prüfungen Z1 bis Z8. Aufruf im Ordner über pruefprogramme/:
//   PGBIN=<Ordner von PostgreSQL 19>/bin node pruefprogramme/gesamtablauf.mjs
// PGBIN (oder PG_BIN): Server-Programme. PG_ARBEIT: Arbeitsordner (Vorgabe: Temp-Ordner).
// PG_PORT: Port der Wegwerf-Cluster (Vorgabe 54313). Beide Cluster sind nur unter 127.0.0.1
// erreichbar und werden am Ende gestoppt und gelöscht. Kennwörter werden zufällig erzeugt und nicht
// ausgegeben. Alle Personen und Daten sind erfunden.
// Die Anweisungen stammen aus buecherei.sql und aus den Listings von Kapitel 11 (Rechte, Zugriff je
// Zeile, Änderungsprotokoll, Löschfrist, Löschkonto, Prüfsumme); current_date ist dort durch den
// festen Tag 4.12.2026 ersetzt, damit der Lauf an jedem Tag dasselbe Ergebnis hat.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const umgebung = await import('./umgebung.mjs');
const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);
const BIN = process.env.PGBIN || process.env.PG_BIN || '';
const exe = (n) => path.join(BIN, process.platform === 'win32' ? `${n}.exe` : n);
if (!BIN || !fs.existsSync(exe('initdb'))) {
  umgebung.ueberspringe(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7', 'Z8'],
    'der Gesamtablauf braucht einen PostgreSQL-Server; keine Server-Programme gefunden (PGBIN)');
  process.exit();
}

const tex = umgebung.kapitelText(11).replaceAll('\r', '');
const listing = (name) => {
  const m = tex.match(new RegExp(`label=\\{lst:k11-${name}\\},float=htb[^\n]*\\]\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`));
  assert.ok(m, `Listing ${name} fehlt`);
  return m[1];
};
const STICHTAG = "DATE '2026-12-04'";
const schema = fs.readFileSync(new URL('./buecherei.sql', import.meta.url), 'utf8');
const TABELLEN = ['werk', 'person', 'werk_person', 'exemplar', 'mitglied', 'ausleihe', 'vormerkung',
  'gebuehr', 'aenderung', 'ausleih_statistik'];
// Je Tabelle Zeilenzahl und Prüfsumme wie in Listing "Zeilenzahl und Prüfsumme einer Tabelle".
const summe = listing('summe').trim().replace(/;$/, '');
const ABGLEICH = TABELLEN.map((t) => `SELECT '${t}', * FROM (${summe.replace('FROM ausleihe x', `FROM ${t} x`)}) s`)
  .join(' UNION ALL ') + ' ORDER BY 1';

const PORT = Number(process.env.PG_PORT || 54313);
const basis = process.env.PG_ARBEIT || fs.mkdtempSync(path.join(os.tmpdir(), 'ablauf-pg-'));
const arbeit = path.join(basis, 'ablauf');
fs.rmSync(arbeit, { recursive: true, force: true });
fs.mkdirSync(path.join(arbeit, 'sicherung'), { recursive: true });
const umg = { ...process.env, PGCLIENTENCODING: 'UTF8', LC_MESSAGES: 'C', PGHOST: '127.0.0.1',
  PGPORT: String(PORT), PGUSER: 'postgres', PGTZ: 'Europe/Berlin', PGDATESTYLE: 'ISO, YMD' };
for (const v of ['PGPASSWORD', 'PGDATABASE', 'PGSERVICE', 'PGPASSFILE']) delete umg[v];
const lauf = (prog, args, extra = {}) => {
  const r = spawnSync(exe(prog), args, { encoding: 'utf8', env: { ...umg, ...extra }, maxBuffer: 1 << 26,
    ...(prog === 'pg_ctl' ? { stdio: 'ignore' } : {}) });
  return { code: r.status, aus: (r.stdout || '').trim(), fehler: (r.stderr || '').trim() };
};
const muss = (prog, args, extra) => {
  const r = lauf(prog, args, extra);
  assert.equal(r.code, 0, `${prog} ${args.join(' ')}: ${r.fehler}`);
  return r.aus;
};
const psql = ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'];
const sql = (dbn, s) => muss('psql', [...psql, '-d', dbn, '-c', s]);
const skript = (dbn, text) => {
  const f = path.join(arbeit, 'eingabe.sql');
  fs.writeFileSync(f, text);
  muss('psql', [...psql, '-d', dbn, '-f', f]);
};
// Anmeldung als Rolle mit Kennwort (scram-sha-256 über TCP).
const kennwort = {};
const als = (rolle, s) => lauf('psql', [...psql, '-w', '-U', rolle, '-d', 'bib', '-c', s],
  { PGPASSWORD: kennwort[rolle] });
const alsMuss = (rolle, s) => {
  const r = als(rolle, s);
  assert.equal(r.code, 0, `${rolle}: ${r.fehler}`);
  return r.aus;
};
const abgewiesen = (rolle, s, muster) => {
  const r = als(rolle, s);
  assert.notEqual(r.code, 0, `${rolle} hätte abgewiesen werden müssen: ${s}`);
  assert.match(r.fehler, muster);
  return r.fehler.split(/\r?\n/).find((z) => /ERROR/.test(z)).replace(/^.*?ERROR:\s*/, '');
};
let laufend = null;
const start = (dir) => {
  const r = lauf('pg_ctl', ['-D', dir, '-l', `${dir}.log`, '-w', '-o',
    `-p ${PORT} -c listen_addresses=127.0.0.1`, 'start']);
  assert.equal(r.code, 0, 'Serverstart fehlgeschlagen, siehe Serverprotokoll');
  laufend = dir;
};
const stopp = () => {
  if (laufend) lauf('pg_ctl', ['-D', laufend, '-m', 'fast', '-w', 'stop']);
  laufend = null;
};
const neuerCluster = (name) => {
  const dir = path.join(arbeit, name);
  muss('initdb', ['-D', dir, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  fs.appendFileSync(path.join(dir, 'postgresql.conf'), "\npassword_encryption = 'scram-sha-256'\n");
  return dir;
};
const anmeldungMitKennwort = (dir) => {
  const hba = path.join(dir, 'pg_hba.conf');
  fs.writeFileSync(hba, 'host all bib_programm,bib_loeschlauf 127.0.0.1/32 scram-sha-256\n'
    + fs.readFileSync(hba, 'utf8'));
};
const zahl = (dbn, s) => Number(sql(dbn, s));

try {
  // Z1: leerer Cluster, Datenbank, Schema der Bücherei.
  const alt = neuerCluster('alt');
  anmeldungMitKennwort(alt);
  start(alt);
  const version = sql('postgres', 'SHOW server_version').split(' ')[0];
  console.log(`Server: PostgreSQL ${version}`);
  assert.equal(sql('postgres', "SELECT count(*) FROM pg_roles WHERE rolname LIKE 'bib\\_%'"), '0');
  muss('createdb', ['bib']);
  skript('bib', schema);
  assert.equal(zahl('bib', "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'"), 8);
  assert.equal(sql('bib', "SELECT string_agg(tgname, ',' ORDER BY tgname) FROM pg_trigger WHERE NOT tgisinternal"),
    'ausleihe_frist,ausleihe_grenze');
  ok('Z1', `leerer Cluster (PostgreSQL ${version}), Datenbank bib, buecherei.sql: 8 Tabellen, 2 Trigger`);

  // Z2: Rollen und Rechte (Listing Rechte), Eigentum an allen Tabellen, Anmeldung mit Kennwort.
  skript('bib', `${listing('rechte')}
    ${TABELLEN.slice(0, 8).map((t) => `ALTER TABLE ${t} OWNER TO bib_besitzer;`).join('\n')}`);
  kennwort.bib_programm = randomBytes(18).toString('base64url');
  sql('postgres', `ALTER ROLE bib_programm PASSWORD '${kennwort.bib_programm}'`);
  skript('bib', `INSERT INTO werk (titel, jahr) VALUES ('Der Garten', 2019), ('Das Meer', 2021),
      ('Der Berg', 2015), ('Die Brücke', 2020), ('Der Wald', 2018), ('Das Feld', 2022), ('Der Fluss', 2017);
    INSERT INTO exemplar (werk_id, signatur) SELECT werk_id, 'S-' || werk_id FROM werk ORDER BY werk_id;
    INSERT INTO mitglied (name, anschrift, eintritt) VALUES ('Ada Berg', 'Hauptstr. 3', '2025-01-10'),
      ('Ben Roth', 'Am Markt 1', '2025-03-02'), ('Cem Kaya', 'Ringweg 7', '2025-02-15');
    INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe) VALUES
      (1, 1, '2025-10-01', '2025-10-29', '2025-10-20'),
      (3, 1, '2026-09-01', '2026-09-29', '2026-10-05'),
      (2, 2, '2026-11-01', '2026-11-29', NULL),
      (4, 3, '2025-11-03', '2025-12-01', '2025-11-30');
    INSERT INTO gebuehr (ausleihe_id, betrag, entstanden, bezahlt) VALUES
      (2, 1.50, '2026-10-05', NULL), (4, 0.50, '2025-11-30', '2025-11-30');`);
  assert.equal(alsMuss('bib_programm', 'SELECT current_user'), 'bib_programm');
  assert.notEqual(lauf('psql', [...psql, '-w', '-U', 'bib_programm', '-d', 'bib', '-c', 'SELECT 1'],
    { PGPASSWORD: 'falsch' }).code, 0);
  const z2 = [abgewiesen('bib_programm', 'DELETE FROM mitglied WHERE mitglied_id = 3', /permission denied/),
    abgewiesen('bib_programm', 'DROP TABLE ausleihe', /must be owner/)];
  console.log(`   bib_programm: ${z2.join('; ')}`);
  ok('Z2', 'Rollen nach Listing Rechte; bib_programm meldet sich mit Kennwort an, löscht keine Mitglieder und ändert das Schema nicht');

  // Z3: Die Trigger und Regeln greifen für das Programm wie in Kapitel 7.
  const leihe = (ex, von) => `INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig)
    VALUES (${ex}, 2, '${von}', DATE '${von}' + 28)`;
  for (const ex of [1, 4, 5, 6]) alsMuss('bib_programm', leihe(ex, '2026-12-01'));
  assert.equal(zahl('bib', 'SELECT count(*) FROM ausleihe WHERE mitglied_id = 2 AND rueckgabe IS NULL'), 5);
  const z3 = [abgewiesen('bib_programm', leihe(7, '2026-12-01'), /fünf offene Ausleihen/),
    abgewiesen('bib_programm', `INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig)
      VALUES (7, 1, '2026-12-01', '2026-12-15')`, /Frist bei Beginn/),
    abgewiesen('bib_programm', `INSERT INTO ausleihe (exemplar_id, mitglied_id, von, faellig, rueckgabe)
      VALUES (3, 3, '2026-09-10', '2026-10-08', '2026-09-20')`, /exclusion constraint/)];
  console.log(`   abgewiesen: ${z3.join('; ')}`);
  ok('Z3', 'als bib_programm: sechste offene Ausleihe (R2), falsche Frist (R3) und überlappender Nachtrag (S5) abgewiesen');

  // Z4: Änderungsprotokoll (Listing Protokoll); das Programm schreibt hinein, kann es aber nicht lesen.
  skript('bib', listing('protokoll'));
  alsMuss('bib_programm', "UPDATE ausleihe SET rueckgabe = '2026-12-03' WHERE ausleihe_id = 3");
  abgewiesen('bib_programm', 'SELECT * FROM aenderung', /permission denied/);
  abgewiesen('bib_programm', 'ALTER TABLE ausleihe DISABLE TRIGGER ausleihe_protokoll', /must be owner/);
  assert.equal(sql('bib', "SELECT anmeldung || '|' || vorgang || '|' || schluessel FROM aenderung"),
    'bib_programm|UPDATE|3');
  ok('Z4', 'Listing Protokoll: Rückgabe mit Anmeldung bib_programm festgehalten; Programm kann das Protokoll weder lesen noch den Trigger abschalten');

  // Z5: Zeilenschutz und Löschlauf mit eigenem Konto (Listings Zugriff je Zeile, Frist, Löschkonto).
  const frist = listing('frist').replaceAll('current_date', STICHTAG);
  const [anlage] = frist.split(/\n(?=BEGIN;)/);
  skript('bib', `${listing('rls')}\n${anlage}\nALTER TABLE ausleih_statistik OWNER TO bib_besitzer;\n`
    + listing('loeschkonto').replaceAll('current_date', STICHTAG));
  kennwort.bib_loeschlauf = randomBytes(18).toString('base64url');
  sql('postgres', `ALTER ROLE bib_loeschlauf PASSWORD '${kennwort.bib_loeschlauf}'`);
  abgewiesen('bib_loeschlauf', 'SELECT * FROM ausleihe', /permission denied/);
  abgewiesen('bib_loeschlauf', 'DELETE FROM gebuehr', /permission denied/);
  // eine ältere Sicherung von vor dem Löschlauf, für die Probe in Z8
  const vorher = path.join(arbeit, 'vor-dem-loeschlauf.dump');
  muss('pg_dump', ['-Fc', '-f', vorher, 'bib']);
  const f = path.join(arbeit, 'loeschlauf.sql');
  fs.writeFileSync(f, 'SELECT loesche_abgelaufene();\n');
  const r5 = lauf('psql', [...psql, '-w', '-U', 'bib_loeschlauf', '-d', 'bib', '-f', f],
    { PGPASSWORD: kennwort.bib_loeschlauf });
  assert.equal(r5.code, 0, r5.fehler);
  assert.equal(sql('bib', 'SELECT string_agg(ausleihe_id::text, \',\' ORDER BY ausleihe_id) FROM ausleihe'), '2,3,5,6,7,8');
  assert.equal(sql('bib', 'SELECT string_agg(ausleihe_id::text, \',\') FROM gebuehr'), '2');
  assert.equal(sql('bib', 'SELECT sum(anzahl) FROM ausleih_statistik'), '2');
  assert.equal(sql('bib', "SELECT string_agg(anmeldung || ':' || vorgang || ':' || schluessel, ',' ORDER BY anmeldung DESC, schluessel) FROM aenderung"),
    'bib_programm:UPDATE:3,bib_loeschlauf:DELETE:1,bib_loeschlauf:DELETE:4');
  ok('Z5', 'Löschlauf als bib_loeschlauf: Ausleihen 1 und 4 und die bezahlte Gebühr gelöscht, Statistik 2, offene Gebühr bleibt; das Protokoll nennt beide Löschungen mit Anmeldung');

  // Z6: Sicherung: Rollen, Datenbank und Konfiguration; Sollwerte festhalten.
  const sicherung = path.join(arbeit, 'sicherung');
  const dump = path.join(sicherung, 'bib.dump');
  const rollen = path.join(sicherung, 'rollen.sql');
  muss('pg_dump', ['-Fc', '-f', dump, 'bib']);
  muss('pg_dumpall', ['--globals-only', '-f', rollen]);
  fs.copyFileSync(path.join(alt, 'pg_hba.conf'), path.join(sicherung, 'pg_hba.conf'));
  const soll = sql('bib', ABGLEICH);
  const folge = Number(sql('bib', "SELECT pg_sequence_last_value('ausleihe_ausleihe_id_seq')"));
  assert.equal(folge, 11); // 8 Ausleihen eingefügt, 3 Nummern von abgewiesenen Einfügungen in Z3 verbraucht
  const sollZeilen = soll.split(/\r?\n/).map((z) => z.split('|').slice(0, 2).join(' '));
  assert.equal(soll.split(/\r?\n/).length, TABELLEN.length);
  assert.ok(fs.readFileSync(rollen, 'utf8').includes('SCRAM-SHA-256$'));
  ok('Z6', `pg_dump -Fc, pg_dumpall --globals-only und pg_hba.conf gesichert; Sollwerte für ${TABELLEN.length} Tabellen (Zeilen: ${sollZeilen.join(', ')})`);

  // Z7: Verlust des Clusters; neuer, leerer Cluster; ohne Rollen scheitert das Zurückspielen.
  stopp();
  fs.rmSync(alt, { recursive: true, force: true });
  const neu = neuerCluster('neu');
  start(neu);
  muss('createdb', ['-T', 'template0', 'bib']);
  const ohne = lauf('pg_restore', ['--exit-on-error', '--single-transaction', '-d', 'bib', dump]);
  assert.notEqual(ohne.code, 0);
  assert.match(ohne.fehler, /role "bib_\w+" does not exist/);
  assert.equal(sql('bib', "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'"), '0');
  console.log(`   ohne Rollen: ${ohne.fehler.split(/\r?\n/).find((z) => z.includes('does not exist')).replace(/^.*?ERROR:\s*/, '')}`);
  const g = lauf('psql', ['-X', '-q', '-d', 'postgres', '-f', rollen]);
  const fehlerRollen = g.fehler.split(/\r?\n/).filter((z) => /ERROR/.test(z));
  assert.ok(fehlerRollen.every((z) => /role "postgres" already exists/.test(z)), g.fehler);
  console.log(`   Rollen eingespielt; erwartete Meldung: ${fehlerRollen.length ? fehlerRollen[0].replace(/^.*?ERROR:\s*/, '') : 'keine'}`);
  ok('Z7', 'Cluster gelöscht; im neuen Cluster scheitert pg_restore ohne Rollen und hinterlässt nichts (--single-transaction); Rollen aus pg_dumpall eingespielt');

  // Z8: Wiederherstellung und Probe: Inhalt, Rechte, Anmeldung, Trigger, Protokoll, Zeilenschutz.
  fs.copyFileSync(path.join(sicherung, 'pg_hba.conf'), path.join(neu, 'pg_hba.conf'));
  sql('postgres', 'SELECT pg_reload_conf()');
  muss('pg_restore', ['--exit-on-error', '--single-transaction', '-d', 'bib', dump]);
  assert.equal(sql('bib', ABGLEICH), soll);
  assert.equal(alsMuss('bib_programm', 'SELECT current_user'), 'bib_programm'); // altes Kennwort gilt
  abgewiesen('bib_programm', 'DELETE FROM mitglied WHERE mitglied_id = 3', /permission denied/);
  // Ben Roth hat nach Z4 vier offene Ausleihen: die fünfte gelingt, die sechste nicht.
  const neueId = alsMuss('bib_programm', `${leihe(2, '2026-12-04')} RETURNING ausleihe_id`);
  assert.equal(Number(neueId), folge + 1); // die Nummernfolge setzt fort, wo sie beim Sichern stand
  abgewiesen('bib_programm', leihe(7, '2026-12-04'), /fünf offene Ausleihen/);
  abgewiesen('bib_programm', 'SELECT * FROM aenderung', /permission denied/);
  assert.equal(sql('bib', "SELECT string_agg(vorgang || ':' || schluessel, ',' ORDER BY aenderung_id) FROM aenderung WHERE anmeldung = 'bib_programm'"),
    `UPDATE:3,INSERT:${neueId}`);
  assert.equal(alsMuss('bib_loeschlauf', 'SELECT loesche_abgelaufene()'), '0'); // nach dem Zurückspielen erneut
  // Die ältere Sicherung bringt die gelöschten Ausleihen zurück; vor der Freigabe läuft der Löschlauf wieder.
  muss('createdb', ['-T', 'template0', 'bib_alt']);
  muss('pg_restore', ['--exit-on-error', '--single-transaction', '-d', 'bib_alt', vorher]);
  const geloescht = 'SELECT count(*) FROM ausleihe WHERE ausleihe_id IN (1, 4)';
  assert.equal(zahl('bib_alt', geloescht), 2);
  const r8 = lauf('psql', [...psql, '-w', '-U', 'bib_loeschlauf', '-d', 'bib_alt', '-c', 'SELECT loesche_abgelaufene()'],
    { PGPASSWORD: kennwort.bib_loeschlauf });
  assert.equal(r8.code, 0, r8.fehler);
  assert.equal(r8.aus, '2');
  assert.equal(zahl('bib_alt', geloescht), 0);
  ok('Z8', `im neuen Cluster: alle Tabellen mit gleichen Zeilenzahlen und Prüfsummen; altes Kennwort, Rechte, Trigger R2, Protokoll und Zeilenschutz wirken wie vorher; die neue Ausleihe erhält Nummer ${neueId}, wie im alten Cluster; eine ältere Sicherung bringt gelöschte Ausleihen zurück, der Löschlauf entfernt sie erneut`);

  // Z9: Namensmigration aus Kapitel 10 auf dem vollständigen Schema; danach wirken Regeln und Rechte weiter.
  skript('bib', `ALTER TABLE mitglied ADD COLUMN vorname text, ADD COLUMN nachname text;
    UPDATE mitglied SET vorname = split_part(name, ' ', 1), nachname = split_part(name, ' ', 2);
    ALTER TABLE mitglied ALTER COLUMN name DROP NOT NULL;
    ALTER TABLE mitglied DROP COLUMN name;
    GRANT SELECT (vorname, nachname) ON mitglied TO bib_bericht;`);
  const offen = () => zahl('bib', 'SELECT count(*) FROM ausleihe WHERE mitglied_id = 2 AND rueckgabe IS NULL');
  assert.equal(offen(), 5);
  abgewiesen('bib_programm', leihe(7, '2026-12-05'), /fünf offene Ausleihen/);
  alsMuss('bib_programm', "UPDATE ausleihe SET rueckgabe = '2026-12-05' WHERE exemplar_id = 4 AND mitglied_id = 2 AND rueckgabe IS NULL");
  assert.equal(offen(), 4);
  const frei = zahl('bib', `SELECT min(e.exemplar_id) FROM exemplar e WHERE NOT e.praesenz AND NOT EXISTS (
    SELECT 1 FROM ausleihe a WHERE a.exemplar_id = e.exemplar_id AND (a.rueckgabe IS NULL OR a.rueckgabe >= DATE '2026-12-05'))`);
  alsMuss('bib_programm', leihe(frei, '2026-12-05'));
  assert.equal(offen(), 5);
  assert.equal(sql('bib', "SET ROLE bib_bericht; SELECT count(*) FROM (SELECT mitglied_id, nachname FROM mitglied) x"), '3');
  assert.equal(alsMuss('bib_loeschlauf', 'SELECT loesche_abgelaufene()'), '0');
  ok('Z9', 'Namensmigration auf dem vollständigen Schema: Ausleihen und R2 wirken ohne die Spalte name, Bericht und Löschlauf laufen weiter');
} finally {
  stopp();
  fs.rmSync(arbeit, { recursive: true, force: true });
}
console.log('Gesamtablauf bestanden, Server gestoppt.');
