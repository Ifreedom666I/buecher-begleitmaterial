"""Prüfprogramm zu Kapitel 5 von „Das Internet verstehen“ (B.Eng. Arthur Hardy Kotsch).

Rechnet die Wahl des Weges (längstes passendes Präfix) nach, spielt Hop-Limit und
traceroute, das Ankündigen von Wegen zwischen autonomen Systemen und die Prüfung der
Herkunft durch. Fragt danach den eigenen Rechner und das Netz. Gibt dabei keine Adresse
dieses Rechners und keine Station unterwegs aus, nur Anzahlen. Verändert nichts.
Braucht nur Python ab 3.10.

Aufruf:  python kapitel-05.py
"""
import ipaddress
import json
import platform
import re
import socket
import subprocess
import sys
import urllib.request

fehler = 0


def pruefe(nr, aussage, wahr):
    global fehler
    fehler += 0 if wahr else 1
    print(f"{'ok  ' if wahr else 'FEHL'} {nr} {aussage}")


netz = ipaddress.ip_network
adr = ipaddress.ip_address

# ---------------------------------------------------------------- Routingtabelle
TABELLE = [  # (Ziel, nächste Station, Metrik); Beispielwerte
    ("0.0.0.0/0", "192.168.178.1", 25),
    ("192.168.178.0/24", "direkt", 25),
    ("10.8.0.0/16", "192.168.178.2", 25),
    ("10.8.5.0/24", "192.168.178.3", 25),
]


def waehle(ziel, tabelle):
    passend = [z for z in tabelle if adr(ziel) in netz(z[0])]
    if not passend:
        return None
    return min(passend, key=lambda z: (-netz(z[0]).prefixlen, z[2]))


print(f"Python {platform.python_version()}, {platform.system()}")

pruefe("R1", "die Standardroute 0.0.0.0/0 enthält jede IPv4-Adresse",
       all(adr(a) in netz("0.0.0.0/0") for a in ("1.1.1.1", "192.168.178.20", "255.255.255.255"))
       and adr("2001:db8::1") in netz("::/0"))
pruefe("R2", "Nachbar im eigenen Netz: direkt, nicht über den Router",
       waehle("192.168.178.30", TABELLE)[1] == "direkt")
pruefe("R3", "fremdes Ziel: nur die Standardroute passt, also zum Router",
       waehle("203.0.113.7", TABELLE)[1] == "192.168.178.1")
pruefe("R4", "mehrere Einträge passen: das längste Präfix gewinnt (/24 vor /16 vor /0)",
       waehle("10.8.5.9", TABELLE)[1] == "192.168.178.3" and waehle("10.8.9.9", TABELLE)[1] == "192.168.178.2")
zwei = [("0.0.0.0/0", "Kabel", 25), ("0.0.0.0/0", "WLAN", 50)]
pruefe("R5", "gleich lange Einträge: die kleinere Metrik gewinnt", waehle("1.1.1.1", zwei)[1] == "Kabel")
pruefe("R6", "ohne passenden Eintrag gibt es keinen Weg", waehle("203.0.113.7", TABELLE[1:]) is None)


# ---------------------------------------------------------------- Hop-Limit
def schicke(hoplimit, router):
    """Jeder Router zieht eins ab; bei null verwirft er das Paket und meldet sich."""
    for r in router:
        hoplimit -= 1
        if hoplimit <= 0:
            return ("abgelaufen", r)
    return ("angekommen", "Ziel")


ROUTER = ["R1", "R2", "R3", "R4"]
spur = [schicke(n, ROUTER) for n in range(1, 6)]
pruefe("R7", "mit Hop-Limit 1, 2, 3, 4 meldet sich je der nächste Router",
       [s[1] for s in spur[:4]] == ROUTER)
pruefe("R8", "mit Hop-Limit 5 kommt das Paket durch vier Router an", spur[4] == ("angekommen", "Ziel"))
kreis = ["A", "B"] * 200
pruefe("R9", "auch in einer Schleife endet ein Paket spätestens nach 255 Stationen",
       schicke(255, kreis)[0] == "abgelaufen")


# ---------------------------------------------------------------- Wege zwischen autonomen Systemen
LEITUNGEN = [(64496, 64497), (64497, 64498), (64498, 64500), (64496, 64499), (64499, 64500), (64497, 64499)]


def verbreite(ursprung, leitungen):
    """Vereinfacht: Jedes System behält den Weg mit den wenigsten Systemen und gibt ihn weiter."""
    wege = {ursprung: (ursprung,)}
    for _ in range(10):
        for a, b in leitungen:
            for von, nach in ((a, b), (b, a)):
                if von not in wege or nach in wege[von]:  # eigene Nummer im Pfad: Schleife, verwerfen
                    continue
                neu = (nach,) + wege[von]
                if nach not in wege or (len(neu), neu) < (len(wege[nach]), wege[nach]):
                    wege[nach] = neu
    return wege


