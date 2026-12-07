// Startet alle Prüfprogramme nacheinander, zählt bestandene, übersprungene und gescheiterte
// Prüfungen getrennt und schreibt je Programm ein Protokoll.
//
// Aufruf (im Ordner über pruefprogramme/, also im Buch-Repo "manuskript", im Begleitpaket dessen
// Hauptordner):
//   node pruefprogramme/alle-pruefungen.mjs [--protokolle <ordner>] [nummer ...]
// Nummer 1 bis 12: kapitel-NN.mjs; 13: gesamtablauf.mjs; 14: uebertragen.mjs.
// Umgebung:
//   PGBIN       Ordner mit initdb, pg_ctl, psql, pg_dump ... eines PostgreSQL (empfohlen: 19).
//               Fehlt er, laufen nur die Teile ohne Server; alle anderen Prüfungen werden als
//               "übersprungen" gezählt, nicht als bestanden.
//   PGLITE_DIR  Ordner von PGlite 0.6.1 (dist), falls nicht unter vendor/pglite.
//   OPENSSL     openssl-Programm für Kapitel 11 (sonst aus dem Suchpfad).
// Exitcode: 0 alle Prüfungen bestanden und keine übersprungen; 2 alle ausgeführten bestanden, aber
// mindestens eine übersprungen; 1 mindestens ein Programm gescheitert.
// Jeder Server ist ein eigener Wegwerf-Cluster unter einem Arbeitsordner im Temp-Verzeichnis, nur
// unter 127.0.0.1 erreichbar, und wird am Ende des Programms gestoppt.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
const wurzel = path.dirname(hier);
const args = process.argv.slice(2);
let protokolle = hier;
const auswahl = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--protokolle') { protokolle = path.resolve(args[i + 1]); i += 1; } else auswahl.push(args[i].padStart(2, '0'));
}
// 13 und 14 sind die Programme zu den Anlagen VI (Gesamtablauf) und VII (Aufgaben zum Übertragen).
const weitere = { 13: 'gesamtablauf.mjs', 14: 'uebertragen.mjs' };
const datei = (n) => weitere[n] || `kapitel-${n}.mjs`;
const nummern = (auswahl.length ? auswahl : ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14'])
  .filter((n) => existsSync(path.join(hier, datei(n))));
const name = (n) => datei(n).replace('.mjs', '');

const bin = process.env.PGBIN || process.env.PG_BIN || '';
const exe = (p) => path.join(bin, process.platform === 'win32' ? `${p}.exe` : p);
const serverDa = bin && existsSync(exe('initdb'));
const serverVersion = serverDa
  ? (spawnSync(exe('postgres'), ['--version'], { encoding: 'utf8' }).stdout || '').trim().replace(/^postgres \(PostgreSQL\) /, 'PostgreSQL ')
  : 'kein Server (PGBIN nicht gesetzt oder ohne initdb)';
const heute = new Date();
const datum = `${heute.getDate()}.${heute.getMonth() + 1}.${heute.getFullYear()}`;
mkdirSync(protokolle, { recursive: true });
const arbeit = mkdtempSync(path.join(os.tmpdir(), 'buch-pruefung-'));

// Persönliche Pfade und Rechnernamen nicht ins Protokoll schreiben.
const ersetzen = [[arbeit, '<arbeit>'], [bin, '<pgbin>'], [wurzel, '<paket>'], [os.tmpdir(), '<temp>'],
  [os.homedir(), '<home>'], [os.hostname(), '<rechner>'], [os.userInfo().username, '<benutzer>']]
  .filter(([w]) => w && w.length > 2)
  .flatMap(([w, e]) => [[w, e], [w.replaceAll('\\', '/'), e], [w.replaceAll('\\', '\\\\'), e],
    [encodeURI(w.replaceAll('\\', '/')), e]]);
const bereinigt = (text) => ersetzen.reduce((t, [w, e]) => t.split(w).join(e), text);

const laufen = (n) => new Promise((fertig) => {
  const ordner = path.join(arbeit, n);
  mkdirSync(ordner, { recursive: true });
  const umgebung = {
    ...process.env, TEMP: ordner, TMP: ordner, TMPDIR: ordner, PGTMP: ordner,
    PG01_DIR: path.join(ordner, 'c'), PG07_DIR: path.join(ordner, 'c'), PG10_DIR: path.join(ordner, 'c'),
    PG_ARBEIT: path.join(ordner, 'c'), PGDATEN: path.join(ordner, 'cluster'),
    PG01_PORT: '54401', PG05_PORT: '54405', PG07_PORT: '54407', PGPORT_TEST: '54409',
    PG10_PORT: '54410', PG_PORT: String(54400 + Number(n)),
  };
  if (serverDa) { umgebung.PGBIN = bin; umgebung.PG_BIN = bin; } else {
    for (const v of ['PGBIN', 'PG_BIN', 'PG16_BIN']) delete umgebung[v];
  }
  const beginn = Date.now();
  const kind = spawn(process.execPath, [path.join(hier, datei(n))], { cwd: wurzel, env: umgebung });
  let text = '';
  kind.stdout.on('data', (b) => { text += b; });
  kind.stderr.on('data', (b) => { text += b; });
  kind.on('close', (code) => fertig({ code, text: bereinigt(text.replaceAll('\r\n', '\n')), sekunden: (Date.now() - beginn) / 1000 }));
});

const ergebnisse = [];
for (const n of nummern) {
  process.stdout.write(`${name(n)} ... `);
  const r = await laufen(n);
  const bestanden = new Set([...r.text.matchAll(/^(\S+) bestanden:/gm)].map((m) => m[1]));
  const uebersprungen = new Set([...r.text.matchAll(/^(\S+) übersprungen:/gm)].map((m) => m[1])
    .filter((id) => !bestanden.has(id)));
  const status = r.code === 0 && uebersprungen.size === 0 ? 'BESTANDEN'
    : (r.code === 2 || r.code === 0) ? 'BESTANDEN MIT ÜBERSPRUNGENEN' : `GESCHEITERT (Exitcode ${r.code})`;
  ergebnisse.push({ n, code: r.code, bestanden: bestanden.size, uebersprungen: [...uebersprungen], status });
  console.log(`${status}: ${bestanden.size} bestanden, ${uebersprungen.size} übersprungen (${r.sekunden.toFixed(0)} s)`);
  // Protokoll: neuer Schlusslauf; frühere Abschnitte wie "==== Messlauf" (Quelle gedruckter
  // Messwerte) oder "==== Gegenprobe" (andere Server-Version) bleiben dahinter erhalten.
  const ziel = path.join(protokolle, `${name(n)}-ausgabe.txt`);
  let messlauf = '';
  if (existsSync(ziel)) {
    const alt = readFileSync(ziel, 'utf8').replaceAll('\r\n', '\n');
    const i = alt.search(/^==== (?!Schlusslauf|Ergebnis)/m);
    if (i >= 0) messlauf = `\n${alt.slice(i)}`;
  }
  const kopf = `==== Schlusslauf vom ${datum} (Server: ${serverVersion}; Node.js ${process.version}) ====\n`
    + `==== Ergebnis: ${status}; ${bestanden.size} bestanden, ${uebersprungen.size} übersprungen ====\n`;
  writeFileSync(ziel, kopf + r.text.replace(/\n*$/, '\n') + messlauf);
}
rmSync(arbeit, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });

