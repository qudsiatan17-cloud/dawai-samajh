/*
 * logic.js: the rules of the app, with no screen code in here.
 * Everything in this file can be tested with: node tests/logic.test.js
 */
(function (root) {
  'use strict';

  const SLOTS = ['m', 'a', 'n']; // morning, afternoon, night
  const FORMS = ['tablet', 'capsule', 'syrup', 'drops'];

  const WORDS = {
    ur: {
      slot: { m: 'صبح', a: 'دوپہر', n: 'رات' },
      unit: {
        tablet: ['گولی', 'گولیاں'], capsule: ['کیپسول', 'کیپسول'],
        syrup: ['ملی لیٹر', 'ملی لیٹر'], drops: ['قطرہ', 'قطرے']
      },
      num: { 0.5: 'آدھی', 1: 'ایک', 1.5: 'ڈیڑھ', 2: 'دو', 3: 'تین', 4: 'چار', 5: 'پانچ' },
      meal: { before: 'کھانے سے پہلے', after: 'کھانے کے بعد' },
      and: ' اور ', comma: '، ', stop: '۔ ',
      open: 'یہ دوا ', take: ' لینی ہے', use: ' استعمال کرنی ہے',
      days: (d) => (d === 1 ? 'صرف ایک دن' : (WORDS.ur.num[d] || d) + ' دن تک')
    },
    // Same sentences in Devanagari. Used only when the phone has no Urdu voice
    // but has a Hindi one: the spoken words are the same.
    hi: {
      slot: { m: 'सुबह', a: 'दोपहर', n: 'रात' },
      unit: {
        tablet: ['गोली', 'गोलियाँ'], capsule: ['कैप्सूल', 'कैप्सूल'],
        syrup: ['मिली लीटर', 'मिली लीटर'], drops: ['क़तरा', 'क़तरे']
      },
      num: { 0.5: 'आधी', 1: 'एक', 1.5: 'डेढ़', 2: 'दो', 3: 'तीन', 4: 'चार', 5: 'पाँच' },
      meal: { before: 'खाने से पहले', after: 'खाने के बाद' },
      and: ' और ', comma: ', ', stop: '। ',
      open: 'ये दवा ', take: ' लेनी है', use: ' इस्तेमाल करनी है',
      days: (d) => (d === 1 ? 'सिर्फ़ एक दिन' : (WORDS.hi.num[d] || d) + ' दिन तक')
    }
  };

  function usedSlots(med) {
    return SLOTS.filter((s) => med.dose && med.dose[s] > 0);
  }

  function joinList(list, w) {
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(w.comma) + w.and + list[list.length - 1];
  }

  function amountText(amount, form, lang) {
    const w = WORDS[lang || 'ur'];
    const unit = w.unit[form] || w.unit.tablet;
    return (w.num[amount] || amount) + ' ' + (amount > 1.5 ? unit[1] : unit[0]);
  }

  /** The full instruction for one medicine, e.g. "یہ دوا صبح ایک گولی اور رات ایک گولی لینی ہے۔" */
  function explain(med, lang) {
    const w = WORDS[lang || 'ur'];
    const parts = usedSlots(med).map((s) => w.slot[s] + ' ' + amountText(med.dose[s], med.form, lang));
    let out = w.open + joinList(parts, w) + (med.form === 'drops' ? w.use : w.take) + w.stop;
    if (med.meal) out += w.meal[med.meal] + w.stop;
    if (med.days) out += w.days(med.days) + w.stop;
    return out.trim();
  }

  /** Can this medicine be explained safely? Anything missing means "ask the pharmacist". */
  function isComplete(med) {
    return Boolean(
      med && FORMS.includes(med.form) && med.dose &&
      SLOTS.every((s) => typeof med.dose[s] === 'number' && med.dose[s] >= 0) &&
      usedSlots(med).length > 0
    );
  }

  // Only when needed, weekly, or every few hours: a daily plan would be wrong.
  const SPECIAL = /\b(s\.?o\.?s|p\.?r\.?n|q\.?i\.?d|weekly|week|when needed|if needed|every|hourly|hrs?|hours?|q\d+h)\b/i;

  function toAmount(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 100 ? v : null;
  }

  /** Clean one line that came from the AI. A value that is missing or odd becomes null, never a guess. */
  function cleanMed(raw, id) {
    raw = raw || {};
    const med = {
      id: id,
      name: String(raw.name || '').trim().slice(0, 60),
      strength: String(raw.strength || '').trim().slice(0, 30),
      line: String(raw.line || '').trim().slice(0, 160),
      form: FORMS.includes(raw.form) ? raw.form : null,
      dose: { m: toAmount(raw.morning), a: toAmount(raw.afternoon), n: toAmount(raw.night) },
      meal: raw.meal === 'before' || raw.meal === 'after' ? raw.meal : null,
      days: Number.isInteger(raw.days) && raw.days > 0 && raw.days <= 365 ? raw.days : null,
      status: 'pending' // pending -> ok (confirmed by a person) or ask (pharmacist)
    };
    // "BID" or "TDS" says how often, not when. Three times a day is all three boxes.
    // For once or twice a day a person must choose the times (pick = how many).
    const often = raw.times_per_day;
    const amount = toAmount(raw.amount);
    const noTimes = SLOTS.every((s) => med.dose[s] === null);
    if (med.name && med.form && noTimes && amount > 0) {
      if (often === 3) med.dose = { m: amount, a: amount, n: amount };
      else if (often === 1 || often === 2) { med.pick = often; med.amount = amount; }
    }
    // unclear: something is missing, or the medicine is not taken every day at fixed times. Never explained as it is.
    // doubt: every part was read, but the reader was not sure. A person must compare it with the paper.
    const special = raw.special === true || SPECIAL.test(med.line);
    med.unclear = special || !med.name || (!isComplete(med) && !med.pick);
    med.doubt = !med.unclear && raw.unclear === true;
    if (med.unclear) delete med.pick;
    return med;
  }

  /* ---------- understanding what the patient said ---------- */

  const SAID = {
    m: ['صبح', 'صبع', 'सुबह', 'subah', 'subha', 'morning', 'ناشت', 'nasht'],
    a: ['دوپہر', 'دوپہ', 'दोपहर', 'dopahar', 'dopeher', 'dopehar', 'afternoon', 'noon'],
    n: ['رات', 'रात', 'raat', 'rat ko', 'night'],
    evening: ['شام', 'शाम', 'shaam', 'sham ', 'evening'],
    all: ['تینوں', 'तीनों', 'teeno', 'tino'],
    no: ['نہیں', 'नहीं', 'nahi', 'nahin', ' not '],
    before: ['پہلے', 'पहले', 'pehle', 'pehlay', 'pahle', 'before', 'خالی پیٹ', 'ख़ाली पेट', 'khali pait'],
    after: ['بعد', 'बाद', 'baad', 'after']
  };

  function has(text, key) {
    return SAID[key].some((w) => text.includes(w));
  }

  /**
   * Find the times in a spoken answer.
   * clear=false means we heard something but must not judge it (a "no", or "evening",
   * which some families use for the night dose). The patient then taps instead.
   */
  function hearTimes(said) {
    const t = ' ' + String(said || '').toLowerCase() + ' ';
    let slots = SLOTS.filter((s) => has(t, s));
    if (has(t, 'all')) slots = SLOTS.slice();
    const clear = slots.length > 0 && !has(t, 'no') && !has(t, 'evening');
    return { slots: slots, clear: clear };
  }

  function hearMeal(said) {
    const t = ' ' + String(said || '').toLowerCase() + ' ';
    const b = has(t, 'before');
    const a = has(t, 'after');
    if (b === a || has(t, 'no')) return { meal: null, clear: false };
    return { meal: b ? 'before' : 'after', clear: true };
  }

  function timesCorrect(med, slots) {
    const want = usedSlots(med);
    return want.length === slots.length && want.every((s) => slots.includes(s));
  }

  /* ---------- days and reminders ---------- */

  function dayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function dayDiff(fromKey, toKey) {
    const p = (k) => { const a = k.split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]); };
    return Math.round((p(toKey) - p(fromKey)) / 86400000);
  }

  function minutes(hhmm) {
    const a = String(hhmm).split(':').map(Number);
    return a[0] * 60 + a[1];
  }

  /** First day each time of day counts. A time that already passed today starts tomorrow. */
  function firstDays(times, now) {
    const out = {};
    const nowMin = now.getHours() * 60 + now.getMinutes();
    SLOTS.forEach((s) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (minutes(times[s]) < nowMin ? 1 : 0));
      out[s] = dayKey(d);
    });
    return out;
  }

  /** Medicines due in this slot on this day, so each slot runs for exactly the written number of days. */
  function medsForSlot(state, slot, now) {
    return state.meds.filter((m) => {
      if (m.status !== 'ok' || !m.first || !(m.dose[slot] > 0)) return false;
      const i = dayDiff(m.first[slot], dayKey(now));
      return i >= 0 && (!m.days || i < m.days);
    });
  }

  const WINDOW = 30; // minutes a reminder stays active

  /** none | later | due | missed | taken */
  function slotStatus(state, slot, now) {
    if (!medsForSlot(state, slot, now).length) return 'none';
    const today = dayKey(now);
    if (state.taken && state.taken[today] && state.taken[today][slot]) return 'taken';
    const snooze = state.snooze && state.snooze[slot];
    if (snooze && dayKey(new Date(snooze)) === today) {
      const d = (now.getTime() - snooze) / 60000;
      if (d < 0) return 'later';
      return d <= WINDOW ? 'due' : 'missed';
    }
    const diff = now.getHours() * 60 + now.getMinutes() - minutes(state.times[slot]);
    if (diff < 0) return 'later';
    return diff <= WINDOW ? 'due' : 'missed';
  }

  const api = {
    SLOTS, FORMS, WORDS, usedSlots, joinList, amountText, explain, isComplete, cleanMed,
    hearTimes, hearMeal, timesCorrect, dayKey, dayDiff, firstDays, medsForSlot, slotStatus
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
