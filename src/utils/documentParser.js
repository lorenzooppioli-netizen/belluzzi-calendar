import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import Tesseract from 'tesseract.js';

// Configura il worker di pdf.js usando la versione installata in locale
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

/**
 * 1. ESTRAZIONE TESTO GREZZO IN BASE AL FORMATO (PDF, DOCX, IMMAGINI)
 */
export async function extractRawText(file) {
  const fileType = file.type;
  const fileName = file.name.toLowerCase();

  // Caso A: File PDF
  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getPageContent ? await page.getPageContent() : await page.getTextContent();
      fullText += textContent.items.map((item) => item.str).join(' ') + '\n';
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
    const { data: { text } } = await Tesseract.recognize(file, 'ita');
    return text;
  }

  throw new Error('Formato file non supportato. Usa PDF, DOCX, PNG o JPG.');
}

/**
 * 2. PARSING DETERMINISTICO TRAMITE REGEX (NO-AI)
 */
export function parseCircularData(rawText) {
  const cleanText = rawText.replace(/\s+/g, ' ').trim();

  // RegEx 1: Estrazione Data (es. 15/01/2026 o 15-01-2026)
  const dateRegex = /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/;
  const dateMatch = cleanText.match(dateRegex);
  
  let formattedDate = new Date().toISOString().split('T')[0];
  if (dateMatch) {
    const [_, day, month, year] = dateMatch;
    formattedDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  // RegEx 2: Estrazione Fascia Oraria (es. "dalle ore 14:30 alle ore 16:30" o "ore 09.00 - 11.00")
  const timeRangeRegex = /(?:dalle\s+ore|ore)\s*(\d{1,2})[:.](\d{2})(?:\s*(?:alle(?:\s+ore)?|-)\s*(\d{1,2})[:.](\d{2}))?/i;
  const timeMatch = cleanText.match(timeRangeRegex);

  let startTime = '08:00';
  let endTime = '09:00';
  let allDay = true;

  if (timeMatch) {
    allDay = false;
    startTime = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
    if (timeMatch[3] && timeMatch[4]) {
      endTime = `${timeMatch[3].padStart(2, '0')}:${timeMatch[4]}`;
    } else {
      const endHour = (parseInt(timeMatch[1], 10) + 1).toString().padStart(2, '0');
      endTime = `${endHour}:${timeMatch[2]}`;
    }
  }

  // RegEx 3: Estrazione Oggetto della Circolare
  const subjectRegex = /Oggetto:\s*(.+?)(?=\s*(?:Si comunica|Si informa|Vista|Il Dirigente|Classi|$))/i;
  const subjectMatch = cleanText.match(subjectRegex);
  const title = subjectMatch ? subjectMatch[1].trim() : 'Nuova Circolare Scolastica';

  // RegEx 4: Rilevamento Destinatari
  const isDocenti = /\bdocenti\b/i.test(cleanText);
  const isStudenti = /\b(?:studenti|alunni|classi)\b/i.test(cleanText);
  let target = 'Tutti';
  if (isDocenti && !isStudenti) target = 'Docenti';
  if (isStudenti && !isDocenti) target = 'Studenti';

  return {
    title,
    start: allDay ? formattedDate : `${formattedDate}T${startTime}:00`,
    end: allDay ? formattedDate : `${formattedDate}T${endTime}:00`,
    allDay,
    target
  };
}