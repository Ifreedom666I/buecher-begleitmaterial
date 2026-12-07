"""Prüfprogramm zu Kapitel 6 von „Das Internet verstehen“ (B.Eng. Arthur Hardy Kotsch).

Rechnet die Adressbereiche nach, spielt die Übersetzungstabelle eines Routers mit
Portfreigabe, Ablauf und doppelter Übersetzung durch und baut auf dem eigenen Rechner
(nur über 127.0.0.1) eine kleine Weiterleitung, die Absender austauscht. Prüft zum
Schluss, ob der Rechner eine private Adresse benutzt, und gibt dabei keine Adresse aus.
Verändert nichts. Braucht nur Python ab 3.10.

Aufruf:  python kapitel-06.py
"""
import ipaddress
import platform
import socket
import struct
import sys
import threading

fehler = 0


def pruefe(nr, aussage, wahr):
    global fehler
    fehler += 0 if wahr else 1
    print(f"{'ok  ' if wahr else 'FEHL'} {nr} {aussage}")


adr = ipaddress.ip_address
netz = ipaddress.ip_network
PRIVAT = [netz("10.0.0.0/8"), netz("172.16.0.0/12"), netz("192.168.0.0/16")]
GETEILT = netz("100.64.0.0/10")


def art(a):
    a = adr(a)
    if any(a in n for n in PRIVAT):
        return "privat"
    if a in GETEILT:
        return "geteilt"
    return "andere"


print(f"Python {platform.python_version()}, {platform.system()}")

pruefe("U1", "die drei privaten Bereiche und ihre Ränder",
       [art(x) for x in ("10.0.0.1", "172.16.0.1", "172.31.255.254", "172.32.0.1", "192.168.178.20")]
       == ["privat", "privat", "privat", "andere", "privat"])
pruefe("U2", f"100.64.0.0/10 reicht von {GETEILT[0]} bis {GETEILT[-1]} und ist keiner der privaten Bereiche",
       str(GETEILT[-1]) == "100.127.255.255" and art("100.64.0.1") == "geteilt" and art("100.128.0.1") == "andere")
pruefe("U3", "eine Portnummer hat 16 Bit, also Werte bis 65535", len(struct.pack("!H", 65535)) == 2)


# ---------------------------------------------------------------- Übersetzer
class Router:
    """Übersetzt (Adresse, Port) innen auf (Außenadresse, Port). Vereinfacht, nur ein Protokoll."""

    def __init__(self, aussen, frist=120):
        self.aussen, self.frist = aussen, frist
        self.tabelle = {}     # Außenport -> [innen, gegenstelle, zuletzt]
        self.freigaben = {}   # Außenport -> innen
        self.naechster = 40000

    def hinaus(self, innen, ziel, zeit):
        for port, e in self.tabelle.items():
            if e[0] == innen and e[1] == ziel:
                e[2] = zeit
                return (self.aussen, port)
        port = innen[1]
        if port in self.tabelle or port in self.freigaben:
            while self.naechster in self.tabelle:
                self.naechster += 1
            port = self.naechster
        self.tabelle[port] = [innen, ziel, zeit]
        return (self.aussen, port)

    def herein(self, absender, port, zeit):
        e = self.tabelle.get(port)
        if e and zeit - e[2] <= self.frist and absender == e[1]:
            e[2] = zeit
            return e[0]
        return self.freigaben.get(port)


SERVER = ("203.0.113.80", 443)
r = Router("198.51.100.7")
a = r.hinaus(("192.168.178.20", 51000), SERVER, 0)
b = r.hinaus(("192.168.178.21", 51000), SERVER, 0)
pruefe("U4", f"zwei Geräte mit demselben Port bekommen außen verschiedene Ports ({a[1]} und {b[1]})",
       a[0] == b[0] == "198.51.100.7" and a[1] != b[1])
pruefe("U5", "die Antwort findet über den Außenport zurück zum richtigen Gerät",
       r.herein(SERVER, a[1], 1) == ("192.168.178.20", 51000) and r.herein(SERVER, b[1], 1) == ("192.168.178.21", 51000))
