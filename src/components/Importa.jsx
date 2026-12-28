// Pannello di importazione: file (anche trascinato) oppure testo incollato da una mail.

import { useState } from 'react';

const FORMATI = '.pdf,.docx,.png,.jpg,.jpeg,.webp,.eml,.ics,.txt';

export default function Importa({ messaggio, onFile, onTesto }) {
  const [mailAperta, setMailAperta] = useState(false);
  const [testo, setTesto] = useState('');
  const [trascinamento, setTrascinamento] = useState(false);
  const occupato = Boolean(messaggio);

  const rilascia = (e) => {
    e.preventDefault();
    setTrascinamento(false);
    const file = e.dataTransfer.files[0];
    if (file && !occupato) onFile(file);
  };

  const analizza = (e) => {
    e.preventDefault();
    onTesto(testo);
    setTesto('');
    setMailAperta(false);
  };

  return (
    <section className="importa" aria-label="Importa circolare o mail">
      <label
        className={`zona-file quadretti ${trascinamento ? 'zona-file-attiva' : ''} ${occupato ? 'zona-file-occupata' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setTrascinamento(true);
        }}
        onDragLeave={() => setTrascinamento(false)}
        onDrop={rilascia}
      >
        <input
          type="file"
          className="solo-lettori"
          accept={FORMATI}
          disabled={occupato}
          onChange={(e) => {
            const file = e.target.files[0];
            e.target.value = '';
            if (file) onFile(file);
          }}
        />
        <span role="status">
          <strong>{messaggio || 'Importa una circolare o una mail'}</strong>
        </span>
        <small>
          {occupato ? 'Resta tutto su questo dispositivo.' : 'Trascinala qui o scegli il file: PDF, Word, foto, mail .eml, .ics'}
        </small>
      </label>

      <button type="button" className="btn-testo" aria-expanded={mailAperta} onClick={() => setMailAperta(!mailAperta)}>
        Oppure incolla il testo di una mail
      </button>

      {mailAperta && (
        <form className="incolla" onSubmit={analizza}>
          <label htmlFor="testo-mail">Testo della mail o dell’avviso</label>
          <textarea id="testo-mail" rows={6} required autoFocus value={testo} onChange={(e) => setTesto(e.target.value)} />
          <button className="btn btn-primario" disabled={!testo.trim()}>
            Cerca gli impegni
          </button>
        </form>
      )}
    </section>
  );
}
