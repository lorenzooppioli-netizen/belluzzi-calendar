// Analisi del testo di una circolare o di una mail, senza AI.
// Usa solo espressioni regolari e regole fisse: lo stesso testo dà sempre lo stesso risultato.
//
// Passaggi:
//   1. si leggono numero, oggetto, destinatari e data di emissione dall'intestazione;
//   2. si cercano tutte le date nel testo;
//   3. si scartano quelle che non sono impegni (data di emissione, riferimenti a leggi);
//   4. per ogni data si cercano orario e luogo nel testo vicino.

import { aggiungiGiorni, comeDate, creaData, dataLocale } from './date.js';

const MESI = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'
];

// ---------- Mattoni delle espressioni regolari ----------

const GIORNO = '(?:0?[1-9]|[12]\\d|3[01])(?:\\s?[°º^])?';
const MESE = `(?:${MESI.join('|')}|(?:gen|feb|mar|apr|mag|giu|lug|ago|sett?|ott|nov|dic)\\b\\.?)`;
const MESE_NUM = '(?:0?[1-9]|1[0-2])';
const ANNO = '20\\d{2}';
const ANNO_NUM = '(?:20)?\\d{2}';
const NOME_GIORNO = '(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)[\'’`]?';
// Parole che possono stare tra "dal" e il numero: "dal giorno lunedì 10"
const PRIMA_DEL_GIORNO = `(?:giorno\\s+)?(?:${NOME_GIORNO},?\\s+)?`;
const DA = `\\bda(?:ll['’]|l)?\\s*${PRIMA_DEL_GIORNO}`;
const A = `\\s+(?:e\\s+fino\\s+)?a(?:ll['’]|l)?\\s*${PRIMA_DEL_GIORNO}`;

// Ogni forma ha i suoi gruppi: il nome del gruppo dice quale forma è stata trovata
const RE_DATE = new RegExp(
  [
    // dal 10 al 12 febbraio 2027 - da lunedì 10 gennaio a venerdì 14 gennaio
    `(?<daTesto>${DA}(?<tg1>${GIORNO})(?:\\s+(?<tm1>${MESE}))?(?:\\s+(?<ta1>${ANNO}))?${A}(?<tg2>${GIORNO})\\s+(?<tm2>${MESE})(?:\\s+(?<ta2>${ANNO}))?(?!\\d))`,
    // dal 10/02/2027 al 12/02/2027 - dal 10/02 al 12/02
    `(?<daNumeri>${DA}(?<ng1>${GIORNO})[/.-](?<nm1>${MESE_NUM})(?:[/.-](?<na1>${ANNO_NUM}))?${A}(?<ng2>${GIORNO})[/.-](?<nm2>${MESE_NUM})(?:[/.-](?<na2>${ANNO_NUM}))?(?!\\d))`,
    // 10, 11 e 12 febbraio 2027
    `\\b(?<elenco>${GIORNO}(?:\\s*(?:,|\\be\\b|-)\\s*${PRIMA_DEL_GIORNO}${GIORNO})+)\\s+(?<em>${MESE})(?:\\s+(?<ea>${ANNO}))?(?!\\d)`,
    // 10 febbraio 2027 - 1° marzo
    `(?<![\\d:./])(?<sg>${GIORNO})\\s+(?<sm>${MESE})(?:\\s+(?<sa>${ANNO}))?(?!\\d)`,
    // 10/02/2027 - 10.02.27
    `(?<![\\d/.-])(?<cg>${GIORNO})(?<sep>[/.-])(?<cm>${MESE_NUM})\\k<sep>(?<ca>${ANNO_NUM})(?![\\d/])`,
    // 10/02 senza anno: solo dopo parole che annunciano una data, per non prendere le frazioni
    `(?<=\\b(?:il|giorno|entro|al|del|${NOME_GIORNO})\\s+)(?<bg>${GIORNO})/(?<bm>${MESE_NUM})(?![\\d/])`,
    // nelle mail: "ci vediamo domani"
    '\\b(?<relativa>dopodomani|domani)\\b'
  ].join('|'),
  'gi'
);

