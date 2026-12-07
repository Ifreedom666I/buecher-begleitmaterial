// Vergleicht alle Dateien des Pakets mit SHA256SUMS. Aufruf im Hauptordner des Pakets:
//   node werkzeuge/pruefsummen-pruefen.mjs
// Nach einem eigenen Lauf der Prüfprogramme weichen die Protokolle erwartungsgemäß ab; deshalb
// vor dem ersten Lauf prüfen. Rückgabewert 0: alles gleich, 1: Abweichungen.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const wurzel = new URL('../', import.meta.url);
const zeilen = readFileSync(new URL('SHA256SUMS', wurzel), 'utf8').split('\n').filter(Boolean);
let falsch = 0;
for (const zeile of zeilen) {
  const [, summe, datei] = zeile.match(/^([0-9a-f]{64}) {2}(.+)$/);
  let ist = 'fehlt';
  try {
    ist = createHash('sha256').update(readFileSync(new URL(encodeURI(datei), wurzel))).digest('hex');
  } catch (f) { if (f.code !== 'ENOENT') throw f; }
  if (ist !== summe) { falsch += 1; console.log(`abweichend: ${datei}${ist === 'fehlt' ? ' (fehlt)' : ''}`); }
}
console.log(`${zeilen.length} Dateien geprüft, ${falsch} abweichend`);
process.exitCode = falsch ? 1 : 0;
