// OCR con Tesseract. Motore e dizionario italiano sono pubblicati insieme all'app
// (cartella /vendor, copiata da scripts/copia-vendor.js): nessun CDN, e funziona anche senza rete.

import { createWorker, OEM } from 'tesseract.js';

const LINGUA_URL = '/vendor/tesseract/ita.traineddata.gz';
let workerPromise = null; // motore della lettura in corso

function creaMotore() {
  return createWorker('ita', OEM.LSTM_ONLY, {
    workerPath: '/vendor/tesseract/worker.min.js',
    corePath: '/vendor/tesseract',
    langPath: '/vendor/tesseract',
    workerBlobURL: false,
    cacheMethod: 'none' // alla cache pensa il service worker
  });
}

export async function leggiImmagine(immagine) {
  workerPromise ??= creaMotore();
  const worker = await workerPromise;
  const { data } = await worker.recognize(immagine);
  return data.text;
}

export async function chiudiOcr() {
  if (!workerPromise) return;
  const chiusura = workerPromise;
  workerPromise = null;
  const worker = await chiusura.catch(() => null);
  await worker?.terminate();
}

// Scarica in anticipo i file dell'OCR, così le foto si leggono anche offline.
// Avviare il motore una volta fa passare dal service worker proprio i file adatti a questo dispositivo.
export async function preparaOcrOffline() {
  if (!navigator.serviceWorker?.controller || navigator.connection?.saveData) return;
  if (await caches.match(LINGUA_URL, { ignoreVary: true })) return;
  // Un motore separato: chiudere quello in uso bloccherebbe una lettura iniziata nel frattempo
  const worker = await creaMotore();
  await worker.terminate();
}
