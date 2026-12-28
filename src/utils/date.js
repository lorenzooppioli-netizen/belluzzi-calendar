// Funzioni di supporto sulle date. Le date sono sempre stringhe locali:
// "AAAA-MM-GG" per gli impegni di tutto il giorno, "AAAA-MM-GGTHH:MM" per quelli con orario.

const due = (n) => String(n).padStart(2, '0');

export function dataLocale(date = new Date()) {
  return `${date.getFullYear()}-${due(date.getMonth() + 1)}-${due(date.getDate())}`;
}

// Restituisce null se la data non esiste (per esempio 31/02)
export function creaData(giorno, mese, anno) {
  const d = new Date(anno, mese - 1, giorno);
  if (d.getMonth() !== mese - 1 || d.getDate() !== giorno) return null;
  return dataLocale(d);
}

export function comeDate(data) {
  const [a, m, g] = data.slice(0, 10).split('-').map(Number);
  return new Date(a, m - 1, g);
}

export function aggiungiGiorni(data, giorni) {
  const d = comeDate(data);
  d.setDate(d.getDate() + giorni);
  return dataLocale(d);
}

export function formattaData(data) {
  return comeDate(data).toLocaleDateString('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

// Per esempio: "gio 14 gennaio 2027, 14:30–16:30"
export function descriviQuando({ allDay, start, end }) {
  const [giornoInizio, giornoFine] = [start.slice(0, 10), end.slice(0, 10)];
  if (allDay) {
    return giornoInizio === giornoFine
      ? formattaData(start)
      : `${formattaData(start)} – ${formattaData(end)}`;
  }
  return giornoInizio === giornoFine
    ? `${formattaData(start)}, ${start.slice(11)}–${end.slice(11)}`
    : `${formattaData(start)}, ${start.slice(11)} – ${formattaData(end)}, ${end.slice(11)}`;
}
