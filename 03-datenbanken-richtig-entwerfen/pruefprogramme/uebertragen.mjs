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
await new Promise((r) => setTimeout(r, 200));
process.exit();
