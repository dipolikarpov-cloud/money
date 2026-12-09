/* ExpenseTracker — startup and tab routing */
window.App = window.App || {};

(function () {
  'use strict';

  const store = window.App.store;
  const tabs = Array.from(document.querySelectorAll('.tab-bar .tab'));
  const views = Array.from(document.querySelectorAll('.tab-view'));
  const phone = document.querySelector('.phone');
  const titleEl = document.getElementById('appTitle');
  const settingsBtn = document.getElementById('settingsBtn');

  const screenByView = {
    'view-expenses': window.App.screens.expenses,
    'view-income': window.App.screens.income,
    'view-stats': window.App.screens.stats
  };

  let activeViewId = 'view-expenses';

  function renderActive() {
    const view = document.getElementById(activeViewId);
    const screen = screenByView[activeViewId];
    if (view && screen && screen.render) {
      screen.render(view);
    }
  }

  function activate(viewId) {
    activeViewId = viewId;
    phone.classList.remove('tab-expenses', 'tab-income', 'tab-stats');
    phone.classList.add(viewId.replace('view-', 'tab-'));
    views.forEach(function (v) {
      v.classList.toggle('is-active', v.id === viewId);
    });
    tabs.forEach(function (t) {
      t.classList.toggle('is-active', t.dataset.view === viewId);
    });
    const view = document.getElementById(viewId);
    if (view) {
      titleEl.textContent = view.dataset.title || '';
    }

    renderActive();
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      activate(tab.dataset.view);
    });
  });

  document.getElementById('categoriesBtn').addEventListener('click', function () {
    window.App.ui.openCategories(activeViewId === 'view-income' ? 'i' : 'e');
  });

  if (settingsBtn) {
    settingsBtn.addEventListener('click', function () {
      window.App.screens.settings.open();
    });
  }

  function fillDemo() {
    const cur = store.load();
    if (cur.tx.length) return;
    const cats = cur.cats.slice();
    const tx = [];
    let seq = cur.seq;
    const util = window.App.util;

    function nid(prefix) {
      seq += 1;
      return prefix + util.newId(seq);
    }

    function demoCategories(type, entries) {
      const existing = cats.filter(function (cat) { return cat.t === type; });
      if (existing.length) return existing;
      return entries.map(function ([name, color]) {
        const cat = { id: nid('c'), t: type, n: name, c: color, h: 0 };
        cats.push(cat);
        return cat;
      });
    }

    const catsE = demoCategories('e', [
      ['Продукты', '#34C759'], ['Кафе', '#FF9F0A'], ['Транспорт', '#32ADE6'],
      ['Дом', '#5E5CE6'], ['Связь', '#00C7BE'], ['Досуг', '#FF6B5B']
    ]);
    const catsI = demoCategories('i', [['Зарплата', '#2FB67C'], ['Подработка', '#AF52DE']]);
    const salaryCat = catsI.find(function (cat) { return cat.n === 'Зарплата'; }) || catsI[0];

    const today = util.today();
    const from = util.addMonths(today, -13); // last 14 months

    let d = from;
    while (d <= today) {
      const n = Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) {
        const cat = catsE[Math.floor(Math.random() * catsE.length)];
        const a = 100 + Math.floor(Math.random() * 150000); // 1..1500 ₽
        tx.push({ id: nid('k'), t: 'e', a: a, c: cat.id, d: d });
      }
      d = util.addDays(d, 1);
    }

    d = from;
    while (d <= today) {
      const dd = parseInt(d.slice(8, 10), 10);
      if (dd === 5 || dd === 20) {
        const a = 6000000 + Math.floor(Math.random() * 4000000); // 60000..100000 ₽
        tx.push({ id: nid('k'), t: 'i', a: a, c: salaryCat.id, d: d });
      }
      d = util.addDays(d, 1);
    }

    store.reset({ ...cur, cats: cats, tx: tx, seq: seq });
  }

  // offline cache + home-screen app support (only when served over https/localhost)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  store.onChange(renderActive);
  store.load();
  window.App.backup.requestPersist();
  window.App.cloud.start();
  if (new URLSearchParams(location.search).get('demo') === '1') fillDemo();
  window.App.recurring.run();
  activate('view-expenses');
})();
