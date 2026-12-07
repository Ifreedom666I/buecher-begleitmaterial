// Passt regeln.json noch zum Schema und zu den Prüfprogrammen?
//   node werkzeuge/regeln-pruefen.mjs
// Geprüft wird nur die Zuordnung: Jedes genannte Objekt steht im Schema, jede genannte Prüfung gibt es
// in einem Programm, alle zehn Regeln sind vorhanden. Ob die Regeln wirken, zeigen die Prüfprogramme.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lies = (rel) => readFileSync(path.join(wurzel, rel), 'utf8');
const daten = JSON.parse(lies('regeln.json'));
const schema = lies(daten.schema).replace(/--.*$/gm, '');
const programme = readdirSync(path.join(wurzel, 'pruefprogramme')).filter((f) => f.endsWith('.mjs'))
  .map((f) => lies(path.join('pruefprogramme', f))).join('\n');

const fehler = [];
const soll = ['R1', 'R2', 'R3', 'R4', 'R5', 'S1', 'S2', 'S3', 'S4', 'S5'];
if (daten.regeln.map((r) => r.id).join() !== soll.join()) fehler.push(`erwartet sind genau die Regeln ${soll.join(', ')}`);
for (const r of daten.regeln) {
  for (const o of r.objekte) {
    if (!new RegExp(`\\b${o}\\b`).test(schema)) fehler.push(`${r.id}: ${o} fehlt in ${daten.schema}`);
  }
  if (!r.pruefungen.length) fehler.push(`${r.id}: ohne Prüfung`);
  for (const p of r.pruefungen) {
    if (!new RegExp(`ok\\('${p}'`).test(programme)) fehler.push(`${r.id}: Prüfung ${p} gibt es nicht`);
  }
}
if (fehler.length) {
  console.error(fehler.join('\n'));
  process.exit(1);
}
console.log(`regeln.json passt: ${daten.regeln.length} Regeln, alle Objekte und Prüfungen vorhanden`);
