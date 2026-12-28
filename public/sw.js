// Service worker: rende l'app installabile e utilizzabile senza rete.
// I due valori qui sotto vengono compilati da vite.config.js durante la build.
const VERSIONE = '__VERSIONE__';
const FILE_APP = ['/index.html'] /* __PRECACHE__ */;

const CACHE_APP = `belluzzi-app-${VERSIONE}`;
// Motore OCR e dizionario: pesano alcuni MB e cambiano di rado, quindi hanno una cache a parte
// che resta tra una versione e l'altra. Va rinominata quando si aggiornano tesseract.js o pdfjs-dist.
const CACHE_VENDOR = 'belluzzi-vendor-1';
// File ricevuti dal menu "Condividi" del telefono, in attesa che l'app li legga
const CACHE_CONDIVISI = 'belluzzi-condivisi';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_APP)
      .then((cache) => Promise.all(FILE_APP.map((file) => scarica(cache, file))))
      .then(() => self.skipWaiting())
  );
});

// Un errore di rete momentaneo su un solo file farebbe fallire tutta l'installazione: si riprova
async function scarica(cache, file, tentativi = 4) {
  try {
    await cache.add(new Request(file, { cache: 'no-cache' }));
  } catch (err) {
    if (tentativi <= 1) throw err;
    await new Promise((fatto) => setTimeout(fatto, 1500));
    await scarica(cache, file, tentativi - 1);
  }
}

self.addEventListener('activate', (event) => {
  const daTenere = [CACHE_APP, CACHE_VENDOR, CACHE_CONDIVISI];
  event.waitUntil(
    caches
      .keys()
      .then((nomi) => Promise.all(nomi.filter((n) => !daTenere.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.method === 'POST' && url.pathname === '/condividi') {
    event.respondWith(riceviCondivisione(request));
    return;
  }
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    // Pagina: prima la rete, così si vede subito l'ultima versione; senza rete, la copia salvata
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
  } else if (url.pathname.startsWith('/vendor/')) {
    event.respondWith(primaLaCache(request, CACHE_VENDOR));
  } else {
    event.respondWith(caches.match(request, { ignoreVary: true }).then((salvata) => salvata || fetch(request)));
  }
});

async function primaLaCache(request, nomeCache) {
  const cache = await caches.open(nomeCache);
  const salvata = await cache.match(request, { ignoreVary: true });
  if (salvata) return salvata;
  const risposta = await fetch(request);
  if (risposta.ok) await cache.put(request, risposta.clone());
  return risposta;
}

// "Condividi > BelluzziCal" da Gmail o da File (Android): il contenuto si mette da parte e si apre l'app
async function riceviCondivisione(request) {
  const dati = await request.formData();
  const cache = await caches.open(CACHE_CONDIVISI);
  const file = dati.get('file');
  if (file instanceof File && file.size > 0) {
    await cache.put(
      '/condiviso',
      new Response(file, {
        headers: { 'Content-Type': file.type, 'X-Nome-File': encodeURIComponent(file.name) }
      })
    );
  } else {
    const testo = [dati.get('titolo') && `Oggetto: ${dati.get('titolo')}`, dati.get('testo')];
    await cache.put('/condiviso', new Response(testo.filter(Boolean).join('\n')));
  }
  return Response.redirect('/?condiviso=1', 303);
}
