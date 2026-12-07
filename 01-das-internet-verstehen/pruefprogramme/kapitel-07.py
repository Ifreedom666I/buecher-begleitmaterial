"""Prüfprogramm zu Kapitel 7 von „Das Internet verstehen“ (B.Eng. Arthur Hardy Kotsch).

Zerlegt Namen, prüft die Längengrenzen und folgt der Zuständigkeit von der Wurzel bis zur
Zone: Es fragt dafür nacheinander öffentliche Namensserver nach example.com und denic.de.
Liest die Hosts-Datei dieses Rechners, gibt daraus aber nichts aus. Verändert nichts.
Braucht Netz und Python ab 3.10, keine Zusatzpakete. Manche VPN und Firmennetze sperren Fragen
an fremde Namensserver; dann schlagen Z5 bis Z13 fehl, ohne dass die Aussagen falsch wären.

Aufruf:  python kapitel-07.py
"""
import platform
import secrets
import socket
import struct
import sys
import urllib.request
from pathlib import Path

fehler = 0
WURZEL_A = "198.41.0.4"  # a.root-servers.net
A, NS, SOA, AAAA = 1, 2, 6, 28


def pruefe(nr, aussage, wahr):
    global fehler
    fehler += 0 if wahr else 1
    print(f"{'ok  ' if wahr else 'FEHL'} {nr} {aussage}")


def marken(name):
    """Die Marken eines Namens, von links nach rechts, ohne die leere Marke der Wurzel."""
    return [m for m in name.rstrip(".").split(".") if m]


def kodiere(name):
    """Name in der Form, in der er über die Leitung geht: je Marke Länge und Zeichen, dann 0."""
    aus = b""
    for m in marken(name):
        roh = m.encode("ascii")
        if len(roh) > 63:
            raise ValueError("Marke länger als 63 Byte")
        aus += bytes([len(roh)]) + roh
    aus += b"\0"
    if len(aus) > 255:
        raise ValueError("Name länger als 255 Byte")
    return aus


def lies_name(daten, i):
    teile, ende = [], None
    while True:
        n = daten[i]
        if n & 0xC0 == 0xC0:  # Verweis auf eine frühere Stelle der Nachricht
            ende = ende or i + 2
            i = ((n & 0x3F) << 8) | daten[i + 1]
        elif n == 0:
            return ".".join(teile).lower() + ".", ende or i + 1
        else:
            teile.append(daten[i + 1:i + 1 + n].decode("ascii", "replace"))
            i += 1 + n


def frage(server, name, typ):
    """Eine Frage ohne Bitte um Weiterreichen (kein RD-Bit) an genau diesen Server."""
    kennung = secrets.randbits(16)
    opt = b"\0" + struct.pack("!HHIH", 41, 1232, 0, 0)
    paket = struct.pack("!6H", kennung, 0, 1, 0, 0, 1) + kodiere(name) + struct.pack("!HH", typ, 1) + opt
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(5)
        s.connect((server, 53))
        for versuch in range(3):
            try:
                s.send(paket)
                daten = s.recv(4096)
                break
            except TimeoutError:
                if versuch == 2:
                    raise
    k, flags, fragen, *anzahl = struct.unpack("!6H", daten[:12])
    if k != kennung or flags & 0x0200:
        raise OSError("Antwort passt nicht oder ist abgeschnitten")
    i = 12
    for _ in range(fragen):
        _, i = lies_name(daten, i)
        i += 4
    abschnitte = []
    for n in anzahl:
        eintraege = []
        for _ in range(n):
            wem, i = lies_name(daten, i)
            t, _, _, laenge = struct.unpack("!HHIH", daten[i:i + 10])
            i += 10
            if t == NS:
                wert, _ = lies_name(daten, i)
            elif t == A:
                wert = socket.inet_ntop(socket.AF_INET, daten[i:i + 4])
            elif t == AAAA:
                wert = socket.inet_ntop(socket.AF_INET6, daten[i:i + 16])
            else:
                wert = None
            eintraege.append((wem, t, wert))
            i += laenge
        abschnitte.append(eintraege)
    antwort, zustaendig, zusatz = abschnitte
    return {"code": flags & 0x000F, "aa": bool(flags & 0x0400), "antwort": antwort,
            "zustaendig": zustaendig, "zusatz": zusatz}


def adresse_eines_servers(verweis):
    """IPv4-Adresse eines der genannten Namensserver: aus dem Zusatzteil, sonst vom System."""
    namen = [w for _, t, w in verweis["zustaendig"] if t == NS]
    for wem, t, wert in verweis["zusatz"]:
        if t == A and wem in namen:
            return wert
    return socket.getaddrinfo(namen[0].rstrip("."), 53, socket.AF_INET)[0][4][0]


