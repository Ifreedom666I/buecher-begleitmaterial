# Band 1: Das Internet verstehen

**B.Eng. Arthur Hardy Kotsch** · [zurück zur Übersicht](../README.md)

Je Kapitel ein Programm in Python, nur mit der Standardbibliothek. Daneben liegt die Ausgabe des letzten
Laufs beim Autor. Die Programme verändern nichts am Rechner.

## Programme

| Kapitel | Thema | Programm | Ausgabe | Netz nötig |
|:---:|---|---|---|:---:|
| 1 | Was passiert, wenn man Enter drückt | [kapitel-01.py](pruefprogramme/kapitel-01.py) | [Ausgabe](pruefprogramme/kapitel-01-ausgabe.txt) | ja |
| 2 | Netze und Pakete | [kapitel-02.py](pruefprogramme/kapitel-02.py) | [Ausgabe](pruefprogramme/kapitel-02-ausgabe.txt) | ja |
| 3 | IPv4-Adressen und Subnetze | [kapitel-03.py](pruefprogramme/kapitel-03.py) | [Ausgabe](pruefprogramme/kapitel-03-ausgabe.txt) | nein |
| 4 | IPv6 | [kapitel-04.py](pruefprogramme/kapitel-04.py) | [Ausgabe](pruefprogramme/kapitel-04-ausgabe.txt) | ja |
| 5 | Routing | [kapitel-05.py](pruefprogramme/kapitel-05.py) | [Ausgabe](pruefprogramme/kapitel-05-ausgabe.txt) | ja |
| 6 | NAT | [kapitel-06.py](pruefprogramme/kapitel-06.py) | [Ausgabe](pruefprogramme/kapitel-06-ausgabe.txt) | nein |
| 7 | DNS I: Namen und Zonen | [kapitel-07.py](pruefprogramme/kapitel-07.py) | [Ausgabe](pruefprogramme/kapitel-07-ausgabe.txt) | ja |

## Ausführen

Du brauchst Python ab 3.10.

```bash
python pruefprogramme/kapitel-01.py
```

Am Ende steht die Zahl der Fehler, bei einem guten Lauf `0 Fehler`.

## Gut zu wissen

- Die Programme laufen in der automatischen Prüfung unter Ubuntu, Windows und macOS mit Python 3.13.
- Mit Netz fragen sie `example.com`, in Kapitel 5 auch `stat.ripe.net` und in Kapitel 7 öffentliche
  Namensserver. Ohne Netz schlagen diese Prüfungen fehl.
- Manche VPN und Firmennetze sperren Fragen an fremde Namensserver. Dann schlägt Kapitel 7 teilweise
  fehl, ohne dass die Aussagen falsch wären.
- Messwerte und Ergebnisse zum eigenen Netz hängen von Rechner und Anschluss ab.
