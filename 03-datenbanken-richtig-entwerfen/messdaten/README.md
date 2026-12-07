# Messrohdaten

Rohdaten zu den im Buch gedruckten Messwerten der Kapitel 5, 9 und 10, UTF-8, Trennzeichen Semikolon,
Dezimalpunkt. Gemessen am 5.12.2026 auf **einem** Rechner (Intel Core Ultra 7 155H, 22 logische Kerne,
63 GiB, NVMe-SSD, Windows 11, PostgreSQL 19.0), der nicht unbelastet war. Die Werte sind
umgebungsabhängig und zeigen Größenordnungen, kein Leistungsversprechen. Ein kalter Zwischenspeicher
wurde nicht gemessen.

| Datei | Quelle | Inhalt |
|---|---|---|
| `k05-indexgroesse.csv` | Kapitel 5 | Größe und Blattdichte des Primärschlüsselindex für bigint, uuidv7 und uuidv4 (5 Läufe, je 200 Schritte zu 1000 Zeilen, festgehalten sind Zwischenstände; Blattdichte über pgstattuple). Spalten: lauf; typ; zeilen; index_bytes; blattdichte_prozent. |
| `kapitel-09-messung.csv` | Kapitel 9 | Einzelwerte aller Messreihen zu Abfragen, Indizes, N+1, Blättern, Fremdschlüssel und Verbindungsaufbau. Spalten: reihe; variante; parameter; phase (aufwaermen oder gewertet); lauf; wert; einheit. |
| `kapitel-09-umgebung.csv` | Kapitel 9 | Rechner, Versionen, Servereinstellungen und CPU-Last vor jeder Reihe; die Zeile "anmerkung" gehört zum Befund. |
| `kapitel-10-messung.csv` | Kapitel 10 | Einzelwerte zur Dauer von Schemaänderungen und zum Umfüllen. Spalten wie bei Kapitel 9. |
| `kapitel-10-umgebung.csv` | Kapitel 10 | Rechner, Versionen, Servereinstellungen und CPU-Last vor jeder Reihe. |

Für Kapitel 11 liegen keine CSV-Dateien vor; der zugehörige Messlauf steht als Textabschnitt
"==== Messlauf" in `../protokolle/kapitel-11-ausgabe.txt`.

Neu messen: Die Programme schreiben CSV-Dateien, wenn die Umgebungsvariable `MESSDATEN` einen Ordner
nennt (`kapitel-05.mjs`, `kapitel-09.mjs`, `kapitel-10.mjs`). Kapitel 9 und 10 kennen außerdem
`MESS_WH` (Zahl der gewerteten Wiederholungen) und `MESS_MAXLAST`; Kapitel 10 zusätzlich
`MESS_WH_UMFUELLEN`. Näheres im Kopf und im Messteil der Programme.
