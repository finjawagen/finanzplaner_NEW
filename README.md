# Mein Finanzplaner

Haushaltsbuch als Web-App für den Startbildschirm. Liest CSV-Exporte von DKB und Trade Republic.
Alle Finanzdaten bleiben im Browser des Geräts, hier liegt nur der App-Code.

- `index.html`: die ganze App
- `sw.js`: Offline-Start und Updates
- `test/`: Tests mit erfundenen Daten (`node test/test.js`, `node test/pwa.js`, `node test/lock.js`, `node test/food.js`, brauchen Playwright)

Schrift: Figtree, SIL Open Font License (`figtree-LICENSE.txt`).

## Angebote
`angebote.js` holt einmal am Tag (GitHub Action „Angebote holen“) die Angebote von Aldi Nord und Aldi Süd in `angebote.json`. Die App vergleicht sie auf dem Gerät mit der Einkaufsliste.
