/* ExpenseTracker — App.screens.entry: add/edit transaction sheet */
window.App = window.App || {};
window.App.screens = window.App.screens || {};
window.App.screens.entry = window.App.screens.entry || {};

(function (entry) {
  'use strict';

  const store = window.App.store;
  const util = window.App.util;
  const ui = window.App.ui;

  // opts: {type: 'e'|'i', tx?: existing transaction}
  function open(opts) {
    const type = opts.type;
    // the list passes a display copy (category may be masked): edit the real record
    const tx = opts.tx ? (store.getTx(opts.tx.id) || opts.tx) : null;

    const form = document.createElement('div');
    form.className = 'entry-form';

    // amount
    const amount = document.createElement('input');
    amount.type = 'text';
    amount.inputMode = 'decimal';
    amount.placeholder = '0';
    amount.className = 'entry-amount';
    amount.value = tx ? util.moneyInput(tx.a) : '';
    form.appendChild(amount);

    let selectedCat = tx ? tx.c : null;
    const catsWrap = document.createElement('div');
    catsWrap.className = 'entry-cats';
    form.appendChild(catsWrap);

    // date + note
    const meta = document.createElement('div');
    meta.className = 'entry-meta';
    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.value = tx ? tx.d : util.today();
    const noteInput = document.createElement('input');
    noteInput.type = 'text';
    noteInput.placeholder = 'Заметка';
    noteInput.value = tx && tx.n ? tx.n : '';
    meta.appendChild(dateInput);
    meta.appendChild(noteInput);
    form.appendChild(meta);

    const actions = [];
    if (tx) {
      actions.push({
        label: 'Удалить',
        style: 'destructive',
        onClick: function () {
          ui.confirm({
            title: 'Удалить запись?',
            message: 'Это действие нельзя отменить.',
            confirmLabel: 'Удалить',
            onConfirm: function () {
              store.deleteTx(tx.id);
              sheet.close();
            }
          });
        }
      });
    } else {
      actions.push({ label: 'Отмена', style: 'ghost' });
    }
    actions.push({ label: 'Сохранить', style: 'primary', onClick: save });

    const sheet = ui.openSheet({
      title: (type === 'e' ? 'Расход' : 'Доход') + (tx ? ' · изменение' : ''),
      content: form,
      actions: actions
    });

    amount.addEventListener('input', updateSave);
    renderChips();
    updateSave();
    amount.focus();

    function renderChips() {
      ui.renderCategoryChips(catsWrap, store.getCats(type), selectedCat, function (id) {
        selectedCat = id;
        updateSave();
      });

      const addCat = document.createElement('button');
      addCat.type = 'button';
      addCat.className = 'chip chip-add';
      addCat.textContent = '+ категория';
      addCat.addEventListener('click', function () {
        ui.categorySheet({ type: type, onSaved: renderChips });
      });
      catsWrap.appendChild(addCat);
    }

    function amountKopecks() {
      if (tx && amount.value === util.moneyInput(tx.a)) return tx.a;
      const minorUnits = util.parseMoney(amount.value);
      const v = minorUnits === null ? null : util.toBaseMoney(minorUnits);
      return (v !== null && v > 0) ? v : null;
    }

    function updateSave() {
      const valid = amountKopecks() !== null && selectedCat !== null;
      const btn = sheet.el.querySelector('.btn-primary');
      if (btn) btn.disabled = !valid;
    }

    function save() {
      const a = amountKopecks();
      if (a === null || !selectedCat) return;
      const d = dateInput.value || util.today();
      const n = noteInput.value.trim();
      if (tx) {
        store.updateTx(tx.id, { a: a, c: selectedCat, d: d, n: n });
      } else {
        store.addTx({ t: type, a: a, c: selectedCat, d: d, n: n });
      }
    }
  }

  entry.open = open;
})(window.App.screens.entry);
