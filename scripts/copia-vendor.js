// Copia in public/vendor i file che le librerie caricano da sole mentre lavorano
// (motore OCR, dizionario italiano, decodificatori per i PDF scansionati).
// Parte prima di "npm run dev" e "npm run build"; la cartella non va su Git.

import { cpSync, mkdirSync, rmSync } from 'node:fs';

const radice = new URL('../', import.meta.url);
const da = (percorso) => new URL(`node_modules/${percorso}`, radice);
const a = (percorso) => new URL(`public/vendor/${percorso}`, radice);

rmSync(a(''), { recursive: true, force: true });
mkdirSync(a('tesseract/'), { recursive: true });

cpSync(da('tesseract.js/dist/worker.min.js'), a('tesseract/worker.min.js'));
for (const variante of ['', '-simd', '-relaxedsimd']) {
  const nome = `tesseract-core${variante}-lstm.wasm.js`;
  cpSync(da(`tesseract.js-core/${nome}`), a(`tesseract/${nome}`));
}
cpSync(da('@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz'), a('tesseract/ita.traineddata.gz'));

cpSync(da('pdfjs-dist/wasm/'), a('pdfjs/wasm/'), { recursive: true });
cpSync(da('pdfjs-dist/standard_fonts/'), a('pdfjs/standard_fonts/'), { recursive: true });
