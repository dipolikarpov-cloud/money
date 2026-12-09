/* ExpenseTracker — App.util: dates, money, id, formatting */
window.App = window.App || {};
window.App.util = window.App.util || {};

(function (u) {
  'use strict';

  // "YYYY-MM-DD" -> Date at local midnight
  function parseDate(s) {
    const p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  // Date -> "YYYY-MM-DD"
  function fmtDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  // local today as "YYYY-MM-DD" (no UTC shift)
  function today() {
    return fmtDate(new Date());
  }

  function addDays(dateStr, n) {
    const d = parseDate(dateStr);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }

  // add n months, clamp day to end of month
  function addMonths(dateStr, n) {
    const d = parseDate(dateStr);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const last = daysInMonth(d.getFullYear(), d.getMonth() + 1);
    d.setDate(Math.min(day, last));
    return fmtDate(d);
  }

  // Monday of the week containing dateStr
  function startOfWeek(dateStr) {
    const d = parseDate(dateStr);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return fmtDate(d);
  }

  // month: 1..12
  function daysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  // CBR rates effective 2026-12-09, RUB per unit scaled by 10000.
  // https://www.cbr.ru/currency_base/daily/?UniDbQuery.Posted=True&UniDbQuery.To=09.12.2026
  const currencies = [
    { code: 'RUB', name: 'Российский рубль', symbol: '₽', rate: 10000 },
    { code: 'USD', name: 'Доллар США', symbol: '$', rate: 837995 },
    { code: 'EUR', name: 'Евро', symbol: '€', rate: 910482 }
  ];

  function currency() {
    const code = window.App.store.load().cur;
    return currencies.find(function (item) { return item.code === code; }) || currencies[0];
  }

  function scaleMoney(value, numerator, denominator) {
    if (!Number.isSafeInteger(value)) return null;
    const product = BigInt(Math.abs(value)) * BigInt(numerator);
    const divisor = BigInt(denominator);
    const rounded = (product + divisor / 2n) / divisor;
    if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return (value < 0 ? -1 : 1) * Number(rounded);
  }

  function toBaseMoney(minorUnits) {
    return scaleMoney(minorUnits, currency().rate, 10000);
  }

  function fromBaseMoney(kopecks) {
    return scaleMoney(kopecks, 10000, currency().rate);
  }

  function displayMoney(kopecks) {
    return formatMoney(fromBaseMoney(kopecks), currency().symbol);
  }

  function moneyInput(kopecks) {
    return formatMoney(fromBaseMoney(kopecks), '').trim().replace(/ /g, '').replace('−', '-');
  }

  // kopecks -> "1 250,50 ₽" (kopecks hidden when 00)
  function formatMoney(kopecks, symbol = '₽') {
    const neg = kopecks < 0;
    const abs = Math.round(Math.abs(kopecks));
    const rub = Math.floor(abs / 100);
    const kop = abs % 100;
    const rubStr = String(rub).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    let out = rubStr;
    if (kop > 0) out += ',' + String(kop).padStart(2, '0');
    if (symbol) out += ' ' + symbol;
    return (neg ? '−' : '') + out;
  }

  // "1250,5" -> 125050 (kopecks); null on invalid
  function parseMoney(str) {
    const normalized = String(str).replace(/\s+/g, '');
    const parts = /^([+-]?)(\d*)(?:[,.](\d{0,2}))?$/.exec(normalized);
    if (!parts || !(parts[2] || parts[3])) return null;
    const kopecks = Number(parts[1] + parts[2] + (parts[3] || '').padEnd(2, '0'));
    return Number.isSafeInteger(kopecks) ? kopecks : null;
  }

  // base36 id from a counter value
  function newId(n) {
    const num = typeof n === 'number' && n >= 0 ? Math.floor(n) : 0;
    return num.toString(36);
  }

  u.currencies = currencies;
  u.currency = currency;
  u.toBaseMoney = toBaseMoney;
  u.fromBaseMoney = fromBaseMoney;
  u.displayMoney = displayMoney;
  u.moneyInput = moneyInput;
  u.parseDate = parseDate;
  u.fmtDate = fmtDate;
  u.today = today;
  u.addDays = addDays;
  u.addMonths = addMonths;
  u.startOfWeek = startOfWeek;
  u.daysInMonth = daysInMonth;
  u.formatMoney = formatMoney;
  u.parseMoney = parseMoney;
  u.newId = newId;
})(window.App.util);
