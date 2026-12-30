// Archivio consultabile delle circolari importate.

import { descriviQuando, formattaData } from '../utils/date.js';

function apriFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  // PDF e immagini si aprono nel browser, gli altri formati si scaricano
  if (!/^(?:application\/pdf|image\/)/.test(file.type)) link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function Circolari({ circolari, eventi, aperta, onApri, onImpegno, onElimina, onCalendario, nomeCalendario, filtrate }) {
  if (circolari.length === 0) {
    return (
      <p className="vuoto quadretti">
        {filtrate
          ? 'Nessuna circolare corrisponde alla ricerca.'
          : 'L’archivio è vuoto. Importa una circolare: la ritrovi qui con il file originale e i suoi impegni.'}
      </p>
    );
  }

  return (
    <ul className="circolari">
      {circolari.map((c) => {
        const impegni = eventi.filter((ev) => ev.extendedProps?.circolareId === c.id);
        return (
          <li key={c.id}>
            <details open={aperta === c.id} onToggle={(e) => onApri(e.currentTarget.open ? c.id : null, c.id)}>
              <summary>
                <span className={`etichetta etichetta-${c.target.toLowerCase()}`}>{c.target}</span>
                <span className="circolare-titolo">
                  {c.numero && `N. ${c.numero} – `}
                  {c.oggetto}
                </span>
                <span className="nota">{formattaData(c.data)}</span>
              </summary>

              {impegni.length > 0 && (
                <ul className="impegni-circolare">
                  {impegni.map((ev) => (
                    <li key={ev.id}>
                      <button type="button" className="btn-testo" onClick={() => onImpegno(ev)}>
                        {descriviQuando(ev)}
                      </button>{' '}
                      {ev.title}
                    </li>
                  ))}
                </ul>
              )}
              <pre>{c.testo}</pre>
              <div className="azioni">
                {c.file && (
                  <button type="button" className="btn" onClick={() => apriFile(c.file)}>
                    Apri il file originale
                  </button>
                )}
                {impegni.length > 0 && (
                  <button type="button" className="btn" onClick={() => onCalendario(impegni)}>
                    Invia al {nomeCalendario}
                  </button>
                )}
                <button type="button" className="btn btn-pericolo" onClick={() => onElimina(c, impegni.length)}>
                  Elimina
                </button>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
