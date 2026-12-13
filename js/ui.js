/* ExpenseTracker — App.ui: shared components (sheet, segments, list, toasts) */
window.App = window.App || {};
window.App.ui = window.App.ui || {};

(function (ui) {
  'use strict';

  function hostEl() {
    return document.querySelector('.phone') || document.body;
  }

  const sheetStack = [];

  // opts: {title, content, actions, onClose}
  function openSheet(opts) {
    const opener = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'sheet-overlay';

    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', opts.title);
    sheet.tabIndex = -1;
    if (opts.className) sheet.classList.add(opts.className);

    const handle = document.createElement('div');
    handle.className = 'sheet-handle';
    handle.setAttribute('aria-hidden', 'true');
    const header = document.createElement('header');
    header.className = 'sheet-header';
    const title = document.createElement('h2');
    title.className = 'sheet-title';
    title.textContent = opts.title;

    const actions = opts.actions || [];
    const cancel = actions.find(function (item) { return item.style === 'ghost'; });
    const commit = actions.find(function (item) { return item.style === 'primary'; });
    const remove = actions.find(function (item) { return item.style === 'destructive'; });
    const right = commit || remove;
    header.append(actionButton(cancel || { label: 'Отмена', style: 'ghost' }), title,
      right ? actionButton(right) : document.createElement('span'));

    const body = document.createElement('div');
    body.className = 'sheet-body';
    if (typeof opts.content === 'string') body.textContent = opts.content;
    else if (opts.content) body.appendChild(opts.content);
    if (commit && remove) body.appendChild(actionButton(remove, true));
    sheet.append(handle, header, body);
    overlay.appendChild(sheet);
    hostEl().appendChild(overlay);

    let closed = false;
    sheetStack.push(close);
    sheet.focus({ preventScroll: true });

    function actionButton(action, row) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = row ? 'row-btn destructive' : 'sheet-action btn-' + action.style;
      button.textContent = action.label;
      button.disabled = !!action.disabled;
      button.addEventListener('click', function () {
        if (closed) return;
        try {
          if (action.onClick && action.onClick() === false) return;
        } catch (error) {
          if (error.message !== 'Failed to save') throw error;
          return;
        }
        if (!row) close();
      });
      return button;
    }

    function close() {
      if (closed) return;
      closed = true;
      sheetStack.splice(sheetStack.indexOf(close), 1);
      const shouldRestore = sheet.contains(document.activeElement);
      overlay.classList.add('is-closing');
      afterSlide(overlay);
      if (shouldRestore && opener?.isConnected) {
        opener.focus({ preventScroll: true });
      }
      if (opts.onClose) opts.onClose();
    }

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    return { el: sheet, close: close };
  }

  function afterSlide(element) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () { element.remove(); }, reduced ? 0 : 350);
  }

  // confirmation dialog
  function confirm(opts) {
    openSheet({
      title: opts.title || '',
      content: opts.message || '',
      actions: [
        { label: opts.cancelLabel || 'Отмена', style: 'ghost', onClick: opts.onCancel },
        { label: opts.confirmLabel || 'Удалить', style: 'destructive', onClick: opts.onConfirm }
      ]
    });
  }

  function renderCategoryChips(container, categories, selectedId, onSelect) {
    container.replaceChildren();
    categories.forEach(function (cat) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip' + (cat.id === selectedId ? ' is-selected' : '');
      chip.dataset.cat = cat.id;
      chip.style.setProperty('--category-color', cat.c);
      chip.setAttribute('aria-pressed', String(cat.id === selectedId));
      const dot = document.createElement('span');
      dot.className = 'chip-dot';
      dot.style.background = cat.c;
      chip.appendChild(dot);
      chip.appendChild(document.createTextNode(cat.n));
      chip.addEventListener('click', function () {
        container.querySelectorAll('.chip[data-cat]').forEach(function (option) {
          option.classList.toggle('is-selected', option === chip);
          option.setAttribute('aria-pressed', String(option === chip));
        });
        onSelect(cat.id);
      });
      container.appendChild(chip);
    });
  }

  // --- recent list (last N transactions, grouped by day) ---

  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const DAYS_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

  function dayLabel(dateStr) {
    const util = window.App.util;
    const today = util.today();
    if (dateStr === today) return 'Сегодня';
    if (dateStr === util.addDays(today, -1)) return 'Вчера';
    const d = util.parseDate(dateStr);
    return DAYS_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_GEN[d.getMonth()];
  }

  function groupByDay(txs) {
    const groups = [];
    let cur = null;
    txs.forEach(function (t) {
      if (!cur || cur.date !== t.d) {
        cur = { date: t.d, items: [] };
        groups.push(cur);
      }
      cur.items.push(t);
    });
    return groups;
  }

  function dayGroup(g, balance = false) {
    const store = window.App.store;
    const util = window.App.util;
    const entry = window.App.screens.entry;

    const section = document.createElement('div');
    section.className = 'day-group';

    const header = document.createElement('div');
    header.className = 'day-header';
    const hLabel = document.createElement('span');
    hLabel.className = 'day-label';
    hLabel.textContent = dayLabel(g.date);
    const hSum = document.createElement('span');
    hSum.className = 'day-sum';
    hSum.textContent = util.displayMoney(g.items.reduce(function (sum, tx) {
      return sum + (balance && tx.t === 'e' ? -tx.a : tx.a);
    }, 0));
    header.appendChild(hLabel);
    header.appendChild(hSum);
    section.appendChild(header);

    const rows = document.createElement('div');
    rows.className = 'day-rows';
    g.items.forEach(function (t) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'tx-row';
      const cat = store.getCat(t.c);
      const mid = document.createElement('span');
      mid.className = 'tx-mid';
      const name = document.createElement('span');
      name.className = 'tx-cat';
      name.textContent = cat ? cat.n : '—';
      mid.appendChild(name);
      if (t.n) {
        const note = document.createElement('span');
        note.className = 'tx-note';
        note.textContent = t.n;
        mid.appendChild(note);
      }
      const amt = document.createElement('span');
      amt.className = 'tx-amount' + (t.t === 'i' ? ' tx-income' : '');
      if (t.r) {
        const recurring = document.createElement('span');
        recurring.className = 'tx-recurring';
        recurring.textContent = '↻ ';
        recurring.setAttribute('aria-label', 'Регулярный платёж');
        amt.appendChild(recurring);
      }
      const sign = t.t === 'i' ? '+ ' : balance ? '− ' : '';
      amt.append(sign + util.displayMoney(t.a));
      row.appendChild(categoryBadge(cat));
      row.appendChild(mid);
      row.appendChild(amt);
      row.setAttribute('aria-haspopup', 'menu');
      row.addEventListener('click', function () {
        if (row.dataset.longPressed) { delete row.dataset.longPressed; return; }
        entry.open({ type: t.t, tx: t });
      });
      bindLongPress(row, function () { txMenu(t); });
      row.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        if (!row.dataset.longPressed) txMenu(t);
      });
      rows.appendChild(row);
    });

    section.appendChild(rows);
    return section;
  }

  // Long press (about half a second) on a row; a move or scroll cancels it.
  function bindLongPress(el, onLong) {
    let timer = null;
    let startX = 0;
    let startY = 0;
    function cancel() {
      if (timer) { clearTimeout(timer); timer = null; }
      el.classList.remove('is-pressing');
    }
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancel();
      delete el.dataset.longPressed;
      startX = e.clientX;
      startY = e.clientY;
      el.classList.add('is-pressing');
      timer = setTimeout(function () {
        timer = null;
        el.classList.remove('is-pressing');
        el.dataset.longPressed = '1';
        if (navigator.vibrate) navigator.vibrate(10);
        onLong();
      }, 500);
    });
    el.addEventListener('pointermove', function (e) {
      if (timer && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) cancel();
    });
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', cancel);
  }

  // Menu for one record: edit or delete.
  function txMenu(t) {
    const store = window.App.store;
    const util = window.App.util;
    const entry = window.App.screens.entry;
    const cat = store.getCat(t.c);

    const list = document.createElement('div');
    list.className = 'tx-menu';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'row-btn';
    edit.textContent = 'Изменить';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'row-btn destructive';
    remove.textContent = 'Удалить';
    list.append(edit, remove);

    const sheet = openSheet({
      title: (cat ? cat.n : '—') + ' · ' + util.displayMoney(t.a),
      content: list,
      actions: [{ label: 'Отмена', style: 'ghost' }]
    });
    edit.addEventListener('click', function () {
      sheet.close();
      entry.open({ type: t.t, tx: t });
    });
    remove.addEventListener('click', function () {
      sheet.close();
      confirm({
        title: 'Удалить запись?',
        message: 'Это действие нельзя отменить.',
        confirmLabel: 'Удалить',
        onConfirm: function () { store.deleteTx(t.id); }
      });
    });
    return sheet;
  }

  function emptyState(title, message) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4m8-4v4M8 12h8m-8 4h5"/></svg>';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const hint = document.createElement('span');
    hint.textContent = message;
    empty.append(heading, hint);
    return empty;
  }

  // Render the last transactions of a type, newest first and grouped by day.
  function recentList(container, type, limit) {
    const store = window.App.store;

    const txs = store.txInRange(type, null, null).reverse();
    txs.sort(function (a, b) {
      return a.d < b.d ? 1 : a.d > b.d ? -1 : 0;
    });
    const recent = txs.slice(0, limit);

    container.innerHTML = '';

    const list = document.createElement('div');
    list.className = 'tx-list';
    if (recent.length === 0) {
      list.appendChild(emptyState(
        type === 'e' ? 'Пока нет расходов' : 'Пока нет доходов',
        type === 'e' ? 'Добавьте первый расход в форме выше' : 'Добавьте первый доход в форме выше'
      ));
    } else {
      groupByDay(recent).forEach(function (g) {
        list.appendChild(dayGroup(g));
      });
    }
    container.appendChild(list);
  }

  function periodList(container, transactions, balance = false) {
    const txs = transactions.slice().reverse().sort(function (a, b) {
      return a.d < b.d ? 1 : a.d > b.d ? -1 : 0;
    });
    const list = document.createElement('div');
    list.className = 'tx-list';
    if (!txs.length) {
      list.appendChild(emptyState('Нет записей', 'За выбранный период записей нет'));
    } else {
      groupByDay(txs).forEach(function (group) {
        list.appendChild(dayGroup(group, balance));
      });
    }
    container.appendChild(list);
  }

  // --- category editor sheet (add/edit category) ---
  const PALETTE = ['#FF6B5B', '#FF9F0A', '#FFCC00', '#34C759', '#2FB67C', '#00C7BE',
    '#32ADE6', '#007AFF', '#5E5CE6', '#AF52DE', '#FF2D55', '#A2845E'];

  // opts: {type:'e'|'i', cat?: existing, onSaved?: callback}
  function categorySheet(opts) {
    const store = window.App.store;
    const type = opts.type;
    const cat = opts.cat || null;
    const onSaved = opts.onSaved;

    const form = document.createElement('div');
    form.className = 'cat-form';

    const name = document.createElement('input');
    name.type = 'text';
    name.placeholder = 'Название';
    name.className = 'cat-name';
    name.value = cat ? cat.n : '';
    form.appendChild(name);

    let color = cat ? cat.c : PALETTE[0];
    const pal = document.createElement('div');
    pal.className = 'palette';
    PALETTE.forEach(function (c) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'swatch' + (c === color ? ' is-selected' : '');
      sw.style.background = c;
      sw.dataset.color = c;
      sw.addEventListener('click', function () {
        color = c;
        pal.querySelectorAll('.swatch').forEach(function (s) {
          s.classList.toggle('is-selected', s.dataset.color === color);
        });
      });
      pal.appendChild(sw);
    });
    form.appendChild(pal);

    const hide = document.createElement('input');
    const usage = cat ? store.countCatUsage(cat.id) : 0;
    if (cat) {
      const label = document.createElement('label');
      label.className = 'settings-row';
      label.append('Скрыть');
      hide.type = 'checkbox';
      hide.role = 'switch';
      hide.checked = !!cat.h;
      label.appendChild(hide);
      form.appendChild(label);

      if (usage) {
        const hint = document.createElement('p');
        hint.className = 'category-usage';
        hint.textContent = 'В категории есть связанные записи (' + usage + '). Её можно только скрыть.';
        form.appendChild(hint);
      } else {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'row-btn destructive';
        remove.textContent = 'Удалить категорию';
        remove.addEventListener('click', function () {
          confirm({
            title: 'Удалить категорию?',
            confirmLabel: 'Удалить',
            onConfirm: function () {
              store.deleteCat(cat.id);
              sheet.close();
              if (onSaved) onSaved(null);
            }
          });
        });
        form.appendChild(remove);
      }
    }

    const sheet = openSheet({
      title: cat ? 'Категория' : 'Новая категория',
      content: form,
      actions: [
        { label: 'Отмена', style: 'ghost' },
        { label: 'Сохранить', style: 'primary', onClick: save, disabled: !name.value.trim() }
      ]
    });
    name.addEventListener('input', function () {
      sheet.el.querySelector('.btn-primary').disabled = !name.value.trim();
    });

    function save() {
      const n = name.value.trim();
      if (!n) return;
      let saved = null;
      if (cat) {
        store.updateCat(cat.id, { n: n, c: color, h: hide.checked ? 1 : 0 });
        saved = store.getCat(cat.id);
      } else {
        saved = store.addCat({ t: type, n: n, c: color });
      }
      if (onSaved) onSaved(saved);
    }
  }

  function categoryBadge(cat) {
    const badge = document.createElement('span');
    badge.className = 'category-badge';
    badge.style.setProperty('--category-color', cat ? cat.c : 'var(--text-2)');
    badge.textContent = cat ? cat.n.trim().charAt(0).toUpperCase() : '—';
    badge.setAttribute('aria-hidden', 'true');
    return badge;
  }

  function openCategories(type) {
    const store = window.App.store;
    const screen = pushScreen({
      title: 'Категории',
      action: {
        label: 'Создать категорию', text: '＋', onClick: createCategory,
        visible: function () { return store.getCats(type, { includeHidden: true }).length > 0; }
      },
      render: renderBody
    });

    function createCategory() {
      categorySheet({ type: type, onSaved: screen.rerender });
    }

    function renderBody(body) {
      body.replaceChildren();

      const segments = document.createElement('div');
      segments.className = 'category-segments';
      [['e', 'Расходы'], ['i', 'Доходы']].forEach(function ([value, label]) {
        const segment = document.createElement('button');
        segment.type = 'button';
        segment.textContent = label;
        segment.setAttribute('aria-pressed', String(type === value));
        segment.addEventListener('click', function () {
          type = value;
          screen.rerender();
        });
        segments.appendChild(segment);
      });
      body.appendChild(segments);

      const cats = store.getCats(type, { includeHidden: true });
      const list = document.createElement('div');
      list.className = 'settings-section category-list';
      if (cats.length) {
        cats.forEach(function (cat) { list.appendChild(catRow(cat)); });
      } else {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'Нет категорий';
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'row-btn';
        add.textContent = '＋ Создать';
        add.addEventListener('click', createCategory);
        list.append(empty, add);
      }
      body.appendChild(list);
    }

    function catRow(cat) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'cat-row';
      const name = document.createElement('span');
      name.className = 'row-label';
      name.textContent = cat.n;
      row.append(categoryBadge(cat), name);
      if (cat.h) {
        const tag = document.createElement('span');
        tag.className = 'cat-hidden-tag';
        tag.textContent = 'скрыта';
        row.appendChild(tag);
      }
      row.addEventListener('click', function () {
        categorySheet({ type: type, cat: cat, onSaved: screen.rerender });
      });
      return row;
    }
  }

  // --- quick add form (always-visible input card) ---

  // sticky per-type selected category + one-shot focus flag, so a store-change
  // re-render of the view keeps the form usable
  const quickAddState = {
    e: { cat: null, amount: '', date: '', note: '' },
    i: { cat: null, amount: '', date: '', note: '' }
  };
  let focusAmountOnRender = false;

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    const previous = hostEl().querySelector('.toast');
    if (previous) previous.remove();
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    hostEl().appendChild(toast);
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 1500);
  }

  // type: 'e' | 'i'; draws an always-visible add-transaction card into `container`
  function quickAdd(container, type) {
    const store = window.App.store;
    const util = window.App.util;

    const card = document.createElement('div');
    card.className = 'quick-add';

    const state = quickAddState[type];
    const code = util.currency().code;
    if (state.currency && state.currency !== code) state.amount = '';
    state.currency = code;
    const amountWrap = document.createElement('label');
    amountWrap.className = 'quick-amount-wrap';
    const amount = document.createElement('input');
    amount.type = 'text';
    amount.inputMode = 'decimal';
    amount.placeholder = '0';
    amount.value = state.amount;
    amount.setAttribute('aria-label', 'Сумма, ' + util.currency().name);
    amount.className = 'quick-amount';
    const currency = document.createElement('span');
    currency.textContent = util.currency().symbol;
    currency.setAttribute('aria-hidden', 'true');
    amountWrap.append(amount, currency);
    card.appendChild(amountWrap);

    const catHead = document.createElement('div');
    catHead.className = 'quick-cat-head';
    const catLabel = document.createElement('span');
    catLabel.className = 'quick-cat-label';
    catLabel.textContent = 'Категория';
    const editLink = document.createElement('button');
    editLink.type = 'button';
    editLink.className = 'quick-edit-link';
    editLink.textContent = 'Все';
    editLink.addEventListener('click', function () { openCategories(type); });
    catHead.appendChild(catLabel);
    catHead.appendChild(editLink);
    card.appendChild(catHead);

    // 3. chips (horizontal scroll)
    const chipsWrap = document.createElement('div');
    chipsWrap.className = 'quick-chips';
    card.appendChild(chipsWrap);

    const meta = document.createElement('div');
    meta.className = 'quick-meta';
    const dateWrap = document.createElement('label');
    dateWrap.className = 'quick-date';
    dateWrap.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4m8-4v4M4 10h16"/></svg>';
    const dateHint = document.createElement('span');
    dateHint.className = 'quick-date-hint';
    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.value = state.date || util.today();
    dateInput.setAttribute('aria-label', 'Дата');
    dateWrap.append(dateHint, dateInput);

    const note = document.createElement('input');
    note.type = 'text';
    note.placeholder = 'Заметка';
    note.setAttribute('aria-label', 'Заметка');
    note.value = state.note;
    note.className = 'quick-note';
    meta.append(dateWrap, note);
    card.appendChild(meta);

    // 6. submit
    const submit = document.createElement('button');
    submit.type = 'button';
    submit.className = 'btn btn-primary quick-submit';
    submit.textContent = type === 'e' ? 'Добавить расход' : 'Добавить доход';
    submit.disabled = true;
    card.appendChild(submit);

    container.appendChild(card);

    // restore sticky category; drop it if it is no longer a visible category
    let selectedCat = quickAddState[type].cat;
    if (selectedCat && !store.getCats(type).some(function (c) { return c.id === selectedCat; })) {
      selectedCat = null;
      quickAddState[type].cat = null;
    }

    function amountKopecks() {
      const minorUnits = util.parseMoney(amount.value);
      const v = minorUnits === null ? null : util.toBaseMoney(minorUnits);
      return (v !== null && v > 0) ? v : null;
    }

    function updateSave() {
      submit.disabled = !(amountKopecks() !== null && selectedCat !== null);
    }

    function updateDateHint() {
      const today = util.today();
      const date = dateInput.value || today;
      if (date === today) dateHint.textContent = 'Сегодня';
      else if (date === util.addDays(today, -1)) dateHint.textContent = 'Вчера';
      else dateHint.textContent = new Intl.DateTimeFormat('ru', {
        day: 'numeric', month: 'short'
      }).format(util.parseDate(date));
    }

    function renderChips() {
      const categories = store.getCats(type);
      renderCategoryChips(chipsWrap, categories, selectedCat, function (id) {
        selectedCat = id;
        quickAddState[type].cat = id;
        updateSave();
      });
      const addCat = document.createElement('button');
      addCat.type = 'button';
      addCat.className = 'chip chip-add';
      addCat.textContent = categories.length ? '＋' : '＋ Создать';
      addCat.setAttribute('aria-label', 'Создать категорию');
      if (!categories.length) {
        const hint = document.createElement('span');
        hint.className = 'quick-category-hint';
        hint.textContent = 'Сначала создайте категорию';
        chipsWrap.appendChild(hint);
      }
      addCat.addEventListener('click', function () {
        categorySheet({
          type: type,
          onSaved: function (saved) {
            if (saved) quickAddState[type].cat = saved.id;
            // re-render the view so the chips show the new selection
            store.save();
          }
        });
      });
      chipsWrap.appendChild(addCat);
    }

    function submitAdd() {
      const a = amountKopecks();
      if (a === null || !selectedCat) return;
      const d = dateInput.value || util.today();
      const n = note.value.trim();
      const previous = { amount: state.amount, date: state.date, note: state.note };
      state.amount = '';
      state.date = '';
      state.note = '';
      focusAmountOnRender = true;
      try {
        store.addTx({ t: type, a: a, c: selectedCat, d: d, n: n });
      } catch (error) {
        Object.assign(state, previous);
        focusAmountOnRender = false;
        if (error.message !== 'Failed to save') throw error;
        return;
      }
      // addTx re-renders the view: amount/note clear, date → today, sticky
      // category stays, and the fresh amount is focused via focusAmountOnRender
      showToast('Добавлено');
    }

    amount.addEventListener('input', function () {
      state.amount = amount.value;
      updateSave();
    });
    note.addEventListener('input', function () { state.note = note.value; });
    amount.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !submit.disabled) submitAdd();
    });
    dateInput.addEventListener('input', function () {
      state.date = dateInput.value;
      updateDateHint();
    });
    note.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !submit.disabled) submitAdd();
    });
    submit.addEventListener('click', submitAdd);

    renderChips();
    updateDateHint();
    updateSave();

    if (focusAmountOnRender) {
      focusAmountOnRender = false;
      amount.focus();
    }
  }

  // --- full-screen sub-screen (pushed onto a stack) ---
  const screenStack = [];

  // opts: {title, render(bodyEl), onClose?} → {close, rerender}
  function pushScreen(opts) {
    const overlay = document.createElement('div');
    overlay.className = 'screen-overlay';

    const nav = document.createElement('header');
    nav.className = 'nav-bar';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'nav-back-btn';
    back.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>';
    back.appendChild(document.createTextNode('Назад'));
    const title = document.createElement('div');
    title.className = 'nav-title';
    title.textContent = opts.title || '';
    const spacer = document.createElement('div');
    spacer.className = 'nav-back-spacer';
    nav.appendChild(back);
    nav.appendChild(title);
    if (opts.action) {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'nav-action';
      action.textContent = opts.action.text;
      action.setAttribute('aria-label', opts.action.label);
      action.addEventListener('click', opts.action.onClick);
      spacer.appendChild(action);
    }
    nav.appendChild(spacer);
    overlay.appendChild(nav);

    const body = document.createElement('div');
    body.className = 'screen-body';
    overlay.appendChild(body);

    hostEl().appendChild(overlay);

    let closed = false;

    function close() {
      if (closed) return;
      closed = true;
      const i = screenStack.indexOf(entry);
      if (i >= 0) screenStack.splice(i, 1);
      overlay.classList.add('is-closing');
      afterSlide(overlay);
      if (opts.onClose) opts.onClose();
    }

    const entry = { close: close };

    function rerender() {
      if (closed) return;
      if (opts.render) opts.render(body);
      if (opts.action && opts.action.visible) {
        spacer.querySelector('.nav-action').hidden = !opts.action.visible();
      }
    }

    back.addEventListener('click', close);
    screenStack.push(entry);
    rerender();

    return { close: close, rerender: rerender };
  }

  // Escape closes the top-most sub-screen
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (sheetStack.length) sheetStack.at(-1)();
    else if (screenStack.length) screenStack.at(-1).close();
  });

  ui.showSaveError = function () { showToast('Не удалось сохранить'); };
  ui.showToast = showToast;
  ui.openSheet = openSheet;
  ui.confirm = confirm;
  ui.txMenu = txMenu;
  ui.recentList = recentList;
  ui.periodList = periodList;
  ui.renderCategoryChips = renderCategoryChips;
  ui.categorySheet = categorySheet;
  ui.categoryBadge = categoryBadge;
  ui.openCategories = openCategories;
  ui.quickAdd = quickAdd;
  ui.pushScreen = pushScreen;
})(window.App.ui);
