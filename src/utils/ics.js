// Lettura e scrittura del formato iCalendar (.ics), accettato da Google Calendar, Outlook e Apple.

import { aggiungiGiorni, dataLocale } from './date.js';

const FUSO = 'Europe/Rome';

const compatta = (data) => data.replace(/[-:]/g, '');
const proteggi = (testo) => testo.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
// Con l'ora UTC il file vale per ogni programma, senza dover descrivere il fuso (Outlook lo pretende)
const inUtc = (data) => `${new Date(data).toISOString().slice(0, 16).replace(/[-:]/g, '')}00Z`;
const libera = (testo) => testo.replace(/\\n/gi, '\n').replace(/\\([\\;,])/g, '$1');

// Lo standard vuole righe di al massimo 75 byte: le altre vanno spezzate
function spezza(riga) {
  const pezzi = [];
  let corrente = '';
  let byte = 0;
  for (const carattere of riga) {
    const peso = new TextEncoder().encode(carattere).length;
    if (byte + peso > 73) {
      pezzi.push(corrente);
      corrente = '';
      byte = 0;
    }
    corrente += carattere;
    byte += peso;
  }
  return [...pezzi, corrente].join('\r\n ');
}

export function creaIcs(eventi, adesso = new Date()) {
  const timbro = `${adesso.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Belluzzi Calendar//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];

  for (const ev of eventi) {
    righe.push('BEGIN:VEVENT', `UID:${ev.id}@belluzzi-calendar`, `DTSTAMP:${timbro}`);
    if (ev.allDay) {
      righe.push(
        `DTSTART;VALUE=DATE:${compatta(ev.start)}`,
        // Nel formato .ics il giorno finale è escluso
        `DTEND;VALUE=DATE:${compatta(aggiungiGiorni(ev.end || ev.start, 1))}`
      );
    } else {
      righe.push(`DTSTART:${inUtc(ev.start)}`, `DTEND:${inUtc(ev.end)}`);
    }
    righe.push(`SUMMARY:${proteggi(ev.title)}`, `CATEGORIES:${ev.extendedProps.target}`);
    if (ev.extendedProps.location) righe.push(`LOCATION:${proteggi(ev.extendedProps.location)}`);
    righe.push('END:VEVENT');
  }

  return [...righe, 'END:VCALENDAR'].map(spezza).join('\r\n') + '\r\n';
}

function leggiData(valore) {
  const m = valore.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/);
  if (!m) return null;
  const [, a, me, g, h, mi, , utc] = m;
  if (!h) return `${a}-${me}-${g}`;
  if (!utc) return `${a}-${me}-${g}T${h}:${mi}`;
  const d = new Date(Date.UTC(a, me - 1, g, h, mi));
  return `${dataLocale(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function leggiIcs(contenuto) {
  const righe = contenuto.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const impegni = [];
  let campi = null;

  for (const riga of righe) {
    if (riga === 'BEGIN:VEVENT') campi = {};
    else if (riga === 'END:VEVENT' && campi) {
      const start = leggiData(campi.DTSTART ?? '');
      if (start) {
        const allDay = start.length === 10;
        let end = leggiData(campi.DTEND ?? '') ?? start;
        if (allDay && end > start) end = aggiungiGiorni(end, -1);
        const target = ['Docenti', 'Studenti'].find((t) => campi.CATEGORIES === t) ?? 'Tutti';
        impegni.push({
          title: libera(campi.SUMMARY ?? 'Impegno'),
          start,
          end,
          allDay,
          target,
          location: libera(campi.LOCATION ?? ''),
          contesto: '',
          selezionato: true
        });
      }
      campi = null;
    } else if (campi) {
      const m = riga.match(/^([A-Z-]+)(?:;[^:]*)?:(.*)$/);
      if (m) campi[m[1]] ??= m[2];
    }
  }
  return { testo: impegni.map((e) => `${e.start} ${e.title}`).join('\n'), impegni };
}

// Collegamento che apre Google Calendar con l'impegno già compilato (non serve nessuna chiave)
export function linkGoogleCalendar(ev) {
  const date = ev.allDay
    ? `${compatta(ev.start)}/${compatta(aggiungiGiorni(ev.end || ev.start, 1))}`
    : `${compatta(ev.start)}00/${compatta(ev.end)}00`;
  const parametri = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: date,
    ctz: FUSO,
    location: ev.extendedProps.location ?? ''
  });
  return `https://calendar.google.com/calendar/render?${parametri}`;
}

// Lo stesso per Outlook sul web: l'impegno compare poi anche in Outlook sul PC con lo stesso account
export function linkOutlook(ev) {
  const parametri = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: ev.title,
    startdt: ev.allDay ? ev.start : new Date(ev.start).toISOString(),
    enddt: ev.allDay ? aggiungiGiorni(ev.end || ev.start, 1) : new Date(ev.end).toISOString(),
    allday: String(ev.allDay),
    location: ev.extendedProps.location ?? ''
  });
  // Outlook non accetta il "+" al posto dello spazio
  return `https://outlook.live.com/calendar/0/deeplink/compose?${parametri.toString().replaceAll('+', '%20')}`;
}

export function scaricaIcs(eventi) {
  const url = URL.createObjectURL(new Blob([creaIcs(eventi)], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'impegni-belluzzi.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
