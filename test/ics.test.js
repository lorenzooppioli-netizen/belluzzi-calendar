import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creaIcs, leggiIcs, linkGoogleCalendar } from '../src/utils/ics.js';

const eventi = [
  {
    id: 'a',
    title: 'Collegio docenti; ordine del giorno, varie ed eventuali: approvazione del verbale più discussione',
    start: '2027-01-14T14:30',
    end: '2027-01-14T16:30',
    allDay: false,
    extendedProps: { target: 'Docenti', location: 'Aula Magna' }
  },
  { id: 'b', title: 'Vacanze', start: '2026-12-23', end: '2027-01-06', allDay: true, extendedProps: { target: 'Tutti' } }
];

test('esportare e reimportare restituisce gli stessi impegni', () => {
  const { impegni } = leggiIcs(creaIcs(eventi));
  assert.equal(impegni.length, 2);
  for (const [i, ev] of eventi.entries()) {
    for (const campo of ['title', 'start', 'end', 'allDay']) assert.equal(impegni[i][campo], ev[campo]);
    assert.equal(impegni[i].target, ev.extendedProps.target);
  }
  assert.equal(impegni[0].location, 'Aula Magna');
});

test('formato .ics: righe corte e giorno finale escluso', () => {
  const ics = creaIcs(eventi);
  assert.ok(ics.split('\r\n').every((r) => Buffer.byteLength(r) <= 75));
  assert.match(ics, /DTEND;VALUE=DATE:20270107/);
});

test('collegamento a Google Calendar', () => {
  const url = new URL(linkGoogleCalendar(eventi[1]));
  assert.equal(url.searchParams.get('dates'), '20261223/20270107');
});
