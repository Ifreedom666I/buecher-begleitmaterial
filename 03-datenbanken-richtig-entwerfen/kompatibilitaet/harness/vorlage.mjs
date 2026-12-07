// Legt den Vorlage-Cluster an, aus dem der PGlite-Ersatz je Instanz eine Kopie startet.
// Einstellungen wie in PGlite 0.6.1 (UTF8, Zeitzone UTC, DateStyle ISO/MDY, search_path public,
// keine parallelen Pläne, kein Autovacuum). Abweichend: LC_CTYPE=C statt C.UTF-8 (Windows kennt
// keine getrennten Werte für Collation und Zeichenklassen).
import { spawnSync } from 'node:child_process';
import { appendFileSync, rmSync } from 'node:fs';
import path from 'node:path';

export const legeVorlageAn = (bin, version, ordner) => {
  const initdb = path.join(bin, process.platform === 'win32' ? 'initdb.exe' : 'initdb');
  rmSync(ordner, { recursive: true, force: true });
  const r = spawnSync(initdb, ['-D', ordner, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'],
    { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`initdb: ${r.stderr}`);
  appendFileSync(path.join(ordner, 'postgresql.conf'), [
    '', "listen_addresses = '127.0.0.1'", "search_path = 'public'", "timezone = 'UTC'",
    "log_timezone = 'UTC'", "datestyle = 'iso, mdy'", "default_text_search_config = 'pg_catalog.english'",
    'fsync = off', 'autovacuum = off', 'max_parallel_workers_per_gather = 0',
    'max_parallel_maintenance_workers = 0', 'max_connections = 20', 'max_worker_processes = 0',
    'wal_level = minimal', 'max_wal_senders = 0', 'shared_buffers = 16MB',
    ...(Number(version) >= 18 ? ['io_method = sync'] : []), ''].join('\n'));
};
