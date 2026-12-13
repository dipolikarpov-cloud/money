/* ExpenseTracker — App.screens.settings */
window.App = window.App || {};
window.App.screens = window.App.screens || {};
window.App.screens.settings = window.App.screens.settings || {};

(function (settings) {
  'use strict';

  const store = window.App.store;
  const ui = window.App.ui;

  let screenRef = null;

  // re-render the settings body whenever data changes while the screen is open
  store.onChange(function () {
    if (screenRef) screenRef.rerender();
  });

  function open() {
    if (screenRef) return;
    screenRef = ui.pushScreen({
      title: 'Настройки',
      render: renderBody,
      onClose: function () { screenRef = null; }
    });
  }

  function renderBody(bodyEl) {
    bodyEl.innerHTML = '';
    bodyEl.appendChild(section('Основные', [currencyRow()]));
    bodyEl.appendChild(section('Облако (GitHub)', cloudRows()));
    bodyEl.appendChild(section('Резервная копия', [
      actionRow('Сохранить копию (JSON)', function () { window.App.backup.exportJSON(); }),
      actionRow('Экспорт в таблицу (CSV)', function () { window.App.backup.exportCSV(); }),
      actionRow('Восстановить из копии…', function () { window.App.backup.pickAndRestore(); }),
      backupInfo()
    ]));
    bodyEl.appendChild(section('Данные', [deleteBtn()]));
    bodyEl.appendChild(section('Скрытые категории', privacyRows()));
  }

  // iOS-style switch row; onChange(checked)
  function switchRow(text, checked, onChange) {
    const row = document.createElement('label');
    row.className = 'settings-row privacy-switch-row';
    const control = document.createElement('span');
    control.className = 'stats-switch';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.checked = checked;
    input.addEventListener('change', function () { onChange(input.checked); });
    const track = document.createElement('span');
    track.className = 'stats-switch-track';
    track.setAttribute('aria-hidden', 'true');
    control.append(input, track);
    const label = document.createElement('span');
    label.className = 'privacy-label';
    label.append(text);
    row.append(label, control);
    return row;
  }

  // «Скрытые категории»: a switch + the list of categories it covers
  function privacyRows() {
    const on = store.privacyOn();
    const data = store.load();
    const count = data.cats.filter(function (c) { return c.p; }).length;
    const rows = [switchRow('Режим скрытия', on, function (checked) { store.setPrivacy(checked); })];

    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'settings-nav-row';
    const label = document.createElement('span');
    label.textContent = 'Выбрать категории';
    const value = document.createElement('span');
    value.className = 'row-chevron';
    value.textContent = (on ? '' : (count ? count + ' ' : 'нет ')) + '›';
    pick.append(label, value);
    pick.disabled = on;
    pick.addEventListener('click', openPrivacyPicker);
    rows.push(pick);

    const note = document.createElement('div');
    note.className = 'settings-footnote';
    note.textContent = on
      ? 'Скрытие включено: выбранные категории показываются как «Другое». Чтобы изменить список, выключите скрытие.'
      : 'Когда скрытие включено, траты и доходы выбранных категорий везде показываются как «Другое». Суммы и записи не меняются.';
    rows.push(note);
    return rows;
  }

  function openPrivacyPicker() {
    const body = document.createElement('div');
    body.className = 'privacy-picker';
    [['e', 'Расходы'], ['i', 'Доходы']].forEach(function ([type, title]) {
      const cats = store.getCats(type, { includeHidden: true, includePrivate: true });
      if (!cats.length) return;
      const h = document.createElement('div');
      h.className = 'section-title';
      h.textContent = title;
      const group = document.createElement('div');
      group.className = 'settings-section';
      cats.forEach(function (cat) {
        const name = document.createElement('span');
        name.className = 'privacy-cat';
        name.append(ui.categoryBadge(cat), document.createTextNode(cat.n));
        const row = switchRow(name, !!cat.p, function (checked) {
          store.updateCat(cat.id, { p: checked });
        });
        group.appendChild(row);
      });
      body.append(h, group);
    });
    if (!body.childNodes.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Нет категорий';
      body.appendChild(empty);
    }
    ui.openSheet({ title: 'Скрытые категории', content: body, actions: [{ label: 'Готово', style: 'primary' }] });
  }

  function section(title, rows) {
    const s = document.createElement('div');
    s.className = 'settings-section';
    const h = document.createElement('div');
    h.className = 'section-title';
    h.textContent = title;
    const group = document.createElement('section');
    group.className = 'settings-group';
    rows.forEach(function (r) { s.appendChild(r); });
    group.append(h, s);
    return group;
  }

  function currencyRow() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'settings-nav-row';
    const label = document.createElement('span');
    label.textContent = 'Валюта';
    const value = document.createElement('span');
    value.className = 'row-value';
    value.textContent = store.load().cur + ' ' + window.App.util.currency().symbol + ' ›';
    button.append(label, value);
    button.addEventListener('click', openCurrency);
    return button;
  }

  function openCurrency() {
    const body = document.createElement('div');
    body.className = 'settings-section';
    window.App.util.currencies.forEach(function (currency) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'settings-nav-row';
      button.setAttribute('aria-pressed', String(store.load().cur === currency.code));
      button.dataset.currency = currency.code;
      const label = document.createElement('span');
      label.textContent = currency.name;
      const value = document.createElement('span');
      value.className = 'row-value';
      value.textContent = currency.symbol + (store.load().cur === currency.code ? ' ✓' : '');
      button.append(label, value);
      button.addEventListener('click', function () {
        store.setCurrency(currency.code);
        sheet.close();
      });
      body.appendChild(button);
    });
    const sheet = ui.openSheet({ title: 'Валюта', content: body });
  }

  function actionRow(label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'row-btn';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  function cloudRows() {
    const cloud = window.App.cloud;
    const st = cloud.status();
    const note = document.createElement('div');
    note.className = 'settings-footnote';
    if (!st.connected) {
      note.textContent = 'Автоматическая копия всех данных в ваш закрытый репозиторий на GitHub. Данные остаются и на телефоне, приложение работает без интернета.';
      return [actionRow('Подключить облако…', openConnect), note];
    }
    const when = st.lastSync ? new Date(st.lastSync).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'ещё не было';
    note.textContent = 'Репозиторий: ' + st.repo + '. Последняя отправка: ' + when + '.' +
      (st.error ? ' Ошибка: ' + st.error : st.pending ? ' Есть изменения, отправятся в течение минуты.' : '') +
      ' Все прошлые версии хранятся в истории репозитория.';
    return [
      actionRow('Отправить копию сейчас', function () {
        cloud.upload().then(function (ok) { ui.showToast(ok ? 'Копия отправлена' : 'Не отправлено'); if (screenRef) screenRef.rerender(); });
      }),
      actionRow('Загрузить из облака…', function () { cloud.restoreFromCloud(); }),
      actionRow('Отключить облако', function () {
        ui.confirm({ title: 'Отключить облако?', message: 'Данные на телефоне и копия на GitHub останутся. Автоотправка прекратится.',
          confirmLabel: 'Отключить', onConfirm: function () { cloud.disconnect(); if (screenRef) screenRef.rerender(); } });
      }),
      note
    ];
  }

  function openConnect() {
    const form = document.createElement('div');
    form.className = 'cloud-form';
    const help = document.createElement('div');
    help.className = 'settings-footnote';
    help.textContent = 'Нужны закрытый репозиторий (например, money-data) и ключ доступа GitHub только к нему, с правом Contents: Read and write. Ключ хранится только на этом устройстве.';
    const repo = document.createElement('input');
    repo.type = 'text';
    repo.placeholder = 'логин/money-data';
    repo.autocapitalize = 'off';
    repo.autocomplete = 'off';
    repo.spellcheck = false;
    repo.className = 'cloud-input';
    const token = document.createElement('input');
    token.type = 'password';
    token.placeholder = 'Ключ доступа (github_pat_…)';
    token.autocomplete = 'off';
    token.className = 'cloud-input';
    form.append(repo, token, help);
    ui.openSheet({
      title: 'Облако',
      content: form,
      actions: [
        { label: 'Отмена', style: 'ghost' },
        { label: 'Подключить', style: 'primary', onClick: function () {
          ui.showToast('Проверяю доступ…');
          window.App.cloud.connect(repo.value, token.value).then(function (result) {
            if (screenRef) screenRef.rerender();
            if (result === 'cloud-has-data') {
              ui.showToast('Облако подключено');
              window.App.cloud.restoreFromCloud();
            } else {
              ui.showToast('Облако подключено, копия отправлена');
            }
          }, function (err) {
            ui.openSheet({ title: 'Не получилось подключить', content: err.message, actions: [{ label: 'Понятно', style: 'primary' }] });
          });
        } }
      ]
    });
  }

  function backupInfo() {
    const util = window.App.util;
    const p = document.createElement('div');
    p.className = 'settings-footnote';
    const last = window.App.backup.lastBackup();
    const persisted = window.App.backup.isPersisted();
    p.textContent = (last ? 'Последняя копия: ' + util.parseDate(last).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : 'Копий ещё не было') +
      '. Копия сохраняется через «Поделиться» → «Сохранить в Файлы». ' +
      (persisted === true ? 'Хранилище защищено от автоочистки.' : persisted === false ? 'Браузер не гарантирует защиту хранилища — делайте копии регулярно.' : '');
    return p;
  }

  function deleteBtn() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'row-btn destructive';
    b.textContent = 'Удалить все данные';
    b.addEventListener('click', function () {
      ui.confirm({
        title: 'Удалить все данные?',
        message: 'Все записи, категории и регулярные платежи будут удалены.',
        confirmLabel: 'Удалить',
        onConfirm: function () { store.reset(); }
      });
    });
    return b;
  }

  settings.open = open;
})(window.App.screens.settings);
