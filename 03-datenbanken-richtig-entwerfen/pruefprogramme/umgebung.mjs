// Gemeinsame Hilfen der Prüfprogramme: wo PGlite und die Listings liegen, und wie übersprungene
// Prüfungen gemeldet werden.
//
// PGlite: Ordner aus PGLITE_DIR, sonst vendor/pglite im Begleitpaket, sonst der Ordner des Buch-Repos.
// Listings: im Buch-Repo die Kapiteldatei (../kapitel/, ../anlagen/), im Begleitpaket
// der Auszug unter listings/ mit demselben Namen, der nur die Listings enthält.
// Übersprungen: Jede nicht ausgeführte Prüfung erscheint als eigene Zeile "ID übersprungen: Grund";
// der Exitcode ist dann 2 (0: alle ausgeführten bestanden und nichts übersprungen, 1: Fehler).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const kandidaten = () => [
  process.env.PGLITE_DIR,
  new URL('../vendor/pglite/', import.meta.url),
  new URL('../../../../web/beispiele/gemeinsam/vendor/pglite/', import.meta.url),
].filter(Boolean).map((p) => (p instanceof URL ? p : pathToFileURL(join(p, '/'))));

export const pgliteBasis = () => {
  const treffer = kandidaten().find((u) => existsSync(new URL('index.js', u)));
  if (!treffer) {
    console.error('PGlite nicht gefunden: PGLITE_DIR setzen oder vendor/pglite anlegen (siehe README).');
    process.exit(1);
  }
  return treffer;
};

export const ladePGlite = async () => import(new URL('index.js', pgliteBasis()));
export const ladeErweiterung = async (name) =>
  import(new URL(`contrib/${name}.js`, pgliteBasis()));

export const buchText = (datei) => {
  const ordner = datei.startsWith('anlage') ? 'anlagen' : 'kapitel';
  const buch = new URL(`../${ordner}/${datei}`, import.meta.url);
  const paket = new URL(`../listings/${datei}`, import.meta.url);
  return readFileSync(existsSync(buch) ? buch : paket, 'utf8');
};
export const kapitelText = (nr) => buchText(`kapitel-${String(nr).padStart(2, '0')}.tex`);

export const ueberspringe = (ids, grund) => {
  for (const id of ids) console.log(`${id} übersprungen: ${grund}`);
  process.exitCode = 2;
};
