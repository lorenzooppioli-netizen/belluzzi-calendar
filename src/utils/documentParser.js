import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import Tesseract from 'tesseract.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const MONTHS_IT = {
  gennaio: '01',
  febbraio: '02',
  marzo: '03',
  aprile: '04',
  maggio: '05',
  giugno: '06',
  luglio: '07',
  agosto: '08',
  settembre: '09',
  ottobre: '10',
  novembre: '11',
  dicembre: '12'
};

export function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function ocrPdfPages(pdf, maxPages = 5) {
  const pagesToProcess = Math.min(pdf.numPages, maxPages);
  let ocrText = '';

  for (let i = 1; i <= pagesToProcess; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({ canvasContext: ctx, viewport }).promise;
    const {
      data: { text }
    } = await Tesseract.recognize(canvas, 'ita');
    ocrText += `${text}\n`;
  }

  return ocrText;
}

export async function extractRawText(file) {
  const fileType = file.type || '';
  const fileName = file.name.toLowerCase();

  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      fullText += `${textContent.items.map((item) => item.str).join(' ')}\n`;
    }

    if (!fullText.trim()) {
      fullText = await ocrPdfPages(pdf);
    }

    if (!fullText.trim()) {
      throw new Error(
        'Impossibile estrarre testo dal PDF (né selezionabile né tramite OCR).'
      );
    }
    return fullText;
  }

  if (fileName.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  }

  if (fileType.startsWith('image/')) {
    const {
      data: { text }
    } = await Tesseract.recognize(file, 'ita');
    return text;
  }

  throw new Error('Formato file non supportato. Usa PDF, DOCX, PNG o JPG.');
}

function parseDateToken(dayStr, monthStr, yearStr, fallbackYear) {
  const day = String(parseInt(dayStr, 10)).padStart(2, '0');
  const month = /^\d+$/.test(monthStr)
    ? String(parseInt(monthStr, 10)).padStart(2, '0')
    : MONTHS_IT[monthStr.toLowerCase()];
  if (!month) return null;
  const year = yearStr || String(fallbackYear);
  return `${year}-${month}-${day}`;
}

function extractDateRange(text) {
  const fallbackYear = new Date().getFullYear();
  const bodySplit = text.split(/(?:si comunica|si informa|si avvisa|convocaz)/i);
  const searchPool = bodySplit.length > 1 ? bodySplit.slice(1).join(' ') : text;

  const findIn = (str) => {
    const monthsPattern = Object.keys(MONTHS_IT).join('|');

    // Intervallo testuale: "dal 10 al 12 febbraio 2027" o "dal 10 gennaio al 12 gennaio 2027"
    const rangeTxtRegex = new RegExp(
      `\\bdal(?:l['’])?\\s+(0?[1-9]|[12]\\d|3[01])(?:\\s+(${monthsPattern}))?(?:\\s+(20\\d{2}))?\\s+al(?:l['’])?\\s+(0?[1-9]|[12]\\d|3[01])\\s+(${monthsPattern})(?:\\s+(20\\d{2}))?\\b`,
      'i'
    );
    const rangeTxtMatch = str.match(rangeTxtRegex);
    if (rangeTxtMatch) {
      const [, d1, m1, y1, d2, m2, y2] = rangeTxtMatch;
      const yearEnd = y2 || y1 || fallbackYear;
      const yearStart = y1 || yearEnd;
      const monthEnd = m2;
      const monthStart = m1 || monthEnd;
      const start = parseDateToken(d1, monthStart, yearStart, fallbackYear);
      const end = parseDateToken(d2, monthEnd, yearEnd, fallbackYear);
      if (start && end) return { start, end };
    }

    // Intervallo numerico: "dal 10/02/2027 al 12/02/2027"
    const rangeNumMatch = str.match(
      /\bdal\s+(0?[1-9]|[12]\d|3[01])[\/\-.](0?[1-9]|1[0-2])[\/\-.](20\d{2})\s+al\s+(0?[1-9]|[12]\d|3[01])[\/\-.](0?[1-9]|1[0-2])[\/\-.](20\d{2})\b/i
    );
    if (rangeNumMatch) {
      const [, d1, m1, y1, d2, m2, y2] = rangeNumMatch;
      return {
        start: parseDateToken(d1, m1, y1, fallbackYear),
        end: parseDateToken(d2, m2, y2, fallbackYear)
      };
    }

    // Singola data numerica
    const numMatch = str.match(
      /\b(0?[1-9]|[12]\d|3[01])[\/\-.](0?[1-9]|1[0-2])[\/\-.](20\d{2})\b/
    );
    if (numMatch) {
      const [, d, m, y] = numMatch;
      const date = parseDateToken(d, m, y, fallbackYear);
      return { start: date, end: date };
    }

    // Singola data testuale
    const txtRegex = new RegExp(
      `\\b(0?[1-9]|[12]\\d|3[01])\\s+(${monthsPattern})(?:\\s+(20\\d{2}))?\\b`,
      'i'
    );
    const txtMatch = str.match(txtRegex);
    if (txtMatch) {
      const [, d, m, y] = txtMatch;
      const date = parseDateToken(d, m, y, fallbackYear);
      return { start: date, end: date };
    }

    return null;
  };

  return (
    findIn(searchPool) ||
    findIn(text) || {
      start: getLocalDateString(),
      end: getLocalDateString()
    }
  );
}