const summe = (f) => ergebnisse.reduce((s, e) => s + f(e), 0);
const gescheitert = ergebnisse.filter((e) => e.status.startsWith('GESCHEITERT'));
const uebersprungenGesamt = summe((e) => e.uebersprungen.length);
const gesamt = gescheitert.length ? 'GESCHEITERT' : uebersprungenGesamt ? 'BESTANDEN MIT ÜBERSPRUNGENEN' : 'BESTANDEN';
const zeilen = [
  `Schlusslauf vom ${datum}; Server: ${serverVersion}; Node.js ${process.version}`,
  '',
  'Programm             bestanden  übersprungen  Ergebnis',
  ...ergebnisse.map((e) => `${name(e.n).padEnd(20)} ${String(e.bestanden).padStart(9)}  ${String(e.uebersprungen.length).padStart(12)}  ${e.status}`
    + (e.uebersprungen.length ? `\n${' '.repeat(22)}übersprungen: ${e.uebersprungen.join(', ')}` : '')),
  `${'zusammen'.padEnd(20)} ${String(summe((e) => e.bestanden)).padStart(9)}  ${String(uebersprungenGesamt).padStart(12)}  ${gesamt}`,
  '',
  'Bestanden zählt nur ausgeführte Prüfungen. Übersprungene Prüfungen gelten nicht als bestanden.',
];
writeFileSync(path.join(protokolle, 'zusammenfassung.txt'), zeilen.join('\n') + '\n');
console.log(`\n${zeilen.join('\n')}`);
process.exitCode = gescheitert.length ? 1 : uebersprungenGesamt ? 2 : 0;