pruefe("U6", "ohne Eintrag hat ein Paket von außen kein Ziel", r.herein(("203.0.113.99", 5000), 8080, 1) is None)
pruefe("U7", "in dieser Fassung darf nur die angesprochene Gegenstelle antworten",
       r.herein(("203.0.113.99", 5000), a[1], 1) is None)
pruefe("U8", "nach mehr als 120 Sekunden Stille ist der Eintrag abgelaufen", r.herein(SERVER, b[1], 122) is None)
r.freigaben[8080] = ("192.168.178.30", 80)
pruefe("U9", "eine Portfreigabe leitet auch Unbekannte an ein festes Gerät",
       r.herein(("203.0.113.99", 5000), 8080, 500) == ("192.168.178.30", 80))

# doppelte Übersetzung: Heimrouter hinter dem Übersetzer des Anbieters
heim = Router("100.64.12.34")
anbieter = Router("198.51.100.7")
mitte = heim.hinaus(("192.168.178.20", 51000), SERVER, 0)
aussen = anbieter.hinaus(mitte, SERVER, 0)
zurueck = heim.herein(SERVER, anbieter.herein(SERVER, aussen[1], 1)[1], 1)
pruefe("U10", "zweimal übersetzt, der Server sieht nur die Adresse des Anbieters, die Antwort findet zurück",
       aussen[0] == "198.51.100.7" and zurueck == ("192.168.178.20", 51000))
heim.freigaben[8080] = ("192.168.178.30", 80)
pruefe("U11", "hinter dem Anbieter nützt die Freigabe zu Hause nichts: von außen endet es beim Anbieter",
       anbieter.herein(("203.0.113.99", 5000), 8080, 1) is None)


def pruefsumme(kopf):
    s = sum(struct.unpack(f"!{len(kopf) // 2}H", kopf))
    while s >> 16:
        s = (s & 0xFFFF) + (s >> 16)
    return ~s & 0xFFFF


def kopf(quelle, ziel):
    return struct.pack("!BBHHHBBH4s4s", 0x45, 0, 40, 1, 0, 64, 6, 0,
                       adr(quelle).packed, adr(ziel).packed)


pruefe("U12", "wird die Absenderadresse getauscht, ändert sich die Prüfsumme des IPv4-Kopfs",
       pruefsumme(kopf("192.168.178.20", SERVER[0])) != pruefsumme(kopf("198.51.100.7", SERVER[0])))


# ---------------------------------------------------------------- echte Datagramme über 127.0.0.1
def sockel():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.bind(("127.0.0.1", 0))
    s.settimeout(5)
    return s


server, innen, aussenseite, geraet = sockel(), sockel(), sockel(), sockel()
gesehen = []


def echo():
    daten, von = server.recvfrom(100)
    gesehen.append(von)
    server.sendto(b"Antwort auf " + daten, von)


def weiter():
    daten, von = innen.recvfrom(100)
    aussenseite.sendto(daten, server.getsockname())
    antwort, _ = aussenseite.recvfrom(100)
    innen.sendto(antwort, von)


faeden = [threading.Thread(target=echo), threading.Thread(target=weiter)]
for f in faeden:
    f.start()
geraet.sendto(b"Frage", innen.getsockname())
antwort = geraet.recvfrom(100)[0]
for f in faeden:
    f.join()
pruefe("U13", "der Server sieht den Port der Weiterleitung, nicht den des Geräts",
       gesehen[0] == aussenseite.getsockname() and gesehen[0] != geraet.getsockname())
pruefe("U14", "die Antwort kommt trotzdem beim Gerät an", antwort == b"Antwort auf Frage")
for s in (server, innen, aussenseite, geraet):
    s.close()

# ---------------------------------------------------------------- dieser Rechner (ohne Ausgabe der Adresse)
try:
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    probe.connect(("192.0.2.1", 9))  # bei UDP wird dabei nichts gesendet
    eigene = art(probe.getsockname()[0])
    probe.close()
    print(f"info die für ausgehende Verbindungen benutzte IPv4-Adresse ist: {eigene}")
except OSError as e:
    print(f"info nicht feststellbar: {e}")

print(f"{fehler} Fehler")
sys.exit(1 if fehler else 0)
