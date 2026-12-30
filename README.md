# Belluzzi Calendar

Web app (PWA) per i docenti dell'Istituto "Belluzzi da Vinci": legge le circolari scolastiche e le mail, ne ricava gli impegni e li mette in un calendario.

Sito: https://belluzzi-calendar.vercel.app

## Cosa fa

- Legge circolari in PDF (anche scansionate), Word `.docx` e foto PNG/JPG, mail `.eml` con i loro allegati, calendari `.ics` e testo incollato.
- Trova numero, oggetto, destinatari, date, orari, luogo e scadenze. Una circolare con più date produce più impegni.
- Mostra i dati trovati, con la frase da cui vengono, e li salva solo dopo la conferma.
- Archivia le circolari con il file originale, con ricerca nel testo.
- Invia gli impegni al calendario del PC o del telefono con un file `.ics`, che si apre e si conferma. Il browser non può scrivere da solo nel calendario del sistema. Per il singolo impegno ci sono anche i collegamenti a Google Calendar e Outlook.
- Si installa su telefono e computer e funziona senza rete. Su Android compare nel menu "Condividi", per esempio da Gmail.

## Niente AI

La lettura avviene tutta nel browser e nessun documento viene inviato a un server.

| Passaggio | Strumento |
| --- | --- |
| Testo dei PDF | pdf.js |
| Testo dei file Word | mammoth |
| Testo di foto e scansioni | Tesseract, un motore OCR che gira sul dispositivo |
| Mail | postal-mime |
| Date, orari, oggetto, destinatari | espressioni regolari e regole fisse in `src/utils/circularParser.js` |

Tesseract riconosce le lettere con una piccola rete neurale (LSTM) già addestrata. Non è AI generativa e non usa servizi esterni: trasforma solo un'immagine in testo.

## Come è fatto

```
src/
  App.jsx                   stato dell'app e schede
  components/
    Importa.jsx             scelta del file o testo incollato
    Verifica.jsx            controllo dei dati prima di salvare
    Calendario.jsx          calendario (FullCalendar)
    Circolari.jsx           archivio
    FinestraImpegno.jsx     nuovo impegno e modifica
  utils/
    extractText.js          file -> testo
    ocr.js                  immagine -> testo
    circularParser.js       testo -> impegni
    ics.js                  formato .ics e Google Calendar
    archivio.js             circolari in IndexedDB
public/
  manifest.json, sw.js      parte PWA
```

Gli impegni stanno in `localStorage`, le circolari con i file in IndexedDB. I dati restano quindi sul singolo dispositivo: per passarli a un'altra persona si usa l'esportazione `.ics`.

## Sviluppo

```bash
npm install
npm run dev      # sviluppo
npm test         # test del parser e del formato .ics
npm run build    # versione da pubblicare, in dist/
```

Il service worker elenca i file da salvare solo nella versione costruita: per provare l'uso offline servono `npm run build` e `npm run preview`.

## Inserimento nel portale della scuola

```html
<iframe src="https://belluzzi-calendar.vercel.app" title="Calendario impegni" width="100%" height="900"></iframe>
```
