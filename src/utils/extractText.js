// Estrazione del testo dai file. Tutto avviene nel browser: i documenti non vengono
// inviati a nessun server e le librerie usate non fanno ricorso ad AI generativa né a servizi esterni.
//   PDF      -> pdf.js, e OCR per le pagine scansionate
//   DOCX     -> mammoth
//   immagini -> OCR con Tesseract
//   EML      -> postal-mime (mail scaricata da Gmail, allegati compresi)

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import PostalMime from 'postal-mime';
import { chiudiOcr, leggiImmagine } from './ocr.js';
import { leggiIcs } from './ics.js';
import { dataLocale } from './date.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Sotto questa soglia la pagina è quasi certamente una scansione con il solo timbro di firma digitale
const MIN_CARATTERI_PAGINA = 80;
const MAX_PAGINE_OCR = 15;
const MAX_LATO_IMMAGINE = 2600;

async function leggiPdf(file, avanzamento) {
  const caricamento = pdfjsLib.getDocument({
    data: await file.arrayBuffer(),
    wasmUrl: '/vendor/pdfjs/wasm/',
    standardFontDataUrl: '/vendor/pdfjs/standard_fonts/'
  });

  try {
    const pdf = await caricamento.promise;
    const pagine = [];
    let pagineOcr = 0;

    for (let i = 1; i <= pdf.numPages; i++) {
      const pagina = await pdf.getPage(i);
      const { items } = await pagina.getTextContent();
      let testo = items.map((item) => (item.str ?? '') + (item.hasEOL ? '\n' : '')).join('');

      if (testo.replace(/\s/g, '').length < MIN_CARATTERI_PAGINA && pagineOcr < MAX_PAGINE_OCR) {
        pagineOcr++;
        avanzamento(`Pagina ${i} di ${pdf.numPages}: riconoscimento del testo (OCR)…`);
        const viewport = pagina.getViewport({ scale: 2.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await pagina.render({ canvas, viewport }).promise;
        const testoOcr = await leggiImmagine(canvas);
        if (testoOcr.trim().length > testo.trim().length) testo = testoOcr;
      }
      pagine.push(testo);
    }
    return pagine.join('\n\n');
  } catch (err) {
    if (err?.name === 'PasswordException') throw new Error('Il PDF è protetto da password.', { cause: err });
    throw err;
  } finally {
    await caricamento.destroy();
  }
}

async function leggiFoto(file, avanzamento) {
  avanzamento('Riconoscimento del testo (OCR)…');
  // createImageBitmap raddrizza le foto del telefono; quelle enormi si rimpiccioliscono per fare prima
  const bitmap = await createImageBitmap(file);
  const scala = Math.min(1, MAX_LATO_IMMAGINE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scala);
  canvas.height = Math.round(bitmap.height * scala);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return leggiImmagine(canvas);
}

function testoDaHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style, script').forEach((el) => el.remove());
  // Ogni riga di tabella resta su una riga sola: "01/02/2027 14:30-15:15 1A"
  doc.querySelectorAll('td, th').forEach((el) => el.replaceChildren(`${el.textContent.replace(/\s+/g, ' ')} `));
  doc.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  doc.querySelectorAll('p, div, tr, li, h1, h2, h3').forEach((el) => el.append('\n'));
  return doc.body.textContent;
}

async function leggiWord(file) {
  const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  return testoDaHtml(value);
}

async function leggiMail(file, avanzamento) {
  const mail = await PostalMime.parse(await file.arrayBuffer());
  const parti = [mail.text || testoDaHtml(mail.html || '')];

  for (const allegato of mail.attachments) {
    if (allegato.disposition === 'inline' || !allegato.filename) continue;
    const fileAllegato = new File([allegato.content], allegato.filename, { type: allegato.mimeType });
    if (!lettorePer(fileAllegato)) continue;
    avanzamento(`Lettura dell'allegato ${allegato.filename}…`);
    parti.push((await leggiFile(fileAllegato, avanzamento)).testo);
  }

  return {
    testo: parti.join('\n\n'),
    oggetto: (mail.subject || '').replace(/^(?:(?:re|r|i|fwd?)\s*:\s*)+/i, '').trim(),
    // Le date senza anno e "domani" vanno riferite al giorno in cui la mail è stata spedita
    oggi: mail.date && !Number.isNaN(Date.parse(mail.date)) ? dataLocale(new Date(mail.date)) : undefined
  };
}

const LETTORI = [
  [/\.pdf$/, /^application\/pdf$/, leggiPdf],
  [/\.docx$/, /wordprocessingml/, leggiWord],
  [/\.(?:png|jpe?g|webp|bmp|gif)$/, /^image\/(?:png|jpeg|webp|bmp|gif)$/, leggiFoto],
  [/\.eml$/, /^message\/rfc822$/, leggiMail],
  [/\.ics$/, /^text\/calendar$/, async (file) => leggiIcs(await file.text())],
  [/\.txt$/, /^text\/plain$/, (file) => file.text()]
];

function lettorePer(file) {
  const nome = file.name.toLowerCase();
  return LETTORI.find(([estensione, tipo]) => estensione.test(nome) || tipo.test(file.type))?.[2];
}

async function leggiFile(file, avanzamento) {
  const lettore = lettorePer(file);
  if (!lettore) {
    throw new Error(
      /\.doc$/i.test(file.name)
        ? 'I vecchi file .doc non sono leggibili dal browser: aprilo in Word e salvalo come .docx o PDF.'
        : 'Formato non supportato. Usa PDF, DOCX, PNG, JPG, EML, ICS o TXT.'
    );
  }
  const risultato = await lettore(file, avanzamento);
  return typeof risultato === 'string' ? { testo: risultato } : risultato;
}

/**
 * Restituisce { testo, oggetto?, oggi?, impegni? }.
 * `avanzamento` riceve i messaggi da mostrare durante la lettura.
 */
export async function estraiTesto(file, avanzamento = () => {}) {
  avanzamento('Lettura del file…');
  try {
    const risultato = await leggiFile(file, avanzamento);
    if (!risultato.testo.trim() && !risultato.impegni?.length) {
      throw new Error('Nel file non è stato trovato nessun testo leggibile.');
    }
    return risultato;
  } finally {
    await chiudiOcr();
  }
}
