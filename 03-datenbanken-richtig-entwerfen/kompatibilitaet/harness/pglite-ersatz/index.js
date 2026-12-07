// Ersatz für PGlite 0.6.1, der gegen einen echten PostgreSQL-Server läuft.
// Aufruf der Prüfprogramme mit PGLITE_DIR=<dieser Ordner>; die Programme bleiben unverändert.
// query, exec, transaction, Parameterübergabe, Typumwandlung und Fehlerobjekte stammen aus dem
// PGlite-Code selbst (Basisklasse aus ECHT_PGLITE_DIR); ersetzt ist nur der Transport: statt des
// WebAssembly-Servers ein eigener Wegwerf-Cluster je Instanz über das Protokoll 3.0 (127.0.0.1, trust).
// Umgebung: ECHT_PGLITE_DIR (dist von PGlite 0.6.1), PGBIN, KOMPAT_VORLAGE (mit initdb angelegter,
// nicht laufender Cluster), KOMPAT_INSTANZEN (Arbeitsordner), KOMPAT_PORT (erster Port).
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const noetig = (n) => { if (!process.env[n]) throw new Error(`${n} nicht gesetzt`); return process.env[n]; };
const echt = pathToFileURL(path.join(noetig('ECHT_PGLITE_DIR'), '/'));
const { protocol, messages, types, parse, TransactionAbortedError, formatQuery } =
  await import(new URL('index.js', echt));
// Basisklasse BasePGlite; der Dateiname gehört zu PGlite 0.6.1.
const { b: Basis } = await import(new URL('chunk-BMPCZ74R.js', echt));
export { protocol, messages, types, parse, TransactionAbortedError, formatQuery };

const programm = (n) => path.join(noetig('PGBIN'), process.platform === 'win32' ? `${n}.exe` : n);
const laufend = new Set();
let nummer = 0;
let naechsterPort = Number(process.env.KOMPAT_PORT || 55500);

const frei = (port) => new Promise((ja) => {
  const s = net.createServer();
  s.once('error', () => ja(false));
  s.listen(port, '127.0.0.1', () => s.close(() => ja(true)));
});
const freierPort = async () => {
  for (;;) { const p = naechsterPort++; if (await frei(p)) return p; }
};
const pgctl = (args) => new Promise((ja, nein) => {
  const k = spawn(programm('pg_ctl'), args, { stdio: 'ignore' });
  k.on('error', nein);
  k.on('close', (code) => (code === 0 ? ja() : nein(new Error(`pg_ctl ${args.join(' ')}: ${code}`))));
});
// Beim Programmende (auch nach einem Fehler) alle noch laufenden Server stoppen.
process.on('exit', () => {
  for (const ordner of laufend) {
    spawnSync(programm('pg_ctl'), ['-D', ordner, '-m', 'immediate', '-w', 'stop'], { stdio: 'ignore' });
  }
});

const warteschlange = () => {
  let kette = Promise.resolve();
  return (tat) => {
    const r = kette.then(tat);
    kette = r.catch(() => {});
    return r;
  };
};

export class PGlite extends Basis {
  static async create() {
    const db = new PGlite();
    await db.bereit;
    return db;
  }

  constructor(ohneServer = false) {
    super();
    this.abfragen = warteschlange();
    this.transaktionen = warteschlange();
    this.zu = false;
    this.bereit = ohneServer ? Promise.resolve() : this.starten();
    this.waitReady = this.bereit;
  }

  async starten() {
    const nr = ++nummer;
    const ordner = path.join(noetig('KOMPAT_INSTANZEN'), `${process.pid}-${nr}`);
    mkdirSync(path.dirname(ordner), { recursive: true });
    cpSync(noetig('KOMPAT_VORLAGE'), ordner, { recursive: true });
    this.ordner = ordner;
    this.port = await freierPort();
    laufend.add(ordner);
    await pgctl(['-D', ordner, '-l', `${ordner}.log`, '-w', '-o', `-p ${this.port}`, 'start']);
    await this.verbinden();
    this.verbunden = true; // _initArrayTypes fragt schon ab und darf nicht auf bereit warten
    await this._initArrayTypes();
  }

