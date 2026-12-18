# Tibia Spielehalle

Eigenes Multiplayer-Spiel mit Tibia-Sprites (Client 10.98) zum Zocken von Brettspielen mit Freunden –
ohne OT-Server. Die Map ist die Spielehalle vom eigenen OT (forgotten.otbm, Bereich 33055–33134 / 32805–32869, Ebene 7).

## Aufbau
| Ordner | Inhalt |
|---|---|
| `game/` | **Spielcode** (HTML/JS) – wird per Auto-Updater verteilt |
| `game/version.json` | Versionsnummer. **Bei jeder Änderung +1**, sonst lädt der Updater nichts |
| `shell/` | Startprogramm der exe (`bootstrap.js`): prüft beim Start dieses Repo auf neue `game/version.json`, lädt dann den Ordner `game/` nach `%APPDATA%/TibiaHalle/game` |
| `tools/` | Export der Map/Itemnamen aus den OT-Dateien, Build-Skript, Tests |

Die Tibia-Grafiken (`Tibia.dat`, `Tibia.spr`) sind **nicht** im Repo, sie liegen nur in der exe (`resources/app/data`).

## Multiplayer
- Host-basiert: der Host prüft alle Aktionen und verteilt Änderungen.
- **Raumcode** (WebRTC über PeerJS-Vermittlung, keine IP/Portfreigabe nötig)
- **Direkt per IP** (WebSocket Port 7272, für LAN/VPN/Portfreigabe)

## Neues Spiel hinzufügen
Neue Datei in `game/js/games/`, Objekt mit:
- `id`, `name`, `aliases`, `area: [x0,y0,x1,y1]`, `spawn: [x,y]`
- `setup(host)` – Items/Hebel/Vorrat platzieren (siehe `common.js`: `put`, `lever`, `tagZone`, `stdReset`)
- optional `onUse`, `onMove`, `onStep`, `onBump`, `commands`, `actions`
Dann in `game/js/main.js` in die Spieleliste eintragen und `version.json` hochzählen.
Eigene Items (ohne Tibia-Sprite) in `game/js/custom.js` (IDs ab 100000).

## Befehle im Spiel
`/hilfe`, `/goto <spiel>`, `/tp <name>`, `/wuerfel`, `/reset <spiel|alle>` (Admin), `/admin <name>` (Host),
`/ludo auto an|aus`, `/ludo figuren <ot|hd|krone|rucksack|edelstein>`, `/ludo farbe <rot|blau|gruen|gelb>`
