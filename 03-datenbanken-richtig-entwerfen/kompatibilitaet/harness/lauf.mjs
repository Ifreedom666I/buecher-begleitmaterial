// Wiederholbarer Versionslauf der Prüfprogramme.
//   node harness/lauf.mjs --pgbin <bin> --version 16 --transport server|pglite
//        --programme <pruefprogramme> --pglite <dist von PGlite 0.6.1> --arbeit <leerer Ordner>
//        --ausgabe <Protokolldatei> [--port 55000] [nummer ...]
// transport "pglite": wie im Buch (PGlite-Teile auf PGlite, Serverteile auf PGBIN).
// transport "server": auch die PGlite-Teile gegen Server aus PGBIN (harness/pglite-ersatz).
// Nummern 1 bis 12: kapitel-NN.mjs; 13: gesamtablauf.mjs; 14: uebertragen.mjs.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { legeVorlageAn } from './vorlage.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const wahl = {}; const auswahl = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 1) {
  if (args[i].startsWith('--')) wahl[args[i].slice(2)] = args[++i]; else auswahl.push(args[i].padStart(2, '0'));
}
for (const n of ['pgbin', 'version', 'transport', 'programme', 'pglite', 'arbeit', 'ausgabe']) {
  if (!wahl[n]) { console.error(`--${n} fehlt`); process.exit(1); }
}
const bin = path.resolve(wahl.pgbin);
const programme = path.resolve(wahl.programme);
const pglite = path.resolve(wahl.pglite);
const arbeit = path.resolve(wahl.arbeit);
const basisPort = Number(wahl.port || 55000);
const exe = (n) => path.join(bin, process.platform === 'win32' ? `${n}.exe` : n);
const openssl = process.env.OPENSSL || 'openssl';
mkdirSync(arbeit, { recursive: true });

const serverVersion = spawnSync(exe('postgres'), ['--version'], { encoding: 'utf8' }).stdout.trim()
  .replace(/^postgres \(PostgreSQL\) /, '');
if (serverVersion.split('.')[0] !== wahl.version) {
  console.error(`PGBIN enthält ${serverVersion}, verlangt ist ${wahl.version}`); process.exit(1);
}

const vorlage = path.join(arbeit, 'vorlage');
if (wahl.transport === 'server') legeVorlageAn(bin, wahl.version, vorlage);

const datei = (n) => ({ 13: 'gesamtablauf.mjs', 14: 'uebertragen.mjs' }[n] || `kapitel-${n}.mjs`);
const nummern = (auswahl.length ? auswahl : Array.from({ length: 14 }, (_, i) => String(i + 1).padStart(2, '0')))
  .filter((n) => existsSync(path.join(programme, datei(n))));

// Persönliche Pfade und Rechnernamen nicht ins Protokoll schreiben.
const ersetzen = [[arbeit, '<arbeit>'], [bin, '<pgbin>'], [pglite, '<pglite>'], [path.dirname(programme), '<paket>'],
  [hier, '<harness>'], [os.tmpdir(), '<temp>'], [os.homedir(), '<home>'], [os.hostname(), '<rechner>'],
  [os.userInfo().username, '<benutzer>']]
  .flatMap(([w, e]) => [[w, e], [w.replaceAll('\\', '/'), e], [w.replaceAll('\\', '\\\\'), e],
    [encodeURI(w.replaceAll('\\', '/')), e]]);
const bereinigt = (t) => ersetzen.reduce((s, [w, e]) => s.split(w).join(e), t);

const laufen = (n) => new Promise((fertig) => {
  const ordner = path.join(arbeit, n);
  rmSync(ordner, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  mkdirSync(ordner, { recursive: true });
  const nr = Number(n);
  const umgebung = {
    ...process.env, TEMP: ordner, TMP: ordner, TMPDIR: ordner, PGTMP: ordner,
    PG01_DIR: path.join(ordner, 'c'), PG07_DIR: path.join(ordner, 'c'), PG10_DIR: path.join(ordner, 'c'),
    PG_ARBEIT: path.join(ordner, 'c'), PGDATEN: path.join(ordner, 'cluster'),
    PG01_PORT: String(basisPort + 1), PG05_PORT: String(basisPort + 5), PG07_PORT: String(basisPort + 7),
    PGPORT_TEST: String(basisPort + 9), PG10_PORT: String(basisPort + 10), PG_PORT: String(basisPort + 20 + nr),
    PGBIN: bin, PG_BIN: bin, OPENSSL: openssl, PGLITE_DIR: pglite,
  };
  delete umgebung.PG16_BIN;
  if (wahl.transport === 'server') {
    Object.assign(umgebung, {
      PGLITE_DIR: path.join(hier, 'pglite-ersatz'), ECHT_PGLITE_DIR: pglite, KOMPAT_VORLAGE: vorlage,
      KOMPAT_INSTANZEN: path.join(ordner, 'i'), KOMPAT_PORT: String(basisPort + 40),
    });
  }
  const beginn = Date.now();
  const kind = spawn(process.execPath, [path.join(programme, datei(n))], { cwd: path.dirname(programme), env: umgebung });
  let text = '';
  kind.stdout.on('data', (b) => { text += b; });
  kind.stderr.on('data', (b) => { text += b; });
  const frist = setTimeout(() => { text += '\nHARNESS: Zeitüberschreitung, Programm abgebrochen\n'; kind.kill(); }, 900000);
  kind.on('close', (code) => {
    clearTimeout(frist);
    fertig({ code, text: bereinigt(text.replaceAll('\r\n', '\n')), sekunden: (Date.now() - beginn) / 1000 });
  });
});

const heute = new Date();
const kopf = [
  `Versionslauf vom ${heute.getDate()}.${heute.getMonth() + 1}.${heute.getFullYear()}`,
  `Server (PGBIN): PostgreSQL ${serverVersion}`,
  `PGlite-Teile: ${wahl.transport === 'server' ? 'Ersatz (harness/pglite-ersatz) gegen diesen Server' : 'PGlite 0.6.1 (PostgreSQL 19.0)'}`,
  `Node.js ${process.version}, SQLite ${process.versions.sqlite}; ${os.type()} ${os.release()}, ${process.arch}`,
  '',
];
const teile = []; const zeilen = [];
for (const n of nummern) {
  process.stdout.write(`${datei(n)} ... `);
  const r = await laufen(n);
  const ids = (art) => [...new Set([...r.text.matchAll(new RegExp(`^(\\S+) ${art}:`, 'gm'))].map((m) => m[1]))];
  const b = ids('bestanden'); const u = ids('übersprungen').filter((i) => !b.includes(i));
  const z = `${datei(n).padEnd(20)} Exitcode ${r.code}; ${b.length} bestanden, ${u.length} übersprungen; zuletzt bestanden: ${b.at(-1) || '-'} (${r.sekunden.toFixed(0)} s)`;
  console.log(z);
  zeilen.push(z);
  teile.push(`==== ${datei(n)} (Exitcode ${r.code}) ====\n${r.text.replace(/\n*$/, '\n')}`);
  writeFileSync(path.resolve(wahl.ausgabe), [...kopf, ...zeilen, '', ...teile].join('\n'));
}