alle = verbreite(64500, LEITUNGEN)
pruefe("R10", "jedes System trägt seine Nummer vorn an den Pfad; der Ursprung steht hinten",
       alle[64496] == (64496, 64499, 64500) and all(p[-1] == 64500 and p[0] == a for a, p in alle.items()))
pruefe("R11", "kein Pfad enthält dieselbe Nummer zweimal", all(len(set(p)) == len(p) for p in alle.values()))
ohne = verbreite(64500, [l for l in LEITUNGEN if l != (64499, 64500)])
pruefe("R12", "fällt eine Leitung aus, bleibt ein längerer Weg",
       ohne[64496] == (64496, 64497, 64498, 64500))
pruefe("R13", "zieht der Ursprung seine Ankündigung zurück, hat niemand mehr einen Weg",
       verbreite(64500, [l for l in LEITUNGEN if 64500 not in l]) == {64500: (64500,)})
pruefe("R14", "64496 bis 64511 sind für Beispiele reserviert",
       all(64496 <= a <= 64511 for a in alle))

# ---------------------------------------------------------------- Fehlankündigung und Herkunftsprüfung
pruefe("R15", "ein längeres Präfix eines Fremden zieht die Pakete an sich",
       waehle("198.51.100.200", [("198.51.100.0/24", "richtig", 0), ("198.51.100.128/25", "fremd", 0)])[1] == "fremd")


def pruefe_herkunft(praefix, ursprung, vrps):
    """RFC 6811: gedeckt = ein Eintrag umfasst das Präfix; passend = Länge und Nummer stimmen."""
    p = netz(praefix)
    gedeckt = [(netz(n), laenge, a) for n, laenge, a in vrps if p.subnet_of(netz(n))]
    if not gedeckt:
        return "NotFound"
    return "Valid" if any(p.prefixlen <= laenge and a == ursprung for _, laenge, a in gedeckt) else "Invalid"


VRPS = [("198.51.100.0/24", 24, 64500)]
pruefe("R16", "richtige Nummer und Länge: Valid", pruefe_herkunft("198.51.100.0/24", 64500, VRPS) == "Valid")
pruefe("R17", "fremde Nummer oder zu langes Präfix: Invalid",
       pruefe_herkunft("198.51.100.0/24", 64511, VRPS) == "Invalid"
       and pruefe_herkunft("198.51.100.128/25", 64500, VRPS) == "Invalid")
pruefe("R18", "nichts hinterlegt: NotFound", pruefe_herkunft("203.0.113.0/24", 64500, VRPS) == "NotFound")


# ---------------------------------------------------------------- dieser Rechner (nur Anzahlen)
def lauf(befehl):
    p = subprocess.run(befehl, capture_output=True, timeout=240)
    return p.returncode, p.stdout.decode("cp850" if platform.system() == "Windows" else "utf-8", "replace")


if platform.system() == "Windows":
    code, text = lauf(["powershell", "-NoProfile", "-Command",
                       "(Get-NetRoute -AddressFamily IPv4 | Measure-Object).Count;"
                       "(Get-NetRoute -DestinationPrefix 0.0.0.0/0 | Measure-Object).Count;"
                       "(Get-NetRoute | Get-Member -Name DestinationPrefix,NextHop,RouteMetric | Measure-Object).Count"])
    zahlen = [int(x) for x in text.split()]
    pruefe("R19", f"Get-NetRoute: {zahlen[0]} IPv4-Einträge, {zahlen[1]} Standardroute, Felder vorhanden",
           code == 0 and zahlen[0] > 1 and zahlen[1] >= 1 and zahlen[2] == 3)
    code, text = lauf(["route", "print", "-4"])
    pruefe("R20", "route print zeigt eine Zeile 0.0.0.0 mit Maske 0.0.0.0",
           code == 0 and re.search(r"^\s*0\.0\.0\.0\s+0\.0\.0\.0\s", text, re.M) is not None)
    code, text = lauf(["tracert", "-d", "-4", "-h", "30", "-w", "1000", "example.com"])
    zeilen = [z for z in text.splitlines() if re.match(r"^\s*\d+\s", z)]
    sterne = sum(1 for z in zeilen if z.count("*") == 3)
    pruefe("R21", f"tracert -d zu example.com: {len(zeilen)} Zeilen, davon {sterne} nur mit Sternchen",
           code == 0 and 1 < len(zeilen) <= 30)

# ---------------------------------------------------------------- öffentliche Auskunft zum Ziel
try:
    ziel = socket.getaddrinfo("example.com", 443, socket.AF_INET)[0][4][0]
    with urllib.request.urlopen("https://stat.ripe.net/data/network-info/data.json?resource=" + ziel, timeout=20) as a:
        d = json.load(a)["data"]
    pruefe("R22", f"RIPEstat zu {ziel} (example.com): Präfix {d['prefix']}, autonomes System {', '.join(map(str, d['asns']))}",
           bool(d["asns"]) and adr(ziel) in netz(d["prefix"]))
except OSError as e:
    print(f"info RIPEstat nicht erreicht: {e}")

print(f"{fehler} Fehler")
sys.exit(1 if fehler else 0)
