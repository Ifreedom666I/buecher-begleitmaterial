"""Prüfprogramm zu Kapitel 2 von „Das Internet verstehen“ (B.Eng. Arthur Hardy Kotsch).

Zerlegt eine Nachricht in Pakete, rechnet Köpfe und Zeiten nach, spielt Switch und
ARP durch und schickt Datagramme an den eigenen Rechner. Am Ende misst es, wie lange
ein Verbindungsaufbau zum eigenen Rechner und zu example.com dauert.
Braucht nur Python ab 3.10. Verändert nichts.

Aufruf:  python kapitel-02.py
"""
import platform
import random
import socket
import struct
import sys
import time

fehler = 0


def pruefe(nr, aussage, wahr):
    global fehler
    fehler += 0 if wahr else 1
    print(f"{'ok  ' if wahr else 'FEHL'} {nr} {aussage}")


print(f"Python {platform.python_version()}, {platform.system()}")
random.seed(2)

# Pakete statt Leitung
nachricht = ("Ist das Buch über Gärten da? " * 200).encode()
pakete = [(nr, nachricht[i:i + 1460]) for nr, i in enumerate(range(0, len(nachricht), 1460))]
durcheinander = pakete[:]
random.shuffle(durcheinander)
pruefe("N1", f"{len(nachricht)} Byte werden {len(pakete)} Stücke, jedes höchstens 1460 Byte",
       len(pakete) > 1 and max(len(d) for _, d in pakete) <= 1460)
pruefe("N2", "in falscher Reihenfolge angekommen und nach Nummern wieder zusammengesetzt",
       b"".join(d for _, d in sorted(durcheinander)) == nachricht)

# Schichten: Kopfgrößen ohne Zusatzfelder
ip_kopf = struct.pack("!BBHHHBBH4s4s", 0x45, 0, 0, 0, 0, 64, 6, 0,
                      socket.inet_aton("192.168.178.20"), socket.inet_aton("192.0.2.1"))
tcp_kopf = struct.pack("!HHIIBBHHH", 50412, 443, 0, 0, 5 << 4, 0x18, 65535, 0, 0)
ethernet_kopf = struct.pack("!6s6sH", bytes.fromhex("00005e005301"), bytes.fromhex("00005e005302"), 0x0800)
pruefe("N3", "IP-Kopf 20 Byte, TCP-Kopf 20 Byte, Ethernet-Kopf 14 Byte",
       (len(ip_kopf), len(tcp_kopf), len(ethernet_kopf)) == (20, 20, 14))
pruefe("N4", "bei 1500 Byte Nutzlast im Rahmen bleiben 1460 Byte für die Anwendung",
       1500 - len(ip_kopf) - len(tcp_kopf) == 1460)
kurz = b"Hallo"
gefuellt = kurz.ljust(46, b"\0")
pruefe("N5", "eine sehr kurze Nutzlast wird auf 46 Byte aufgefüllt", len(gefuellt) == 46)


# Geräteadressen
def selbst_vergeben(mac):
    return bool(int(mac.split("-")[0], 16) & 0b10)


pruefe("N6", "00-00-5E-00-53-01 ist weltweit vergeben (Beispielbereich)", not selbst_vergeben("00-00-5E-00-53-01"))
pruefe("N7", "02-00-5E-10-00-01 ist örtlich vergeben (wie eine zufällige WLAN-Adresse)",
       selbst_vergeben("02-00-5E-10-00-01"))


# Switch lernt, an welchem Anschluss welche Adresse hängt
class Switch:
    def __init__(self, anschluesse):
        self.anschluesse, self.tabelle = anschluesse, {}

    def empfange(self, anschluss, von, an):
        self.tabelle[von] = anschluss
        ziel = self.tabelle.get(an)
        if ziel is None:
            return [a for a in range(1, self.anschluesse + 1) if a != anschluss]
        return [] if ziel == anschluss else [ziel]


s = Switch(4)
pruefe("N8", "unbekanntes Ziel: der Switch schickt an alle anderen Anschlüsse", s.empfange(1, "A", "B") == [2, 3, 4])
pruefe("N9", "die Antwort geht nur noch an den einen Anschluss", s.empfange(2, "B", "A") == [1])
pruefe("N10", "danach auch der Hinweg", s.empfange(1, "A", "B") == [2])

# ARP: Frage an alle, Antwort an einen
geraete = {"192.168.178.1": "00-00-5E-00-53-01", "192.168.178.30": "00-00-5E-00-53-30"}
gefragt = list(geraete)
antworten = [mac for ip, mac in geraete.items() if ip == "192.168.178.1"]
pruefe("N11", "alle werden gefragt, genau das gesuchte Gerät antwortet",
       len(gefragt) == 2 and antworten == ["00-00-5E-00-53-01"])


# Was „schnell“ heißt
def ausbreitung_ms(km, km_je_s=200_000):
    return km / km_je_s * 1000


def senden_ms(byte, mbit_je_s):
    return byte * 8 / (mbit_je_s * 1_000_000) * 1000


pruefe("N12", f"5585 km Glasfaser: {ausbreitung_ms(5585):.1f} ms je Richtung", round(ausbreitung_ms(5585)) == 28)
pruefe("N13", f"1500 Byte bei 100 Mbit/s: {senden_ms(1500, 100):.2f} ms Sendezeit",
       abs(senden_ms(1500, 100) - 0.12) < 1e-9)
pruefe("N14", "100 Mbit/s sind höchstens 12,5 MB je Sekunde", 100_000_000 / 8 == 12_500_000)
pruefe("N15", "1 MB sind 1 000 000 Byte, 1 MiB sind 1 048 576 Byte", (10 ** 6, 2 ** 20) == (1_000_000, 1_048_576))
datei = 2_000_000_000
pruefe("N16", f"2 GB bei 100 Mbit/s: mindestens {datei * 8 / 100e6:.0f} s", datei * 8 / 100e6 == 160)

# Datagramme: jedes kommt als eigenes Stück an (am eigenen Rechner)
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as e, socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as a:
    e.bind(("127.0.0.1", 0))
    e.settimeout(5)
    for i in range(3):
        a.sendto(f"Paket {i}".encode(), e.getsockname())
    stuecke = [e.recvfrom(100)[0] for _ in range(3)]
pruefe("N17", "drei Datagramme gesendet, drei einzelne empfangen",
       sorted(stuecke) == [b"Paket 0", b"Paket 1", b"Paket 2"])


def verbindungszeit_ms(ziel):
    beginn = time.perf_counter()
    with socket.create_connection(ziel, timeout=10):
        return (time.perf_counter() - beginn) * 1000


try:
    with socket.socket() as horcher:
        horcher.bind(("127.0.0.1", 0))
        horcher.listen()
        nah = min(verbindungszeit_ms(horcher.getsockname()) for _ in range(5))
    fern = min(verbindungszeit_ms(("example.com", 443)) for _ in range(5))
    pruefe("N18", f"Verbindungsaufbau: eigener Rechner {nah:.2f} ms, example.com {fern:.1f} ms", fern > nah)
except OSError as e:
    pruefe("N18", f"Netz nicht erreichbar: {e}", False)

print(f"{fehler} Fehler")
sys.exit(1 if fehler else 0)
