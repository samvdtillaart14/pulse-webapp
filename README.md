# Pulse Webapp

Zelfstandige webversie van Pulse. De navigatie, het beeldmerk, de iconen van de app en de reken- en protocolmodules zijn gebaseerd op samvdtillaart14/hr-monitor (aed161d). De oude iOS-app en AltStore zijn niet nodig.

## Gebruik

Bij een Bluetooth-fout vóór de apparaatkeuze kun je op je iPhone onder Instellingen → Privacy en beveiliging → Bluetooth controleren of Bluefy toegang heeft. Kies daarna in Pulse onder Live → Instellingen de optie **Zoek band**. Verschijnt de lijst nog steeds niet, probeer dan **Zoek alleen hartslag** met Heart Rate Broadcast ingeschakeld. Deze tweede zoekmethode vraagt alleen om de standaard hartslagservice. WHOOP-historie en batterijgegevens zijn dan niet beschikbaar.

[Open Pulse Webapp](https://samvdtillaart14.github.io/pulse-webapp/) of [bekijk de demo](https://samvdtillaart14.github.io/pulse-webapp/#voorbeeld). Ga naar Live → Instellingen → Zoek band, zet Heart Rate Broadcast aan in WHOOP en selecteer de band. Gebruik op iPhone een browser met Web Bluetooth zoals Bluefy. Safari kan wel lokaal bestanden inlezen. De app verstuurt geen meetgegevens. De browser bewaart ze lokaal per webadres (origin). Andere projecten onder hetzelfde GitHub Pages-domein delen die opslagruimte.

- Vandaag toont slaap, herstel, belasting, dagwaarden, stress per vijf minuten, stappen, handmatige activiteiten, het dagboek, bedtijd en een weekoverzicht.
- Live toont bpm, zone, RR, HRV en huidtemperatuur. Nieuwe metingen worden standaard automatisch opgeslagen. HRV, RR, de opnamevoorkeur en de CSV-knoppen staan onder Live → Instellingen.
- Gezondheid bevat profiel, leeftijdsschatting, nachtgegevens en rapporten. Je vindt de zones onder Belasting en de wektijd onder Vannacht.
- Via Live → Instellingen → Toon voorbeeldgegevens of de URL met #voorbeeld zie je een aparte demonstratie. Tik bovenaan om deze te sluiten. Het voorbeeld wordt nooit als meting opgeslagen.
- Importeer HARTSLAG_*.csv of de dagbestanden uit de map data van Pulse. Ruwe BLE-logs en zip-bestanden vallen buiten deze import. Exporteer elk gewenst dagbestand voordat je browsergegevens wist.

## Grenzen

Een webpagina kan bij een vergrendeld scherm pauzeren. Sluiten van het tabblad stopt de opname. Een service worker kan geen Bluetooth uitlezen. Bij een onderbreking probeert de pagina opnieuw te verbinden. Op browsers met getDevices probeert Pulse een eerder toegestane band weer te verbinden na openen. Zonder getDevices, zoals in Bluefy, toont Pulse na openen de knop **Verbind met [band]**. Die zoekt alleen de vorige band, zodat één tik in de kiezer volstaat. Verbreek wist de apparaatkeuze.

De standaard hartslagservice is 180D/2A37. Bij WHOOP 5 wordt ook FD4B0005 gelezen. Als de instelling voor historie aan staat vraagt de app beschikbare geschiedenis op met commando 22 bij verbinden en bij terugkeer. Er wordt nooit een wisbevestiging (23) verstuurd. De historie kan hierdoor beperkt blijven tot het eerste blok. De app kan ook historische meldingen tijdens een andere synchronisatie ontvangen. Tijd zonder metingen blijft leeg.

De hoofdtabs volgen de SwiftUI-bron. Details en instellingen zijn vereenvoudigd. De JS-scores gebruiken zeven kalenderdagen, nachtvensters van 18 tot 14 uur en vier eerdere HRV-nachten voor herstel. Zonder bewegingsdata is slaap minder betrouwbaar. Scores zijn schattingen. De planner zet geen wekker. GPS, gedrag van de iOS-widget, achtergrondtaken, automatische activiteitsherkenning, meldingen en bandbediening zijn niet overgezet.

## Ontwikkeling

Geen externe afhankelijkheden. Start lokaal met `python -m http.server 8000 --bind 127.0.0.1 --directory docs` en open http://localhost:8000. Draai `node --test tests.mjs` met Node 22 of hoger. Voor hosting volstaat de map docs via HTTPS.

Test op echte hardware door een band te verbinden, twee minuten te meten, je iPhone te vergrendelen, twee minuten te wachten en de tijdstempels in de dag-CSV te vergelijken. Controleer ook handmatig verbreken en buiten bereik gaan. Wis geen oude bronbestanden voor je de export hebt gecontroleerd.