export function parseCircularData(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const cleanText = rawText.replace(/\s+/g, ' ').trim();

  const { start: startDate, end: endDate } = extractDateRange(cleanText);

  const timeRangeRegex =
    /(?:dalle\s+ore|dalle|ore)\s*([01]?\d|2[0-3])[:.]([0-5]\d)(?:\s*(?:alle(?:\s+ore)?|-|–)\s*([01]?\d|2[0-3])[:.]([0-5]\d))?/i;
  const timeMatch = cleanText.match(timeRangeRegex);

  let startTime = '08:00';
  let endTime = '09:00';
  let allDay = true;

  if (timeMatch) {
    allDay = false;
    const startH = parseInt(timeMatch[1], 10);
    const startM = timeMatch[2];
    startTime = `${String(startH).padStart(2, '0')}:${startM}`;

    if (timeMatch[3] && timeMatch[4]) {
      endTime = `${String(parseInt(timeMatch[3], 10)).padStart(2, '0')}:${timeMatch[4]}`;
    } else if (startH >= 23) {
      endTime = '23:59';
    } else {
      endTime = `${String(startH + 1).padStart(2, '0')}:${startM}`;
    }
  }

  const subjectRegex =
    /Oggetto:\s*(.+?)(?=\s*(?:Si comunica|Si informa|Si avvisa|Vista|Il Dirigente|Classi|Rimini|$))/i;
  const subjectMatch = cleanText.match(subjectRegex);
  const fallbackTitle =
    lines.find((l) => l.length > 5 && l.length < 120) || 'Nuova Circolare Scolastica';
  const title = subjectMatch ? subjectMatch[1].trim() : fallbackTitle;

  const headerSlice = cleanText.slice(0, 350);
  const headerDocenti = /(?:ai|a tutti i)\s+docenti/i.test(headerSlice);
  const headerStudenti = /(?:agli\s+studenti|agli\s+alunni|alle\s+classi)/i.test(headerSlice);

  let target = 'Tutti';
  if (headerDocenti && !headerStudenti) {
    target = 'Docenti';
  } else if (headerStudenti && !headerDocenti) {
    target = 'Studenti';
  } else {
    const isDocenti = /\bdocenti\b/i.test(cleanText);
    const isStudenti = /\b(?:studenti|alunni|classi)\b/i.test(cleanText);
    if (isDocenti && !isStudenti) target = 'Docenti';
    if (isStudenti && !isDocenti) target = 'Studenti';
  }

  return {
    title,
    start: allDay ? startDate : `${startDate}T${startTime}`,
    end: allDay ? endDate : `${endDate}T${endTime}`,
    allDay,
    target,
    rawPreview: cleanText.slice(0, 300)
  };
}