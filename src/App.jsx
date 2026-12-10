

import React, { useState, useEffect } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import itLocale from '@fullcalendar/react/locales/it';
import '@fullcalendar/react/skeleton.css';
import { extractRawText, parseCircularData } from './utils/documentParser';

export default function App() {
  const [events, setEvents] = useState(() => {
    const saved = localStorage.getItem('belluzzi_events');
    return saved ? JSON.parse(saved) : [];
  });

  const [filter, setFilter] = useState('Tutti');
  const [loading, setLoading] = useState(false);
  const [draftEvent, setDraftEvent] = useState(null);

  useEffect(() => {
    localStorage.setItem('belluzzi_events', JSON.stringify(events));
  }, [events]);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    try {
      const rawText = await extractRawText(file);
      const parsed = parseCircularData(rawText);
      setDraftEvent(parsed);
    } catch (err) {
      alert('Errore nella lettura del file: ' + err.message);
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleConfirmEvent = (e) => {
    e.preventDefault();
    const colorMap = {
      Docenti: '#004a99',
      Studenti: '#2e7d32',
      Tutti: '#d84315'
    };

    const newEvent = {
      id: Date.now().toString(),
      title: `[${draftEvent.target}] ${draftEvent.title}`,
      start: draftEvent.start,
      end: draftEvent.end,
      allDay: draftEvent.allDay,
      backgroundColor: colorMap[draftEvent.target] || '#004a99',
      extendedProps: { target: draftEvent.target }
    };

    setEvents([...events, newEvent]);
    setDraftEvent(null);
  };

  const filteredEvents = events.filter((ev) =>
    filter === 'Tutti' ? true : ev.extendedProps?.target === filter || ev.extendedProps?.target === 'Tutti'
  );

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '20px', fontFamily: 'sans-serif', backgroundColor: '#fff', color: '#222', minHeight: '100vh' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #004a99', paddingBottom: '12px', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h1 style={{ margin: 0, color: '#004a99', fontSize: '1.6rem' }}>Istituto "Belluzzi da Vinci"</h1>
          <p style={{ margin: 0, color: '#555', fontSize: '0.95rem' }}>Portale Circolari & Calendario Impegni (PWA)</p>
        </div>
        <div>
          <label style={{ marginRight: '8px', fontWeight: 'bold' }}>Filtra vista:</label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ padding: '6px 10px', borderRadius: '4px', border: '1px solid #ccc' }}>
            <option value="Tutti">Tutti gli impegni</option>
            <option value="Docenti">Solo Docenti</option>
            <option value="Studenti">Solo Studenti</option>
          </select>
        </div>
      </header>

      {/* SEZIONE UPLOAD CIRCOLARI */}
      <section style={{ background: '#f4f7fa', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #dce4ec' }}>
        <h3 style={{ marginTop: 0, color: '#004a99' }}>Importa Circolare (PDF, DOCX, PNG/JPG)</h3>
        <input type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={handleFileUpload} disabled={loading} />
        {loading && <p style={{ color: '#004a99', fontWeight: 'bold' }}>Estrazione testo e analisi RegEx in corso...</p>}

        {/* MODULO DI CONFERMA DATI ESTRATTI */}
        {draftEvent && (
          <form onSubmit={handleConfirmEvent} style={{ marginTop: '15px', background: '#fff', padding: '15px', border: '1px solid #ccc', borderRadius: '6px' }}>
            <h4 style={{ marginTop: 0 }}>Verifica dati estratti (Parser Deterministico):</h4>
            <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: '1fr 1fr' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>Oggetto / Titolo:</label>
                <input
                  type="text"
                  value={draftEvent.title}
                  onChange={(e) => setDraftEvent({ ...draftEvent, title: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>Destinatari:</label>
                <select
                  value={draftEvent.target}
                  onChange={(e) => setDraftEvent({ ...draftEvent, target: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                >
                  <option value="Tutti">Tutti</option>
                  <option value="Docenti">Docenti</option>
                  <option value="Studenti">Studenti</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>Inizio:</label>
                <input
                  type={draftEvent.allDay ? 'date' : 'datetime-local'}
                  value={draftEvent.start}
                  onChange={(e) => setDraftEvent({ ...draftEvent, start: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>Fine:</label>
                <input
                  type={draftEvent.allDay ? 'date' : 'datetime-local'}
                  value={draftEvent.end}
                  onChange={(e) => setDraftEvent({ ...draftEvent, end: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>
            </div>
            <div style={{ marginTop: '12px' }}>
              <button type="submit" style={{ background: '#004a99', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: 'pointer', marginRight: '10px', fontWeight: 'bold' }}>
                Pubblica nel Calendario
              </button>
              <button type="button" onClick={() => setDraftEvent(null)} style={{ padding: '8px 16px', borderRadius: '4px', border: '1px solid #ccc', cursor: 'pointer' }}>
                Annulla
              </button>
            </div>
          </form>
        )}
      </section>

      {/* CALENDARIO INTERATTIVO */}
    <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        locale={itLocale}
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek,timeGridDay'
        }}
        events={filteredEvents}
        eventContent={(arg) => (
          <div style={{
            backgroundColor: arg.event.backgroundColor || '#004a99',
            color: '#ffffff',
            padding: '4px 6px',
            borderRadius: '4px',
            fontSize: '0.82rem',
            fontWeight: '500',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'normal',
            cursor: 'pointer'
          }}>
            {arg.timeText && <b>{arg.timeText} </b>}
            <span>{arg.event.title}</span>
          </div>
        )}
        eventClick={(info) => {
          if (window.confirm(`Vuoi eliminare l'impegno "${info.event.title}"?`)) {
            setEvents(events.filter((ev) => ev.id !== info.event.id));
          }
        }}
        height="auto"
      />
    </div>
  );
}