def delegation(antwort):
    return sorted({wem for wem, t, _ in antwort["zustaendig"] if t == NS})


print(f"Python {platform.python_version()}, {platform.system()}")

pruefe("Z1", "www.buecherei.example. hat drei Marken; dahinter steht die leere Marke der Wurzel",
       marken("www.buecherei.example.") == ["www", "buecherei", "example"] and kodiere("www.buecherei.example")[-1] == 0)


def passt(name):
    try:
        kodiere(name)
        return True
    except ValueError:
        return False


pruefe("Z2", "eine Marke darf 63 Byte haben, 64 nicht", passt("a" * 63 + ".example") and not passt("a" * 64 + ".example"))
lang = ".".join(["a" * 63] * 3 + ["b" * 61])
pruefe("Z3", "ein Name passt bis 255 Byte, ein Byte mehr nicht", len(kodiere(lang)) == 255 and not passt(lang + "b"))
umlaut = "bücherei".encode("idna").decode()
pruefe("Z4", f"aus bücherei wird für das DNS {umlaut}", umlaut == "xn--bcherei-n2a")

try:
    w = frage(WURZEL_A, ".", NS)
    namen = sorted(wert for _, t, wert in w["antwort"] if t == NS)
    pruefe("Z5", f"die Wurzel nennt 13 Namensserver, {namen[0]} bis {namen[-1]}",
           namen == [f"{b}.root-servers.net." for b in "abcdefghijklm"] and w["aa"])

    for nr, ziel, endung, zone in (("Z6", "www.example.com", "com.", "example.com."),
                                   ("Z9", "www.denic.de", "de.", "denic.de.")):
        eins = frage(WURZEL_A, ziel, A)
        pruefe(nr, f"die Wurzel antwortet zu {ziel} nicht selbst, sie verweist auf die Server von {endung}",
               not eins["antwort"] and not eins["aa"] and delegation(eins) == [endung])
        zwei = frage(adresse_eines_servers(eins), ziel, A)
        pruefe(f"Z{int(nr[1:]) + 1}", f"ein Server von {endung} verweist weiter auf die Server von {zone}",
               not zwei["antwort"] and delegation(zwei) == [zone])
        drei = frage(adresse_eines_servers(zwei), ziel, A)
        pruefe(f"Z{int(nr[1:]) + 2}", f"ein Server von {zone} antwortet verbindlich (AA gesetzt)",
               drei["aa"] and bool(drei["antwort"]))
        if nr == "Z6":
            beigelegt = [wem for wem, t, _ in eins["zusatz"] if t == A]
            pruefe("Z12", f"der Verweis auf {endung} legt Adressen der Namensserver bei ({len(beigelegt)} IPv4)",
                   bool(beigelegt))

    nichts = frage(WURZEL_A, "drucker.invalid", A)
    pruefe("Z13", "zu einem Namen unter .invalid sagt die Wurzel: gibt es nicht (NXDOMAIN)", nichts["code"] == 3)
except OSError as e:
    print(f"info Namensserver nicht erreichbar: {e} (ein VPN oder eine Firewall kann fremde Namensserver sperren)")
    fehler += 1

try:
    with urllib.request.urlopen("https://data.iana.org/TLD/tlds-alpha-by-domain.txt", timeout=20) as r:
        zeilen = r.read().decode("ascii").split()
    kopf = zeilen.index("UTC") + 1
    liste = zeilen[kopf:]
    print(f"info Liste der IANA, Version {zeilen[2].rstrip(',')}: {len(liste)} Endungen, davon "
          f"{sum(len(x) == 2 for x in liste)} mit zwei Zeichen, {sum(x.startswith('XN--') for x in liste)} in anderen Schriften")
    pruefe("Z14", "DE, BOX und ARPA stehen in der Liste, INTERNAL und EXAMPLE nicht",
           {"DE", "BOX", "ARPA"} <= set(liste) and not {"INTERNAL", "EXAMPLE"} & set(liste))
except OSError as e:
    print(f"info Liste nicht abrufbar: {e}")
    fehler += 1

hosts = Path(r"C:\Windows\System32\drivers\etc\hosts" if platform.system() == "Windows" else "/etc/hosts")
inhalt = hosts.read_text(encoding="utf-8", errors="replace").splitlines()
eintraege = [z for z in inhalt if z.split("#")[0].strip()]
print(f"info Hosts-Datei vorhanden, {len(eintraege)} Einträge neben {len(inhalt) - len(eintraege)} Leer- und Kommentarzeilen")
pruefe("Z15", "localhost führt auf den eigenen Rechner",
       {a[4][0] for a in socket.getaddrinfo("localhost", None)} <= {"127.0.0.1", "::1"})

print(f"{fehler} Fehler")
sys.exit(1 if fehler else 0)