const ORA = '(?:[01]?\\d|2[0-3])';
const ORARIO = `(?:${ORA}\\s?[:.,]\\s?[0-5]\\d(?!\\d)|${ORA}(?![\\d/]|[.:,]\\d))`;
// dalle ore 14:30 alle ore 16:30 - ore 14.30-16.30 - 14:30-16:30
const RE_INTERVALLO_ORE = new RegExp(
  `(?:\\b(?:dalle(?:\\s+ore)?|ore|h\\.?)\\s*(?<da>${ORARIO})|(?<![\\d.,:/])(?<da2>${ORA}[:.][0-5]\\d))\\s*(?:(?:e\\s+fino\\s+)?alle(?:\\s+ore)?|-|–|—)\\s*(?:ore\\s+)?(?<a>${ORARIO})`,
  'gi'
);
const RE_ORA_SINGOLA = new RegExp(`\\b(?:(?:dalle|alle)(?:\\s+ore)?|ore|h\\.?)\\s*(?<ora>${ORARIO})`, 'i');
const RE_ORA_FINALE = new RegExp(`\\b(?:rientro|termine|conclusione|fine)\\b[^.\\n]{0,40}?\\bore\\s*(?<ora>${ORARIO})`, 'i');
const RE_DURATA = /\bdurata[^.\n]{0,30}?\b(?:(un['’]ora e mezza)|(un['’]ora)|(due ore)|(tre ore)|(\d{1,3})\s*(ore|ora|h|minuti|min)\b)/i;
const RE_CLASSE = /\b[1-5]\s?\^?\s?[A-Z]{1,3}\b/;

const RE_LUOGO =
  /\b(aula\s+(?:magna|video|virtuale|informatica|\d{1,3}|[A-Z]\d{0,3}\b)|laboratorio\s+(?:di\s+)?\w+|palestra|biblioteca|sala\s+(?:docenti|insegnanti|riunioni)|auditorium|teatro\s+\w+|(?:google\s+)?meet|(?:microsoft\s+)?teams|zoom)\b/i;

// ---------- Intestazione ----------

const RE_NUMERO =
  /\b(?:circolare(?:\s+interna)?|circ\.?|comunicazione|comunicato|avviso)\s*(?:n(?:r|um(?:ero)?)?\b\s*[.°º:]*|n[°º])\s*(\d{1,4})\b/i;

