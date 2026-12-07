// Zählt je Version die Prüfungen aus den Protokollen und schreibt protokolle/pruefungen.md.
//   node harness/auswerten.mjs <ordner protokolle>
// Dateinamen: 19-pglite.txt (Bezug), <v>-server.txt (Programme unverändert),
// <v>-angepasst*.txt (angepasste Kopien, siehe anpassen.mjs; spätere Datei gewinnt je Programm).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ordner = process.argv[2];
const lies = (datei) => {
  const t = readFileSync(path.join(ordner, datei), 'utf8').replaceAll('\r\n', '\n');
  const programme = new Map();
  for (const teil of t.split(/^(?===== \S+ \(Exitcode)/m).slice(1)) {
    const [, name, code] = teil.match(/^==== (\S+) \(Exitcode (\d+)\)/);
    const ids = (art) => new Set([...teil.matchAll(new RegExp(`^([A-Z]\\d+) ${art}:`, 'gm'))].map((m) => m[1]));
    programme.set(name, { code: Number(code), bestanden: ids('bestanden'), angepasst: ids('angepasst'),
      ausgelassen: ids('ausgelassen'), uebersprungen: ids('übersprungen') });
  }
  return programme;
};
const dateien = readdirSync(ordner);
const bezug = lies('19-pglite.txt');
const alle = [...bezug].map(([p, e]) => [p, [...e.bestanden]]);
const versionen = ['16', '17', '18', '19'];
const zahlen = {}; const stand = {};
for (const v of versionen) {
  const original = lies(`${v}-server.txt`);
  const angepasst = new Map();
  for (const d of dateien.filter((x) => x.startsWith(`${v}-angepasst`)).sort()) {
    for (const [p, e] of lies(d)) angepasst.set(p, e);
  }
  const z = { gesamt: 0, unveraendert: 0, gescheitert: [], nichtAusgefuehrt: 0, nachtraeglich: 0,
    angepasst: [], ausgelassen: [], uebersprungen: [], offen: [] };
  for (const [programm, ids] of alle) {
    const o = original.get(programm); const a = angepasst.get(programm);
    if (!o) throw new Error(`${v}: ${programm} fehlt`);
    // Nach einem Abbruch ist die erste fehlende Prüfung gescheitert, der Rest nicht ausgeführt.
    let abgebrochen = false;
    for (const id of ids) {
      z.gesamt += 1;
      let s;
      if (o.bestanden.has(id)) { z.unveraendert += 1; s = 'ja'; } else {
        if (o.code !== 0 && !abgebrochen) { z.gescheitert.push(id); abgebrochen = true; s = 'gescheitert'; }
        else { z.nichtAusgefuehrt += 1; s = 'nicht ausgeführt'; }
        if (a?.ausgelassen.has(id)) { z.ausgelassen.push(id); s += '; ausgelassen'; }
        else if (a?.bestanden.has(id)) {
          if (a.angepasst.has(id)) { z.angepasst.push(id); s += '; angepasst bestanden'; }
          else { z.nachtraeglich += 1; s += '; im angepassten Lauf bestanden'; }
        } else if (a?.uebersprungen.has(id)) { z.uebersprungen.push(id); s += '; im angepassten Lauf übersprungen'; }
        else z.offen.push(id);
      }
      (stand[id] ||= { programm })[v] = s;
    }
  }
  zahlen[v] = z;
}
const zeile = (kopf, f) => `| ${kopf} | ${versionen.map((v) => f(zahlen[v])).join(' | ')} |`;
const aus = [
  '# Prüfungen je Version', '',
  'Erzeugt von `harness/auswerten.mjs` aus den Protokollen dieses Ordners. Bezug sind die Prüfungen des',
  'Laufs mit PGlite 0.6.1 und Server 19.0 (`19-pglite.txt`).', '',
  `| | ${versionen.join(' | ')} |`, '|---|---|---|---|---|',
  zeile('Prüfungen insgesamt', (z) => z.gesamt),
  zeile('Programme unverändert: bestanden', (z) => z.unveraendert),
  zeile('Programme unverändert: gescheitert (Programmabbruch)', (z) => z.gescheitert.length),
  zeile('Programme unverändert: nach Abbruch nicht ausgeführt', (z) => z.nichtAusgefuehrt),
  zeile('davon im angepassten Lauf unverändert bestanden', (z) => z.nachtraeglich),
  zeile('davon angepasst (ohne eine Teilaussage) bestanden', (z) => z.angepasst.length),
  zeile('davon ausgelassen (Funktion fehlt)', (z) => z.ausgelassen.length),
  zeile('davon vom Programm selbst übersprungen', (z) => z.uebersprungen.length),
  zeile('davon ohne Ergebnis', (z) => z.offen.length),
  zeile('bestanden insgesamt', (z) => z.unveraendert + z.nachtraeglich + z.angepasst.length),
  '',
  ...versionen.filter((v) => zahlen[v].gesamt !== zahlen[v].unveraendert).flatMap((v) => [
    `## PostgreSQL ${v}`, '',
    `- gescheitert: ${zahlen[v].gescheitert.join(', ') || '–'}`,
    `- angepasst bestanden: ${zahlen[v].angepasst.join(', ') || '–'}`,
    `- ausgelassen: ${zahlen[v].ausgelassen.join(', ') || '–'}`,
    `- übersprungen: ${zahlen[v].uebersprungen.join(', ') || '–'}`,
    `- ohne Ergebnis: ${zahlen[v].offen.join(', ') || '–'}`, '',
  ]),
  '## Je Prüfung (nur Abweichungen)', '',
  `| Prüfung | Programm | ${versionen.join(' | ')} |`, '|---|---|---|---|---|---|',
  ...Object.entries(stand).filter(([, s]) => versionen.some((v) => s[v] !== 'ja'))
    .map(([id, s]) => `| ${id} | ${s.programm} | ${versionen.map((v) => s[v]).join(' | ')} |`),
  '',
];
writeFileSync(path.join(ordner, 'pruefungen.md'), aus.join('\n'));
console.log(aus.slice(0, 40).join('\n'));