  verbinden() {
    return new Promise((ja, nein) => {
      this.leser = new protocol.Parser();
      this.sock = net.connect(this.port, '127.0.0.1');
      this.sock.setNoDelay(true);
      this.offen = { erwartet: (m) => m.name === 'readyForQuery', liste: [], ja: () => ja(), nein };
      this.sock.on('data', (d) => this.leser.parse(new Uint8Array(d), (m) => this.empfangen(m)));
      this.sock.on('error', (e) => this.offen?.nein(e));
      this.sock.on('close', () => { if (!this.zu) this.offen?.nein(new Error('Verbindung beendet')); });
      this.sock.on('connect', () => this.sock.write(protocol.serialize.startup(
        { user: 'postgres', database: 'postgres', client_encoding: 'UTF8' })));
    });
  }

  empfangen(m) {
    const o = this.offen;
    if (!o) return;
    if (m instanceof messages.DatabaseError) {
      o.fehler = m;
      if (!o.bisBereit) { this.offen = null; this.sock.unref(); o.nein(m); }
      return;
    }
    if (m instanceof messages.NoticeMessage) return;
    o.liste.push(m);
    if (o.erwartet(m)) {
      this.offen = null;
      this.sock.unref();
      if (o.fehler) o.nein(o.fehler); else o.ja(o.liste);
    }
  }

  // Eine Protokollnachricht senden und auf genau ihre Antwort warten.
  execProtocolStream(nachricht) {
    const art = String.fromCharCode(nachricht[0]);
    const namen = {
      P: ['parseComplete'],
      B: ['bindComplete'],
      D: ['rowDescription', 'noData'],
      E: ['commandComplete', 'emptyQuery', 'portalSuspended'],
      S: ['readyForQuery'],
      Q: ['readyForQuery'],
    }[art];
    if (!namen) return Promise.reject(new Error(`Ersatz kennt die Nachricht ${art} nicht`));
    return new Promise((ja, nein) => {
      this.offen = {
        erwartet: (m) => namen.includes(m.name), liste: [], ja, nein,
        bisBereit: art === 'Q' || art === 'S',
      };
      this.sock.ref();
      this.sock.write(nachricht);
      if (art !== 'Q' && art !== 'S') this.sock.write(protocol.serialize.flush());
    });
  }

  async _checkReady() {
    if (this.zu) throw new Error('PGlite is closed');
    if (!this.verbunden) await this.bereit;
  }
  _runExclusiveQuery(tat) { return this.abfragen(tat); }
  _runExclusiveTransaction(tat) { return this.transaktionen(tat); }
  // COPY mit '/dev/blob': PGlite stellt den Inhalt als Datei im Server bereit (FROM) oder gibt die
  // geschriebene Datei als result.blob zurück (TO); der Ersatz setzt den Pfad einer eigenen Datei ein.
  async query(anweisung, werte, optionen) {
    if (!anweisung.includes("'/dev/blob'")) return super.query(anweisung, werte, optionen);
    const datei = path.join(this.ordner, 'blob.dat');
    const { blob, ...rest } = optionen ?? {};
    if (blob) writeFileSync(datei, Buffer.from(await blob.arrayBuffer()));
    const ergebnis = await super.query(
      anweisung.replaceAll('/dev/blob', datei.split(path.sep).join('/')), werte, rest);
    // Ein Server unter Windows beendet die Zeilen mit CR LF, PGlite mit LF.
    if (anweisung.toUpperCase().includes("TO '/DEV/BLOB'")) {
      ergebnis.blob = new Blob([readFileSync(datei, 'utf8').replaceAll('\r\n', '\n')]);
    }
    return ergebnis;
  }

  async _handleBlob() {}
  async _cleanupBlob() {}
  async _getWrittenBlob() { return undefined; }
  async syncToFs() {}
  async listen() { throw new Error('listen ist im Ersatz nicht nachgebildet'); }

  // Nur für die Harness: eine weitere Verbindung zum selben Server (zwei Sitzungen).
  async zweiteSitzung() {
    const s = new PGlite(true);
    s.port = this.port;
    await s.verbinden();
    s.verbunden = true;
    await s._initArrayTypes();
    return s;
  }

  async trennen() {
    this.zu = true;
    this.sock.end(protocol.serialize.end());
  }

  async close() {
    await this.bereit;
    this.zu = true;
    this.sock.end(protocol.serialize.end());
    await pgctl(['-D', this.ordner, '-m', 'immediate', '-w', 'stop']);
    laufend.delete(this.ordner);
    // Unter Windows kann der Ordner kurz nach dem Stopp noch belegt sein; er liegt im Arbeitsordner.
    try { rmSync(this.ordner, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* bleibt liegen */ }
  }
}
