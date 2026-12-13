/* ExpenseTracker — App.store: data model, load/save, CRUD, migrations */
window.App = window.App || {};
window.App.store = window.App.store || {};

(function (store) {
  'use strict';

  const KEY = 'et.v1';
  const util = window.App.util;

  let data = null;
  let lastSaved = null;
  const listeners = [];

  function defaultData() {
    return { v: 3, cur: 'RUB', cats: [], tx: [], rec: [], seq: 0 };
  }

  const V1_CATEGORY_NAMES = new Map([
    ['c1', 'Продукты'], ['c2', 'Кафе'], ['c3', 'Транспорт'], ['c4', 'Дом'],
    ['c5', 'Связь'], ['c6', 'Здоровье'], ['c7', 'Одежда'], ['c8', 'Развлечения'],
    ['c9', 'Подписки'], ['c10', 'Другое'], ['c11', 'Зарплата'], ['c12', 'Подработка'],
    ['c13', 'Подарки'], ['c14', 'Другое']
  ]);

  function migrateV1() {
    const used = new Set(data.tx.concat(data.rec).map(function (item) { return item.c; }));
    data.cats = data.cats.filter(function (cat) {
      return V1_CATEGORY_NAMES.get(cat.id) !== cat.n || used.has(cat.id);
    });
    data.v = 2;
  }

  function persist() {
    try {
      const serialized = JSON.stringify(data);
      localStorage.setItem(KEY, serialized);
      lastSaved = serialized;
      return true;
    } catch (error) {
      return false;
    }
  }

  function emit() {
    listeners.forEach(function (cb) { cb(); });
  }

  function findById(arr, id) {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].id === id) return arr[i];
    }
    return null;
  }

  function nextId(prefix) {
    data.seq = (data.seq || 0) + 1;
    return prefix + util.newId(data.seq);
  }

  function load() {
    if (data) return data;
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    let parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    }
    if (parsed && typeof parsed.v === 'number') {
      const originalVersion = parsed.v;
      data = parsed;
      if (data.v === 1) migrateV1();
      if (data.v === 2) data.v = 3;
      lastSaved = JSON.stringify(data);
      if (data.v !== originalVersion) persist();
    } else {
      data = defaultData();
      lastSaved = JSON.stringify(data);
      persist();
    }
    return data;
  }

  function setCurrency(code) {
    if (!util.currencies.some(function (item) { return item.code === code; })) {
      throw new Error('Unsupported currency');
    }
    load();
    if (data.cur === code) return;
    data.cur = code;
    save();
  }

  function save() {
    if (!persist()) {
      if (lastSaved) data = JSON.parse(lastSaved);
      if (window.App.ui && window.App.ui.showSaveError) window.App.ui.showSaveError();
      throw new Error('Failed to save');
    }
    emit();
  }

  // reset to defaults (or replace with `next`), one save + one emit
  function reset(next) {
    data = next || defaultData();
    save();
  }

  function onChange(cb) {
    listeners.push(cb);
  }

  // --- transactions ---
  function addTx(t) {
    const tx = { id: nextId('k'), t: t.t, a: t.a, c: t.c, d: t.d };
    if (t.n) tx.n = t.n;
    if (t.r) tx.r = t.r;
    data.tx.push(tx);
    save();
    return tx;
  }

  function updateTx(id, patch) {
    const tx = findById(data.tx, id);
    if (!tx) return;
    if ('a' in patch) tx.a = patch.a;
    if ('c' in patch) tx.c = patch.c;
    if ('d' in patch) tx.d = patch.d;
    if ('n' in patch) { if (patch.n) tx.n = patch.n; else delete tx.n; }
    if ('r' in patch) { if (patch.r) tx.r = patch.r; else delete tx.r; }
    save();
  }

  function deleteTx(id) {
    data.tx = data.tx.filter(function (t) { return t.id !== id; });
    save();
  }

  function getTx(id) {
    return findById(data.tx, id);
  }

  // --- categories ---
  function addCat(cat) {
    const c = { id: nextId('c'), t: cat.t, n: cat.n, c: cat.c, h: cat.h ? 1 : 0 };
    data.cats.push(c);
    save();
    return c;
  }

  function updateCat(id, patch) {
    const c = findById(data.cats, id);
    if (!c) return;
    if ('n' in patch) c.n = patch.n;
    if ('c' in patch) c.c = patch.c;
    if ('h' in patch) c.h = patch.h ? 1 : 0;
    if ('p' in patch) { if (patch.p) c.p = 1; else delete c.p; }
    save();
  }

  function countCatUsage(id) {
    return data.tx.filter(function (tx) { return tx.c === id; }).length +
      data.rec.filter(function (rec) { return rec.c === id; }).length;
  }

  function deleteCat(id) {
    if (countCatUsage(id)) throw new Error('Category is in use');
    if (!findById(data.cats, id)) return;
    data.cats = data.cats.filter(function (cat) { return cat.id !== id; });
    save();
  }

  // --- privacy mode («Скрытые категории») ---
  // Categories with p:1 are shown as «Другое» while the mode is on. Only the
  // display changes: records keep their real category. The on/off switch is
  // per device (localStorage et.ui.priv), the category list is in the data.
  const UI_KEY = 'et.ui';
  const OTHER_COLOR = '#8E8E93';

  function privacyOn() {
    try { return JSON.parse(localStorage.getItem(UI_KEY) || '{}').priv === true; } catch (e) { return false; }
  }

  function setPrivacy(on) {
    try {
      const settings = JSON.parse(localStorage.getItem(UI_KEY) || '{}') || {};
      settings.priv = !!on;
      localStorage.setItem(UI_KEY, JSON.stringify(settings));
    } catch (e) {}
    emit();
  }

  // the category masked records are shown under: an own visible «Другое» or a virtual one
  function otherCat(type) {
    const own = data.cats.find(function (c) {
      return c.t === type && !c.p && c.n.trim().toLowerCase() === 'другое';
    });
    return own || { id: 'other-' + type, t: type, n: 'Другое', c: OTHER_COLOR, virtual: true };
  }

  function maskedIds() {
    const ids = new Set();
    if (!privacyOn()) return ids;
    data.cats.forEach(function (c) { if (c.p) ids.add(c.id); });
    return ids;
  }

  function maskTx(tx, ids) {
    ids = ids || maskedIds();
    if (!ids.has(tx.c)) return tx;
    const shown = Object.assign({}, tx, { c: otherCat(tx.t).id });
    delete shown.n; // a note could give the category away
    return shown;
  }

  function getCats(type, opts) {
    opts = opts || {};
    const masked = opts.includePrivate ? new Set() : maskedIds();
    return data.cats.filter(function (c) {
      if (c.t !== type) return false;
      if (c.h && !opts.includeHidden) return false;
      if (masked.has(c.id)) return false;
      return true;
    });
  }

  // category as it should be displayed (private ones become «Другое» in privacy mode)
  function getCat(id) {
    if (id === 'other-e' || id === 'other-i') return otherCat(id.slice(-1));
    const c = findById(data.cats, id);
    if (c && c.p && privacyOn()) return otherCat(c.t);
    return c;
  }

  // --- recurring ---
  function addRec(rec) {
    const r = { id: nextId('r'), a: rec.a, c: rec.c, day: rec.day, from: rec.from };
    if (rec.n) r.n = rec.n;
    r.to = rec.to || null;
    r.last = rec.last || null;
    data.rec.push(r);
    save();
    return r;
  }

  function updateRec(id, patch) {
    const r = findById(data.rec, id);
    if (!r) return;
    if ('a' in patch) r.a = patch.a;
    if ('c' in patch) r.c = patch.c;
    if ('day' in patch) r.day = patch.day;
    if ('n' in patch) { if (patch.n) r.n = patch.n; else delete r.n; }
    if ('to' in patch) r.to = patch.to;
    if ('last' in patch) r.last = patch.last;
    save();
  }

  // stop a recurring payment from next month; `lastMonth` "YYYY-MM"
  function cancelRec(id, lastMonth) {
    const r = findById(data.rec, id);
    if (!r) return;
    r.to = lastMonth;
    save();
  }

  function getRecs() {
    return data.rec.slice();
  }

  function getRec(id) {
    return findById(data.rec, id);
  }

  function postRecurring(rec, month, date, priorMonths) {
    // An extra matching charge may be from an older save with a stale last month.
    const charges = data.tx.filter(function (tx) { return tx.r === rec.id; });
    const alreadyPosted = charges.length > priorMonths && charges.some(function (tx) {
      return tx.d === date;
    });
    rec.last = month;
    if (alreadyPosted) {
      save();
      return;
    }
    addTx({ t: 'e', a: rec.a, c: rec.c, d: date, n: rec.n, r: rec.id });
  }

  // --- queries ---
  // records for display: categories masked in privacy mode
  function txInRange(type, from, to) {
    const ids = maskedIds();
    return data.tx.filter(function (t) {
      if (t.t !== type) return false;
      if (from && t.d < from) return false;
      if (to && t.d > to) return false;
      return true;
    }).map(function (t) { return maskTx(t, ids); });
  }

  function allTx() {
    return data.tx.slice();
  }

  store.load = load;
  store.save = save;
  store.setCurrency = setCurrency;
  store.reset = reset;
  store.onChange = onChange;
  store.addTx = addTx;
  store.updateTx = updateTx;
  store.deleteTx = deleteTx;
  store.getTx = getTx;
  store.addCat = addCat;
  store.updateCat = updateCat;
  store.countCatUsage = countCatUsage;
  store.deleteCat = deleteCat;
  store.getCats = getCats;
  store.getCat = getCat;
  store.addRec = addRec;
  store.updateRec = updateRec;
  store.cancelRec = cancelRec;
  store.getRecs = getRecs;
  store.getRec = getRec;
  store.postRecurring = postRecurring;
  store.txInRange = txInRange;
  store.privacyOn = privacyOn;
  store.setPrivacy = setPrivacy;
  store.maskTx = maskTx;
  store.allTx = allTx;
})(window.App.store);
