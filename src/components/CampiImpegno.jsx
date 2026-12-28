// Campi di un impegno, usati sia nella verifica di una circolare sia nella finestra di modifica.

import { useId } from 'react';

const conOrario = (data, ora) => `${data.slice(0, 10)}T${ora}`;

export default function CampiImpegno({ impegno, onChange, senzaDestinatari = false }) {
  const id = useId();
  const { title, target, location, allDay, start, end } = impegno;
  const tipoData = allDay ? 'date' : 'datetime-local';

  const cambiaInizio = (nuovo) => {
    // La fine non può precedere l'inizio: se succede si sposta insieme
    onChange({ start: nuovo, end: end < nuovo ? nuovo : end });
  };

  const cambiaTuttoIlGiorno = (attivo) => {
    onChange(
      attivo
        ? { allDay: true, start: start.slice(0, 10), end: end.slice(0, 10) }
        : { allDay: false, start: conOrario(start, '08:00'), end: conOrario(end, '09:00') }
    );
  };

  return (
    <div className="campi">
      <div className="campo campo-largo">
        <label htmlFor={`${id}-titolo`}>Titolo</label>
        <input id={`${id}-titolo`} required value={title} onChange={(e) => onChange({ title: e.target.value })} />
      </div>
      <div className="campo">
        <label htmlFor={`${id}-inizio`}>Inizio</label>
        <input
          id={`${id}-inizio`}
          type={tipoData}
          required
          value={start}
          onChange={(e) => e.target.value && cambiaInizio(e.target.value)}
        />
      </div>
      <div className="campo">
        <label htmlFor={`${id}-fine`}>Fine</label>
        <input
          id={`${id}-fine`}
          type={tipoData}
          required
          min={start}
          value={end}
          onChange={(e) => e.target.value && onChange({ end: e.target.value })}
        />
      </div>
      <div className="campo">
        <label htmlFor={`${id}-luogo`}>Luogo</label>
        <input id={`${id}-luogo`} value={location} onChange={(e) => onChange({ location: e.target.value })} />
      </div>
      {!senzaDestinatari && (
        <div className="campo">
          <label htmlFor={`${id}-destinatari`}>Destinatari</label>
          <SceltaDestinatari id={`${id}-destinatari`} value={target} onChange={(t) => onChange({ target: t })} />
        </div>
      )}
      <label className="spunta">
        <input type="checkbox" checked={allDay} onChange={(e) => cambiaTuttoIlGiorno(e.target.checked)} />
        Tutto il giorno
      </label>
    </div>
  );
}

export function SceltaDestinatari({ id, value, onChange }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="Tutti">Tutti</option>
      <option value="Docenti">Docenti</option>
      <option value="Studenti">Studenti</option>
    </select>
  );
}
