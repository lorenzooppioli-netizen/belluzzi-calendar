import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analizzaCircolare } from '../src/utils/circularParser.js';

const oggi = '2026-12-28';
const analizza = (testo) => analizzaCircolare(testo, { oggi });
const date = (r) => r.impegni.map((e) => [e.start, e.end]);

test('circolare completa: intestazione, orario e luogo', () => {
  const r = analizza(`I.T.T.S. "Belluzzi - da Vinci"
Circolare n. 146
Rimini, 8 gennaio 2027
Ai docenti
Al personale ATA
OGGETTO: Convocazione del Collegio dei Docenti
in seduta straordinaria
Si comunica che il Collegio dei Docenti è convocato per giovedì 14 gennaio 2027
dalle ore 14.30 alle ore 16.30 in Aula Magna con il seguente ordine del giorno:
1. Approvazione del verbale della seduta precedente
Il Dirigente Scolastico`);
  assert.equal(r.numero, '146');
  assert.equal(r.oggetto, 'Convocazione del Collegio dei Docenti in seduta straordinaria');
  assert.equal(r.target, 'Docenti');
  assert.equal(r.dataEmissione, '2027-01-08');
  assert.deepEqual(date(r), [['2027-01-14T14:30', '2027-01-14T16:30']]);
  assert.equal(r.impegni[0].location, 'Aula Magna');
});

test('destinatari: docenti e studenti insieme diventano Tutti', () => {
  assert.equal(analizza('Agli studenti\nAi docenti\nOggetto: Prova').target, 'Tutti');
  assert.equal(analizza('Alle classi quinte\nOggetto: Prova').target, 'Studenti');
});

test('più date nella stessa circolare danno più impegni', () => {
  const r = analizza(`Oggetto: Corsi di recupero
Gli incontri si terranno lunedì 18 gennaio 2027 dalle 14:00 alle 16:00 e mercoledì 20/01/2027 dalle 15 alle 17.`);
  assert.deepEqual(date(r), [
    ['2027-01-18T14:00', '2027-01-18T16:00'],
    ['2027-01-20T15:00', '2027-01-20T17:00']
  ]);
});

test('elenco di giorni e giorni uniti condividono l’orario', () => {
  assert.deepEqual(date(analizza('Riunione nei giorni 10, 11 e 12 febbraio 2027 ore 15')), [
    ['2027-02-10T15:00', '2027-02-10T16:00'],
    ['2027-02-11T15:00', '2027-02-11T16:00'],
    ['2027-02-12T15:00', '2027-02-12T16:00']
  ]);
  assert.deepEqual(date(analizza('Riunione il 10 febbraio e il 12 febbraio dalle 14 alle 15')), [
    ['2027-02-10T14:00', '2027-02-10T15:00'],
    ['2027-02-12T14:00', '2027-02-12T15:00']
  ]);
});

test('intervalli di giorni', () => {
  assert.deepEqual(date(analizza('Settimana dello sport dal 10 al 12 febbraio 2027.')), [['2027-02-10', '2027-02-12']]);
  assert.deepEqual(date(analizza('Sospensione dal 23 dicembre al 6 gennaio 2027')), [['2026-12-23', '2027-01-06']]);
  assert.deepEqual(date(analizza('Mostra dal 10/02/2027 al 12/02/2027')), [['2027-02-10', '2027-02-12']]);
  assert.deepEqual(date(analizza('Mostra da venerdì 12 febbraio a lunedì 15 febbraio, dalle 9 alle 12')), [
    ['2027-02-12T09:00', '2027-02-12T12:00'],
    ['2027-02-13T09:00', '2027-02-13T12:00'],
    ['2027-02-15T09:00', '2027-02-15T12:00']
  ]);
});

test('date senza anno: si usa l’anno scolastico in corso', () => {
  assert.deepEqual(date(analizza('Uscita il 15 gennaio')), [['2027-01-15', '2027-01-15']]);
  assert.deepEqual(date(analizza('Riunione giovedì 14/01 ore 15:30')), [['2027-01-14T15:30', '2027-01-14T16:30']]);
  assert.deepEqual(date(analizza('Festa il 1° marzo')), [['2027-03-01', '2027-03-01']]);
});

