import { useEffect, useState } from 'react';
import Calendario from './components/Calendario.jsx';
import Circolari from './components/Circolari.jsx';
import FinestraImpegno from './components/FinestraImpegno.jsx';
import Lavagna from './components/Lavagna.jsx';
import Importa from './components/Importa.jsx';
import Verifica from './components/Verifica.jsx';
import { eliminaCircolare, leggiCircolari, salvaCircolare } from './utils/archivio.js';
import { analizzaCircolare } from './utils/circularParser.js';
import { dataLocale } from './utils/date.js';
import { scaricaIcs } from './utils/ics.js';

const CHIAVE_EVENTI = 'belluzzi_events';
const CHIAVE_CALENDARIO = 'belluzzi_calendario_pc';

const SU_TELEFONO = window.matchMedia('(pointer: coarse)').matches;
const NOME_CALENDARIO = SU_TELEFONO ? 'calendario del telefono' : 'calendario del PC';
const ISTRUZIONI = SU_TELEFONO
  ? 'Apri il file impegni-belluzzi.ics dai download e conferma.'
  : 'Apri impegni-belluzzi.ics dai download e conferma. Se Outlook non lo apre, trascina il file nella finestra del suo calendario.';

function leggiEventiSalvati() {
  try {
    const salvati = JSON.parse(localStorage.getItem(CHIAVE_EVENTI));
    return Array.isArray(salvati) ? salvati : [];
  } catch {
    return [];
  }
}

// La preferenza è un di più: se il browser blocca localStorage si va avanti senza
function preferisceCalendario() {
  try {
    return localStorage.getItem(CHIAVE_CALENDARIO) === 'si';
  } catch {
    return false;
  }
}

function ricordaCalendario(attivo) {
  try {
    localStorage.setItem(CHIAVE_CALENDARIO, attivo ? 'si' : 'no');
  } catch {
    // niente da fare
  }
}

// Legge (una volta sola) ciò che il service worker ha ricevuto dal menu "Condividi" del telefono
async function prendiCondiviso() {
  const cache = await caches.open('belluzzi-condivisi');
  const risposta = await cache.match('/condiviso');
  if (!risposta) return null;
  await cache.delete('/condiviso');
  const nome = risposta.headers.get('X-Nome-File');
  if (!nome) return { testo: await risposta.text() };
  return { file: new File([await risposta.blob()], decodeURIComponent(nome), { type: risposta.headers.get('Content-Type') }) };
}

