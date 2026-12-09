/* ExpenseTracker — App.screens.income */
window.App = window.App || {};
window.App.screens = window.App.screens || {};
window.App.screens.income = window.App.screens.income || {};

(function (screen) {
  'use strict';

  const ui = window.App.ui;

  function render(container) {
    container.innerHTML = '';

    // 1. always-visible quick add
    const quickBox = document.createElement('div');
    container.appendChild(quickBox);
    ui.quickAdd(quickBox, 'i');

    // 2. "Последние" list (no recurring entry for income)
    const recentHead = document.createElement('div');
    recentHead.className = 'recent-head';
    recentHead.textContent = 'Последние';
    container.appendChild(recentHead);

    const listBox = document.createElement('div');
    container.appendChild(listBox);
    ui.recentList(listBox, 'i', 20);
  }

  screen.render = render;
})(window.App.screens.income);
