// Prüfprogramm zu Anlage VII "Zwei Aufgaben außerhalb der Bücherei" (Prüfungen U1 bis U8).
// Aufruf im Ordner über pruefprogramme/:
//   node pruefprogramme/uebertragen.mjs
// Läuft mit PostgreSQL 19 im Programm (PGlite), ohne Server. Die Listings liest es aus
// anlage-ablauf.tex (im Begleitpaket aus listings/anlage-ablauf.tex) und führt sie so aus, wie sie
// gedruckt sind. Vereine, Kurse, Personen und Adressen sind erfunden.
import assert from 'node:assert/strict';

const umgebung = await import('./umgebung.mjs');
const ok = (nr, text) => console.log(`${nr} bestanden: ${text}`);
const tex = umgebung.buchText('anlage-ablauf.tex').replaceAll('\r', '');
const listing = (name) => {
  const m = tex.match(new RegExp(`label=\\{lst:anl-${name}\\}[^\\n]*\\]\\n([\\s\\S]*?)\\\\end\\{lstlisting\\}`));
  assert.ok(m, `Listing ${name} fehlt`);
  return m[1];
};
const { PGlite } = await umgebung.ladePGlite();
const neu = async () => {
  const pg = await PGlite.create();
  const q = async (s, p) => (await pg.query(s, p)).rows;
  const x = (s) => pg.exec(s);
  const n = async (s) => (await pg.query(s)).affectedRows;
  const scheitert = async (s, code) => {
    let f;
    await assert.rejects(pg.query(s), (e) => { f = e; return true; });
    assert.equal(f.code, code, `${s}: ${f.message}`);
    console.log(`   ${code}: ${f.message}`);
  };
  return { pg, q, x, n, scheitert };
};
console.log((await (await PGlite.create()).query('SELECT version() v')).rows[0].v.split(' ').slice(0, 2).join(' '));

// ---------------------------------------------------------------- Aufgabe 1: Raumbuchung
{
  const { pg, q, x, n, scheitert } = await neu();
  await x(listing('raum'));
  await x(`SET timezone = 'Europe/Berlin';
    INSERT INTO raum (name) VALUES ('Saal'), ('Kursraum'), ('Keller');
    INSERT INTO gruppe (name, ansprechperson, telefon) VALUES
      ('Yoga', 'Ida Brandt', '0000 111'), ('Chor', 'Jan Wolf', '0000 222');
    INSERT INTO buchung (raum_id, gruppe_id, beginn, ende)
      VALUES (1, 1, '2026-12-04 18:00', '2026-12-04 20:00');`);
  const buche = (raum, gruppe, von, bis) => `INSERT INTO buchung (raum_id, gruppe_id, beginn, ende)
    VALUES (${raum}, ${gruppe}, '2026-12-04 ${von}', '2026-12-04 ${bis}') RETURNING buchung_id`;

  // U1: V4 (Telefon einmal je Gruppe), V2 (Ende nach Beginn), V1 (keine Überschneidung, Anschluss erlaubt).
  assert.equal(await n("UPDATE gruppe SET telefon = '0000 333' WHERE name = 'Yoga'"), 1);
  assert.deepEqual((await q(`SELECT column_name FROM information_schema.columns
    WHERE table_name = 'buchung' AND column_name IN ('ansprechperson', 'telefon')`)), []);
  await scheitert(buche(2, 2, '20:00', '20:00'), '23514');
  await scheitert(buche(1, 2, '19:00', '21:00'), '23P01');
  const anschluss = (await q(buche(1, 2, '20:00', '22:00')))[0].buchung_id;
  ok('U1', 'Telefon in einer Zeile der Gruppe; Ende = Beginn 23514; Saal 19-21 Uhr 23P01, ab 20 Uhr angenommen');

  // U2: V3 Absage gibt den Raum frei; die Absage zurückzunehmen scheitert, wenn er neu vergeben ist.
  assert.equal(await n("UPDATE buchung SET abgesagt = now() WHERE buchung_id = 1"), 1);
  const ersatz = (await q(buche(1, 2, '18:30', '19:30')))[0].buchung_id;
  await scheitert('UPDATE buchung SET abgesagt = NULL WHERE buchung_id = 1', '23P01');
  assert.equal((await q('SELECT count(*)::int z FROM buchung WHERE raum_id = 1'))[0].z, 3);
  ok('U2', 'nach der Absage Saal 18:30-19:30 Uhr vergeben, abgesagte Buchung bleibt stehen; Absage zurücknehmen 23P01');

  // U3: V5 eine Buchung über die Zeitumstellung dauert eine Stunde.
  const d = (await q(`INSERT INTO buchung (raum_id, gruppe_id, beginn, ende)
    VALUES (3, 1, '2027-03-28 01:30', '2027-03-28 03:30') RETURNING (ende - beginn)::text AS dauer,
    beginn::text, ende::text`))[0];
  assert.deepEqual(d, { dauer: '01:00:00', beginn: '2027-03-28 01:30:00+01', ende: '2027-03-28 03:30:00+02' });
  ok('U3', `28.3.2027 1:30 bis 3:30 Uhr in Europe/Berlin: Dauer ${d.dauer}`);

  // U4: Abfrage freier Räume (Listing), dazu die Buchungen aus dem Text.
  assert.ok(anschluss > 1 && ersatz > anschluss);
  const frei = (await q(listing('raum-frei'))).map((z) => z.name);
  assert.deepEqual(frei, ['Keller', 'Kursraum']);
  ok('U4', `Listing freie Räume, 4.12.2026 18-20 Uhr: ${frei.join(', ')}`);
  await pg.close();
}

