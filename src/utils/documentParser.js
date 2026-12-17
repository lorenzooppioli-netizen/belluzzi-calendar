import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import Tesseract from 'tesseract.js';

// Configura il worker di pdf.js usando la versione installata in locale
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

/**
 * 1. ESTRAZIONE TESTO GREZZO IN BASE AL FORMATO (PDF, DOCX, IMMAGINI)
 */
export async function extractRawText(file) {
  const fileType = file.type || '';
  const fileName = file.name.toLowerCase();

  // Caso A: File PDF
  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      fullText += textContent.items.map((item) => item.str).join(' ') + '\n';
    }

    if (!fullText.trim()) {
      throw new Error(
        'Questo PDF non contiene testo selezionabile (probabilmente è una scansione). Caricalo come immagine PNG/JPG per usare l’OCR.'
      );
    }
    return fullText;
  }

  // Caso B: File Word (.docx)
  if (fileName.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  }

  // Caso C: Immagini (.png, .jpg, .jpeg) -> OCR classico con Tesseract
  if (fileType.startsWith('image/')) {
    const {
      data: { text }
    } = await Tesseract.recognize(file, 'ita');
    return text;
  }

  throw new Error('Formato file non supportato. Usa PDF, DOCX, PNG o JPG.');
}

/**
 * Estrae la data più probabile dell'evento (evitando la data di emissione in testata)
 */
function extractBestDate(text) {
  const currentYear = new Date().getFullYear();

  // Cerca prima nel corpo (dopo "Oggetto:" o dopo "Si comunica/informa") se presente
  const bodySplit = text.split(/(?:si comunica|si informa|si avvisa|convocaz)/i);
  const searchPool = bodySplit.length > 1 ? bodySplit.slice(1).join(' ') : text;

  const findDateIn = (str) => {
    // 1. Formato numerico: 15/01/2027, 15-01-2027, 15.01.2027
    const numMatch = str.match(/\b(0?[1-9]|[12]\d|3[01])[\/\-.](0?[1-9]|1[0-2])[\/\-.](20\d{2})\b/);
    if (numMatch) {
      const [, day, month, year] = numMatch;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }

    // 2. Formato testuale italiano: "15 gennaio 2027" o "20 gennaio"
    const monthsPattern = Object.keys(MONTHS_IT).join('|');
    const txtRegex = new RegExp(`\\b(0?[1-9]|[12]\\d|3[01])\\s+(${monthsPattern})(?:\\s+(20\\d{2}))?\\b`, 'i');
    const txtMatch = str.match(txtRegex);
    if (txtMatch) {
      const [, day, monthName, year] = txtMatch;
      const month = MONTHS_IT[monthName.toLowerCase()];
      const resolvedYear = year || String(currentYear);
      return `${resolvedYear}-${month}-${day.padStart(2, '0')}`;
    }

    return null;
  };

  return findDateIn(searchPool) || findDateIn(text) || new Date().toISOString().split('T')[0];
}

/**
 * 2. PARSING DETERMINISTICO TRAMITE REGEX (NO-AI)
 */
export function parseCircularData(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const cleanText = rawText.replace(/\s+/g, ' ').trim();

  // 1. Data
  const formattedDate = extractBestDate(cleanText);

  // 2. Fascia oraria (es. "dalle ore 14:30 alle ore 16:30" o "ore 09.00 - 11.00")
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
      endTime = `${timeMatch[3].padStart(2, '0')}:${timeMatch[4]}`;
    } else if (startH >= 23) {
      endTime = '23:59';
    } else {
      endTime = `${String(startH + 1).padStart(2, '0')}:${startM}`;
    }
  }

  // 3. Oggetto / Titolo (con fallback sulla prima riga significativa)
  const subjectRegex =
    /Oggetto:\s*(.+?)(?=\s*(?:Si comunica|Si informa|Si avvisa|Vista|Il Dirigente|Classi|Rimini|$))/i;
  const subjectMatch = cleanText.match(subjectRegex);
  const fallbackTitle = lines.find((l) => l.length > 5 && l.length < 120) || 'Nuova Circolare Scolastica';
  const title = subjectMatch ? subjectMatch[1].trim() : fallbackTitle;

  // 4. Destinatari (priorità alle formule di intestazione)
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
    start: allDay ? formattedDate : `${formattedDate}T${startTime}`,
    end: allDay ? formattedDate : `${formattedDate}T${endTime}`,
    allDay,
    target,
    rawPreview: cleanText.slice(0, 300)
  };
}