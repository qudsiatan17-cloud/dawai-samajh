// Run with: node tests/logic.test.js
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

const raw = { line: 'Tab A 1+0+1', name: 'A', form: 'tablet', morning: 1, afternoon: 0, night: 1, meal: 'after', days: 3, unclear: false };
const med = (o) => Object.assign(L.cleanMed(raw, 1), { status: 'ok' }, o);
const at = (d, h, m) => new Date(2026, 11, d, h, m);

test('explains a medicine in Urdu', () => {
  assert.equal(L.explain(med()), 'یہ دوا صبح ایک گولی اور رات ایک گولی لینی ہے۔ کھانے کے بعد۔ تین دن تک۔');
});
test('missing meal and days are left out, not invented', () => {
  assert.equal(L.explain(med({ meal: null, days: null })), 'یہ دوا صبح ایک گولی اور رات ایک گولی لینی ہے۔');
});
test('a missing timing is never read as zero', () => {
  const m = L.cleanMed({ ...raw, afternoon: null }, 1);
  assert.equal(m.unclear, true); assert.equal(m.dose.a, null);
});
test('a missing name, odd form or text amount needs the pharmacist', () => {
  assert.equal(L.cleanMed({ ...raw, name: null }, 1).unclear, true);
  assert.equal(L.cleanMed({ ...raw, form: 'injection' }, 1).unclear, true);
  assert.equal(L.cleanMed({ ...raw, morning: '1' }, 1).unclear, true);
  assert.equal(L.cleanMed({ ...raw, morning: 0, night: 0 }, 1).unclear, true);
  assert.equal(L.cleanMed(null, 1).unclear, true);
});
test('BID and TID: how often is kept, the time is never chosen by the app', () => {
  const f = { line: 'X 1 tab BID', name: 'X', form: 'tablet', amount: 1, unclear: false };
  const two = L.cleanMed({ ...f, times_per_day: 2 }, 1);
  assert.equal(two.pick, 2); assert.equal(two.unclear, false); assert.equal(L.isComplete(two), false);
  assert.deepEqual(L.cleanMed({ ...f, times_per_day: 3 }, 1).dose, { m: 1, a: 1, n: 1 });
  assert.equal(L.cleanMed({ ...f, times_per_day: 4 }, 1).unclear, true);
  assert.equal(L.cleanMed({ ...f, times_per_day: 2, amount: null }, 1).unclear, true);
});
test('a doubtful line is shown with a warning, an incomplete or special one is stopped', () => {
  const f = { line: 'Betaloc 100mg 1 tab BID', name: 'Betaloc', form: 'tablet', amount: 1, times_per_day: 2, unclear: true };
  const d = L.cleanMed(f, 1);
  assert.equal(d.doubt, true); assert.equal(d.unclear, false); assert.equal(d.pick, 2);
  assert.equal(L.cleanMed({ ...f, name: null }, 1).unclear, true);
  assert.equal(L.cleanMed({ ...f, amount: null }, 1).unclear, true);
  assert.equal(L.cleanMed({ ...f, special: true }, 1).unclear, true);
  for (const line of ['X 1+0+1 SOS', 'X 1 tab weekly', 'X 1 tab every 6 hours', 'X PRN']) assert.equal(L.cleanMed({ ...f, line }, 1).unclear, true);
  assert.equal(L.cleanMed({ ...f, unclear: false }, 1).doubt, false);
});
test('understands spoken times in Urdu, Roman Urdu and Hindi script', () => {
  assert.deepEqual(L.hearTimes('صبح اور رات کو'), { slots: ['m', 'n'], clear: true });
  assert.deepEqual(L.hearTimes('Subah dopahar raat'), { slots: ['m', 'a', 'n'], clear: true });
  assert.deepEqual(L.hearTimes('सुबह'), { slots: ['m'], clear: true });
  assert.deepEqual(L.hearTimes('تینوں وقت').slots, ['m', 'a', 'n']);
});
test('does not judge an answer it is unsure about', () => {
  assert.equal(L.hearTimes('رات کو نہیں').clear, false);
  assert.equal(L.hearTimes('صبح شام').clear, false);
  assert.equal(L.hearTimes('پتا نہیں').clear, false);
  assert.equal(L.hearTimes('ogmentan').clear, false);
  assert.equal(L.hearMeal('کھانا').clear, false);
});
test('understands before and after food', () => {
  assert.equal(L.hearMeal('کھانے کے بعد').meal, 'after');
  assert.equal(L.hearMeal('khane se pehle').meal, 'before');
});
test('only the exact set of times is correct', () => {
  assert.equal(L.timesCorrect(med(), ['n', 'm']), true);
  assert.equal(L.timesCorrect(med(), ['m']), false);
  assert.equal(L.timesCorrect(med(), ['m', 'a', 'n']), false);
});

const times = { m: '08:00', a: '14:00', n: '21:00' };
const state = (start, o) => Object.assign({ meds: [med({ first: L.firstDays(times, start) })], times, taken: {}, snooze: {} }, o);

test('each time of day runs for exactly the written number of days', () => {
  const s = state(at(16, 12, 0)); // starts at noon: morning begins tomorrow
  const count = (slot) => [16, 17, 18, 19, 20, 21].filter((d) => L.medsForSlot(s, slot, at(d, 12, 0)).length).length;
  assert.equal(s.meds[0].first.m, '2026-12-17'); assert.equal(s.meds[0].first.n, '2026-12-16');
  assert.equal(count('m'), 3); assert.equal(count('n'), 3); assert.equal(count('a'), 0);
});
test('reminder goes later, due, missed, taken', () => {
  const s = state(at(16, 7, 0));
  assert.equal(L.slotStatus(s, 'm', at(16, 7, 59)), 'later');
  assert.equal(L.slotStatus(s, 'm', at(16, 8, 0)), 'due');
  assert.equal(L.slotStatus(s, 'm', at(16, 8, 31)), 'missed');
  s.taken['2026-12-16'] = { m: true };
  assert.equal(L.slotStatus(s, 'm', at(16, 8, 5)), 'taken');
  assert.equal(L.slotStatus(s, 'a', at(16, 14, 0)), 'none');
});
test('snooze brings the reminder back', () => {
  const s = state(at(16, 7, 0), { snooze: { m: at(16, 8, 10).getTime() } });
  assert.equal(L.slotStatus(s, 'm', at(16, 8, 5)), 'later');
  assert.equal(L.slotStatus(s, 'm', at(16, 8, 10)), 'due');
});
test('a medicine waiting for the pharmacist never gets a reminder', () => {
  const s = state(at(16, 7, 0)); s.meds[0].status = 'ask';
  assert.equal(L.slotStatus(s, 'm', at(16, 8, 0)), 'none');
});
console.log('\n' + n + ' tests passed');
