/* ExpenseTracker — App.recurring: generation + "Регулярные" screen */
window.App = window.App || {};
window.App.recurring = window.App.recurring || {};
window.App.screens = window.App.screens || {};
window.App.screens.recurring = window.App.screens.recurring || {};

(function (recurring) {
  'use strict';

  const store = window.App.store;
  const util = window.App.util;

  function ymToTotal(ym) {
    return parseInt(ym.slice(0, 4), 10) * 12 + (parseInt(ym.slice(5, 7), 10) - 1);
  }
  function totalToYm(total) {
    return Math.floor(total / 12) + '-' + String((total % 12) + 1).padStart(2, '0');
  }
  function nextMonth(ym) { return totalToYm(ymToTotal(ym) + 1); }
  function prevMonth(ym) { return totalToYm(ymToTotal(ym) - 1); }

  // create missed records for all active payments up to today (idempotent)
  function run(todayStr) {
    store.load();
    const today = todayStr || util.today();
    const nowYm = today.slice(0, 7);

    for (const rec of store.getRecs()) {
      const startYm = rec.last ? nextMonth(rec.last) : rec.from;
      let endYm = nowYm;
      if (rec.to && rec.to < endYm) endYm = rec.to;
      if (startYm > endYm) continue;

      let ym = startYm;
      while (ym <= endYm) {
        const year = parseInt(ym.slice(0, 4), 10);
        const month = parseInt(ym.slice(5, 7), 10);
        const dim = util.daysInMonth(year, month);
        const dd = Math.min(rec.day, dim);
        const date = ym + '-' + String(dd).padStart(2, '0');
        if (date <= today) {
          try {
            store.postRecurring(rec, ym, date, ymToTotal(ym) - ymToTotal(rec.from));
          } catch (error) {
            if (error.message !== 'Failed to save') throw error;
            return;
          }
        }
        ym = nextMonth(ym);
      }
    }
  }

  // cancel: stop from next month (or current, if already charged this month)
  function cancel(recId) {
    const rec = store.getRec(recId);
    if (!rec) return;
    const nowYm = util.today().slice(0, 7);
    const charged = rec.last === nowYm;
    store.cancelRec(recId, charged ? nowYm : prevMonth(nowYm));
  }

  recurring.run = run;
  recurring.cancel = cancel;
})(window.App.recurring);

// "Регулярные" screen (opened from Расходы)
(function (screen) {
  'use strict';

  const store = window.App.store;
  const util = window.App.util;
  const recurring = window.App.recurring;

  let screenRef = null;

  store.onChange(function () {
    if (screenRef) screenRef.rerender();
  });

  function open() {
    if (screenRef) return;
    screenRef = window.App.ui.pushScreen({
      title: 'Регулярные',
      render: renderBody,
      onClose: function () { screenRef = null; }
    });
  }

  function renderBody(bodyEl) {
    bodyEl.innerHTML = '';

    const active = store.getRecs().filter(function (r) { return !r.to; });
    const section = document.createElement('div');
    section.className = 'settings-section';

    if (active.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Нет регулярных платежей';
      section.appendChild(empty);
    } else {
      active.forEach(function (r) { section.appendChild(recRow(r)); });
    }
    bodyEl.appendChild(section);

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'row-btn';
    add.textContent = 'Добавить регулярный платёж';
    add.addEventListener('click', addForm);
    const actions = document.createElement('div');
    actions.className = 'settings-section';
    actions.appendChild(add);
    bodyEl.appendChild(actions);
  }

  function recRow(r) {
    const cat = store.getCat(r.c);
    const row = document.createElement('div');
    row.className = 'rec-row';

    const info = document.createElement('div');
    info.className = 'rec-info';
    const top = document.createElement('div');
    top.className = 'rec-title';
    top.textContent = '↻ ' + util.displayMoney(r.a) + ' · ' + (cat ? cat.n : '—');
    const sub = document.createElement('div');
    sub.className = 'rec-sub';
    sub.textContent = 'каждое ' + r.day + '-е' + (r.n ? ' · ' + r.n : '');
    info.appendChild(top);
    info.appendChild(sub);

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'rec-cancel';
    cancel.textContent = 'Отменить';
    cancel.addEventListener('click', function () {
      window.App.ui.confirm({
        title: 'Отменить платёж?',
        message: 'Платёж перестанет создаваться со следующего месяца. Уже созданные записи останутся.',
        confirmLabel: 'Отменить',
        onConfirm: function () { recurring.cancel(r.id); }
      });
    });

    row.appendChild(info);
    row.appendChild(cancel);
    return row;
  }

  function addForm() {
    const ui = window.App.ui;

    const form = document.createElement('div');
    form.className = 'rec-form';

    const amount = document.createElement('input');
    amount.type = 'text';
    amount.inputMode = 'decimal';
    amount.placeholder = '0';
    amount.className = 'entry-amount';
    form.appendChild(amount);

    let selectedCat = null;
    const catsWrap = document.createElement('div');
    catsWrap.className = 'entry-cats';
    ui.renderCategoryChips(catsWrap, store.getCats('e'), selectedCat, function (id) {
      selectedCat = id;
      updateSave();
    });
    form.appendChild(catsWrap);

    const meta = document.createElement('div');
    meta.className = 'entry-meta';
    const day = document.createElement('input');
    day.type = 'number';
    day.min = '1';
    day.max = '31';
    day.placeholder = 'Число месяца (1–31)';
    const note = document.createElement('input');
    note.type = 'text';
    note.placeholder = 'Заметка (например, Интернет)';
    meta.appendChild(day);
    meta.appendChild(note);
    form.appendChild(meta);

    const sheet = ui.openSheet({
      title: 'Регулярный платёж',
      content: form,
      actions: [
        { label: 'Отмена', style: 'ghost' },
        { label: 'Сохранить', style: 'primary', onClick: save }
      ]
    });

    amount.addEventListener('input', updateSave);
    day.addEventListener('input', updateSave);
    updateSave();
    amount.focus();

    function amountKopecks() {
      const minorUnits = util.parseMoney(amount.value);
      const v = minorUnits === null ? null : util.toBaseMoney(minorUnits);
      return (v !== null && v > 0) ? v : null;
    }
    function validDay() {
      const v = day.valueAsNumber;
      return Number.isInteger(v) && v >= 1 && v <= 31;
    }
    function updateSave() {
      const valid = amountKopecks() !== null && selectedCat !== null && validDay();
      const btn = sheet.el.querySelector('.btn-primary');
      if (btn) btn.disabled = !valid;
    }
    function save() {
      const a = amountKopecks();
      const d = day.valueAsNumber;
      if (a === null || !selectedCat || !validDay()) return;
      store.addRec({
        a: a,
        c: selectedCat,
        day: d,
        n: note.value.trim(),
        from: util.today().slice(0, 7)
      });
    }
  }

  screen.open = open;
})(window.App.screens.recurring);
