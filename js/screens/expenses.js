/* ExpenseTracker — App.screens.expenses */
window.App = window.App || {};
window.App.screens = window.App.screens || {};
window.App.screens.expenses = window.App.screens.expenses || {};

(function (screen) {
  'use strict';

  const store = window.App.store;
  const ui = window.App.ui;

  function render(container) {
    container.innerHTML = '';

    // 0. monthly backup reminder
    const banner = window.App.backup && window.App.backup.reminderBanner();
    if (banner) container.appendChild(banner);

    // 1. always-visible quick add
    const quickBox = document.createElement('div');
    container.appendChild(quickBox);
    ui.quickAdd(quickBox, 'e');

    // 2. "Регулярные платежи" entry row
    const recLink = document.createElement('button');
    recLink.type = 'button';
    recLink.className = 'rec-link-card';
    const recLabel = document.createElement('span');
    recLabel.className = 'rec-link-label';
    recLabel.textContent = '↻ Регулярные платежи';
    const recRight = document.createElement('span');
    recRight.className = 'rec-link-right';
    const recCount = document.createElement('span');
    recCount.className = 'rec-link-count';
    recCount.textContent = String(store.getRecs().filter(function (r) { return !r.to; }).length);
    const recChevron = document.createElement('span');
    recChevron.className = 'rec-link-chevron';
    recChevron.textContent = '›';
    recRight.appendChild(recCount);
    recRight.appendChild(recChevron);
    recLink.appendChild(recLabel);
    recLink.appendChild(recRight);
    recLink.addEventListener('click', function () {
      window.App.screens.recurring.open();
    });
    container.appendChild(recLink);

    // 3. "Последние" list
    const recentHead = document.createElement('div');
    recentHead.className = 'recent-head';
    recentHead.textContent = 'Последние';
    container.appendChild(recentHead);

    const listBox = document.createElement('div');
    container.appendChild(listBox);
    ui.recentList(listBox, 'e', 20);
  }

  screen.render = render;
})(window.App.screens.expenses);