export default function App() {
  const [eventi, setEventi] = useState(leggiEventiSalvati);
  const [circolari, setCircolari] = useState([]);
  const [scheda, setScheda] = useState('calendario');
  const [filtro, setFiltro] = useState('Tutti');
  const [ricerca, setRicerca] = useState('');

  const [lettura, setLettura] = useState(''); // messaggio di avanzamento, vuoto se non si sta leggendo
  const [analisi, setAnalisi] = useState(null); // dati estratti in attesa di conferma
  const [giorno, setGiorno] = useState(null); // giorno da mostrare nel calendario
  const [inModifica, setInModifica] = useState(null); // { impegno, nuovo }
  const [circolareAperta, setCircolareAperta] = useState(null);
  const [avviso, setAvviso] = useState(null); // { testo, errore }
  const [installa, setInstalla] = useState(null);

  const mostraErrore = (testo) => setAvviso({ testo, errore: true });

  const aggiornaEventi = (nuovi) => {
    setEventi(nuovi);
    try {
      localStorage.setItem(CHIAVE_EVENTI, JSON.stringify(nuovi));
    } catch {
      mostraErrore('Impossibile salvare: lo spazio del browser è pieno o non disponibile.');
    }
  };

  // ---------- Importazione ----------

  const importaTesto = (testo, opzioni = {}) => {
    setAvviso(null);
    const risultato = analizzaCircolare(testo, opzioni);
    if (opzioni.impegni) {
      risultato.impegni = opzioni.impegni;
      risultato.oggetto = opzioni.file.name.replace(/\.[^.]+$/, '');
    }
    if (circolari.some((c) => c.testo === risultato.testo)) {
      setAvviso({ testo: 'Attenzione: questa circolare è già in archivio.', errore: true });
    }
    setAnalisi({ ...risultato, file: opzioni.file ?? null, chiave: crypto.randomUUID() });
  };

  const importaFile = async (file) => {
    setAvviso(null);
    setAnalisi(null);
    setLettura('Lettura del file…');
    try {
      // Le librerie di lettura sono pesanti: si caricano solo quando servono
      const { estraiTesto } = await import('./utils/extractText.js');
      const { testo, ...opzioni } = await estraiTesto(file, setLettura);
      importaTesto(testo, { ...opzioni, file });
    } catch (err) {
      console.error(err);
      mostraErrore(`Non riesco a leggere “${file.name}”. ${err?.message ?? ''}`);
    } finally {
      setLettura('');
    }
  };

  const salvaAnalisi = async (dati, ancheCalendario) => {
    const circolare = {
      id: crypto.randomUUID(),
      numero: dati.numero.trim(),
      oggetto: dati.oggetto.trim(),
      target: dati.target,
      data: dati.dataEmissione,
      testo: dati.testo,
      file: dati.file
    };
    try {
      await salvaCircolare(circolare);
    } catch (err) {
      console.error(err);
      mostraErrore('Impossibile archiviare la circolare: lo spazio del browser è pieno o non disponibile.');
      return;
    }
    // Chiede al browser di non cancellare i dati quando lo spazio scarseggia
    navigator.storage?.persist?.();

    setCircolari((prec) => [...prec, circolare]);
    const nuovi = dati.impegni.map((e) => ({
      id: e.id,
      title: e.title.trim(),
      start: e.start,
      end: e.end,
      allDay: e.allDay,
      extendedProps: { target: e.target, location: e.location.trim(), circolareId: circolare.id }
    }));
    aggiornaEventi([...eventi, ...nuovi]);
    setAnalisi(null);
    ricordaCalendario(ancheCalendario);
    if (dati.impegni.length) setGiorno(dati.impegni.map((e) => e.start).sort()[0].slice(0, 10));
    setAvviso({
      testo: dati.impegni.length
        ? `Circolare archiviata, ${dati.impegni.length === 1 ? '1 impegno aggiunto' : `${dati.impegni.length} impegni aggiunti`} al calendario.`
        : 'Circolare archiviata.'
    });
    if (ancheCalendario && nuovi.length) mandaAlCalendario(nuovi);
  };

  // ---------- Avvio ----------

  useEffect(() => {
    leggiCircolari().then(setCircolari, () => mostraErrore('L’archivio delle circolari non è disponibile in questo browser.'));

    const proponiInstallazione = (e) => {
      e.preventDefault();
      setInstalla(e);
    };
    window.addEventListener('beforeinstallprompt', proponiInstallazione);

    if (new URLSearchParams(location.search).has('condiviso')) {
      history.replaceState(null, '', '/');
      prendiCondiviso().then((c) => {
        if (c?.file) importaFile(c.file);
        else if (c?.testo) importaTesto(c.testo);
      });
    }

    // Con calma, dopo l'avvio: prepara la lettura delle foto senza rete
    const attesa = setTimeout(() => {
      import('./utils/ocr.js').then((ocr) => ocr.preparaOcrOffline()).catch(() => {});
    }, 8000);

    return () => {
      window.removeEventListener('beforeinstallprompt', proponiInstallazione);
      clearTimeout(attesa);
    };
    // Solo al primo avvio
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- Impegni e circolari ----------

  const nuovoImpegno = (inizio = dataLocale()) => {
    const conOrario = inizio.length > 10;
    const fine = conOrario ? `${inizio.slice(0, 11)}${String(Math.min(Number(inizio.slice(11, 13)) + 1, 23)).padStart(2, '0')}${inizio.slice(13)}` : inizio;
    setInModifica({
      nuovo: true,
      impegno: { id: crypto.randomUUID(), title: '', start: inizio, end: fine, allDay: !conOrario, extendedProps: { target: 'Tutti' } }
    });
  };

  const salvaImpegno = (impegno) => {
    aggiornaEventi(inModifica.nuovo ? [...eventi, impegno] : eventi.map((ev) => (ev.id === impegno.id ? impegno : ev)));
    setInModifica(null);
  };

  const eliminaImpegno = () => {
    aggiornaEventi(eventi.filter((ev) => ev.id !== inModifica.impegno.id));
    setInModifica(null);
  };

  const rimuoviCircolare = async (circolare, quantiImpegni) => {
    const domanda = quantiImpegni
      ? `Eliminare la circolare e i suoi impegni nel calendario (${quantiImpegni})?`
      : 'Eliminare la circolare?';
    if (!window.confirm(domanda)) return;
    try {
      await eliminaCircolare(circolare.id);
    } catch {
      mostraErrore('Impossibile eliminare la circolare.');
      return;
    }
    setCircolari((prec) => prec.filter((c) => c.id !== circolare.id));
    aggiornaEventi(eventi.filter((ev) => ev.extendedProps?.circolareId !== circolare.id));
  };

  const apriCircolareDi = (impegno) => {
    setInModifica(null);
    setFiltro('Tutti');
    setRicerca('');
    setCircolareAperta(impegno.extendedProps.circolareId);
    setScheda('circolari');
  };

  // ---------- Filtri ----------

  const cercato = ricerca.trim().toLowerCase();
  const perDestinatari = (target) => filtro === 'Tutti' || target === filtro || target === 'Tutti';
  const visibile = (target, ...testi) =>
    perDestinatari(target) &&
    (!cercato || testi.some((t) => t?.toLowerCase().includes(cercato)));

  const eventiVisibili = eventi.filter((ev) =>
    visibile(ev.extendedProps?.target ?? 'Tutti', ev.title, ev.extendedProps?.location)
  );
  const circolariVisibili = circolari
    .filter((c) => visibile(c.target, c.oggetto, c.testo, c.numero && `n. ${c.numero}`))
    .sort((a, b) => b.data.localeCompare(a.data));

  // Il browser non può scrivere da solo nel calendario del sistema: prepara un file che il calendario importa
  const mandaAlCalendario = (daMandare) => {
    scaricaIcs(daMandare);
    setAvviso({ testo: `${daMandare.length === 1 ? 'Impegno scaricato' : `${daMandare.length} impegni scaricati`}. ${ISTRUZIONI}` });
  };

  return (
    <div className="pagina">
      <header className="testata">
        <img src="/favicon.svg" alt="" width="48" height="48" />
        <div>
          <h1>Belluzzi da Vinci</h1>
          <p>Circolari e calendario degli impegni</p>
        </div>
        <div className="testata-azioni">
          {installa && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                installa.prompt();
                setInstalla(null);
              }}
            >
              Installa l’app
            </button>
          )}
          <button type="button" className="btn btn-primario" onClick={() => nuovoImpegno()}>
            + Nuovo impegno
          </button>
        </div>
      </header>

      {avviso && (
        <div role={avviso.errore ? 'alert' : 'status'} className={`avviso ${avviso.errore ? 'avviso-errore' : ''}`}>
          {avviso.testo}
          <button type="button" className="btn-testo" onClick={() => setAvviso(null)}>
            Chiudi
          </button>
        </div>
      )}

      {analisi ? (
        <Verifica
          key={analisi.chiave}
          analisi={analisi}
          nomeCalendario={NOME_CALENDARIO}
          calendarioIniziale={preferisceCalendario()}
          onSalva={salvaAnalisi} onAnnulla={() => setAnalisi(null)} />
      ) : (
        <div className="apertura">
          <Lavagna
            eventi={eventi.filter((ev) => perDestinatari(ev.extendedProps?.target ?? 'Tutti'))}
            onImpegno={(impegno) => setInModifica({ impegno })}
          />
          <Importa messaggio={lettura} onFile={importaFile} onTesto={importaTesto} />
        </div>
      )}

      <div className="barra">
        <nav className="schede" aria-label="Sezioni">
          {[
            ['calendario', 'Calendario'],
            ['circolari', `Circolari (${circolari.length})`]
          ].map(([id, nome]) => (
            <button key={id} type="button" aria-current={scheda === id ? 'page' : undefined} onClick={() => setScheda(id)}>
              {nome}
            </button>
          ))}
        </nav>
        <input
          type="search"
          aria-label="Cerca"
          placeholder={scheda === 'calendario' ? 'Cerca, es. 3B o collegio' : 'Cerca nelle circolari'}
          value={ricerca}
          onChange={(e) => setRicerca(e.target.value)}
        />
        <fieldset className="filtro">
          <legend className="solo-lettori">Mostra impegni per</legend>
          {['Tutti', 'Docenti', 'Studenti'].map((nome) => (
            <label key={nome} className={`filtro-${nome.toLowerCase()}`}>
              <input
                type="radio"
                name="filtro"
                className="solo-lettori"
                checked={filtro === nome}
                onChange={() => setFiltro(nome)}
              />
              {nome}
            </label>
          ))}
        </fieldset>
        {scheda === 'calendario' && (
          <button
            type="button"
            className="btn"
            disabled={eventiVisibili.length === 0}
            title="Scarica gli impegni visibili in un file per Outlook, Google Calendar o Apple"
            onClick={() => mandaAlCalendario(eventiVisibili)}
          >
            Invia al {NOME_CALENDARIO}
          </button>
        )}
      </div>

      <main>
        {scheda === 'calendario' ? (
          <Calendario
            eventi={eventiVisibili}
            giorno={giorno}
            onImpegno={(id) => setInModifica({ impegno: eventi.find((ev) => ev.id === id) })}
            onGiorno={nuovoImpegno}
          />
        ) : (
          <Circolari
            circolari={circolariVisibili}
            eventi={eventi}
            filtrate={circolari.length > 0}
            aperta={circolareAperta}
            onApri={(aperta, id) => setCircolareAperta((prec) => aperta ?? (prec === id ? null : prec))}
            onImpegno={(impegno) => setInModifica({ impegno })}
            onElimina={rimuoviCircolare}
            nomeCalendario={NOME_CALENDARIO}
            onCalendario={mandaAlCalendario}
          />
        )}
      </main>

      {inModifica && (
        <FinestraImpegno
          key={inModifica.impegno.id}
          impegno={inModifica.impegno}
          nuovo={inModifica.nuovo}
          onSalva={salvaImpegno}
          onElimina={eliminaImpegno}
          nomeCalendario={NOME_CALENDARIO}
          onCalendario={() => {
            mandaAlCalendario([inModifica.impegno]);
            setInModifica(null);
          }}
          onApriCircolare={
            circolari.some((c) => c.id === inModifica.impegno.extendedProps?.circolareId)
              ? () => apriCircolareDi(inModifica.impegno)
              : undefined
          }
          onChiudi={() => setInModifica(null)}
        />
      )}
    </div>
  );
}
