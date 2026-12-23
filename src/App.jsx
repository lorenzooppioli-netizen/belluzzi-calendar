

import React, { useState, useEffect, useMemo } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import itLocale from '@fullcalendar/react/locales/it';
import '@fullcalendar/react/skeleton.css';
import { extractRawText, parseCircularData } from './utils/documentParser';

const STORAGE_KEY = 'belluzzi_events';

const COLOR_MAP = {
  Docenti: '#004a99',
  Studenti: '#2e7d32',
  Tutti: '#d84315'
};

function getTodayDateString() {
  return new Date().toISOString().split('T')[0];
}

function createEmptyDraft(allDay = true) {
  const today = getTodayDateString();
  return {
    title: '',
    target: 'Tutti',
    allDay,
    start: allDay ? today : `${today}T08:00`,
    end: allDay ? today : `${today}T09:00`,
    rawPreview: ''
  };
}

// FullCalendar tratta `end` come esclusiva per gli eventi `allDay` multi-giorno
function toFullCalendarEvent(ev) {
  const target = ev.extendedProps?.target || 'Tutti';
  const backgroundColor = ev.backgroundColor || COLOR_MAP[target] || '#004a99';

  if (!ev.allDay) {
    return { ...ev, backgroundColor };
  }

  const startDate = String(ev.start || '').slice(0, 10);
  const endDate = String(ev.end || ev.start || '').slice(0, 10);

  if (!startDate || !endDate || endDate <= startDate) {
    return { ...ev, backgroundColor };
  }

  const [y, m, d] = endDate.split('-').map(Number);
  const nextDay = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().split('T')[0];

  return {
    ...ev,
    end: nextDay,
    backgroundColor
  };
}