test('riferimenti normativi e date inesistenti vengono ignorati', () => {
  const r = analizza(`Vista la nota prot. n. 1234 del 12/03/2026 e il D.P.R. 275 dell'8 marzo 1999,
visto il D.Lgs. 62 del 13 aprile 2017, la prova si svolge il 3 marzo 2027. Il 31 febbraio 2027 non esiste.`);
  assert.deepEqual(date(r), [['2027-03-03', '2027-03-03']]);
});

test('le scadenze sono riconosciute', () => {
  const r = analizza('Oggetto: Iscrizione gara\nLe adesioni vanno inviate entro le ore 12:00 del 20 gennaio 2027.');
  assert.equal(r.impegni[0].title, 'Scadenza: Iscrizione gara');
  assert.deepEqual(date(r), [['2027-01-20T12:00', '2027-01-20T12:30']]);
});

test('scadenza e impegno restano separati', () => {
  const r = analizza(`Oggetto: Assemblea di istituto
L'assemblea si svolge il 26/01/2027 dalle ore 8:50 alle ore 13:05. Iscrizione entro le ore 20:00 del 25/01/2027.`);
  assert.deepEqual(date(r), [
    ['2027-01-25T20:00', '2027-01-25T20:30'],
    ['2027-01-26T08:50', '2027-01-26T13:05']
  ]);
});

test('calendario dei consigli di classe: un impegno per classe', () => {
  const r = analizza(`Oggetto: Consigli di classe
Ai docenti
Lunedì 1 febbraio 2027
14:30 - 15:15 1A
15:15 - 16:00 2A
Martedì 2 febbraio 2027
14:30 - 15:15 3B INF`);
  assert.equal(r.impegni.length, 3);
  assert.equal(r.impegni[0].title, '1A – Consigli di classe');
  assert.equal(r.impegni[2].title, '3B – Consigli di classe');
  assert.equal(r.impegni[1].start, '2027-02-01T15:15');
  assert.equal(r.impegni[2].start, '2027-02-02T14:30');
});

test('durata dichiarata', () => {
  assert.deepEqual(date(analizza("Collegio il 5/02/2027 alle ore 15:30. La durata prevista è di un'ora e mezza.")), [
    ['2027-02-05T15:30', '2027-02-05T17:00']
  ]);
});

test('testo senza date: nessun impegno inventato', () => {
  const r = analizza('Oggetto: Uso dei parcheggi\nSi ricorda di non parcheggiare in cortile.');
  assert.deepEqual(r.impegni, []);
});

test('le date precedenti alla circolare non sono preselezionate', () => {
  const r = analizza('Rimini, 10 gennaio 2027\nOggetto: Prova\nDopo la riunione del 5 gennaio 2027 ci vediamo il 15 gennaio 2027.');
  assert.deepEqual(r.impegni.map((e) => e.selezionato), [false, true]);
});

test('uscita didattica: ritrovo, rientro e "p.v."', () => {
  const r = analizza('Oggetto: Uscita\nVenerdì 22 gennaio p.v. ritrovo ore 7:30 in stazione, rientro previsto alle ore 18.00.');
  assert.deepEqual(date(r), [['2027-01-22T07:30', '2027-01-22T18:00']]);
});

test('mail informale: "domani" e titolo senza saluti', () => {
  const r = analizza('Ciao prof, il ricevimento è domani alle 15');
  assert.equal(r.oggetto, 'Il ricevimento è domani alle 15');
  assert.deepEqual(date(r), [['2026-12-29T15:00', '2026-12-29T16:00']]);
});

test('il periodo generico non è preselezionato se ci sono gli orari dei singoli giorni', () => {
  const r = analizza('Scrutini dal 1 al 5 febbraio 2027:\n01/02/2027 14:30-15:30 1A\n02/02/2027 14:30-15:30 5B');
  assert.deepEqual(r.impegni.map((e) => e.selezionato), [false, true, true]);
});