// L'oggetto continua a capo se la riga dopo comincia in minuscolo, se la precedente resta in sospeso
// su una preposizione, oppure se tutto l'oggetto è scritto in maiuscolo
function continuaOggetto(oggetto, riga) {
  if (!riga || /[.!?]$/.test(oggetto) || /^(?:si|con la presente)\s/i.test(riga)) return false;
  if (/^[a-zàèéìòù("“«]/.test(riga)) return true;
  if (/(?:\s(?:di|a|da|in|con|su|per|e|il|la|i|le|gli)|\s(?:de|a|ne|da|su)(?:l|lla|i|gli|lle|ll['’])|[-–,:])$/i.test(oggetto)) return true;
  const maiuscolo = (t) => t.length > 3 && t === t.toUpperCase() && /[A-Z]{3}/.test(t);
  return maiuscolo(oggetto) && maiuscolo(riga);
}

function trovaOggetto(righe) {
  const i = righe.findIndex((r) => /^\W{0,3}ogg(?:etto)?\s*[.:;-]/i.test(r));
  if (i === -1) return '';

  let oggetto = righe[i].replace(/^\W{0,3}ogg(?:etto)?\s*[.:;-]+\s*/i, '');
  // L'oggetto può andare a capo: si aggiungono al massimo due righe
  for (const riga of righe.slice(i + 1, i + 3)) {
    if (oggetto && !continuaOggetto(oggetto, riga)) break;
    oggetto = `${oggetto} ${riga}`.trim();
  }

  return oggetto
    .split(/\s+(?=Si (?:comunica|informa|avvisa|ricorda)\b)/)[0]
    .replace(/[\s.;,]+$/, '')
    .slice(0, 160);
}

// Senza oggetto si usa la prima riga utile, tolti i saluti
function titoloDiRiserva(righe) {
  const saluto = /^(?:buongiorno|buonasera|salve|ciao|gentil[ei]|car[ieao])\b[^,!\n]{0,40}[,!]?\s*/i;
  const riga = righe
    .map((r) => r.replace(saluto, ''))
    .find((r) => r.length > 5 && !/^(?:istituto|ministero|i\.?t\.?t|prot)/i.test(r));
  if (!riga) return 'Nuovo impegno';
  const titolo = riga.length > 80 ? `${riga.slice(0, 80).replace(/\s+\S*$/, '')}…` : riga;
  return titolo[0].toUpperCase() + titolo.slice(1);
}

function trovaDestinatari(righe) {
  const docenti = /\b(?:docent[ei]|insegnant[ei]|professor[ei]|coordinator[ei])\b/i;
  const studenti = /\b(?:student[ei]|studentesse|alunn[ei]|class[ei]|genitori|famigli[ae])\b/i;

  // Prima le righe di indirizzo ("Ai docenti", "Agli studenti"), poi l'intero testo
  const indirizzi = righe
    .slice(0, 25)
    .filter((r) => r.length < 120 && /^(?:a|ai|agli|alle|al|alla|destinatari)\b/i.test(r))
    .join(' ');

  for (const testo of [indirizzi, righe.join(' ')]) {
    const perDocenti = docenti.test(testo);
    const perStudenti = studenti.test(testo);
    if (perDocenti && perStudenti) return 'Tutti';
    if (perDocenti) return 'Docenti';
    if (perStudenti) return 'Studenti';
  }
  return 'Tutti';
}

// ---------- Date ----------

function interpretaData(giorno, mese, anno, riferimento) {
  const g = parseInt(giorno, 10);
  const m = /^\d+$/.test(mese)
    ? Number(mese)
    : MESI.findIndex((nome) => nome.startsWith(mese.toLowerCase().slice(0, 3))) + 1;

  if (anno) return creaData(g, m, anno.length === 2 ? 2000 + Number(anno) : Number(anno));

  // Senza anno si prende la prima data utile, tollerando due mesi nel passato:
  // a dicembre "10 gennaio" è il gennaio seguente.
  const annoRif = Number(riferimento.slice(0, 4));
  const limite = aggiungiGiorni(riferimento, -60);
  return [annoRif - 1, annoRif, annoRif + 1].map((a) => creaData(g, m, a)).find((d) => d && d >= limite) ?? null;
}

// Restituisce le date nell'ordine del testo: { giorni: [...], fine, inizioTesto, fineTesto }
function trovaDate(testo, riferimento) {
  const data = (g, m, a) => interpretaData(g, m, a, riferimento);

  return [...testo.matchAll(RE_DATE)].flatMap((match) => {
    const v = match.groups;
    let giorni;
    let fine = null;

    if (v.daTesto || v.daNumeri) {
      const [g1, m1, a1, g2, m2, a2] = v.daTesto
        ? [v.tg1, v.tm1 || v.tm2, v.ta1, v.tg2, v.tm2, v.ta2]
        : [v.ng1, v.nm1, v.na1, v.ng2, v.nm2, v.na2];
      fine = data(g2, m2, a2);
      if (!fine) return [];
      let inizio = data(g1, m1, a1 || fine.slice(0, 4));
      // "dal 23 dicembre al 6 gennaio 2027": l'inizio cade nell'anno precedente
      if (inizio > fine && !a1) inizio = data(g1, m1, String(Number(fine.slice(0, 4)) - 1));
      if (!inizio || inizio > fine) return [];
      giorni = [inizio];
      if (inizio === fine) fine = null;
    } else if (v.elenco) {
      giorni = v.elenco.match(/\d+/g).map((g) => data(g, v.em, v.ea));
    } else if (v.relativa) {
      giorni = [aggiungiGiorni(riferimento, v.relativa.toLowerCase() === 'domani' ? 1 : 2)];
    } else {
      giorni = [data(v.sg || v.cg || v.bg, v.sm || v.cm || v.bm, v.sa || v.ca)];
    }

    giorni = giorni.filter(Boolean);
    if (!giorni.length) return [];
    return [{ giorni, fine, inizioTesto: match.index, fineTesto: match.index + match[0].length }];
  });
}

// Testo che precede la data di emissione: "Rimini, ", "Data: ", "lì ", "Circolare n. 146 del "
const RE_PRIMA_EMISSIONE = new RegExp(
  `(?:\\brimini\\b[\\s,]*(?:l[iì]['’]?\\s*)?|\\bdata\\s*:\\s*|(?:^|[\\s,])l[iì]['’]?\\s+|^\\W*(?:circolare|circ\\.?|comunicazione|prot\\S*)[^\\n]{0,40}\\bdel(?:l['’])?\\s*)(?:${NOME_GIORNO},?\\s+)?$`,
  'i'
);
// Testo che precede la data di una legge o di un altro atto: "D.M. 5 del ", "nota prot. 123 del "
const RE_PRIMA_RIFERIMENTO =
  /(?:\bprot|\bnota\b|\blegge\b|\bdecreto\b|\bd\.?\s?(?:lgs|p\.?\s?r|m|l)\b|\bdelibera\b|\bordinanza\b|\bcircolare\b|\bcirc\.|\bccnl\b|\bverbale\b)[^\n;]{0,50}\bdel(?:l['’]\s*|\s+)$/i;

// ---------- Orari e luoghi ----------

function normalizzaOra(ora) {
  const [h, m = '00'] = ora.replace(/\s/g, '').split(/[:.,]/);
  return `${h.padStart(2, '0')}:${m}`;
}

function aggiungiMinuti(ora, minuti) {
  const [h, m] = ora.split(':').map(Number);
  const totale = Math.min(h * 60 + m + minuti, 23 * 60 + 59);
  return `${String(Math.floor(totale / 60)).padStart(2, '0')}:${String(totale % 60).padStart(2, '0')}`;
}

function trovaDurata(testo) {
  const m = testo.match(RE_DURATA);
  if (!m) return 60;
  if (m[1]) return 90;
  if (m[2]) return 60;
  if (m[3]) return 120;
  if (m[4]) return 180;
  return /^min/i.test(m[6]) ? Number(m[5]) : Number(m[5]) * 60;
}

function trovaOrari(testo, durata) {
  const intervalli = [];
  for (const match of testo.matchAll(RE_INTERVALLO_ORE)) {
    const da = normalizzaOra(match.groups.da || match.groups.da2);
    const a = normalizzaOra(match.groups.a);
    if (da >= a) continue;
    // La classe si cerca sulla stessa riga: "14:30 - 15:15 1A"
    const riga = `${testo.slice(0, match.index).split('\n').at(-1)} ${testo.slice(match.index + match[0].length).split('\n')[0]}`;
    const classe = riga.length < 40 ? riga.match(RE_CLASSE)?.[0].replace(/[\s^]/g, '') : undefined;
    intervalli.push({ da, a, classe });
  }
  if (intervalli.length) return intervalli;

  const singola = testo.match(RE_ORA_SINGOLA);
  if (!singola) return [];
  const da = normalizzaOra(singola.groups.ora);
  const finale = testo.match(RE_ORA_FINALE);
  const a = finale && normalizzaOra(finale.groups.ora);
  return [{ da, a: a > da ? a : aggiungiMinuti(da, durata) }];
}

function trovaLuogo(testo) {
  const luogo = testo.match(RE_LUOGO)?.[1] ?? '';
  return luogo && luogo[0].toUpperCase() + luogo.slice(1);
}

// "dal 10 al 12 febbraio dalle 14 alle 16" diventa un impegno per ogni giorno, domeniche escluse
function giorniSingoli({ giorni, fine }) {
  if (!fine) return giorni;
  const elenco = [];
  for (let g = giorni[0]; g <= fine && elenco.length < 31; g = aggiungiGiorni(g, 1)) {
    if (comeDate(g).getDay() !== 0) elenco.push(g);
  }
  return elenco;
}

// ---------- Costruzione degli impegni ----------

// "... dalle ore 9 alle 11 del" + data seguente: quell'orario appartiene alla data seguente
const RE_ORARIO_DELLA_DATA_SEGUENTE = new RegExp(
  `(?:\\b(?:dalle|alle|entro|ore)\\b[^\\n;.]{0,45})(?:[.:]\\d\\d[^\\n;.]{0,25}){0,2}\\b(?:del|di)\\s+(?:giorno\\s+)?(?:${NOME_GIORNO}\\s+)?$`,
  'i'
);
// Tra due date c'è solo "e il", ", mercoledì": sono un elenco e condividono l'orario
const RE_SOLO_CONGIUNZIONE = new RegExp(`^[\\s,;]*(?:e\\s+)?(?:(?:il|al|nel)\\s+)?(?:giorno\\s+)?(?:${NOME_GIORNO}\\s*)?$`, 'i');
const RE_SCADENZA = /\b(?:entro|scadenza|scade|termine\s+ultimo|non\s+oltre)\b[^\n;]{0,60}$/i;

// Pezzo di testo su una riga sola, senza le parole tagliate a metà ai bordi
function ritaglia(testo, da, a) {
  while (da > 0 && /\S/.test(testo[da - 1]) && /\S/.test(testo[da])) da++;
  while (a < testo.length && /\S/.test(testo[a - 1]) && /\S/.test(testo[a])) a--;
  return testo.slice(da, a).replace(/\s+/g, ' ').trim();
}

function creaImpegni(testo, date, titolo, target) {
  const durata = trovaDurata(testo);
  const impegni = [];
  let orariSeguenti = [];

  // Si parte dall'ultima data, così "il 10 e il 12 febbraio dalle 14" passa l'orario anche al 10
  for (let i = date.length - 1; i >= 0; i--) {
    const d = date[i];
    const finePrecedente = date[i - 1]?.fineTesto ?? 0;
    const inizioSeguente = date[i + 1]?.inizioTesto ?? testo.length;

    const prima = testo
      .slice(Math.max(finePrecedente, d.inizioTesto - 90), d.inizioTesto)
      .split(/[.;]\s+(?=[A-ZÈ])|\n\n/)
      .at(-1);
    const dopo = testo
      .slice(d.fineTesto, Math.min(inizioSeguente, d.fineTesto + 700))
      .replace(RE_ORARIO_DELLA_DATA_SEGUENTE, '');

    const scadenza = RE_SCADENZA.test(prima);
    let orari = trovaOrari(scadenza ? dopo.slice(0, 40) : dopo, durata);
    if (!orari.length) orari = trovaOrari(prima, durata);
    if (!orari.length && date[i + 1] && RE_SOLO_CONGIUNZIONE.test(dopo)) orari = orariSeguenti;
    orariSeguenti = orari;

    const base = {
      title: scadenza ? `Scadenza: ${titolo}` : titolo,
      target,
      location: scadenza ? '' : trovaLuogo(dopo) || trovaLuogo(prima),
      // Data così come è scritta nel testo, da evidenziare nella frase
      evidenza: testo.slice(d.inizioTesto, d.fineTesto).replace(/\s+/g, ' '),
      // Frase da mostrare a chi controlla, per capire da dove viene la data
      contesto: ritaglia(testo, Math.max(finePrecedente, d.inizioTesto - 60), Math.min(inizioSeguente, d.fineTesto + 80))
    };

    if (!orari.length) {
      impegni.push(...d.giorni.map((g) => ({ ...base, allDay: true, start: g, end: d.fine || g })));
      continue;
    }
    // Per una scadenza conta solo l'ora limite
    if (scadenza) orari = [{ da: orari[0].da, a: aggiungiMinuti(orari[0].da, 30) }];
    for (const g of scadenza && d.fine ? [d.fine] : giorniSingoli(d)) {
      for (const o of orari) {
        impegni.push({
          ...base,
          title: o.classe ? `${o.classe} – ${base.title}` : base.title,
          allDay: false,
          start: `${g}T${o.da}`,
          end: `${g}T${o.a}`
        });
      }
    }
  }
  return impegni;
}

function togliDoppioni(impegni) {
  const visti = new Set();
  return impegni.filter((e) => {
    // Una data ripetuta senza orario non aggiunge nulla se per quel giorno l'orario è già noto
    const giaConOrario = impegni.some((a) => !a.allDay && a.start.startsWith(e.start));
    if (e.allDay && e.start === e.end && giaConOrario) return false;
    const chiave = `${e.start}|${e.end}|${e.title}`;
    if (visti.has(chiave)) return false;
    visti.add(chiave);
    return true;
  });
}

// ---------- Funzione principale ----------

/**
 * @param {string} testoGrezzo testo estratto dal file o incollato
 * @param {{ oggi?: string, oggetto?: string }} opzioni
 *   oggi: giorno di riferimento per le date senza anno; oggetto: da usare se il testo non ne contiene uno (mail)
 */
export function analizzaCircolare(testoGrezzo, { oggi = dataLocale(), oggetto = '' } = {}) {
  const testo = testoGrezzo
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const righe = testo.split('\n');
  const testoPrima = (d) => testo.slice(Math.max(0, d.inizioTesto - 110), d.inizioTesto).split('\n').at(-1);

  const emissione = trovaDate(testo, oggi).find((d) => !d.fine && RE_PRIMA_EMISSIONE.test(testoPrima(d)));
  const dataEmissione = emissione?.giorni[0] ?? oggi;

  const date = trovaDate(testo, dataEmissione).filter(
    (d) => d.inizioTesto !== emissione?.inizioTesto && !RE_PRIMA_RIFERIMENTO.test(testoPrima(d))
  );

  const titolo =
    trovaOggetto(righe) ||
    oggetto ||
    titoloDiRiserva(righe);
  const target = trovaDestinatari(righe);
  const impegni = togliDoppioni(creaImpegni(testo, date, titolo, target)).sort((a, b) => a.start.localeCompare(b.start));

  // Non si preselezionano le date già passate quando la circolare è uscita e i periodi generici
  // ("dal 1 al 5 febbraio") quando la circolare elenca anche gli orari di quei giorni
  const daProporre = (e) =>
    e.end.slice(0, 10) >= dataEmissione &&
    !(e.allDay && e.start < e.end && impegni.some((a) => !a.allDay && a.start >= e.start && a.start.slice(0, 10) <= e.end));

  return {
    numero: testo.match(RE_NUMERO)?.[1] ?? '',
    oggetto: titolo,
    target,
    dataEmissione,
    testo,
    impegni: impegni.map((e) => ({ ...e, selezionato: daProporre(e) }))
  };
}
