# Note Printer

Een zelfstandige Umbrel-app om notities op een via USB aangesloten DYMO LabelWriter 400 of 450 te printen. De app gebruikt DYMO 99014-labels (54 × 101 mm).

## Wat kan de app?

**Eten** (liggend 99014-label, 101 × 54 mm)

- Naam van het gerecht, vriezer of koelkast, porties of gewicht.
- Dag van maken en een grote ‘op vóór’-datum. De termijn wordt per soort ingevuld en is aan te passen; het is een richtlijn, geen garantie.
- Eerder gemaakte gerechten met één tik opnieuw, met de datum van vandaag.

**Notities** (staand 99014-label)

- Negen indelingen plus vrije notitie, eigen sjablonen, afvinkvakjes, meerdere labels, Aan/Van, afspraakmoment, pictogram of foto en QR-code.
- Notities bewaren, afdrukgeschiedenis, printerwachtrij en een Siri Opdrachten-link (`?text=…`).

Het voorbeeld op het scherm wordt van dezelfde PDF gemaakt die naar de printer gaat.

## Installeren in Umbrel

1. Open in de Umbrel App Store het menu **Community App Stores**.
2. Voeg `https://github.com/TheRoyalCaptain/Note-Printer` toe.
3. Open **Note Printer** in die store en installeer de app.
4. Sluit de DYMO via USB op dezelfde Umbrel-server aan en plaats een rol 99014-labels.

De GitHub Actions-workflow bouwt de image voor AMD64 en ARM64 en publiceert deze in GHCR. Wacht op een geslaagde workflow en een openbaar pakket voordat je de app installeert. De Umbrel-proxy beschermt de app met zijn toegangsscherm; de app heeft geen extra eigen account.

## Gebruik

Open Note Printer vanuit Umbrel. Kies **Eten**, typ de naam en druk op **Print label**. Bij **Notitie** kies je een indeling en typ je de tekst; de indeling wisselen laat je tekst staan. Onder **Bewaard** staan je notities en alles wat geprint is. Een verzonden opdracht is nog geen bevestiging dat het label fysiek geprint is. De DYMO 5-serie wordt niet ondersteund.

## Lokale ontwikkeling

`docker compose up --build -d` en open `http://localhost:8080`. Houd de lokale ontwikkelpoort op een vertrouwd netwerk: buiten Umbrel is geen login aanwezig.

Tests uitvoeren: `python -m unittest discover -s tests`.

Opgeslagen notities, sjablonen en afdrukgeschiedenis staan in SQLite onder `/data` (bij Umbrel: de persistente appgegevens). Voorbeeld en printopdracht gebruiken tijdelijke bestanden die direct worden verwijderd. Voor het voorbeeld is `pdftoppm` (poppler-utils) nodig. Verwijder de appgegevens alleen als je ook de bewaarde inhoud wilt verwijderen.
