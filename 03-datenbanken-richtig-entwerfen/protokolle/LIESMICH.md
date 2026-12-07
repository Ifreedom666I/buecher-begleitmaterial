# Protokolle

Je Programm eine Datei `*-ausgabe.txt`, dazu `zusammenfassung.txt`.

- Der erste Teil jeder Datei ("==== Schlusslauf") stammt aus **einem** vollständigen Lauf des aus dem
  ZIP entpackten Pakets am 5.12.2026: Windows 11, Node.js 24.15.0, PGlite 0.6.1 (PostgreSQL 19.0),
  SQLite 3.51.3, PostgreSQL 19.0 für die Server-Prüfungen. Weil auf dem Rechner gleichzeitig andere
  Testläufe liefen, wurden die Ports der Wegwerf-Server für diesen Lauf von 544xx auf 560xx verschoben;
  die Programme blieben unverändert.
- Abschnitte "==== Messlauf" und "==== Gegenprobe" dahinter sind **ältere** Läufe vom selben Tag. Aus den
  Messläufen stammen die im Buch gedruckten Messwerte. Sie gehören nicht zum Schlusslauf.
- Zeitangaben gelten nur für diesen, nicht unbelasteten Rechner.

Ein eigener Lauf (`starte-alle`) ersetzt den Teil "Schlusslauf" und lässt die älteren Abschnitte
stehen. Danach weichen diese Dateien von `SHA256SUMS` ab.
