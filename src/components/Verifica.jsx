// Verifica dei dati trovati in una circolare prima di salvarla.
// Il parser propone, la persona controlla: niente finisce nel calendario senza conferma.

import { useState } from 'react';
import CampiImpegno, { SceltaDestinatari } from './CampiImpegno.jsx';
import { dataLocale, descriviQuando } from '../utils/date.js';

// Frase della circolare con la data passata a evidenziatore, per controllare a colpo d'occhio
function Contesto({ contesto, evidenza }) {
  const [prima, ...dopo] = evidenza ? contesto.split(evidenza) : [contesto];
  return (
    <p className="contesto">
      {prima}
      {dopo.length > 0 && (
        <>
          <mark>{evidenza}</mark>
          {dopo.join(evidenza)}
        </>
      )}
    </p>
  );
}

export default function Verifica({ analisi, nomeCalendario, calendarioIniziale, onSalva, onAnnulla }) {
  const [bozza, setBozza] = useState(() => ({
    ...analisi,
    impegni: analisi.impegni.map((e) => ({ ...e, id: crypto.randomUUID() }))
  }));
  const [ancheCalendario, setAncheCalendario] = useState(calendarioIniziale);
  const [aperto, setAperto] = useState(null);

  const cambia = (modifiche) => setBozza((b) => ({ ...b, ...modifiche }));
  const cambiaImpegno = (id, modifiche) =>
    setBozza((b) => ({ ...b, impegni: b.impegni.map((e) => (e.id === id ? { ...e, ...modifiche } : e)) }));

  const aggiungi = () => {
    const id = crypto.randomUUID();
    const oggi = dataLocale();
    const nuovo = { id, title: bozza.oggetto, start: oggi, end: oggi, allDay: true, location: '', contesto: '', selezionato: true };
    cambia({ impegni: [...bozza.impegni, nuovo] });
    setAperto(id);
  };

  const scelti = bozza.impegni.filter((e) => e.selezionato);

  const salva = (e) => {
    e.preventDefault();
    onSalva({ ...bozza, impegni: scelti.map((imp) => ({ ...imp, target: bozza.target })) }, ancheCalendario);
  };

  return (
    <form className="riquadro" onSubmit={salva}>
      <h2>Controlla i dati trovati</h2>

      <div className="campi">
        <div className="campo campo-largo">
          <label htmlFor="ver-oggetto">Oggetto</label>
          <input id="ver-oggetto" required value={bozza.oggetto} onChange={(e) => cambia({ oggetto: e.target.value })} />
        </div>
        <div className="campo">
          <label htmlFor="ver-numero">Numero circolare</label>
          <input id="ver-numero" value={bozza.numero} onChange={(e) => cambia({ numero: e.target.value })} />
        </div>
        <div className="campo">
          <label htmlFor="ver-destinatari">Destinatari</label>
          <SceltaDestinatari id="ver-destinatari" value={bozza.target} onChange={(target) => cambia({ target })} />
        </div>
      </div>

      <h3>Impegni</h3>
      {bozza.impegni.length === 0 && (
        <p className="nota">Nel testo non c’è nessuna data. Puoi archiviare la circolare così o aggiungere un impegno a mano.</p>
      )}
      <ul className="elenco-impegni">
        {bozza.impegni.map((imp) => (
          <li key={imp.id} className={imp.selezionato ? '' : 'escluso'}>
            <div className="riga-impegno">
              <label className="spunta">
                <input
                  type="checkbox"
                  checked={imp.selezionato}
                  onChange={(e) => cambiaImpegno(imp.id, { selezionato: e.target.checked })}
                />
                <span>
                  <strong>{descriviQuando(imp)}</strong>
                  <br />
                  {imp.title}
                  {imp.location && ` (${imp.location})`}
                </span>
              </label>
              <button
                type="button"
                className="btn-testo"
                aria-expanded={aperto === imp.id}
                onClick={() => setAperto(aperto === imp.id ? null : imp.id)}
              >
                {aperto === imp.id ? 'Chiudi' : 'Modifica'}
              </button>
            </div>
            {imp.contesto && <Contesto {...imp} />}
            {aperto === imp.id && (
              <CampiImpegno impegno={imp} senzaDestinatari onChange={(m) => cambiaImpegno(imp.id, m)} />
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="btn-testo" onClick={aggiungi}>
        + Aggiungi un impegno
      </button>

      <details>
        <summary>Testo letto dal documento</summary>
        <pre>{bozza.testo}</pre>
      </details>

      {scelti.length > 0 && (
        <label className="spunta">
          <input type="checkbox" checked={ancheCalendario} onChange={(e) => setAncheCalendario(e.target.checked)} />
          Dopo il salvataggio invia gli impegni anche al {nomeCalendario}
        </label>
      )}

      <div className="azioni">
        <button className="btn btn-primario">
          {scelti.length === 0
            ? 'Archivia senza impegni'
            : `Salva ${scelti.length} ${scelti.length === 1 ? 'impegno' : 'impegni'} nel calendario`}
        </button>
        <button type="button" className="btn" onClick={onAnnulla}>
          Annulla
        </button>
      </div>
    </form>
  );
}
