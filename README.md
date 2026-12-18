# Tibia Arcade (TibiaHalle)

Eigenes Multiplayer-Spiel mit Tibia-Sprites (Client 10.98) zum Zocken von Spielen mit Freunden – ohne OT-Server.

## Spiele
Ludo, Schach, Mühle, Reversi, Tic-Tac-Toe, Vier gewinnt, Fußball, UNO, Mau Mau, Schwimmen (31), Blackjack, Memory, Minesweeper, Dame, Fünf in einer Reihe (Gomoku), Bomberman, Fangen. Figurensets für die Brettspiele (`/skin <spiel> <set>` oder Hebel).

## Aufbau
| Ordner | Inhalt |
|---|---|
| `game/` | **Spielcode** (HTML/JS) – wird per Auto-Updater verteilt |
| `game/version.json` | Versionsnummer. **Bei jeder Änderung +1**, sonst lädt der Updater nichts |
| `game/js/games/` | Ein Modul pro Spiel, Liste in `index.js` |
| `game/assets/` | Map (`map.json`), Layout (`layout.json`), Itemnamen, Zusatzdaten, OTClient-Schrift/Cursor/Slots |
| `shell/` | Startprogramm der exe (`bootstrap.js`): prüft beim Start `game/version.json` hier im Repo und lädt `game/` nach `%APPDATA%/TibiaHalle/game` |
| `tools/` | `map_builder.py` (baut die Arcade-Map), Exporte, Build-Skript, automatische Tests |

Die Tibia-Grafiken (`Tibia.dat`, `Tibia.spr`) sind **nicht** im Repo, sie liegen nur in der exe (`resources/app/data`).
Gespeicherte Räume: `%APPDATA%/TibiaHalle/rooms/<RAUMCODE>.json` (Autosave alle 20 s).

## Multiplayer
Host-basiert (Host prüft alles). Beitreten per **Raumcode** (WebRTC über PeerJS, keine IP nötig) oder **direkt per IP** (Port 7272).

## Befehle
`/help`, `/games`, `/goto <spiel>`, `/tp <name>`, `/roll`, `/pos` · Admin: `/i <server-id|name>, <anzahl>`, `/reset <spiel|all>`, `/speed <ms>`, `/tibiarange`, `/bring <name>` · Host: `/admin <name>`, `/save`
Spiele: `/ludo auto on|off`, `/ludo skin <hd|krone|ot|rucksack>`, `/ludo color <farbe>`, `/uno join|start|leave`, `/tag start|stop`, `/flag`

## Neues Spiel hinzufügen
1. Platz auf der Map in `tools/map_builder.py` anlegen, Koordinaten in `L['<id>']` eintragen, `python3 map_builder.py`
2. Modul in `game/js/games/` (siehe `extra.js`): `id`, `name`, `setup(host)`, optional `onUse`, `onMove`, `afterMove`, `onStep`, `onBump`, `onAct` (Leertaste), `commands`, `actions.reset`, `ui` (Fenster beim Spieler, siehe `uno.js`)
3. In `game/js/games/index.js` eintragen, `game/version.json` +1, pushen.
