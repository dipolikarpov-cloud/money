/* ExpenseTracker — statistics screen */
window.App = window.App || {};
window.App.screens = window.App.screens || {};
window.App.screens.stats = window.App.screens.stats || {};

(function (screen) {
  'use strict';

  const store = window.App.store;
  const util = window.App.util;
  const stats = window.App.stats;
  const ui = window.App.ui;
  const chartMonth = new Intl.DateTimeFormat('ru', { month: 'short' });
  const state = { type: 'e', kind: 'М', anchor: util.today(), selected: new Set(), byCat: false, selectedBucket: -1 };
  try { state.byCat = JSON.parse(localStorage.getItem('et.ui') || '{}').byCat === true; } catch (error) {}

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, className, action) {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function segments(items, selected, action) {
    const group = element('div', 'category-segments stats-segments');
    items.forEach(function (item) {
      const node = button(item[1], '', function () { action(item[0]); });
      node.setAttribute('aria-pressed', String(item[0] === selected));
      group.appendChild(node);
    });
    return group;
  }

  function comparisonClass(diff, positiveIsGood) {
    if (!diff) return '';
    return (diff > 0) === positiveIsGood ? 'stats-positive' : 'stats-negative';
  }

  function signedMoney(amount) {
    return (amount > 0 ? '+' : '') + util.displayMoney(amount);
  }

  function comparisonText(current, previous) {
    const comparison = stats.compare(current, previous);
    if (comparison.pct === null) {
      return comparison.diff ? signedMoney(comparison.diff) : 'нет данных для сравнения';
    }
    const sign = comparison.pct > 0 ? '+' : '';
    return sign + Math.round(comparison.pct) + ' % (' + signedMoney(comparison.diff) + ')';
  }

  function comparisonPeriods(range, today) {
    const isCurrent = range.from <= today && today <= range.to;
    const periodNames = { 'Н': 'прошлой недели', 'М': 'прошлого месяца', '6М': 'прошлого полугодия', 'Г': 'прошлого года' };
    return {
      current: isCurrent ? { from: range.from, to: today } : range,
      previous: stats.comparableRange(state.kind, state.anchor, today),
      label: isCurrent ? 'vs то же время ' + periodNames[state.kind] : 'vs прошлый период'
    };
  }

  function comparisonRow(periods, current, previous, growthIsGood) {
    const color = comparisonClass(current - previous, growthIsGood);
    return element('div', 'stats-comparison ' + color,
      periods.label + ': ' + comparisonText(current, previous));
  }

  function categorySums(summary) {
    return new Map(summary.byCat.map(function (item) { return [item.c, item.sum]; }));
  }

  function selectedTotal(summary, sums) {
    if (!state.selected.size) return summary.total;
    return Array.from(state.selected).reduce(function (sum, id) { return sum + (sums.get(id) || 0); }, 0);
  }

  function render(container) {
    container.replaceChildren();
    function refresh() {
      render(container);
      return container;
    }
    container.appendChild(segments([['e', 'Расходы'], ['i', 'Доходы'], ['balance', 'Баланс']], state.type, function (type) {
      state.type = type; state.selected.clear(); state.selectedBucket = -1; refresh();
    }));
    container.appendChild(segments([['Н', 'Н'], ['М', 'М'], ['6М', '6М'], ['Г', 'Г']], state.kind, function (kind) {
      state.kind = kind; state.selectedBucket = -1; refresh();
    }));

    const today = util.today();
    const range = stats.periodRange(state.kind, state.anchor);
    const currentRange = stats.periodRange(state.kind, today);
    const nav = element('div', 'stats-nav');
    const previous = button('‹', 'nav-arrow', function () {
      state.anchor = stats.shiftPeriod(state.kind, state.anchor, -1); state.selectedBucket = -1; refresh();
    });
    previous.setAttribute('aria-label', 'Предыдущий период');
    nav.appendChild(previous);
    nav.appendChild(element('strong', '', range.label));
    const next = button('›', 'nav-arrow', function () {
      const nextAnchor = stats.shiftPeriod(state.kind, state.anchor, 1);
      state.anchor = nextAnchor > today ? today : nextAnchor;
      state.selectedBucket = -1;
      refresh();
    });
    next.disabled = range.to >= currentRange.to;
    next.setAttribute('aria-label', 'Следующий период');
    nav.appendChild(next);
    container.appendChild(nav);

    const comparison = comparisonPeriods(range, today);
    if (state.type === 'balance') {
      renderBalance(container, range, comparison, today, refresh);
      return;
    }
    const allTransactions = store.txInRange(state.type, range.from, range.to);
    const transactions = allTransactions.filter(function (tx) {
      return !state.selected.size || state.selected.has(tx.c);
    });
    const items = stats.buckets(transactions, state.kind, range);
    const allSummary = stats.summary(allTransactions, range, today);
    const summary = state.selected.size ? stats.summary(transactions, range, today) : allSummary;
    const currentSummary = comparison.current.to === range.to
      ? allSummary
      : stats.summary(allTransactions, comparison.current, today);
    const previousRange = comparison.previous;
    const previousTransactions = store.txInRange(state.type, previousRange.from, previousRange.to);
    const previousSummary = stats.summary(previousTransactions, previousRange, previousRange.to);
    const currentByCategory = categorySums(currentSummary);
    const previousByCategory = categorySums(previousSummary);
    const card = element('section', 'stats-card');
    card.appendChild(element('div', 'section-title', 'Всего'));
    card.appendChild(element('div', 'stats-total', util.displayMoney(summary.total)));
    card.appendChild(comparisonRow(comparison, selectedTotal(currentSummary, currentByCategory),
      selectedTotal(previousSummary, previousByCategory), state.type === 'i'));
    const averages = element('div', 'stats-averages');
    averages.appendChild(element('div', '', 'В день · ' + util.displayMoney(Math.round(summary.perDay))));
    if (state.kind !== 'Н') {
      averages.appendChild(element('div', '', 'В неделю · ' + util.displayMoney(Math.round(summary.perWeek))));
    }
    if (state.kind === '6М' || state.kind === 'Г') {
      averages.appendChild(element('div', '', 'В месяц · ' + util.displayMoney(Math.round(summary.perMonth))));
    }
    card.appendChild(averages);
    chart(card, items, refresh);
    container.appendChild(card);

    const filter = element('label', 'settings-row stats-card stats-category-toggle');
    const control = element('span', 'stats-switch');
    const track = element('span', 'stats-switch-track');
    track.setAttribute('aria-hidden', 'true');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.setAttribute('role', 'switch');
    toggle.checked = state.byCat;
    toggle.addEventListener('change', function () {
      state.byCat = toggle.checked;
      try {
        const settings = JSON.parse(localStorage.getItem('et.ui')) || {};
        settings.byCat = state.byCat;
        localStorage.setItem('et.ui', JSON.stringify(settings));
      } catch (error) {}
      refresh().querySelector('.stats-switch input').focus({ preventScroll: true });
    });
    control.append(toggle, track);
    filter.append('По категориям', control);
    container.appendChild(filter);

    const categories = element('section', 'settings-section stats-categories');
    const reset = button('Все', 'row-btn', function () {
      state.selected.clear();
      state.selectedBucket = -1;
      refresh();
    });
    reset.setAttribute('aria-pressed', String(state.selected.size === 0));
    categories.appendChild(reset);
    const categoryRows = new Map(allSummary.byCat.map(function (item) { return [item.c, item]; }));
    state.selected.forEach(function (id) {
      if (!categoryRows.has(id)) categoryRows.set(id, { c: id, sum: 0, pct: 0 });
    });
    categoryRows.forEach(function (item) {
      const cat = store.getCat(item.c);
      const row = button('', 'cat-row', function () {
        if (state.selected.has(item.c)) state.selected.delete(item.c);
        else state.selected.add(item.c);
        state.selectedBucket = -1;
        refresh();
      });
      row.setAttribute('aria-pressed', String(state.selected.has(item.c)));
      const dot = element('span', 'category-badge', cat ? cat.n.charAt(0).toUpperCase() : '—');
      dot.style.setProperty('--category-color', cat ? cat.c : 'var(--text-2)');
      const name = element('span', 'row-label', cat ? cat.n : '—');
      const difference = (currentByCategory.get(item.c) || 0) - (previousByCategory.get(item.c) || 0);
      const value = element('span', 'stats-category-value');
      const amount = element('span', 'stats-category-amount', util.displayMoney(item.sum));
      const details = element('span', 'stats-category-details', Math.round(item.pct) + ' %');
      const roundedDifference = Math.round(util.fromBaseMoney(Math.abs(difference)) / 100) * 100;
      if (roundedDifference) {
        const change = (difference > 0 ? '↑ ' : '↓ ') + util.formatMoney(roundedDifference, util.currency().symbol);
        details.append(' · ', element('span', comparisonClass(difference, state.type === 'i'), change));
      }
      value.append(amount, details);
      row.append(dot, name, value);
      categories.appendChild(row);
    });
    if (categoryRows.size) container.appendChild(categories);
    container.appendChild(element('div', 'recent-head', 'Записи'));
    ui.periodList(container, transactions);
  }

  function renderBalance(container, range, comparison, today, refresh) {
    const expenses = store.txInRange('e', range.from, range.to);
    const income = store.txInRange('i', range.from, range.to);
    const expenseTotal = stats.summary(expenses, range, today).total;
    const incomeTotal = stats.summary(income, range, today).total;
    const balance = incomeTotal - expenseTotal;
    const currentBalance = comparison.current.to === range.to ? balance :
      stats.summary(income, comparison.current, today).total - stats.summary(expenses, comparison.current, today).total;
    const previous = comparison.previous;
    const previousBalance = stats.summary(store.txInRange('i', previous.from, previous.to), previous, previous.to).total -
      stats.summary(store.txInRange('e', previous.from, previous.to), previous, previous.to).total;
    const card = element('section', 'stats-card');
    card.appendChild(element('div', 'section-title', 'Баланс'));
    card.appendChild(element('div', 'stats-total ' + (balance < 0 ? 'stats-negative' : 'stats-positive'), util.displayMoney(balance)));
    const totals = element('div', 'stats-averages');
    totals.append(element('span', 'stats-positive', 'Доходы ' + util.displayMoney(incomeTotal)),
      element('span', 'stats-negative', 'Расходы ' + util.displayMoney(expenseTotal)));
    card.appendChild(totals);
    card.appendChild(comparisonRow(comparison, currentBalance, previousBalance, true));
    chart(card, stats.buckets(expenses, state.kind, range), refresh,
      stats.buckets(income, state.kind, range));
    container.appendChild(card);
    container.appendChild(element('div', 'recent-head', 'Записи'));
    ui.periodList(container, expenses.concat(income), true);
  }

  function bucketText(expense, income) {
    const amount = util.displayMoney(expense.total);
    const label = expense.from === expense.to ? expense.from : expense.from + ' – ' + expense.to;
    return label + ' · ' + (income
      ? 'Доходы ' + util.displayMoney(income.total) + ' · Расходы ' + amount
      : amount);
  }

  function chart(card, items, refresh, incomeItems) {
    const graph = element('div', 'stats-chart');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 320 180');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', 'Суммы за период');
    const largest = Math.max(...items.map(function (item, index) {
      return Math.max(item.total, incomeItems ? incomeItems[index].total : 0);
    }));
    const maximum = Math.max(2, largest + largest % 2);
    [0, 0.5, 1].forEach(function (fraction) {
      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', '2');
      text.setAttribute('y', String(155 - fraction * 140));
      text.setAttribute('class', 'stats-axis');
      text.textContent = util.displayMoney(Math.round(maximum * fraction));
      svg.appendChild(text);
    });
    const left = 75;
    const width = 242 / items.length;
    items.forEach(function (item, index) {
      const income = incomeItems && incomeItems[index];
      const parts = !incomeItems && state.byCat && item.total
        ? Object.keys(item.byCat).map(function (id) { return { id: id, amount: item.byCat[id] }; })
        : [{ id: null, amount: item.total }];
      let bottom = 155;
      parts.forEach(function (part) {
        if (!part.amount) return;
        const bar = document.createElementNS(ns, 'rect');
        const height = part.amount / maximum * 140;
        bottom -= height;
        bar.setAttribute('x', String(left + index * width + 1));
        bar.setAttribute('y', String(bottom));
        bar.setAttribute('width', String((income ? width / 2 : width) - 2));
        bar.setAttribute('height', String(height));
        bar.setAttribute('class', 'stats-bar');
        const cat = part.id && store.getCat(part.id);
        if (cat) bar.style.fill = cat.c;
        if (income) bar.style.fill = 'var(--red)';
        bar.setAttribute('aria-hidden', 'true');
        svg.appendChild(bar);
      });
      if (income && income.total) {
        const bar = document.createElementNS(ns, 'rect');
        const height = income.total / maximum * 140;
        bar.setAttribute('x', String(left + index * width + width / 2));
        bar.setAttribute('y', String(155 - height));
        bar.setAttribute('width', String(width / 2 - 2));
        bar.setAttribute('height', String(height));
        bar.setAttribute('class', 'stats-bar');
        bar.style.fill = 'var(--green)';
        bar.setAttribute('aria-hidden', 'true');
        svg.appendChild(bar);
      }

      const target = document.createElementNS(ns, 'rect');
      target.setAttribute('x', String(left + index * width));
      target.setAttribute('y', '12');
      target.setAttribute('width', String(width));
      target.setAttribute('height', '144');
      target.setAttribute('class', 'stats-bar-target');
      target.setAttribute('role', 'button');
      target.setAttribute('tabindex', '0');
      target.setAttribute('aria-label', bucketText(item, income));
      target.setAttribute('aria-pressed', String(index === state.selectedBucket));
      target.addEventListener('click', function () {
        state.selectedBucket = index;
        refresh();
      });
      target.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        state.selectedBucket = index;
        refresh().querySelectorAll('.stats-bar-target')[index].focus();
      });
      svg.appendChild(target);
      const firstWeekOfMonth = index === 0 || item.from.slice(0, 7) !== items[index - 1].from.slice(0, 7);
      const showLabel = state.kind === '6М' ? firstWeekOfMonth :
        index === items.length - 1 || (index % Math.ceil(items.length / 7) === 0 && index < items.length - 2) ||
        items.length === 7;
      if (showLabel) {
        const label = document.createElementNS(ns, 'text');
        label.setAttribute('x', String(left + (index + 0.5) * width));
        label.setAttribute('y', '175');
        label.setAttribute('text-anchor', 'middle');
        label.setAttribute('class', 'stats-axis');
        label.textContent = state.kind === '6М' ? chartMonth.format(util.parseDate(item.from)) : item.label;
        svg.appendChild(label);
      }
    });
    graph.appendChild(svg);
    card.appendChild(graph);
    if (state.selectedBucket >= 0 && items[state.selectedBucket]) {
      const selected = items[state.selectedBucket];
      card.appendChild(element('div', 'stats-selection',
        bucketText(selected, incomeItems && incomeItems[state.selectedBucket])));
    }
  }

  screen.render = render;
})(window.App.screens.stats);
