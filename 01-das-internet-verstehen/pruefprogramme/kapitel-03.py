"""Prüfprogramm zu Kapitel 3 von „Das Internet verstehen“ (B.Eng. Arthur Hardy Kotsch).

Rechnet Adressen, Masken, Netzadressen und die besonderen Bereiche mit dem Modul
ipaddress nach, löst die Aufgaben des Kapitels und schickt ein Datagramm an den
eigenen Rechner. Liest keine Adresse dieses Rechners aus. Verändert nichts.
Braucht nur Python ab 3.10.

Aufruf:  python kapitel-03.py
"""
import ipaddress
import platform
import socket
import sys

fehler = 0


def pruefe(nr, aussage, wahr):
    global fehler
    fehler += 0 if wahr else 1
    print(f"{'ok  ' if wahr else 'FEHL'} {nr} {aussage}")


A = ipaddress.IPv4Address
N = ipaddress.IPv4Network


def binaer(adresse):
    return ".".join(f"{byte:08b}" for byte in A(adresse).packed)


def netz(adresse, laenge):
    return N(f"{adresse}/{laenge}", strict=False)


def selbes_netz(a, b, laenge):
    return netz(a, laenge) == netz(b, laenge)


print(f"Python {platform.python_version()}, {platform.system()}")

# 3.1 Aufbau
ich = "192.168.178.20"
pruefe("A1", "eine IPv4-Adresse ist vier Byte lang, also 32 Bit",
       len(A(ich).packed) == 4 and A(ich).max_prefixlen == 32)
pruefe("A2", f"{ich} binär: {binaer(ich)}",
       binaer(ich) == "11000000.10101000.10110010.00010100")
pruefe("A3", "Stellenwerte 128 64 32 16 8 4 2 1: 192 = 128 + 64, 178 = 128 + 32 + 16 + 2",
       192 == 128 + 64 and 178 == 128 + 32 + 16 + 2)
pruefe("A4", f"es gibt {2**32:,} Adressen".replace(",", "."), 2**32 == 4_294_967_296)

# 3.2 Präfix und Maske
pruefe("A5", "/24 ist die Maske 255.255.255.0, /16 ist 255.255.0.0",
       str(N("0.0.0.0/24").netmask) == "255.255.255.0"
       and str(N("0.0.0.0/16").netmask) == "255.255.0.0")

# 3.3 Im selben Netz oder nicht
heim = netz(ich, 24)
pruefe("A6", f"Netzadresse von {ich}/24 ist {heim.network_address}",
       str(heim) == "192.168.178.0/24")
pruefe("A7", f"{heim.num_addresses} Adressen, davon {heim.num_addresses - 2} für Geräte; "
       f"Rundruf {heim.broadcast_address}",
       heim.num_addresses == 256 and len(list(heim.hosts())) == 254
       and str(heim.broadcast_address) == "192.168.178.255")
pruefe("A8", "Router 192.168.178.1 liegt im Heimnetz, 203.0.113.10 nicht",
       A("192.168.178.1") in heim and A("203.0.113.10") not in heim)
pruefe("A9", "192.168.179.5 ist bei /24 fremd, bei /16 im selben Netz",
       not selbes_netz(ich, "192.168.179.5", 24) and selbes_netz(ich, "192.168.179.5", 16))

maske = int(heim.netmask)
pruefe("A10", "Entscheidung wie in RFC 1122: beide Adressen mit der Maske verknüpfen, vergleichen",
       int(A(ich)) & maske == int(A("192.168.178.1")) & maske
       and int(A(ich)) & maske != int(A("203.0.113.10")) & maske)

# Abschlussaufgabe
paare = [("192.168.178.20", "192.168.178.45", 24, True),
         ("192.168.178.20", "192.168.1.20", 24, False),
         ("10.1.4.7", "10.1.200.9", 16, True),
         ("172.16.5.1", "172.17.5.1", 16, False),
         ("192.168.2.5", "192.168.20.5", 24, False)]
pruefe("A11", "Lösungen der fünf Adresspaare: ja, nein, ja, nein, nein",
       all(selbes_netz(a, b, n) is soll for a, b, n, soll in paare))
viertel = list(heim.subnets(prefixlen_diff=2))
pruefe("A12", "vier Teile: " + ", ".join(f".{str(v.network_address).split('.')[-1]}/26" for v in viertel)
       + f", je {viertel[0].num_addresses - 2} Geräte",
       [str(v) for v in viertel] == ["192.168.178.0/26", "192.168.178.64/26",
                                     "192.168.178.128/26", "192.168.178.192/26"]
       and viertel[0].num_addresses - 2 == 62)

# 3.4 Besondere Bereiche
bereiche = {"10.0.0.0/8": ("10.0.0.0", "10.255.255.255"),
            "172.16.0.0/12": ("172.16.0.0", "172.31.255.255"),
            "192.168.0.0/16": ("192.168.0.0", "192.168.255.255"),
            "100.64.0.0/10": ("100.64.0.0", "100.127.255.255"),
            "127.0.0.0/8": ("127.0.0.0", "127.255.255.255"),
            "169.254.0.0/16": ("169.254.0.0", "169.254.255.255")}
pruefe("A13", "erste und letzte Adresse der privaten, geteilten, Loopback- und Link-local-Bereiche",
       all((str(N(p)[0]), str(N(p)[-1])) == grenzen for p, grenzen in bereiche.items()))
pruefe("A14", "172.31.0.1 ist noch privat, 172.32.0.1 nicht mehr",
       A("172.31.0.1") in N("172.16.0.0/12") and A("172.32.0.1") not in N("172.16.0.0/12"))
doku = [N("192.0.2.0/24"), N("198.51.100.0/24"), N("203.0.113.0/24")]
pruefe("A15", "drei Dokumentationsblöcke mit je 256 Adressen; keiner gilt als öffentlich erreichbar",
       all(d.num_addresses == 256 and not d[10].is_global for d in doku))
pruefe("A16", "100.64.0.1 ist weder privat im Sinne von RFC 1918 noch weltweit erreichbar",
       not any(A("100.64.0.1") in N(p) for p in list(bereiche)[:3])
       and not A("100.64.0.1").is_global)

# 3.5 Vergabe
pruefe("A17", f"ein /8 sind {N('10.0.0.0/8').num_addresses:,} Adressen".replace(",", ".") + ", es gibt 256 davon",
       N("10.0.0.0/8").num_addresses == 16_777_216 and 2**32 // 2**24 == 256)

# 3.6 Loopback am eigenen Rechner
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as empfang, \
        socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as senden:
    empfang.bind(("127.0.0.1", 0))
    empfang.settimeout(2)
    senden.sendto(b"an mich selbst", empfang.getsockname())
    daten, (von, _) = empfang.recvfrom(100)
pruefe("A18", "ein Datagramm an 127.0.0.1 kommt beim eigenen Rechner an",
       daten == b"an mich selbst" and von == "127.0.0.1")

print(f"\n{fehler} Fehler")
sys.exit(1 if fehler else 0)
