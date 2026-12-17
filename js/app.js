/*
 * app.js: the screens. One task per screen.
 * home -> reading -> confirm (each medicine) -> count -> explain -> quiz -> result -> family voice -> today
 */
(function () {
  'use strict';
  const L = window.Logic;
  const S = window.Services;
  const I = window.Icons;
  const Art = window.Art;
  const T = L.WORDS.ur;
  const ASK = 'فارماسسٹ سے پوچھیں';

  const screen = document.getElementById('screen');
  const bar = document.getElementById('bar');
  const toastBox = document.getElementById('toast');

  let state = S.Store.load();
  let photo = null;          // the prescription picture; a copy stays on this device so lines can be checked after a restart
  let photoUrl = null;       // its address, kept alive across screens
  let urls = [];             // object URLs of the current screen
  let leaving = null;        // clean-up for the current screen
  let shown = '';
  let goingBack = false;     // decides which side the next screen slides in from
  let turn = 0;              // changes on every screen, so late answers are ignored

  /* ---------- small helpers ---------- */

  /** Build an element. Text always goes in as text, never as HTML, so a prescription cannot inject code. */
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === 'on') Object.entries(v).forEach(([e, f]) => n.addEventListener(e, f));
      else if (k === 'icon') n.insertAdjacentHTML('afterbegin', v); // only our own drawings
      else if (k === 'class') n.className = v;
      else if (k === 'value') n.value = v;
      else n.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) n.append(c); });
    return n;
  }
  const btn = (label, fn, cls, icon) => el('button', { type: 'button', class: 'btn ' + (cls || ''), icon: icon, on: { click: fn } }, el('span', {}, label));
  const en = (t) => el('bdi', { dir: 'ltr', lang: 'en', class: 'en' }, t);
  const p = (t, cls) => el('p', { class: cls }, t);

  let toastTimer;
  function toast(msg) {
    toastBox.textContent = msg;
    toastBox.className = 'show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastBox.className = ''; }, 7000);
  }
  const fail = (e) => {
    if (!(e instanceof S.AppError)) console.error(e);
    toast(e instanceof S.AppError ? e.message : 'کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔ (' + ((e && e.name) || 'Error') + ')');
  };
  const save = () => { if (!S.Store.save(state)) toast('فون میں محفوظ نہیں ہو سکا۔ ایپ بند کرنے پر یہ دوائیں مٹ جائیں گی۔'); };

  /** Remembers where to continue. Once reminders are on, going through the lesson again does not switch them off. */
  function setStage(s) { if (!state.ready) state.stage = s; save(); }

  function setPhoto(b) {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photo = b; photoUrl = b ? URL.createObjectURL(b) : null;
  }

  function blobUrl(b) { const u = URL.createObjectURL(b); urls.push(u); return u; }

  /** Show a screen. opts: {title, back, step} */
  function show(name, opts, ...kids) {
    if (leaving) { leaving(); leaving = null; }
    S.Voice.stop(); S.Listen.stop();
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
    turn++; shown = name;
    toastBox.className = '';
    const refresh = name === 'today' && screen.dataset.name === 'today';
    screen.dataset.name = name;
    screen.className = refresh ? '' : goingBack ? 'enter back' : 'enter';
    goingBack = false;
    document.body.dataset.screen = name;
    bar.replaceChildren(
      opts.back ? el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'واپس', icon: I.back, on: { click: () => { goingBack = true; opts.back(); goingBack = false; } } }) : el('span', { class: 'iconbtn' }),
      el('h1', {}, opts.title),
      opts.gear ? el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'سیٹنگ', icon: I.gear, on: { click: settings } }) : el('span', { class: 'count' }, opts.step || '')
    );
    if (opts.step) {
      const part = opts.step.split('/').map(Number);
      const line = el('span', { class: 'progress', 'aria-hidden': 'true' });
      line.style.setProperty('--done', part[0] / part[1]);
      bar.append(line);
    }
    // Start the entrance again even when two screens share a name.
    screen.style.animation = 'none'; void screen.offsetWidth; screen.style.animation = '';
    screen.replaceChildren(...kids.flat().filter(Boolean));
    window.scrollTo(0, 0);
    screen.focus({ preventScroll: true });
    return turn;
  }

  const bothLang = (f) => ({ ur: f('ur'), hi: f('hi') });
  let toldNoVoice = false;
  let speaking = 0;
  /** asked = the person pressed a button. Without a voice, automatic speech says so only once. */
  async function speak(text, asked) {
    const now = turn;
    const token = ++speaking;
    document.body.classList.add('speaking');
    const ok = await S.Voice.say(text);
    if (token === speaking) document.body.classList.remove('speaking');
    if (ok || now !== turn || (toldNoVoice && !asked)) return;
    toldNoVoice = true;
    toast('اس فون میں اردو آواز نہیں ملی۔ لکھا ہوا پڑھ کر سنائیں۔');
  }
  const speakBtn = (text, label) => btn(label || 'آواز میں سنیں', () => speak(text, true), 'soft say', I.speak);

  const isPhone = (m) => 'med-' + m.id;
  /** Picture of a medicine: the family's own photo if there is one, otherwise a drawing with a number. */
  function picture(med, big) {
    const num = state.meds.indexOf(med) + 1;
    const box = el('div', { class: 'pic' + (big ? ' big' : ''), role: 'img', 'aria-label': 'دوا نمبر ' + num });
    box.insertAdjacentHTML('afterbegin', window.medicineArt(med.form, med.color));
    box.append(el('span', { class: 'num' }, String(num)));
    if (med.photo) {
      const now = turn;
      S.Store.getFile(isPhone(med)).then((b) => {
        if (!b || (now !== turn && !box.isConnected)) return;
        box.querySelector('svg').replaceWith(el('img', { src: blobUrl(b), alt: '' }));
      }).catch(fail);
    }
    return box;
  }
  const medName = (m) => el('div', { class: 'medname' }, en([m.name || '?', m.strength].filter(Boolean).join(' ')));

  /** Three boxes: morning, afternoon, night. The filled ones are the times to take the medicine. */
  function timeStrip(med) {
    return el('div', { class: 'strip' }, L.SLOTS.map((s) => {
      const amt = med.dose[s];
      return el('div', { class: 'slot' + (amt > 0 ? ' on' : ''), icon: Art.sky(s) },
        el('b', {}, T.slot[s]), el('span', {}, amt > 0 ? L.amountText(amt, med.form) : 'نہیں لینی'));
    }));
  }
  function facts(med) {
    return el('ul', { class: 'facts' },
      el('li', { class: med.meal ? '' : 'askline' }, med.meal ? T.meal[med.meal] : 'کھانے سے پہلے یا بعد: ' + ASK),
      el('li', { class: med.days ? '' : 'askline' }, med.days ? T.days(med.days) : 'کتنے دن: ' + ASK));
  }

  /* ---------- home ---------- */

  function home() {
    const pick = el('input', { type: 'file', accept: 'image/*', hidden: true, on: { change: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) consent(f); } } });
    const has = state && state.ready;
    show('home', { title: 'دوائی سمجھ', gear: true },
      el('div', { class: 'hero', icon: Art.hero() }, p('ڈاکٹر کی پرچی، آسان اردو آواز میں', 'lead')),
      el('div', { class: 'stack' },
        has && btn('آج کی دوائیں', today, 'main', I.bell),
        state && state.stage && !has && btn('جہاں چھوڑا تھا وہاں سے', resume, 'main'),
        btn('پرچی کی تصویر لگائیں', () => pick.click(), state ? '' : 'main', I.camera),
        btn('نمونہ پرچی دیکھیں', startDemo, 'soft'), pick),
      p('یہ ایپ صرف پرچی پر لکھی بات سمجھاتی ہے۔ یہ ڈاکٹر یا فارماسسٹ کی جگہ نہیں ہے۔', 'small'));
  }

  function resume() {
    const go = { confirm: nextConfirm, explain: () => explain(0), quiz: () => quiz(0), voice: family }[state.stage];
    (go || home)();
  }

  function replaceOk() { return !state || window.confirm('پہلی پرچی کی دوائیں اور ریکارڈنگ مٹ جائیں گی۔ نئی پرچی شروع کریں؟'); }

  function consent(fileObj) {
    if (!replaceOk()) return;
    const small = el('div', { class: 'notice', hidden: true, icon: I.camera }, p('یہ تصویر چھوٹی ہے، اس لیے دوائیں ٹھیک نہیں پڑھی جائیں گی۔ فون کے کیمرے سے قریب سے صاف تصویر لیں۔'));
    const img = el('img', { alt: 'پرچی کی تصویر', on: { load: () => { small.hidden = Math.max(img.naturalWidth, img.naturalHeight) >= 800; } } });
    show('consent', { title: 'پہلے یہ دیکھیں', back: home },
      el('div', { class: 'photo' }, img), small,
      p('مریض کا نام اور فون نمبر ڈھانپ لیں، کیونکہ تصویر پڑھنے کے لیے انٹرنیٹ پر Google کو جاتی ہے۔'),
      el('div', { class: 'stack end' },
        btn('ٹھیک ہے، پرچی پڑھیں', () => readPhoto(fileObj), 'main'),
        btn('دوسری تصویر لیں', home, 'soft')));
    img.src = blobUrl(fileObj); // after show(), which releases the pictures of the screen before
  }

  async function readPhoto(fileObj) {
    const status = p('تھوڑا انتظار کریں', 'lead');
    const scanned = el('img', { alt: '' });
    const now = show('reading', { title: 'پڑھ رہے ہیں', back: home }, el('div', { class: 'wait' }, el('div', { class: 'scan' }, scanned), status));
    scanned.src = blobUrl(fileObj);
    try {
      const small = await S.shrink(fileObj, 1600);
      const meds = await S.Gemini.readPrescription(small, () => { status.textContent = 'رش ہے، دوسرے طریقے سے پڑھ رہے ہیں'; });
      if (now !== turn) return;
      setPhoto(small);
      await begin(meds, false);
    } catch (e) {
      if (now !== turn) return;
      const msg = e instanceof S.AppError ? e.message : 'کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔';
      if (!(e instanceof S.AppError)) console.error(e);
      const needKey = ['nokey', 'key'].includes(e.code);
      show('error', { title: 'دوبارہ کوشش', back: home },
        el('div', { class: 'notice', role: 'alert', icon: I.ask }, p(msg)),
        el('div', { class: 'stack end' },
          needKey ? btn('سیٹنگ کھولیں', () => settings(true), 'main', I.gear) : btn('دوبارہ کوشش کریں', () => readPhoto(fileObj), 'main'),
          btn('دوائیں خود لکھیں', async () => { setPhoto(fileObj); await begin([], false); }, ''),
          btn('نمونہ پرچی دیکھیں', startDemo, 'soft')));
    }
  }

  function startDemo() {
    if (!replaceOk()) return;
    setPhoto(null);
    begin(window.Demo.medicines, true).catch(fail);
  }

  async function begin(rawMeds, demo) {
    try { await S.Store.clear(); } catch (e) { fail(e); }
    state = {
      demo: demo, stage: 'confirm', nextId: rawMeds.length + 1, quiz: {},
      times: { m: '08:00', a: '14:00', n: '21:00' }, taken: {}, snooze: {}, voices: {},
      meds: rawMeds.map((r, i) => { const m = L.cleanMed(r, i + 1); if (demo) m.color = r.color; return m; })
    };
    save();
    if (photo) S.Store.putFile('prescription', photo).catch(fail);
    if (state.meds.length) nextConfirm(); else countCheck();
  }

  /* ---------- confirm every line ---------- */

  function photoView() {
    const src = state.demo ? window.Demo.image : photoUrl;
    if (!src) return null;
    const box = el('details', { class: 'photo', open: !state.demo }, el('summary', {}, 'پرچی کی تصویر دیکھیں'), el('img', { src: src, alt: 'پرچی' }));
    return box;
  }

  function nextConfirm() {
    const m = state.meds.find((x) => x.status === 'pending');
    if (m) confirmMed(m); else countCheck();
  }
  const place = (m) => (state.meds.indexOf(m) + 1) + ' / ' + state.meds.length;

  function confirmMed(med) {
    const back = () => {
      const i = state.meds.indexOf(med);
      if (state.ready) today();
      else if (i > 0) { state.meds[i - 1].status = 'pending'; save(); confirmMed(state.meds[i - 1]); } else home();
    };
    const done = (status) => { med.status = status; save(); nextConfirm(); };
    if (med.unclear) {
      const skip = (cls) => btn('ابھی نہیں پتا، آگے چلیں', () => done('ask'), cls);
      const write = (cls) => btn('پرچی دیکھ کر خود لکھیں', () => editMed(med), cls, I.edit);
      show('confirm', { title: 'یہ لائن صاف نہیں', back: back, step: place(med) },
        med.line && el('div', {}, p('ہم نے یہ پڑھا، مگر یقین نہیں:', 'hint'), el('div', { class: 'raw' }, en(med.line))),
        photoView(),
        el('div', { class: 'notice', icon: I.ask }, el('strong', {}, ASK), p('پرچی صاف پڑھ سکتے ہیں تو خود لکھیں۔ ذرا بھی شک ہو تو فارماسسٹ کو دکھائیں۔')),
        // When nothing was readable, moving on is the likelier choice.
        el('div', { class: 'stack end' }, med.name ? [write('main'), skip('soft')] : [skip('main'), write('soft')]));
      return;
    }
    if (med.pick) { pickTimes(med, back, done); return; }
    show('confirm', { title: 'کیا یہ درست ہے؟', back: back, step: place(med) },
      medName(med), doubtNote(med), timeStrip(med), facts(med), photoView(),
      // With a doubt, no answer stands out: the person has to look at the paper first.
      el('div', { class: 'stack end' }, med.doubt ? [
        btn('پرچی سے ملا لیا، درست ہے', () => done('ok'), '', I.check),
        btn('غلط ہے، ٹھیک کریں', () => editMed(med), '', I.edit),
        btn(ASK, () => done('ask'), 'soft', I.ask)] : [
        btn(med.picked ? 'جی، یہ درست ہے' : 'جی، پرچی پر یہی لکھا ہے', () => done('ok'), 'main', I.check),
        btn('غلط ہے، ٹھیک کریں', () => editMed(med), 'soft', I.edit)]));
  }
  const doubtNote = (med) => med.doubt && el('div', { class: 'notice', icon: I.ask }, p('لکھائی پوری صاف نہیں۔ دوا کا نام اور مقدار نیچے پرچی کی تصویر سے ملا لیں۔'));

  /** The paper says "twice a day" but not when. We do not choose the times, a person does. */
  function pickTimes(med, back, done) {
    const chosen = new Set();
    const go = btn('محفوظ کریں', () => {
      L.SLOTS.forEach((s) => { med.dose[s] = chosen.has(s) ? med.amount : 0; });
      med.picked = true; delete med.pick; save(); confirmMed(med);
    }, 'main', I.check);
    const boxes = L.SLOTS.map((s) => el('button', { type: 'button', class: 'answer', 'aria-pressed': 'false', 'data-v': s, icon: Art.sky(s), on: { click: () => {
      if (chosen.has(s)) chosen.delete(s); else if (chosen.size < med.pick) chosen.add(s); else if (med.pick === 1) { chosen.clear(); chosen.add(s); }
      paint();
    } } }, el('b', {}, T.slot[s])));
    function paint() {
      boxes.forEach((b) => b.setAttribute('aria-pressed', String(chosen.has(b.dataset.v))));
      go.disabled = chosen.size !== med.pick;
    }
    show('pick', { title: 'کون سا وقت؟', back: back, step: place(med) },
      medName(med), doubtNote(med), p('پرچی پر لکھا ہے: دن میں ' + T.num[med.pick] + ' بار، ' + L.amountText(med.amount, med.form), 'lead'),
      p('وقت نہیں لکھا۔ ڈاکٹر یا فارماسسٹ نے جو وقت بتایا تھا، وہ چنیں۔'),
      el('div', { class: 'answers' }, boxes), photoView(),
      el('div', { class: 'stack end' }, go,
        btn('وقت نہیں پتا، ' + ASK, () => done('ask'), 'soft', I.ask),
        btn('غلط ہے، ٹھیک کریں', () => editMed(med), 'plain', I.edit)));
    paint();
  }

  const STEPS = { tablet: [0, 0.5, 1, 1.5, 2, 3], capsule: [0, 1, 2, 3], syrup: [0, 2.5, 5, 7.5, 10, 15, 20], drops: [0, 1, 2, 3, 4, 5] };
  const FORM_NAME = { tablet: 'گولی', capsule: 'کیپسول', syrup: 'شربت', drops: 'قطرے' };

  function editMed(med, isNew) {
    const d = JSON.parse(JSON.stringify(med));
    const back = () => (isNew ? countCheck() : confirmMed(med));
    const name = el('input', { type: 'text', dir: 'ltr', id: 'f-name', value: med.name, maxlength: 60, autocomplete: 'off' });
    const days = el('input', { type: 'number', dir: 'ltr', id: 'f-days', value: med.days || '', min: 1, max: 365, inputmode: 'numeric' });
    const doseBox = el('div', { class: 'doses' });
    const formBox = el('div', { class: 'chips' });
    const mealBox = el('div', { class: 'chips' });
    const chip = (label, on, fn) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), on: { click: fn } }, label);

    function draw() {
      formBox.replaceChildren(...L.FORMS.map((f) => chip(FORM_NAME[f], d.form === f, () => {
        // "1" tablet is not "1" ml, so changing the kind clears the amounts.
        if (d.form !== f) { d.form = f; d.dose = { m: null, a: null, n: null }; }
        draw();
      })));
      mealBox.replaceChildren(...[['before', T.meal.before], ['after', T.meal.after], [null, 'لکھا نہیں']].map(([v, t]) => chip(t, d.meal === v, () => { d.meal = v; draw(); })));
      doseBox.replaceChildren(...L.SLOTS.map((s) => {
        const list = (STEPS[d.form] || STEPS.tablet).slice();
        if (d.dose[s] !== null && !list.includes(d.dose[s])) { list.push(d.dose[s]); list.sort((x, y) => x - y); }
        const sel = el('select', { id: 'f-' + s, disabled: !d.form, on: { change: () => { d.dose[s] = sel.value === '' ? null : Number(sel.value); } } },
          el('option', { value: '' }, 'چنیں'),
          list.map((v) => el('option', { value: v, selected: d.dose[s] === v }, v === 0 ? 'نہیں لینی' : L.amountText(v, d.form || 'tablet'))));
        sel.value = d.dose[s] === null ? '' : String(d.dose[s]);
        return el('label', { class: 'dose', icon: I[s] }, el('b', {}, T.slot[s]), sel);
      }));
    }
    draw();
    show('edit', { title: 'پرچی دیکھ کر لکھیں', back: back },
      med.line && el('div', { class: 'raw' }, en(med.line)), photoView(),
      el('label', { for: 'f-name' }, 'دوا کا نام'), name,
      el('h2', {}, 'قسم'), formBox, el('h2', {}, 'کتنی اور کب'), doseBox,
      el('h2', {}, 'کھانا'), mealBox,
      el('label', { for: 'f-days' }, 'کتنے دن (نہ لکھا ہو تو خالی چھوڑیں)'), days,
      el('div', { class: 'stack end' },
        btn('محفوظ کریں', () => {
          const n = days.value === '' ? null : Number(days.value);
          if (!name.value.trim()) { toast('دوا کا نام لکھیں۔'); name.focus(); return; }
          if (!L.isComplete(d)) { toast('قسم چنیں اور صبح، دوپہر، رات تینوں کی مقدار چنیں۔ کم از کم ایک وقت دوا ہونی چاہیے۔'); return; }
          if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 365)) { toast('دن 1 سے 365 کے بیچ لکھیں۔'); days.focus(); return; }
          if (d.form !== med.form) med.color = undefined;
          if (d.name !== name.value.trim()) med.strength = '';
          Object.assign(med, { name: name.value.trim(), form: d.form, dose: d.dose, meal: d.meal, days: n, unclear: false, status: 'pending' });
          delete med.pick; delete med.picked; delete med.doubt;
          if (isNew) state.meds.push(med);
          save(); confirmMed(med);
        }, 'main', I.check),
        !isNew && btn('یہ دوا پرچی پر نہیں ہے، ہٹائیں', () => {
          if (!window.confirm('یہ دوا فہرست سے ہٹا دیں؟')) return;
          state.meds.splice(state.meds.indexOf(med), 1); save(); nextConfirm();
        }, 'soft', I.trash)));
  }

  function countCheck() {
    const n = state.meds.length;
    const ok = state.meds.filter((m) => m.status === 'ok');
    show('count', { title: 'پرچی سے گن لیں', back: home },
      p(n ? 'کیا پرچی پر یہی ' + n + (n === 1 ? ' دوا ہے؟' : ' دوائیں ہیں؟') : 'ابھی کوئی دوا نہیں لکھی۔', 'lead'),
      el('div', { class: 'list' }, state.meds.map((m) => el('div', { class: 'row' }, picture(m), medName(m), m.status === 'ask' && el('span', { class: 'tag' }, ASK)))),
      photoView(),
      el('div', { class: 'stack end' },
        ok.length > 0 && btn('جی، پوری ہیں', () => { setStage('explain'); explain(0); }, 'main', I.check),
        btn('ایک دوا رہ گئی ہے', () => editMed(L.cleanMed({}, state.nextId++), true), ok.length ? 'soft' : 'main', I.plus),
        !ok.length && n > 0 && p('جب تک فارماسسٹ نہ بتائے، ہم کوئی دوا نہیں سمجھا سکتے۔', 'small')));
  }

  /* ---------- explain ---------- */

  const good = () => state.meds.filter((m) => m.status === 'ok');

  function explain(i) {
    const list = good();
    const med = list[i];
    const text = bothLang((l) => L.explain(med, l));
    const input = el('input', { type: 'file', accept: 'image/*', hidden: true, on: { change: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { await S.Store.putFile(isPhone(med), await S.shrink(f, 700)); med.photo = true; save(); explain(i); } catch (err) { fail(err); }
    } } });
    show('explain', { title: 'یہ دوا کیسے لینی ہے', step: (i + 1) + ' / ' + list.length, back: () => (i ? explain(i - 1) : countCheck()) },
      picture(med, true), medName(med),
      !med.photo && !state.demo && p('یہ اصل تصویر نہیں۔ اپنی دوا کے ڈبے کی تصویر لگائیں تاکہ پہچان آسان ہو۔', 'hint'),
      timeStrip(med), facts(med),
      el('div', { class: 'stack end' },
        speakBtn(text),
        btn(med.photo ? 'تصویر بدلیں' : 'اپنی دوا کی تصویر لگائیں', () => input.click(), 'plain', I.camera), input,
        btn('آگے', () => { if (i + 1 < list.length) explain(i + 1); else { state.quiz = {}; setStage('quiz'); quiz(0); } }, 'main')));
    speak(text);
  }

  /* ---------- "Samajh aayi?" ---------- */

  const Q = {
    time: { ur: 'یہ والی دوا کس کس وقت لینی ہے؟', hi: 'ये वाली दवा किस किस वक़्त लेनी है?' },
    meal: { ur: 'یہ دوا کھانے سے پہلے لینی ہے، یا کھانے کے بعد؟', hi: 'ये दवा खाने से पहले लेनी है, या खाने के बाद?' }
  };
  const RIGHT = { ur: 'جی ہاں، بالکل درست!', hi: 'जी हाँ, बिलकुल दुरुस्त!' };
  const AGAIN = { ur: 'کوئی بات نہیں، دوبارہ سنتے ہیں۔', hi: 'कोई बात नहीं, दोबारा सुनते हैं।' };

  function quiz(i, part, tries) {
    const list = good();
    if (i >= list.length) { result(); return; }
    part = part || 'time'; tries = tries || 0;
    const med = list[i];
    const chosen = new Set();
    const heard = el('p', { class: 'heard', 'aria-live': 'polite' });
    const isTime = part === 'time';
    const options = isTime ? L.SLOTS : ['before', 'after'];
    const buttons = options.map((o) => el('button', {
      type: 'button', class: 'answer', 'aria-pressed': 'false', 'data-v': o, icon: isTime ? Art.sky(o) : null,
      on: { click: () => { if (!isTime) { answer([o]); return; } if (chosen.has(o)) chosen.delete(o); else chosen.add(o); paint(); } }
    }, el('b', {}, isTime ? T.slot[o] : T.meal[o])));
    const submit = isTime && btn('یہی جواب ہے', () => answer([...chosen]), 'main', I.check);
    function paint() {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(chosen.has(b.dataset.v))));
      if (submit) submit.disabled = !chosen.size;
    }

    function answer(v) {
      const right = isTime ? L.timesCorrect(med, v) : med.meal === v[0];
      if (right) correct(i, part); else teachAgain(i, part, tries + 1);
    }

    const mic = btn('بول کر جواب دیں', async () => {
      const now = turn;
      mic.classList.add('live'); mic.disabled = true;
      heard.textContent = 'سن رہے ہیں… بولیں';
      try {
        const said = await S.Listen.once();
        if (now !== turn) return;
        const read = said.map(isTime ? L.hearTimes : L.hearMeal);
        const hit = read.find((r) => r.clear);
        heard.textContent = 'ہم نے سنا: ' + said[0];
        if (hit) {
          if (isTime) { chosen.clear(); hit.slots.forEach((s) => chosen.add(s)); paint(); }
          setTimeout(() => { if (now === turn) answer(isTime ? hit.slots : [hit.meal]); }, 1100);
          return;
        }
        heard.textContent += '۔ جواب صاف سمجھ نہیں آیا، تصویر دبا کر بتائیں۔';
      } catch (e) { if (now === turn) { heard.textContent = ''; fail(e); } }
      mic.classList.remove('live'); mic.disabled = false;
    }, 'soft', I.mic);

    show('quiz', { title: 'سمجھ آئی؟', step: (i + 1) + ' / ' + list.length, back: () => explain(i) },
      picture(med, true), el('h2', { class: 'question' }, Q[part].ur),
      el('div', { class: 'answers' + (isTime ? '' : ' two') }, buttons),
      heard,
      el('div', { class: 'stack end' }, submit, S.Listen.supported && mic, btn('سوال دوبارہ سنیں', () => speak(Q[part], true), 'plain say', I.speak)));
    paint();
    speak(Q[part]);
  }

  function correct(i, part) {
    const med = good()[i];
    const next = () => (part === 'time' && med.meal ? quiz(i, 'meal') : finish());
    const finish = () => { if (state.quiz[med.id] !== 'help') state.quiz[med.id] = 'ok'; save(); quiz(i + 1); };
    show('correct', { title: 'سمجھ آئی؟', step: (i + 1) + ' / ' + good().length },
      el('div', { class: 'tick', icon: I.check }), p(RIGHT.ur, 'lead'),
      el('div', { class: 'stack end' }, btn('آگے', next, 'main')));
    speak(RIGHT);
  }

  function teachAgain(i, part, tries) {
    const med = good()[i];
    const text = bothLang((l) => (l === 'ur' ? AGAIN.ur : AGAIN.hi) + ' ' + L.explain(med, l));
    const help = tries >= 3;
    if (help) { state.quiz[med.id] = 'help'; save(); }
    show('again', { title: help ? 'گھر والوں کو بلائیں' : 'دوبارہ سنتے ہیں', step: (i + 1) + ' / ' + good().length },
      picture(med, true), timeStrip(med), facts(med),
      help && el('div', { class: 'notice', icon: I.ask }, p('یہ دوا کسی گھر والے کے ساتھ مل کر لیں۔ ہم نے یہ لکھ لیا ہے۔')),
      el('div', { class: 'stack end' },
        speakBtn(text),
        btn('دوبارہ جواب دیں', () => quiz(i, part, tries), help ? '' : 'main'),
        help && btn('اگلی دوا', () => quiz(i + 1), 'main')));
    speak(text);
  }

  function result() {
    const list = good();
    const help = list.filter((m) => state.quiz[m.id] !== 'ok');
    const ask = state.meds.filter((m) => m.status === 'ask');
    setStage('voice');
    show('result', { title: 'نتیجہ', back: () => quiz(0) },
      p(help.length ? 'کچھ دواؤں میں گھر والوں کی مدد چاہیے' : 'سب دوائیں سمجھ آ گئیں', 'lead'),
      el('div', { class: 'list' },
        list.map((m) => el('div', { class: 'row' }, picture(m), medName(m), state.quiz[m.id] === 'ok' ? el('span', { class: 'tag ok' }, 'سمجھ آ گئی') : el('span', { class: 'tag' }, 'مدد چاہیے'))),
        ask.map((m) => el('div', { class: 'row' }, picture(m), medName(m), el('span', { class: 'tag' }, ASK)))),
      el('div', { class: 'stack end' }, btn('اب یاد دہانی لگائیں', family, 'main', I.bell)));
  }

  /* ---------- family voice ---------- */

  const slotsInUse = () => L.SLOTS.filter((s) => good().some((m) => m.dose[s] > 0));

  function family() {
    let live = null;
    const player = new Audio();
    const cards = slotsInUse().map((s) => {
      const body = el('div', { class: 'vbody' });
      const time = el('input', { type: 'time', id: 't-' + s, value: state.times[s], required: true, on: { change: () => {
        if (!time.value) { time.value = state.times[s]; return; }
        state.times[s] = time.value; delete state.snooze[s];
        const today = new Date();
        const gone = (state.taken[L.dayKey(today)] || {})[s];
        // A medicine that has not really started yet follows the new time.
        state.meds.forEach((m) => { if (m.first && !gone && L.dayDiff(L.dayKey(today), m.first[s]) >= 0) m.first[s] = L.firstDays(state.times, today)[s]; });
        save();
      } } });
      /** Save the voice. If the phone cannot store it, it still plays until the app is closed. */
      const keep = async (blob) => {
        state.voices[s] = true;
        try { await S.Store.putFile('voice-' + s, blob); save(); }
        catch (e) { console.error(e); toast('آواز لگ گئی، مگر فون میں محفوظ نہیں ہوئی۔ ایپ بند کرنے پر مٹ جائے گی۔'); }
      };
      const pick = el('input', { type: 'file', accept: 'audio/*,.ogg,.opus,.m4a,.mp3,.wav', hidden: true, on: { change: async () => {
        const f = pick.files[0];
        pick.value = '';
        if (!f) return;
        if (f.size > 10e6) { toast('فائل بہت بڑی ہے۔ چھوٹا وائس نوٹ لگائیں۔'); return; }
        const now = turn;
        try {
          if (!await S.Recorder.playable(f)) { toast('یہ فائل یہاں نہیں چلتی۔ دوسرا وائس نوٹ لگائیں۔'); return; }
          await keep(f);
        } catch (e) { fail(e); }
        if (now === turn) idle();
      } } });
      const idle = () => {
        body.replaceChildren(
          btn(state.voices[s] ? 'دوبارہ ریکارڈ کریں' : 'آواز ریکارڈ کریں', record, state.voices[s] ? 'plain' : '', I.mic),
          ...(state.voices[s] ? [btn('سنیں', async () => {
            try { const b = await S.Store.getFile('voice-' + s); player.src = blobUrl(b); await player.play(); } catch (e) { fail(e); }
          }, 'soft', I.play)] : []),
          btn('وائس نوٹ کی فائل لگائیں', () => { if (live) toast('پہلے ریکارڈنگ روکیں۔'); else pick.click(); }, 'plain', I.plus), pick);
      };
      const record = async () => {
        if (live) { toast('پہلے والی ریکارڈنگ روکیں۔'); return; }
        player.pause(); S.Voice.stop();
        live = 'starting';
        const now = turn;
        try {
          const r = await S.Recorder.start();
          if (now !== turn) { r.cancel(); return; }
          live = r;
          body.replaceChildren(btn('روکیں اور محفوظ کریں', r.stop, 'rec', I.stop));
          const blob = await r.done;
          live = null;
          if (!blob) return;
          await keep(blob);
        } catch (e) { live = null; fail(e); }
        if (now === turn) idle();
      };
      idle();
      return el('section', { class: 'vcard' },
        el('div', { class: 'vhead', icon: Art.sky(s) }, el('label', { for: 't-' + s }, T.slot[s] + ' کا وقت'), time), body);
    });
    show('family', { title: 'اپنوں کی آواز', back: state.ready ? today : result },
      p('بیٹا، بیٹی یا کوئی اپنا یہاں پیغام بولے۔ دوا کے وقت یہی آواز چلے گی۔ گھر والے دور ہوں تو ان کا واٹس ایپ وائس نوٹ لگائیں۔'),
      p('مثال: ”امی، ناشتے کے بعد اپنی دوا لے لیں۔“', 'hint'), cards,
      el('div', { class: 'stack end' }, btn('ہو گیا', () => {
        if (live) { toast('پہلے ریکارڈنگ روکیں۔'); return; }
        good().forEach((m) => { if (!m.first) m.first = L.firstDays(state.times, new Date()); });
        state.ready = true; save(); today();
      }, 'main', I.check)));
    leaving = () => { player.pause(); if (live && live.cancel) live.cancel(); };
  }

  /* ---------- today ---------- */

  const clock = (t) => { const a = t.split(':').map(Number); return (a[0] % 12 || 12) + ':' + String(a[1]).padStart(2, '0'); };
  const STATUS = { later: 'ابھی وقت نہیں ہوا', due: 'وقت ہو گیا', missed: 'وقت گزر گیا', taken: 'لے لی' };

  function today() {
    const now = new Date();
    const any = L.SLOTS.filter((s) => L.slotStatus(state, s, now) !== 'none');
    const ask = state.meds.filter((m) => m.status !== 'ok');
    const soon = !any.length && good().some((m) => m.first && L.usedSlots(m).some((s) => L.dayDiff(L.dayKey(now), m.first[s]) > 0));
    show('today', { title: 'آج کی دوائیں', back: home },
      any.map((s) => {
        const st = L.slotStatus(state, s, now);
        return el('section', { class: 'tcard ' + st },
          el('div', { class: 'vhead', icon: Art.sky(s) }, el('b', {}, T.slot[s]), el('bdi', { dir: 'ltr' }, clock(state.times[s])), el('span', { class: 'tag ' + (st === 'taken' ? 'ok' : '') }, STATUS[st])),
          el('div', { class: 'minis' }, L.medsForSlot(state, s, now).map((m) => el('div', { class: 'mini' }, picture(m), el('span', {}, L.amountText(m.dose[s], m.form))))),
          st === 'missed' && p('اب لینی ہے یا نہیں، یہ فارماسسٹ یا ڈاکٹر سے پوچھیں۔ دگنی دوا نہ لیں۔', 'askline'),
          (st === 'due' || st === 'missed') && btn('لے لی', () => { take(s); today(); }, '', I.check),
          btn('یاد دہانی آزما کر دیکھیں', () => alarm(s, true), 'plain', I.bell));
      }),
      !any.length && p(soon ? 'آج کے وقت گزر چکے ہیں۔ یاد دہانی کل سے شروع ہو گی۔' : 'پرچی پر لکھے دن پورے ہو گئے۔ آگے کیا کرنا ہے، ڈاکٹر سے پوچھیں۔', 'lead'),
      !any.length && soon && btn('یاد دہانی آزما کر دیکھیں', () => alarm(slotsInUse()[0], true), 'soft', I.bell),
      ask.length > 0 && el('div', { class: 'notice', icon: I.ask }, el('strong', {}, ASK), p(ask.length === 1 ? 'ایک دوا ابھی صاف نہیں۔' : ask.length + ' دوائیں ابھی صاف نہیں۔'),
        btn('فارماسسٹ نے بتا دیا، لکھیں', () => { ask.forEach((m) => { m.status = 'pending'; }); save(); nextConfirm(); }, 'plain', I.edit)),
      p('یاد دہانی تبھی بجے گی جب یہ ایپ کھلی ہو۔ فون چارجنگ پر رکھیں۔', 'hint'),
      el('div', { class: 'stack end' },
        btn('دوائیں دوبارہ سمجھیں', () => explain(0), 'soft', I.speak),
        btn('وقت یا آواز بدلیں', family, 'plain', I.mic)));
    stayAwake();
  }

  function take(s) {
    const k = L.dayKey(new Date());
    state.taken = { [k]: Object.assign({}, state.taken[k], { [s]: true }) };
    delete state.snooze[s];
    save();
  }

  let lock = null;
  async function stayAwake() {
    try { if (navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { /* not allowed, the hint on screen still applies */ }
  }

  let ringing = null; // the time of day that is ringing now, null for a test
  function alarm(s, test) {
    ringing = test ? null : s;
    const now = new Date();
    let meds = L.medsForSlot(state, s, now);
    if (test && !meds.length) meds = good().filter((m) => m.dose[s] > 0);
    const player = new Audio();
    let plays = 0;
    let wait = null;
    const msg = {
      ur: T.slot[s] + ' کی دوا کا وقت ہو گیا ہے۔ اپنی دوا لے لیں۔',
      hi: L.WORDS.hi.slot[s] + ' की दवा का वक़्त हो गया है। अपनी दवा ले लें।'
    };
    const listen = btn('آواز سنیں', () => { plays = 0; play(); }, 'soft say', I.speak);
    const id = show('alarm', { title: test ? 'آزمائش' : 'دوا کا وقت', back: test ? today : null },
      el('div', { class: 'ring', icon: Art.sky(s) }), p(T.slot[s] + ' کی دوا', 'lead'),
      el('div', { class: 'minis center' }, meds.map((m) => el('div', { class: 'mini large' }, picture(m), el('span', {}, L.amountText(m.dose[s], m.form)), m.meal && el('small', {}, T.meal[m.meal])))),
      el('div', { class: 'stack end' }, listen,
        btn(test ? 'ٹھیک ہے' : 'لے لی', () => { if (!test) take(s); today(); }, 'main', I.check),
        !test && btn('10 منٹ بعد یاد دلائیں', () => { state.snooze[s] = Date.now() + 600000; save(); today(); }, 'plain')));
    leaving = () => { clearTimeout(wait); player.pause(); };

    const again = () => { plays++; if (plays < 3 && id === turn) wait = setTimeout(play, 4000); };
    player.onended = again;
    async function play() {
      clearTimeout(wait);
      try {
        const b = state.voices[s] && await S.Store.getFile('voice-' + s);
        if (id !== turn) return;
        if (b) { if (!player.src) player.src = blobUrl(b); player.currentTime = 0; await player.play(); return; }
      } catch (e) {
        if (id !== turn) return;
        if (e.name === 'NotAllowedError') { toast('آواز سننے کے لیے ”آواز سنیں“ دبائیں۔'); return; }
        console.error(e);
      }
      await speak(msg);
      if (id === turn) again();
    }
    play();
  }

  /** Look at the clock. Does not interrupt someone who is writing, recording or sending a photo. */
  let lastLook = '';
  function tick() {
    if (!state || !state.ready || ['edit', 'family', 'consent', 'reading'].includes(shown)) return;
    const now = new Date();
    if (shown === 'alarm') {
      // Nobody answered: after the window closes, make room for the next reminder.
      if (ringing && L.slotStatus(state, ringing, now) !== 'due') today();
      return;
    }
    const s = L.SLOTS.find((x) => L.slotStatus(state, x, now) === 'due');
    if (s) { alarm(s, false); return; }
    const look = L.dayKey(now) + L.SLOTS.map((x) => L.slotStatus(state, x, now)).join();
    if (shown === 'today' && lastLook && lastLook !== look) today();
    lastLook = look;
  }
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (shown === 'today') stayAwake(); } });

  /* ---------- settings ---------- */

  function settings(openSetup) {
    const key = el('input', { type: 'password', id: 'k', dir: 'ltr', autocomplete: 'off', spellcheck: 'false', value: S.Store.getKey() });
    const keep = el('input', { type: 'checkbox', id: 'keep' });
    keep.checked = S.Store.keyRemembered();
    const v = S.Voice.info();
    show('settings', { title: 'سیٹنگ', back: home },
      el('h2', {}, 'آواز'),
      p(v ? (v.lang === 'ur' ? 'اردو آواز موجود ہے۔' : 'اردو آواز نہیں ملی، اس لیے ملتی جلتی ہندی آواز چلے گی۔') : 'اس فون میں اردو آواز نہیں ملی۔ فون کی سیٹنگ میں اردو آواز ڈالیں۔'),
      btn('آواز آزمائیں', () => speak({ ur: 'السلام علیکم۔ آواز ٹھیک آ رہی ہے؟', hi: 'अस्सलाम अलैकुम। आवाज़ ठीक आ रही है?' }, true), 'soft', I.speak),
      // Patients never need this part. The person who sets up the app opens it once.
      el('details', { class: 'setup', open: openSetup === true }, el('summary', {}, 'صرف ایپ لگانے والے کے لیے'),
        el('div', { class: 'stack' },
          el('label', { for: 'k' }, 'پرچی پڑھنے کا کوڈ'), key,
          el('label', { class: 'inline', for: 'keep' }, keep, 'اس فون میں یاد رکھیں (صرف اپنے فون پر)'),
          p('یہ کوڈ ایک ہی بار ڈالنا ہوتا ہے۔ کسی کو نہ دیں۔', 'hint'),
          btn('محفوظ کریں', () => { S.Store.setKey(key.value.trim(), keep.checked); home(); toast('محفوظ ہو گیا۔'); }, 'main', I.check))),
      state && btn('سب کچھ مٹا دیں', async () => {
        if (!window.confirm('دوائیں، تصویریں اور ریکارڈنگ سب مٹ جائیں گی۔ مٹا دیں؟')) return;
        try { await S.Store.clear(); } catch (e) { fail(e); }
        state = null; setPhoto(null); home();
      }, 'plain', I.trash));
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (state && !state.demo) S.Store.getFile('prescription').then((b) => { if (b && !photo) setPhoto(b); }).catch(() => {});

  /* ---------- opening ----------
     The capsule closes on a full screen, then the screen shrinks into the card on the first page.
     A tap skips it. It does not play when a medicine is due: the reminder comes first. */
  function opening() {
    const now = new Date();
    if (state && state.ready && L.SLOTS.some((s) => L.slotStatus(state, s, now) === 'due')) { home(); tick(); return; }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const name = el('div', { class: 'splash-name' }, el('b', {}, 'دوائی سمجھ'), el('span', {}, 'دوا صحیح، وقت پر'));
    const box = el('div', { id: 'splash', icon: Art.hero() }, name);
    document.body.append(box);
    let left = false;
    const leave = () => {
      if (left) return;
      left = true;
      home(); tick();
      const card = document.querySelector('.hero');
      if (calm || !card || !box.animate) { box.remove(); return; }
      screen.className = '';
      const c = card.getBoundingClientRect();
      const to = card.querySelector('svg').getBoundingClientRect();
      const art = box.querySelector('svg');
      const from = art.getBoundingClientRect();
      const how = { duration: 700, easing: 'cubic-bezier(.65, 0, .2, 1)', fill: 'forwards' };
      const w = window.innerWidth;
      const h = window.innerHeight;
      box.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)' },
        { clipPath: 'inset(' + [c.top, w - c.right, Math.max(0, h - c.bottom), c.left].map((v) => v + 'px').join(' ') + ' round 28px)' }], how);
      art.animate([{ transform: 'none' }, { transform: 'translate(' + (to.left + to.width / 2 - from.left - from.width / 2) + 'px,' +
        (to.top + to.height / 2 - from.top - from.height / 2) + 'px) scale(' + to.width / from.width + ')' }], how);
      name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      box.style.pointerEvents = 'none';
      setTimeout(() => { box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }); }, 690);
      setTimeout(() => box.remove(), 880);
    };
    box.addEventListener('click', leave);
    setTimeout(leave, calm ? 1200 : 2600);
  }
  opening();
})();
