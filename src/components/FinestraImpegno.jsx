// Finestra per creare o modificare un singolo impegno.

import { useEffect, useRef, useState } from 'react';
import CampiImpegno from './CampiImpegno.jsx';
import { linkGoogleCalendar, linkOutlook } from '../utils/ics.js';

export default function FinestraImpegno({ impegno, nuovo, onSalva, onElimina, onCalendario, nomeCalendario, onApriCircolare, onChiudi }) {
  const finestra = useRef(null);
  const [form, setForm] = useState(() => ({
    title: impegno.title,
    start: impegno.start,
    end: impegno.end || impegno.start,
    allDay: Boolean(impegno.allDay),
    target: impegno.extendedProps?.target || 'Tutti',
    location: impegno.extendedProps?.location || ''
  }));

  // <dialog> gestisce da solo il tasto Esc e il focus da tastiera
  useEffect(() => {
    const dialog = finestra.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const salva = (e) => {
    e.preventDefault();
    const { target, location, ...campi } = form;
    onSalva({ ...impegno, ...campi, extendedProps: { ...impegno.extendedProps, target, location } });
  };

  return (
    <dialog ref={finestra} className="finestra" aria-labelledby="titolo-finestra" onCancel={onChiudi}>
      <form onSubmit={salva}>
        <h2 id="titolo-finestra">{nuovo ? 'Nuovo impegno' : 'Dettagli impegno'}</h2>
        <CampiImpegno impegno={form} onChange={(m) => setForm((f) => ({ ...f, ...m }))} />

        {!nuovo && (
          <div className="collegamenti">
            {onApriCircolare && (
              <button type="button" className="btn-testo" onClick={onApriCircolare}>
                Vai alla circolare
              </button>
            )}
            <a href={linkGoogleCalendar(impegno)} target="_blank" rel="noreferrer">
              Aggiungi a Google Calendar
            </a>
            <a href={linkOutlook(impegno)} target="_blank" rel="noreferrer">
              Aggiungi a Outlook
            </a>
            <button type="button" className="btn-testo" onClick={onCalendario}>
              Invia al {nomeCalendario}
            </button>
          </div>
        )}

        <div className="azioni">
          <button className="btn btn-primario">Salva</button>
          <button type="button" className="btn" onClick={onChiudi}>
            Annulla
          </button>
          {!nuovo && (
            <button type="button" className="btn btn-pericolo" onClick={onElimina}>
              Elimina
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
