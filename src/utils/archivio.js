// Archivio delle circolari in IndexedDB: a differenza di localStorage può contenere
// anche il file originale (PDF, foto...) e non ha il limite di pochi megabyte.

const NOME_DB = 'belluzzi_circolari';
const TABELLA = 'circolari';

function apri() {
  return new Promise((resolve, reject) => {
    const richiesta = indexedDB.open(NOME_DB, 1);
    richiesta.onupgradeneeded = () => richiesta.result.createObjectStore(TABELLA, { keyPath: 'id' });
    richiesta.onsuccess = () => resolve(richiesta.result);
    richiesta.onerror = () => reject(richiesta.error);
  });
}

async function esegui(modo, operazione) {
  const db = await apri();
  try {
    return await new Promise((resolve, reject) => {
      const transazione = db.transaction(TABELLA, modo);
      const richiesta = operazione(transazione.objectStore(TABELLA));
      transazione.oncomplete = () => resolve(richiesta.result);
      transazione.onerror = transazione.onabort = () => reject(transazione.error);
    });
  } finally {
    db.close();
  }
}

export const leggiCircolari = () => esegui('readonly', (t) => t.getAll());
export const salvaCircolare = (circolare) => esegui('readwrite', (t) => t.put(circolare));
export const eliminaCircolare = (id) => esegui('readwrite', (t) => t.delete(id));
