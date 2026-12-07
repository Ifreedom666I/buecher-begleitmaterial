# Prüfungen je Version

Erzeugt von `harness/auswerten.mjs` aus den Protokollen dieses Ordners. Bezug sind die Prüfungen des
Laufs mit PGlite 0.6.1 und Server 19.0 (`19-pglite.txt`).

| | 16 | 17 | 18 | 19 |
|---|---|---|---|---|
| Prüfungen insgesamt | 453 | 453 | 453 | 453 |
| Programme unverändert: bestanden | 290 | 290 | 391 | 453 |
| Programme unverändert: gescheitert (Programmabbruch) | 5 | 5 | 2 | 0 |
| Programme unverändert: nach Abbruch nicht ausgeführt | 158 | 158 | 60 | 0 |
| davon im angepassten Lauf unverändert bestanden | 142 | 145 | 60 | 0 |
| davon angepasst (ohne eine Teilaussage) bestanden | 10 | 9 | 0 | 0 |
| davon ausgelassen (Funktion fehlt) | 10 | 8 | 2 | 0 |
| davon vom Programm selbst übersprungen | 1 | 1 | 0 | 0 |
| davon ohne Ergebnis | 0 | 0 | 0 | 0 |
| bestanden insgesamt | 442 | 444 | 451 | 453 |

## PostgreSQL 16

- gescheitert: C7, E5, G1, H20, K41
- angepasst bestanden: C22, E5, E9, G1, G3, G15, G38, G32, H38, K44
- ausgelassen: C7, C8, E17, E18, E21, G8, H20, H24, H25, H46
- übersprungen: C37
- ohne Ergebnis: –

## PostgreSQL 17

- gescheitert: C7, E5, G1, H20, K41
- angepasst bestanden: C22, E5, E9, G1, G3, G38, G32, H38, K44
- ausgelassen: C7, C8, E17, E18, E21, G8, H20, H46
- übersprungen: C37
- ohne Ergebnis: –

## PostgreSQL 18

- gescheitert: E21, H46
- angepasst bestanden: –
- ausgelassen: E21, H46
- übersprungen: –
- ohne Ergebnis: –

## Je Prüfung (nur Abweichungen)

| Prüfung | Programm | 16 | 17 | 18 | 19 |
|---|---|---|---|---|---|
| C7 | kapitel-05.mjs | gescheitert; ausgelassen | gescheitert; ausgelassen | ja | ja |
| C8 | kapitel-05.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; ausgelassen | ja | ja |
| C9 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C10 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C11 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C40 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C12 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C32 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C13 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C14 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C33 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C34 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C15 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C16 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C17 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C18 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C36 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C19 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C20 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C21 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C22 | kapitel-05.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; angepasst bestanden | ja | ja |
| C24 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C25 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C26 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C31 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C27 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C23 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C28 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C29 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C30 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| C37 | kapitel-05.mjs | nicht ausgeführt; im angepassten Lauf übersprungen | nicht ausgeführt; im angepassten Lauf übersprungen | ja | ja |
| E5 | kapitel-07.mjs | gescheitert; angepasst bestanden | gescheitert; angepasst bestanden | ja | ja |
| E6 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E7 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E8 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E9 | kapitel-07.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; angepasst bestanden | ja | ja |
| E10 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E11 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E12 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E13 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E14 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E15 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E16 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E17 | kapitel-07.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; ausgelassen | ja | ja |
| E18 | kapitel-07.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; ausgelassen | ja | ja |
| E19 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E20 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| E21 | kapitel-07.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; ausgelassen | gescheitert; ausgelassen | ja |
| E22 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E39 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E40 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E41 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E42 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E46 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E47 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E48 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E56 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E51 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E52 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E57 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E53 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E54 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E45 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E60 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E61 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E23 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E24 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E25 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E58 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E26 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E27 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E28 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E29 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E30 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E31 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E32 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E33 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E49 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E50 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E34 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E35 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E36 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E37 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E38 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E59 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E43 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E44 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| E55 | kapitel-07.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| G1 | kapitel-09.mjs | gescheitert; angepasst bestanden | gescheitert; angepasst bestanden | ja | ja |
| G2 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G3 | kapitel-09.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; angepasst bestanden | ja | ja |
| G4 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G5 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G6 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G7 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G8 | kapitel-09.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; ausgelassen | ja | ja |
| G9 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G40 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G10 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G11 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G12 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G13 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G14 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G15 | kapitel-09.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G16 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G17 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G35 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G36 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G37 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G38 | kapitel-09.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; angepasst bestanden | ja | ja |
| G30 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G31 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G32 | kapitel-09.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; angepasst bestanden | ja | ja |
| G18 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G19 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G20 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G21 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G22 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G23 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G24 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G25 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G26 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G27 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G28 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G41 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G33 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G34 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G29 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| G39 | kapitel-09.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H20 | kapitel-10.mjs | gescheitert; ausgelassen | gescheitert; ausgelassen | ja | ja |
| H45 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H48 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H21 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H22 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H23 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H24 | kapitel-10.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H25 | kapitel-10.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| H46 | kapitel-10.mjs | nicht ausgeführt; ausgelassen | nicht ausgeführt; ausgelassen | gescheitert; ausgelassen | ja |
| H47 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H26 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H40 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H27 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H41 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H28 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H29 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H30 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H31 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H32 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H33 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H34 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H35 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H36 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H37 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H42 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H43 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H44 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H38 | kapitel-10.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| H39 | kapitel-10.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja |
| K41 | kapitel-11.mjs | gescheitert; im angepassten Lauf bestanden | gescheitert; im angepassten Lauf bestanden | ja | ja |
| K42 | kapitel-11.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| K43 | kapitel-11.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
| K44 | kapitel-11.mjs | nicht ausgeführt; angepasst bestanden | nicht ausgeführt; angepasst bestanden | ja | ja |
| K47 | kapitel-11.mjs | nicht ausgeführt; im angepassten Lauf bestanden | nicht ausgeführt; im angepassten Lauf bestanden | ja | ja |
