"""Prüfprogramm zu Kapitel 1 von „Das Internet verstehen“ (B.Eng. Arthur Hardy Kotsch).

Zerlegt die Beispieladresse, prüft die Dokumentationsbereiche und geht an
example.com die Schritte 4, 9, 10 und 11 des Seitenaufrufs einzeln.
Braucht nur Python ab 3.10, keine Zusatzpakete. Liest nur.

Aufruf:  python kapitel-01.py
"""
import ipaddress
import platform
import socket
import ssl
import sys
from urllib.parse import urlsplit

fehler = 0


def pruefe(nr, aussage, wahr):
    global fehler
    fehler += 0 if wahr else 1
    print(f"{'ok  ' if wahr else 'FEHL'} {nr} {aussage}")


print(f"Python {platform.python_version()}, {platform.system()}, {ssl.OPENSSL_VERSION}")

# Schritt 1: die Adresse zerlegen
u = urlsplit("https://www.buecherei.example/katalog?titel=garten#neu")
pruefe("I1", "Schema ist https", u.scheme == "https")
pruefe("I2", "Name ist www.buecherei.example", u.hostname == "www.buecherei.example")
pruefe("I3", "ohne Angabe kein Port in der Adresse (https meint dann 443)", u.port is None)
pruefe("I4", "Pfad /katalog, Abfrage titel=garten, Fragment neu",
       (u.path, u.query, u.fragment) == ("/katalog", "titel=garten", "neu"))

# Reservierte Namen und Adressen
doku = [ipaddress.ip_network(n) for n in
        ("192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24", "2001:db8::/32", "3fff::/20")]
adresse = ipaddress.ip_address("192.0.2.1")
pruefe("I5", "192.0.2.1 liegt in einem Dokumentationsbereich",
       any(adresse in n for n in doku))
try:
    socket.getaddrinfo("www.buecherei.invalid", 443)
    pruefe("I6", "ein Name unter .invalid wird nicht aufgelöst", False)
except socket.gaierror:
    pruefe("I6", "ein Name unter .invalid wird nicht aufgelöst", True)

# Schritte 4 bis 11 am echten Ziel example.com (für Beispiele reserviert)
try:
    treffer = socket.getaddrinfo("example.com", 443, type=socket.SOCK_STREAM)
    pruefe("I7", f"Schritt 4: der Name liefert {len(treffer)} Adresse(n)", len(treffer) > 0)
    familie, typ, proto, _, ziel = sorted(treffer, key=lambda t: t[0] != socket.AF_INET)[0]
    with socket.socket(familie, typ, proto) as roh:
        roh.settimeout(10)
        roh.connect(ziel)
        pruefe("I8", f"Schritt 9: TCP-Verbindung zu Port {ziel[1]} steht", True)
        kontext = ssl.create_default_context()
        with kontext.wrap_socket(roh, server_hostname="example.com") as s:
            pruefe("I9", f"Schritt 10: {s.version()}, Zertifikat und Name geprüft",
                   bool(s.getpeercert()))
            s.sendall(b"GET / HTTP/1.1\r\nHost: example.com\r\n"
                      b"User-Agent: pruefprogramm\r\nConnection: close\r\n\r\n")
            antwort = b""
            while stueck := s.recv(4096):
                antwort += stueck
    erste = antwort.split(b"\r\n", 1)[0].decode()
    pruefe("I10", f"Schritt 11: Antwort beginnt mit „{erste}“", erste.startswith("HTTP/1.1 200"))
    pruefe("I11", "Schritt 12: die Seite verweist auf eine weitere Datei (src=)",
           b"src=" in antwort)
except OSError as e:
    pruefe("I7", f"Netz nicht erreichbar: {e}", False)

print(f"{fehler} Fehler")
sys.exit(1 if fehler else 0)
