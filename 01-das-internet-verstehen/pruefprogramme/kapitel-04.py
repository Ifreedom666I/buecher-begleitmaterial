"""Prüfprogramm zu Kapitel 4 von „Das Internet verstehen“ (B.Eng. Arthur Hardy Kotsch).

Rechnet Schreibweise, Kürzungsregeln, Präfixe und Adressarten von IPv6 nach, spielt die
Bildung einer Adresse und den Wettlauf zwischen IPv6 und IPv4 durch, schickt ein
Datagramm an ::1 und fragt zum Schluss die IPv6-Adressen von example.com ab.
Liest keine Adresse dieses Rechners aus. Verändert nichts. Braucht nur Python ab 3.10.

Aufruf:  python kapitel-04.py
"""
import ipaddress
import platform
import secrets
import socket
import struct
import sys

fehler = 0


def pruefe(nr, aussage, wahr):
    global fehler
    fehler += 0 if wahr else 1
    print(f"{'ok  ' if wahr else 'FEHL'} {nr} {aussage}")


A = ipaddress.IPv6Address
N = ipaddress.IPv6Network


def kurz(text):
    return A(text).compressed


def punkte(zahl):
    return f"{zahl:,}".replace(",", ".")


print(f"Python {platform.python_version()}, {platform.system()}")

# Warum und wie groß
pruefe("V1", "eine IPv6-Adresse ist 16 Byte lang, also 128 Bit",
       len(A("2001:db8::1").packed) == 16 and A("::").max_prefixlen == 128)
