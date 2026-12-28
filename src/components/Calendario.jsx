import { useEffect, useRef } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import listPlugin from '@fullcalendar/react/list';
import interactionPlugin from '@fullcalendar/react/interaction';
import temaClassico from '@fullcalendar/react/themes/classic';
import itLocale from '@fullcalendar/react/locales/it';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import '@fullcalendar/react/themes/classic/palette.css';
import { aggiungiGiorni } from '../utils/date.js';

// I colori veri sono in index.css, così cambiano tra tema chiaro e scuro
const COLORI = {
  Docenti: 'var(--docenti)',
  Studenti: 'var(--studenti)',
  Tutti: 'var(--tutti)'
};

// Su schermi stretti la griglia del mese è illeggibile: si parte dall'elenco
const SCHERMO_STRETTO = window.matchMedia('(max-width: 640px)').matches;

function perFullCalendar(ev) {
  const target = ev.extendedProps?.target || 'Tutti';
  const scadenza = ev.title.startsWith('Scadenza');
  return {
    ...ev,
    // FullCalendar considera escluso il giorno finale degli impegni di tutto il giorno
    end: ev.allDay ? aggiungiGiorni(ev.end || ev.start, 1) : ev.end,
    color: scadenza ? 'var(--evidenziatore)' : COLORI[target],
    contrastColor: scadenza ? '#1b2430' : '#fff',
    backgroundColor: undefined
  };
}

export default function Calendario({ eventi, giorno, onImpegno, onGiorno }) {
  const calendario = useRef(null);

  // Dopo un'importazione il calendario si sposta sul primo impegno aggiunto
  useEffect(() => {
    if (giorno) calendario.current.getApi().gotoDate(giorno);
  }, [giorno]);

  return (
    <div className="foglio-calendario">
      <FullCalendar
        ref={calendario}
        plugins={[temaClassico, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
        initialView={SCHERMO_STRETTO ? 'listMonth' : 'dayGridMonth'}
        locale={itLocale}
        headerToolbar={
          SCHERMO_STRETTO
            ? { left: 'prev,next', center: 'title', right: 'listMonth,dayGridMonth' }
            : { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay,listMonth' }
        }
        views={{ timeGrid: { slotMinTime: '07:00', slotMaxTime: '22:00' } }}
        events={eventi.map(perFullCalendar)}
        noEventsContent="Nessun impegno in questo mese"
        dayMaxEvents={4}
        eventContent={({ timeText, event }) => (
          <span className="evento">
            {timeText && <b>{timeText} </b>}
            {event.title}
          </span>
        )}
        eventDisplay="block"
        eventClick={(info) => onImpegno(info.event.id)}
        dateClick={(info) => onGiorno(info.dateStr.slice(0, 16))}
        buttonClass="btn-calendario"
        height="auto"
      />
    </div>
  );
}