// ---------------------------------------------------------------- Aufgabe 2: Kursanmeldung
{
  const { pg, q, x, n, scheitert } = await neu();
  await x(listing('kurs'));
  await x(`INSERT INTO kurs (titel, plaetze) VALUES ('Töpfern', 2), ('Spanisch A1', 12);
    INSERT INTO teilnehmer (name, email) VALUES ('Lea Hahn', 'lea.hahn@example.org'),
      ('Max Ott', 'max.ott@example.org'), ('Nora Pohl', 'nora.pohl@example.org');`);

  // U5: W4 dieselbe Adresse in anderer Schreibweise.
  await scheitert("INSERT INTO teilnehmer (name, email) VALUES ('Lea Hahn', 'Lea.Hahn@example.org')", '23505');
  ok('U5', 'eindeutiger Index über lower(email): dieselbe Adresse mit großem Anfangsbuchstaben 23505');

  // U6: W1 einmal je Kurs ohne Abmeldung, nach Abmeldung erneut; W3 Abmeldung nicht vor Anmeldung.
  const melde = (k, t) => `INSERT INTO anmeldung (kurs_id, teilnehmer_id) VALUES (${k}, ${t})`;
  await x(melde(2, 1));
  await scheitert(melde(2, 1), '23505');
  assert.equal(await n('UPDATE anmeldung SET abgemeldet = now() WHERE kurs_id = 2 AND teilnehmer_id = 1'), 1);
  await x(melde(2, 1));
  await scheitert(`INSERT INTO anmeldung (kurs_id, teilnehmer_id, angemeldet, abgemeldet)
    VALUES (2, 2, '2026-12-04 10:00+01', '2026-12-03 10:00+01')`, '23514');
  assert.equal((await q('SELECT count(*)::int z FROM anmeldung WHERE kurs_id = 2'))[0].z, 2);
  await x('DELETE FROM anmeldung WHERE kurs_id = 2');
  ok('U6', 'zweite offene Anmeldung derselben Person 23505, nach Abmeldung erneut möglich; Abmeldung vor Anmeldung 23514');

  // U7: W2 Platzgrenze im Töpferkurs (2 Plätze).
  await x(melde(1, 1));
  await x(melde(1, 2));
  await scheitert(melde(1, 3), '23514');
  assert.equal(await n('UPDATE anmeldung SET abgemeldet = now() WHERE kurs_id = 1 AND teilnehmer_id = 2'), 1);
  await x(melde(1, 3));
  await scheitert('UPDATE anmeldung SET abgemeldet = NULL WHERE kurs_id = 1 AND teilnehmer_id = 2', '23514');
  ok('U7', 'dritte Anmeldung im Kurs mit 2 Plätzen 23514; nach einer Abmeldung angenommen; Abmeldung zurücknehmen 23514');

  // U8: Abfrage freier Plätze (Listing); count(*) zählt beim Kurs ohne Anmeldung eine Zeile mit;
  // Plätze verringern bewacht der Trigger nicht.
  const frei = async (s) => Object.fromEntries((await q(s)).map((z) => [z.titel, Number(z.frei)]));
  const abfrage = listing('kurs-frei');
  assert.deepEqual(await frei(abfrage), { 'Spanisch A1': 12, Töpfern: 0 });
  assert.deepEqual(await frei(abfrage.replace('count(a.anmeldung_id)', 'count(*)')), { 'Spanisch A1': 11, Töpfern: 0 });
  assert.equal(await n("UPDATE kurs SET plaetze = 1 WHERE titel = 'Töpfern'"), 1);
  assert.deepEqual(await frei(abfrage), { 'Spanisch A1': 12, Töpfern: -1 });
  ok('U8', 'Listing freie Plätze: Spanisch A1 12, Töpfern 0 (mit count(*) wären es 11 beim Sprachkurs); Plätze auf 1 verringert: angenommen, -1 frei');
  await pg.close();
}
// U9 bis U11: Die Fälle aus "Finde den Fehler" und ihre Korrektur unterscheiden.
{
  const pg = await PGlite.create();
  const wert = async (s) => Object.values((await pg.query(s)).rows[0])[0];
  const scheitert = (s) => assert.rejects(pg.exec(s));
  await pg.exec(`CREATE TABLE bestellung_alt (bestellung_id integer PRIMARY KEY, kundenname text,
    produktname text, produktpreis real, menge integer)`);
  await pg.exec("INSERT INTO bestellung_alt VALUES (1, NULL, 'Stift', 0.1, -3)"); // wird angenommen
  assert.equal(await wert('SELECT 0.1::real + 0.2::real = 0.3::real + 0 AND 0.1::float8 + 0.2::float8 = 0.3::float8'), false);
  await pg.exec(`CREATE TABLE kunde (kunde_id integer PRIMARY KEY);
    CREATE TABLE bestellung (bestellung_id integer PRIMARY KEY, kunde_id integer NOT NULL REFERENCES kunde,
      versandkosten numeric(8,2) NOT NULL CHECK (versandkosten >= 0));
    CREATE TABLE position (bestellung_id integer NOT NULL REFERENCES bestellung, nr integer NOT NULL,
      betrag numeric(8,2) NOT NULL, menge integer NOT NULL CHECK (menge > 0), PRIMARY KEY (bestellung_id, nr));
    INSERT INTO kunde VALUES (1);
    INSERT INTO bestellung VALUES (1, 1, 4.90)`);
  await scheitert('INSERT INTO position VALUES (1, 1, 1.00, -3)');
  ok('U9', 'alte Bestelltabelle nimmt Menge -3 ohne Kunde an, Gleitkomma verfehlt 0,3; der Entwurf mit Positionen weist -3 ab');
  await pg.exec('INSERT INTO position VALUES (1, 1, 1.00, 1), (1, 2, 2.00, 1)');
  const falsch = 'SELECT sum(b.versandkosten)::text FROM bestellung b JOIN position p USING (bestellung_id)';
  const richtig = `SELECT sum(b.versandkosten)::text FROM bestellung b
    JOIN (SELECT bestellung_id, sum(betrag) AS waren FROM position GROUP BY bestellung_id) p USING (bestellung_id)`;
  assert.equal(await wert(falsch), '9.80');
  assert.equal(await wert(richtig), '4.90');
  ok('U10', 'Verbund vor dem Summieren zählt die Versandkosten doppelt (9,80 statt 4,90)');
  await pg.exec('CREATE TABLE auftrag (auftrag_id integer PRIMARY KEY, kunde_id integer NOT NULL)');
  await pg.exec('INSERT INTO auftrag VALUES (1, 99)'); // verwaist, wird angenommen
  await pg.exec('DELETE FROM auftrag; ALTER TABLE auftrag ADD FOREIGN KEY (kunde_id) REFERENCES kunde');
  await scheitert('INSERT INTO auftrag VALUES (1, 99)');
  ok('U11', 'ohne Fremdschlüssel entsteht ein verwaister Auftrag, mit ihm nicht');
  await pg.close();
}

await new Promise((r) => setTimeout(r, 200));
process.exit();