pruefe("V2", f"{punkte(2**128)} Adressen, das sind 2 hoch 96 je IPv4-Adresse",
       2**128 // 2**32 == 2**96 and len(str(2**128)) == 39)

# Schreibweise nach RFC 5952
lang = "2001:0db8:0000:0000:0000:0000:0000:0001"
pruefe("V3", f"führende Nullen weg, lange Nullfolge als ::  ->  {kurz(lang)}", kurz(lang) == "2001:db8::1")
pruefe("V4", "ein einzelnes Nullfeld wird nicht zu ::",
       kurz("2001:db8:0:1:1:1:1:1") == "2001:db8:0:1:1:1:1:1")
pruefe("V5", "gekürzt wird die längste Nullfolge", kurz("2001:0:0:1:0:0:0:1") == "2001:0:0:1::1")
pruefe("V6", "bei gleich langen Folgen die erste", kurz("2001:db8:0:0:1:0:0:1") == "2001:db8::1:0:0:1")
pruefe("V7", "Großbuchstaben werden klein geschrieben", kurz("2001:DB8::ABCD") == "2001:db8::abcd")

# Präfixe
anschluss = N("2001:db8:1234:5600::/56")
netze = list(anschluss.subnets(new_prefix=64))
pruefe("V8", f"ein /56 enthält {len(netze)} Netze /64, ein /48 {punkte(2**16)}",
       len(netze) == 256 and str(netze[1]) == "2001:db8:1234:5601::/64" and 2**(64 - 48) == 65536)
geraet = A("2001:db8:1234:5601:a1b2:c3d4:e5f6:789a")
pruefe("V9", "die ersten 64 Bit sind das Netz, die letzten 64 die Schnittstellenkennung",
       geraet in netze[1] and int(geraet) & (2**64 - 1) == 0xa1b2c3d4e5f6789a)

# Adressarten
arten = {"2001:db8::/32": "2001:db8::42", "3fff::/20": "3fff:123::1", "fe80::/10": "fe80::1",
         "fc00::/7": "fd12:3456:789a:1::1", "ff00::/8": "ff02::1", "2000::/3": "2606:4700::1"}
pruefe("V10", "Beispieladressen liegen in ihren Blöcken; fd.. gehört zu fc00::/7",
       all(A(a) in N(b) for b, a in arten.items()))
pruefe("V11", "::1 ist Loopback, :: ist unbestimmt, ff02::1 Multicast, fe80::1 link-local",
       A("::1").is_loopback and A("::").is_unspecified and A("ff02::1").is_multicast
       and A("fe80::1").is_link_local)

# Abschlussaufgabe
aufgaben = [(lang[:-4] + "0042", "2001:db8::42"),
            ("fe80:0000:0000:0000:0200:5eff:fe00:5301", "fe80::200:5eff:fe00:5301"),
            ("fd12:3456:789a:0001:0000:0000:0000:0001", "fd12:3456:789a:1::1"),
            ("ff02:0000:0000:0000:0000:0000:0000:0001", "ff02::1"),
            ("0000:0000:0000:0000:0000:0000:0000:0001", "::1")]
pruefe("V12", "Lösungen der fünf Kürzungsaufgaben", all(kurz(a) == s for a, s in aufgaben))

# Kopf
v4 = struct.pack("!BBHHHBBH4s4s", 0x45, 0, 0, 0, 0, 64, 17, 0, bytes(4), bytes(4))
v6 = struct.pack("!IHBB16s16s", 6 << 28, 0, 17, 64, A("2001:db8::1").packed, A("2001:db8::2").packed)
pruefe("V13", f"Köpfe ohne Zusätze: IPv4 {len(v4)} Byte, IPv6 {len(v6)} Byte", (len(v4), len(v6)) == (20, 40))


# Adresse selbst bilden
def aus_mac(mac):
    """Altes Verfahren (RFC 4291, Anhang A): ff:fe in die Mitte, ein Bit umdrehen."""
    b = bytearray.fromhex(mac.replace("-", ""))
    b[0] ^= 0x02
    return bytes(b[:3]) + b"\xff\xfe" + bytes(b[3:])


alt = A(A("fe80::").packed[:8] + aus_mac("00-00-5E-00-53-01"))
pruefe("V14", f"aus der Geräteadresse abgeleitet: {alt.compressed}; man sieht sie darin wieder",
       alt.compressed == "fe80::200:5eff:fe00:5301")
zufall = {A(netze[1].network_address.packed[:8] + secrets.token_bytes(8)) for _ in range(1000)}
pruefe("V15", "1000 zufällige Kennungen im selben Präfix sind alle verschieden",
       len(zufall) == 1000 and all(a in netze[1] for a in zufall))


# Wettlauf nach RFC 8305, stark vereinfacht: IPv6 zuerst, 250 ms später IPv4
def sieger(v6_ms, v4_ms, abstand=250):
    ende = {}
    if v6_ms is not None:
        ende["IPv6"] = v6_ms
    if v4_ms is not None:
        start = abstand if v6_ms is None or v6_ms > abstand else None
        if start is not None:
            ende["IPv4"] = start + v4_ms
    if not ende:
        return None
    art = min(ende, key=ende.get)
    return art, ende[art]


pruefe("V16", "IPv6 gesund: IPv6 gewinnt; IPv6 tot: IPv4 nach 250 ms plus eigener Zeit",
       sieger(30, 20) == ("IPv6", 30) and sieger(None, 20) == ("IPv4", 270))

# Loopback am eigenen Rechner
with socket.socket(socket.AF_INET6, socket.SOCK_DGRAM) as empfang, \
        socket.socket(socket.AF_INET6, socket.SOCK_DGRAM) as senden:
    empfang.bind(("::1", 0))
    empfang.settimeout(2)
    senden.sendto(b"an mich selbst", empfang.getsockname())
    daten, von = empfang.recvfrom(100)
pruefe("V17", "ein Datagramm an ::1 kommt beim eigenen Rechner an", daten == b"an mich selbst" and von[0] == "::1")

# Nur zur Auskunft: ohne eigene weltweite IPv6-Adresse liefern manche Systeme hier nichts
try:
    funde = {i[4][0] for i in socket.getaddrinfo("example.com", 443, socket.AF_INET6)}
    print(f"info example.com: {len(funde)} IPv6-Adressen, alle in 2000::/3: "
          f"{all(A(a) in N('2000::/3') for a in funde)}")
except OSError as e:
    print("info keine IPv6-Adressen zu example.com erhalten:", e)

print(f"\n{fehler} Fehler")
sys.exit(1 if fehler else 0)
