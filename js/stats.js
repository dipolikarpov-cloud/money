/* ExpenseTracker — date periods and statistics in base currency. */
window.App = window.App || {};
window.App.stats = window.App.stats || {};

(function (stats) {
  'use strict';

  const util = window.App.util;
  const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const shortMonths = ['янв.', 'фев.', 'мар.', 'апр.', 'мая', 'июн.',
    'июл.', 'авг.', 'сен.', 'окт.', 'ноя.', 'дек.'];

  function monthStart(date) { return date.slice(0, 7) + '-01'; }
  function monthEnd(date) { return util.addDays(util.addMonths(monthStart(date), 1), -1); }
  function shortDate(date) {
    const d = util.parseDate(date);
    return d.getDate() + ' ' + shortMonths[d.getMonth()];
  }

  function periodRange(kind, anchor) {
    let from, to, label;
    const d = util.parseDate(anchor);
    if (kind === 'week' || kind === 'Н') {
      from = util.startOfWeek(anchor);
      to = util.addDays(from, 6);
      const startYear = from.slice(0, 4);
      const endYear = to.slice(0, 4);
      const sameMonth = from.slice(0, 7) === to.slice(0, 7);
      const startLabel = sameMonth ? String(util.parseDate(from).getDate()) : shortDate(from);
      label = startLabel + (startYear === endYear ? '' : ' ' + startYear) + ' – ' + shortDate(to) + ' ' + endYear;
    } else if (kind === 'month' || kind === 'М') {
      from = monthStart(anchor);
      to = monthEnd(anchor);
      label = months[d.getMonth()] + ' ' + d.getFullYear();
    } else if (kind === 'sixMonths' || kind === '6М') {
      to = monthEnd(anchor);
      from = util.addMonths(monthStart(anchor), -5);
      const start = util.parseDate(from);
      const startYear = start.getFullYear();
      const endYear = d.getFullYear();
      label = months[start.getMonth()] + (startYear === endYear ? '' : ' ' + startYear) +
        ' – ' + months[d.getMonth()] + ' ' + endYear;
    } else if (kind === 'year' || kind === 'Г') {
      from = anchor.slice(0, 4) + '-01-01';
      to = anchor.slice(0, 4) + '-12-31';
      label = anchor.slice(0, 4);
    } else {
      throw new Error('Unknown period');
    }
    return { from: from, to: to, label: label };
  }

  function shiftPeriod(kind, anchor, direction) {
    if (kind === 'week' || kind === 'Н') return util.addDays(anchor, direction * 7);
    if (kind === 'month' || kind === 'М') return util.addMonths(anchor, direction);
    if (kind === 'sixMonths' || kind === '6М') return util.addMonths(anchor, direction * 6);
    if (kind === 'year' || kind === 'Г') return util.addMonths(anchor, direction * 12);
    throw new Error('Unknown period');
  }

  function buckets(txs, kind, range) {
    const result = [];
    let cursor = range.from;
    while (cursor <= range.to) {
      let end, label;
      if (kind === 'year' || kind === 'Г') {
        end = monthEnd(cursor);
        label = shortMonths[util.parseDate(cursor).getMonth()];
      } else if (kind === 'sixMonths' || kind === '6М') {
        end = util.addDays(util.startOfWeek(cursor), 6);
        label = shortDate(cursor);
      } else {
        end = cursor;
        label = String(util.parseDate(cursor).getDate());
      }
      if (end > range.to) end = range.to;
      result.push({ label: label, from: cursor, to: end, total: 0, byCat: {} });
      cursor = util.addDays(end, 1);
    }
    txs.forEach(function (tx) {
      if (tx.d < range.from || tx.d > range.to) return;
      const bucket = result.find(function (item) { return tx.d >= item.from && tx.d <= item.to; });
      bucket.total += tx.a;
      bucket.byCat[tx.c] = (bucket.byCat[tx.c] || 0) + tx.a;
    });
    return result;
  }

  function dayNumber(date) {
    const parts = date.split('-').map(Number);
    return Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000;
  }

  function comparableRange(kind, anchor, today) {
    const current = periodRange(kind, anchor);
    const previous = periodRange(kind, shiftPeriod(kind, anchor, -1));
    if (today < current.from || today > current.to) {
      return { from: previous.from, to: previous.to };
    }
    const elapsedOffset = dayNumber(today) - dayNumber(current.from);
    const cutoff = util.addDays(previous.from, elapsedOffset);
    return { from: previous.from, to: cutoff < previous.to ? cutoff : previous.to };
  }

  function summary(txs, range, today) {
    const sums = {};
    let total = 0;
    txs.forEach(function (tx) {
      if (tx.d < range.from || tx.d > range.to) return;
      total += tx.a;
      sums[tx.c] = (sums[tx.c] || 0) + tx.a;
    });
    const end = today < range.to ? today : range.to;
    const days = Math.max(0, dayNumber(end) - dayNumber(range.from) + 1);
    const perDay = days ? total / days : 0;
    const byCat = Object.keys(sums).map(function (id) {
      return { c: id, sum: sums[id], pct: total ? sums[id] / total * 100 : 0 };
    }).sort(function (a, b) { return b.sum - a.sum; });
    return { total: total, perDay: perDay, perWeek: perDay * 7,
      perMonth: perDay * (365.2425 / 12), byCat: byCat };
  }

  function compare(cur, prev) {
    const diff = cur - prev;
    return { diff: diff, pct: prev === 0 ? null : diff / Math.abs(prev) * 100 };
  }

  stats.periodRange = periodRange;
  stats.shiftPeriod = shiftPeriod;
  stats.comparableRange = comparableRange;
  stats.buckets = buckets;
  stats.summary = summary;
  stats.compare = compare;
})(window.App.stats);
