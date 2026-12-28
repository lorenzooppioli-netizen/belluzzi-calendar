// Riquadro in alto: il giorno di oggi e i prossimi impegni, scritti "alla lavagna".

import { useEffect, useState } from 'react';
import { comeDate, dataLocale } from '../utils/date.js';

const QUANTI = 3;

const giornoMese = (data) => comeDate(data).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });

function quando(ev, oggi) {
  const giorno = ev.start.slice(0, 10);
  if (giorno < oggi) return 'in corso';
  if (giorno === oggi) return 'oggi';
  const distanza = Math.round((comeDate(giorno) - comeDate(oggi)) / 86_400_000);
  return distanza === 1 ? 'domani' : `tra ${distanza} giorni`;
}

export default function Lavagna({ eventi, onImpegno }) {
  const [adesso, setAdesso] = useState(() => new Date());

  // Se l'app resta aperta, la data e gli impegni passati si aggiornano da soli
  useEffect(() => {
    const orologio = setInterval(() => setAdesso(new Date()), 60_000);
    return () => clearInterval(orologio);
  }, []);

  const oggi = dataLocale(adesso);
  const ora = `${oggi}T${adesso.toTimeString().slice(0, 5)}`;

  const prossimi = eventi
    .filter((ev) => (ev.allDay ? (ev.end || ev.start) >= oggi : ev.end >= ora))
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, QUANTI);

  return (
    <section className="lavagna" aria-label="Oggi e prossimi impegni">
      <p className="lavagna-oggi">
        <span className="lavagna-numero">{adesso.getDate()}</span>
        <span>
          <strong>{adesso.toLocaleDateString('it-IT', { weekday: 'long' })}</strong>
          <br />
          {adesso.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}
        </span>
      </p>

      <div className="lavagna-prossimi">
        <h2>Prossimi impegni</h2>
        {prossimi.length === 0 ? (
          <p>Niente in arrivo. Importa una circolare e i suoi impegni compaiono qui.</p>
        ) : (
          <ul>
            {prossimi.map((ev) => (
              <li key={ev.id}>
                <button type="button" onClick={() => onImpegno(ev)}>
                  <span className="lavagna-quando">
                    {ev.start.slice(0, 10) < oggi
                      ? `fino al ${giornoMese(ev.end)}`
                      : giornoMese(ev.start) + (ev.allDay ? '' : `, ${ev.start.slice(11)}`)}
                  </span>
                  <span className="lavagna-titolo">{ev.title}</span>
                  <span className="lavagna-distanza">{quando(ev, oggi)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