export default function App() {
  const [events, setEvents] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [filter, setFilter] = useState('Tutti');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [draftEvent, setDraftEvent] = useState(null);
  const [showRawText, setShowRawText] = useState(false);

  // Pannello testo mail / comunicazione
  const [showMailBox, setShowMailBox] = useState(false);
  const [mailText, setMailText] = useState('');

  // Modale dettaglio / modifica evento esistente
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [editForm, setEditForm] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
    } catch {
      setErrorMsg('Impossibile salvare in localStorage (spazio browser pieno o non disponibile).');
    }
  }, [events]);

  const handleAllDayToggle = (checked) => {
    setDraftEvent((prev) => {
      if (!prev) return prev;
      const baseStart = String(prev.start || getTodayDateString()).slice(0, 10);
      const baseEnd = String(prev.end || baseStart).slice(0, 10);
      return {
        ...prev,
        allDay: checked,
        start: checked ? baseStart : `${baseStart}T08:00`,
        end: checked ? baseEnd : `${baseEnd}T09:00`
      };
    });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setErrorMsg('');
    setShowRawText(false);

    try {
      const rawText = await extractRawText(file);
      const parsed = parseCircularData(rawText);
      setDraftEvent(parsed);
    } catch (err) {
      setErrorMsg('Errore nella lettura del file: ' + err.message);
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleParseMailText = (e) => {
    e.preventDefault();
    if (!mailText.trim()) return;
    setErrorMsg('');
    setShowRawText(false);
    const parsed = parseCircularData(mailText);
    setDraftEvent(parsed);
    setShowMailBox(false);
  };

  const handleConfirmEvent = (e) => {
    e.preventDefault();
    if (!draftEvent.title.trim()) return;

    const cleanTitle = draftEvent.title.trim();
    const newEvent = {
      id: Date.now().toString(),
      title: cleanTitle,
      start: draftEvent.start,
      end: draftEvent.end || draftEvent.start,
      allDay: Boolean(draftEvent.allDay),
      backgroundColor: COLOR_MAP[draftEvent.target] || '#004a99',
      extendedProps: { target: draftEvent.target }
    };

    setEvents((prev) => [...prev, newEvent]);
    setDraftEvent(null);
    setMailText('');
  };

  const handleOpenEventModal = (info) => {
    const original = events.find((ev) => ev.id === info.event.id);
    if (!original) return;

    setSelectedEventId(original.id);
    setEditForm({
      title: original.title,
      target: original.extendedProps?.target || 'Tutti',
      allDay: Boolean(original.allDay),
      start: original.start,
      end: original.end || original.start
    });
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!selectedEventId || !editForm?.title.trim()) return;

    setEvents((prev) =>
      prev.map((ev) => {
        if (ev.id !== selectedEventId) return ev;
        const cleanTitle = editForm.title.trim();
        return {
          ...ev,
          title: cleanTitle,
          start: editForm.start,
          end: editForm.end || editForm.start,
          allDay: Boolean(editForm.allDay),
          backgroundColor: COLOR_MAP[editForm.target] || '#004a99',
          extendedProps: { ...ev.extendedProps, target: editForm.target }
        };
      })
    );

    setSelectedEventId(null);
    setEditForm(null);
  };

  const handleDeleteSelectedEvent = () => {
    if (!selectedEventId) return;
    setEvents((prev) => prev.filter((ev) => ev.id !== selectedEventId));
    setSelectedEventId(null);
    setEditForm(null);
  };

  const calendarEvents = useMemo(() => {
    return events
      .filter((ev) =>
        filter === 'Tutti'
          ? true
          : ev.extendedProps?.target === filter || ev.extendedProps?.target === 'Tutti'
      )
      .map(toFullCalendarEvent);
  }, [events, filter]);

  return (
    <div
      style={{
        maxWidth: '1100px',
        margin: '0 auto',
        padding: '20px',
        backgroundColor: '#fff',
        color: '#222',
        minHeight: '100vh'
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '2px solid #004a99',
          paddingBottom: '12px',
          marginBottom: '20px',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div>
          <h1 style={{ margin: 0, color: '#004a99', fontSize: '1.6rem' }}>
            Istituto “Belluzzi da Vinci”
          </h1>
          <p style={{ margin: 0, color: '#555', fontSize: '0.95rem' }}>
            Portale Circolari & Calendario Impegni (PWA — No AI)
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              setDraftEvent(createEmptyDraft(true));
              setShowRawText(false);
            }}
            style={{
              background: '#004a99',
              color: '#fff',
              border: 'none',
              padding: '7px 12px',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold'
            }}
          >
            + Nuovo evento
          </button>

          <button
            type="button"
            onClick={() => setShowMailBox((prev) => !prev)}
            style={{
              background: '#eef4fb',
              color: '#004a99',
              border: '1px solid #004a99',
              padding: '7px 12px',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: '600'
            }}
          >
            Incolla testo mail
          </button>

          <div>
            <label htmlFor="filter-select" style={{ marginRight: '6px', fontWeight: 'bold' }}>
              Filtra:
            </label>
            <select
              id="filter-select"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: '4px', border: '1px solid #ccc' }}
            >
              <option value="Tutti">Tutti gli impegni</option>
              <option value="Docenti">Solo Docenti</option>
              <option value="Studenti">Solo Studenti</option>
            </select>
          </div>
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          style={{
            background: '#fdecea',
            color: '#9f1239',
            border: '1px solid #f5c2c7',
            padding: '10px 14px',
            borderRadius: '6px',
            marginBottom: '16px'
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* INCOLLA TESTO MAIL / COMUNICAZIONE */}
      {showMailBox && (
        <form
          onSubmit={handleParseMailText}
          style={{
            background: '#f8fafc',
            padding: '15px',
            borderRadius: '8px',
            marginBottom: '18px',
            border: '1px solid #cbd5e1'
          }}
        >
          <h3 style={{ marginTop: 0, color: '#004a99', fontSize: '1.05rem' }}>
            Estrai impegno da testo mail o avviso
          </h3>
          <textarea
            rows={4}
            placeholder="Incolla qui il testo della mail ricevuta da docenti, alunni o segreteria..."
            value={mailText}
            onChange={(e) => setMailText(e.target.value)}
            style={{
              width: '100%',
              padding: '8px',
              borderRadius: '4px',
              border: '1px solid #cbd5e1',
              boxSizing: 'border-box',
              fontFamily: 'inherit'
            }}
          />
          <div style={{ marginTop: '10px', display: 'flex', gap: '10px' }}>
            <button
              type="submit"
              style={{
                background: '#004a99',
                color: '#fff',
                border: 'none',
                padding: '7px 14px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: 'bold'
              }}
            >
              Analizza testo (RegEx)
            </button>
            <button
              type="button"
              onClick={() => setShowMailBox(false)}
              style={{
                padding: '7px 14px',
                borderRadius: '4px',
                border: '1px solid #ccc',
                background: '#fff',
                cursor: 'pointer'
              }}
            >
              Chiudi
            </button>
          </div>
        </form>
      )}

      {/* SEZIONE UPLOAD CIRCOLARI */}
      <section
        style={{
          background: '#f4f7fa',
          padding: '15px',
          borderRadius: '8px',
          marginBottom: '20px',
          border: '1px solid #dce4ec'
        }}
      >
        <h3 style={{ marginTop: 0, color: '#004a99' }}>Importa Circolare (PDF, DOCX, PNG/JPG)</h3>
        <input
          type="file"
          accept=".pdf,.docx,.png,.jpg,.jpeg"
          onChange={handleFileUpload}
          disabled={loading}
        />
        {loading && (
          <p style={{ color: '#004a99', fontWeight: 'bold', marginBottom: 0 }}>
            Estrazione testo / OCR e analisi RegEx in corso...
          </p>
        )}

        {/* MODULO DI CONFERMA DATI ESTRATTI */}
        {draftEvent && (
          <form
            onSubmit={handleConfirmEvent}
            style={{
              marginTop: '15px',
              background: '#fff',
              padding: '15px',
              border: '1px solid #ccc',
              borderRadius: '6px'
            }}
          >
            <h4 style={{ marginTop: 0 }}>Verifica dati impegno (Parser Deterministico):</h4>

            <div
              style={{
                display: 'grid',
                gap: '12px',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))'
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Oggetto / Titolo:
                </label>
                <input
                  type="text"
                  value={draftEvent.title}
                  onChange={(e) => setDraftEvent({ ...draftEvent, title: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Destinatari:
                </label>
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
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Inizio:
                </label>
                <input
                  type={draftEvent.allDay ? 'date' : 'datetime-local'}
                  value={draftEvent.start}
                  onChange={(e) => setDraftEvent({ ...draftEvent, start: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Fine:
                </label>
                <input
                  type={draftEvent.allDay ? 'date' : 'datetime-local'}
                  value={draftEvent.end}
                  onChange={(e) => setDraftEvent({ ...draftEvent, end: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>
            </div>

            <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.9rem' }}>
                <input
                  type="checkbox"
                  checked={Boolean(draftEvent.allDay)}
                  onChange={(e) => handleAllDayToggle(e.target.checked)}
                />
                Tutto il giorno
              </label>

              {draftEvent.rawPreview && (
                <button
                  type="button"
                  onClick={() => setShowRawText((prev) => !prev)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#004a99',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '0.85rem'
                  }}
                >
                  {showRawText ? 'Nascondi anteprima testo estratto' : 'Mostra anteprima testo estratto'}
                </button>
              )}
            </div>

            {showRawText && draftEvent.rawPreview && (
              <pre
                style={{
                  marginTop: '10px',
                  padding: '10px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px',
                  fontSize: '0.8rem',
                  whiteSpace: 'pre-wrap',
                  maxHeight: '140px',
                  overflowY: 'auto'
                }}
              >
                {draftEvent.rawPreview}
              </pre>
            )}

            <div style={{ marginTop: '14px' }}>
              <button
                type="submit"
                style={{
                  background: '#004a99',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  marginRight: '10px',
                  fontWeight: 'bold'
                }}
              >
                Pubblica nel Calendario
              </button>
              <button
                type="button"
                onClick={() => setDraftEvent(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '4px',
                  border: '1px solid #ccc',
                  background: '#fff',
                  cursor: 'pointer'
                }}
              >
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
        events={calendarEvents}
        eventContent={(arg) => {
          const target = arg.event.extendedProps?.target || 'Tutti';
          return (
            <div
              style={{
                backgroundColor: arg.event.backgroundColor || COLOR_MAP[target] || '#004a99',
                color: '#ffffff',
                padding: '4px 6px',
                borderRadius: '4px',
                fontSize: '0.82rem',
                fontWeight: '500',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'normal',
                cursor: 'pointer'
              }}
            >
              {arg.timeText && <b>{arg.timeText} </b>}
              <span>[{target}] {arg.event.title}</span>
            </div>
          );
        }}
        eventClick={handleOpenEventModal}
        height="auto"
      />

      {/* MODALE DETTAGLIO / MODIFICA / ELIMINAZIONE EVENTO */}
      {editForm && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 1000
          }}
        >
          <form
            onSubmit={handleSaveEdit}
            style={{
              background: '#fff',
              color: '#222',
              padding: '20px',
              borderRadius: '8px',
              width: '100%',
              maxWidth: '480px',
              boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
            }}
          >
            <h3 style={{ marginTop: 0, color: '#004a99' }}>Dettagli e modifica impegno</h3>

            <div style={{ display: 'grid', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Titolo:
                </label>
                <input
                  type="text"
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Destinatari:
                </label>
                <select
                  value={editForm.target}
                  onChange={(e) => setEditForm({ ...editForm, target: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                >
                  <option value="Tutti">Tutti</option>
                  <option value="Docenti">Docenti</option>
                  <option value="Studenti">Studenti</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Inizio:
                </label>
                <input
                  type={editForm.allDay ? 'date' : 'datetime-local'}
                  value={editForm.start}
                  onChange={(e) => setEditForm({ ...editForm, start: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  Fine:
                </label>
                <input
                  type={editForm.allDay ? 'date' : 'datetime-local'}
                  value={editForm.end}
                  onChange={(e) => setEditForm({ ...editForm, end: e.target.value })}
                  style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  required
                />
              </div>
            </div>

            <div
              style={{
                marginTop: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                gap: '8px',
                flexWrap: 'wrap'
              }}
            >
              <button
                type="button"
                onClick={handleDeleteSelectedEvent}
                style={{
                  background: '#b91c1c',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 12px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                Elimina
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEventId(null);
                    setEditForm(null);
                  }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '4px',
                    border: '1px solid #ccc',
                    background: '#fff',
                    cursor: 'pointer'
                  }}
                >
                  Chiudi
                </button>
                <button
                  type="submit"
                  style={{
                    background: '#004a99',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 14px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontWeight: 'bold'
                  }}
                >
                  Salva modifiche
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}