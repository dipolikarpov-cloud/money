/* ExpenseTracker — App.backup: JSON/CSV export, JSON restore, backup reminder, persistent storage */
window.App = window.App || {};
window.App.backup = window.App.backup || {};

(function (backup) {
  'use strict';

  const KEY_LAST = 'et.backupAt';      // "YYYY-MM-DD" of the last saved backup
  const KEY_SNOOZE = 'et.backupSnooze'; // reminder hidden until this date
  const KEY_SAFETY = 'et.v1.beforeRestore'; // automatic copy taken before a restore
  const REMIND_DAYS = 30;
  const SNOOZE_DAYS = 7;

  function ls(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { return null; }
    return null;
  }

  function dataSnapshot() {
    return JSON.parse(JSON.stringify(window.App.store.load()));
  }

  // --- builders (pure, tested) ---

  function buildJSON(data, exportedAt) {
    const copy = Object.assign({}, data, { exportedAt: exportedAt, app: 'ExpenseTracker' });
    return JSON.stringify(copy);
  }

  function csvCell(value) {
    const s = String(value == null ? '' : value);
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  // amounts in RUB (base), decimal comma, ";" separator, BOM for Excel/Numbers
  function buildCSV(data) {
    const cats = {};
    (data.cats || []).forEach(function (c) { cats[c.id] = c.n; });
    const rows = [['Дата', 'Тип', 'Категория', 'Сумма, ₽', 'Заметка', 'Регулярный']];
    (data.tx || []).slice().sort(function (a, b) {
      return a.d < b.d ? -1 : a.d > b.d ? 1 : 0;
    }).forEach(function (t) {
      const rub = Math.floor(Math.abs(t.a) / 100);
      const kop = String(Math.abs(t.a) % 100).padStart(2, '0');
      rows.push([
        t.d,
        t.t === 'i' ? 'Доход' : 'Расход',
        cats[t.c] || '',
        rub + ',' + kop,
        t.n || '',
        t.r ? 'да' : ''
      ]);
    });
    return '﻿' + rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n') + '\r\n';
  }

  // returns clean data object or throws Error with a Russian message
  function parseBackup(text) {
    let obj;
    try { obj = JSON.parse(String(text).replace(/^﻿/, '')); } catch (e) {
      throw new Error('Это не файл резервной копии (не читается как JSON).');
    }
    if (!obj || typeof obj !== 'object' || typeof obj.v !== 'number') {
      throw new Error('В файле нет данных приложения.');
    }
    if (obj.v > 3) throw new Error('Копия сделана более новой версией приложения.');
    if (!Array.isArray(obj.cats) || !Array.isArray(obj.tx)) {
      throw new Error('Файл повреждён: нет категорий или записей.');
    }
    const okTx = obj.tx.every(function (t) {
      return t && (t.t === 'e' || t.t === 'i') && Number.isSafeInteger(t.a) &&
        /^\d{4}-\d{2}-\d{2}$/.test(t.d) && typeof t.c === 'string';
    });
    if (!okTx) throw new Error('Файл повреждён: есть записи с неверными полями.');
    return {
      v: 3,
      cur: ['RUB', 'USD', 'EUR'].indexOf(obj.cur) >= 0 ? obj.cur : 'RUB',
      cats: obj.cats,
      tx: obj.tx,
      rec: Array.isArray(obj.rec) ? obj.rec : [],
      seq: Number.isSafeInteger(obj.seq) ? obj.seq : obj.tx.length + obj.cats.length + 100
    };
  }

  function daysBetween(a, b) {
    const util = window.App.util;
    return Math.round((util.parseDate(b) - util.parseDate(a)) / 86400000);
  }

  // pure: should the in-app reminder show?
  function needsReminder(opts) {
    if (!opts.txCount) return false;
    if (opts.snoozeUntil && opts.today < opts.snoozeUntil) return false;
    if (!opts.lastBackup) return opts.daysSinceFirstTx >= 7;
    return daysBetween(opts.lastBackup, opts.today) >= REMIND_DAYS;
  }

  // --- side effects ---

  function deliver(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    let file = null;
    try { file = new File([blob], filename, { type: mime }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: filename }).then(function () { return true; },
        function (err) { if (err && err.name === 'AbortError') return false; return download(blob, filename); });
    }
    return Promise.resolve(download(blob, filename));
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    return true;
  }

  function stamp() { return window.App.util.today(); }

  function exportJSON() {
    const name = 'expenses-backup-' + stamp() + '.json';
    return deliver(name, buildJSON(dataSnapshot(), new Date().toISOString()), 'application/json')
      .then(function (done) {
        if (done) {
          ls(KEY_LAST, stamp());
          ls(KEY_SNOOZE, null);
          window.App.ui.showToast('Копия сохранена');
          window.App.store.save();
        }
        return done;
      });
  }

  function exportCSV() {
    const name = 'expenses-' + stamp() + '.csv';
    return deliver(name, buildCSV(dataSnapshot()), 'text/csv');
  }

  function pickAndRestore() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', function () {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () { confirmRestore(String(reader.result)); };
      reader.readAsText(file);
    });
    input.click();
  }

  function confirmRestore(text) {
    const ui = window.App.ui;
    let next;
    try { next = parseBackup(text); } catch (e) {
      ui.openSheet({ title: 'Не получилось', content: e.message, actions: [{ label: 'Понятно', style: 'primary' }] });
      return;
    }
    const now = window.App.store.load();
    ui.confirm({
      title: 'Восстановить из копии?',
      message: 'Сейчас записей: ' + now.tx.length + '. В копии: ' + next.tx.length +
        '. Текущие данные будут заменены (их копия сохранится внутри приложения).',
      confirmLabel: 'Восстановить',
      onConfirm: function () {
        ls(KEY_SAFETY, JSON.stringify(now));
        window.App.store.reset(next);
        ui.showToast('Данные восстановлены');
      }
    });
  }

  function snooze() {
    ls(KEY_SNOOZE, window.App.util.addDays(stamp(), SNOOZE_DAYS));
    window.App.store.save();
  }

  function reminderVisible() {
    const data = window.App.store.load();
    const first = data.tx.reduce(function (m, t) { return !m || t.d < m ? t.d : m; }, null);
    return needsReminder({
      txCount: data.tx.length,
      today: stamp(),
      lastBackup: ls(KEY_LAST),
      snoozeUntil: ls(KEY_SNOOZE),
      daysSinceFirstTx: first ? daysBetween(first, stamp()) : 0
    });
  }

  // banner for the top of the Expenses tab (or null)
  function reminderBanner() {
    if (!reminderVisible()) return null;
    const box = document.createElement('div');
    box.className = 'backup-banner';
    const text = document.createElement('div');
    text.className = 'backup-banner-text';
    const last = ls(KEY_LAST);
    text.textContent = last ? 'Резервной копии больше месяца. Сохраните новую в «Файлы».'
      : 'Сохраните резервную копию в «Файлы», чтобы не потерять данные.';
    const actions = document.createElement('div');
    actions.className = 'backup-banner-actions';
    const later = document.createElement('button');
    later.type = 'button';
    later.className = 'backup-banner-later';
    later.textContent = 'Позже';
    later.addEventListener('click', snooze);
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'backup-banner-save';
    save.textContent = 'Сохранить копию';
    save.addEventListener('click', exportJSON);
    actions.append(later, save);
    box.append(text, actions);
    return box;
  }

  let persisted = null;
  function requestPersist() {
    if (!navigator.storage || !navigator.storage.persist) return Promise.resolve(null);
    return navigator.storage.persisted().then(function (already) {
      return already || navigator.storage.persist();
    }).then(function (ok) { persisted = !!ok; return persisted; }, function () { return null; });
  }

  backup.buildJSON = buildJSON;
  backup.buildCSV = buildCSV;
  backup.parseBackup = parseBackup;
  backup.needsReminder = needsReminder;
  backup.exportJSON = exportJSON;
  backup.exportCSV = exportCSV;
  backup.pickAndRestore = pickAndRestore;
  backup.confirmRestore = confirmRestore;
  backup.reminderBanner = reminderBanner;
  backup.lastBackup = function () { return ls(KEY_LAST); };
  backup.requestPersist = requestPersist;
  backup.isPersisted = function () { return persisted; };
})(window.App.backup);
