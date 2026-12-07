// Einstiegslabor zu Kapitel 1: eine leere PostgreSQL-19-Datenbank im Programm selbst (PGlite),
// ohne Server und ohne Installation einer Datenbank. Aufruf im Ordner über pruefprogramme/:
//   node pruefprogramme/einstieg.mjs
// Man tippt SQL-Anweisungen; eine Anweisung endet mit einem Semikolon am Zeilenende. Ausgabe:
//   Abfrage            je Zeile die Werte, getrennt durch " | ", leerer Wert als NULL;
//                      ohne Ergebniszeile "(keine Zeile)"
//   Änderung           "(n Zeilen betroffen)", sonst "(ausgeführt)"
//   Fehler             "Fehler <Code>: <Meldung von PostgreSQL>"; die Sitzung läuft weiter
// Zeilen, die mit -- beginnen, sind Kommentare. \q beendet das Programm. Die Datenbank liegt nur
// im Arbeitsspeicher und ist nach dem Beenden wieder leer.
import readline from 'node:readline';

const { PGlite } = await (await import('./umgebung.mjs')).ladePGlite();
const pg = await PGlite.create();
const tty = process.stdin.isTTY;
if (tty) {
  const v = (await pg.query('SHOW server_version')).rows[0].server_version;
  console.log(`Einstiegslabor: PostgreSQL ${v.split(' ')[0]} (PGlite), leere Datenbank. Ende mit \\q`);
}
const wert = (w) => (w === null ? 'NULL' : w instanceof Date ? w.toISOString().slice(0, 10) : String(w));
const ausfuehren = async (anweisung) => {
  try {
    const r = await pg.query(anweisung);
    if (r.fields.length) {
      if (!r.rows.length) console.log('(keine Zeile)');
      for (const z of r.rows) console.log(r.fields.map((f) => wert(z[f.name])).join(' | '));
    } else if (r.affectedRows) {
      console.log(`(${r.affectedRows} ${r.affectedRows === 1 ? 'Zeile' : 'Zeilen'} betroffen)`);
    } else console.log('(ausgeführt)');
  } catch (f) {
    console.log(`Fehler ${f.code || ''}: ${f.message}`);
  }
};

const rl = readline.createInterface({ input: process.stdin, terminal: tty });
const zeigen = () => { if (tty) process.stdout.write(puffer ? '...> ' : 'sql> '); };
let puffer = '';
zeigen();
for await (const zeile of rl) {
  const t = zeile.trim();
  if (t === '\\q') break;
  if (!puffer && (t === '' || t.startsWith('--'))) { zeigen(); continue; }
  puffer += `${zeile}\n`;
  if (t.endsWith(';')) {
    await ausfuehren(puffer);
    puffer = '';
  }
  zeigen();
}
if (puffer.trim()) await ausfuehren(puffer);
await pg.close();
