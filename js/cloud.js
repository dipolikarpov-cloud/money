/* ExpenseTracker — App.cloud: automatic copy of all data to a private GitHub repo (data.json).
   The phone stays the main storage; the cloud copy is overwritten after changes and every
   version stays in the repo's commit history. Settings are kept only on this device. */
window.App = window.App || {};
window.App.cloud = window.App.cloud || {};

(function (cloud) {
  'use strict';

  const KEY = 'et.cloud';            // { repo, token, sha, lastSync, error, pending }
  const FILE = 'data.json';
  const API = 'https://api.github.com';
  const DEBOUNCE_MS = 20000;

  let timer = null;
  let busy = false;

  function cfg() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function setCfg(patch) {
    const next = Object.assign(cfg(), patch);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* ignore */ }
    return next;
  }

  // "owner/repo", "https://github.com/owner/repo(.git)" -> "owner/repo" or null
  function normalizeRepo(input) {
    const s = String(input || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
    return /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(s) ? s : null;
  }

  // UTF-8 safe base64 (Cyrillic notes)
  function toBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  function isConnected() { const c = cfg(); return !!(c.repo && c.token); }

  function request(method, path, body, accept) {
    const c = cfg();
    return fetch(API + '/repos/' + c.repo + '/contents/' + FILE + (method === 'GET' ? '?t=' + Date.now() : ''), {
      method: method,
      cache: 'no-store',
      headers: {
        'Authorization': 'Bearer ' + c.token,
        'Accept': accept || 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: body ? JSON.stringify(body) : undefined
    });
  }

  function explain(status) {
    if (status === 401) return 'Ключ доступа неверный или истёк.';
    if (status === 403) return 'У ключа нет права записи (Contents: Read and write).';
    if (status === 404) return 'Репозиторий не найден или ключ не даёт к нему доступа.';
    return 'Ошибка GitHub (' + status + ').';
  }

  // { exists, sha } of data.json
  function remoteInfo() {
    return request('GET').then(function (res) {
      if (res.status === 404) {
        // 404 is also returned for a wrong repo/token — check the repo itself
        return fetch(API + '/repos/' + cfg().repo, { headers: { 'Authorization': 'Bearer ' + cfg().token } })
          .then(function (r) {
            if (!r.ok) throw new Error(explain(r.status));
            return { exists: false, sha: null };
          });
      }
      if (!res.ok) throw new Error(explain(res.status));
      return res.json().then(function (j) { return { exists: true, sha: j.sha }; });
    });
  }

  function upload() {
    if (!isConnected() || busy) return Promise.resolve(false);
    if (!navigator.onLine) { setCfg({ pending: true }); return Promise.resolve(false); }
    busy = true;
    const text = window.App.backup.buildJSON(window.App.store.load(), new Date().toISOString());
    const stamp = new Date().toLocaleString('ru-RU');
    function put(sha) {
      const body = { message: 'Копия данных ' + stamp, content: toBase64(text) };
      if (sha) body.sha = sha;
      return request('PUT', null, body);
    }
    return put(cfg().sha).then(function (res) {
      if (res.status === 409 || res.status === 422) {
        // our sha is stale (or file appeared): the phone is the main copy — take the new sha and overwrite
        return remoteInfo().then(function (info) { return put(info.sha); });
      }
      return res;
    }).then(function (res) {
      if (!res.ok) throw new Error(explain(res.status));
      return res.json();
    }).then(function (j) {
      const today = window.App.util.today();
      setCfg({ sha: j.content && j.content.sha, lastSync: new Date().toISOString(), error: null, pending: false });
      try { localStorage.setItem('et.backupAt', today); } catch (e) { /* ignore */ }
      return true;
    }).catch(function (err) {
      setCfg({ error: err.message || 'Нет связи с GitHub', pending: true });
      return false;
    }).finally(function () { busy = false; });
  }

  function download() {
    return request('GET', null, null, 'application/vnd.github.raw+json').then(function (res) {
      if (res.status === 404) throw new Error('В облаке пока нет копии.');
      if (!res.ok) throw new Error(explain(res.status));
      return res.text();
    });
  }

  function schedule() {
    if (!isConnected()) return;
    setCfg({ pending: true });
    clearTimeout(timer);
    timer = setTimeout(upload, DEBOUNCE_MS);
  }

  function flush() {
    if (!isConnected() || !cfg().pending) return;
    clearTimeout(timer);
    upload();
  }

  // connect: check access; if the cloud has data and the phone is empty, offer to load it
  function connect(repoInput, token) {
    const repo = normalizeRepo(repoInput);
    if (!repo) return Promise.reject(new Error('Укажите репозиторий в виде логин/название, например dipolikarpov-cloud/money-data.'));
    if (!String(token || '').trim()) return Promise.reject(new Error('Вставьте ключ доступа.'));
    setCfg({ repo: repo, token: String(token).trim(), sha: null, error: null });
    return remoteInfo().then(function (info) {
      setCfg({ sha: info.sha });
      const local = window.App.store.load();
      if (info.exists && local.tx.length === 0) return 'cloud-has-data';
      return upload().then(function (ok) {
        if (!ok) throw new Error(cfg().error || 'Не удалось отправить копию.');
        return 'uploaded';
      });
    }).catch(function (err) {
      setCfg({ token: null, sha: null });
      throw err;
    });
  }

  function disconnect() {
    clearTimeout(timer);
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }

  function restoreFromCloud() {
    const ui = window.App.ui;
    return download().then(function (text) {
      window.App.backup.confirmRestore(text);
    }).catch(function (err) {
      ui.openSheet({ title: 'Не получилось', content: err.message, actions: [{ label: 'Понятно', style: 'primary' }] });
    });
  }

  function status() {
    const c = cfg();
    return { connected: isConnected(), repo: c.repo || '', lastSync: c.lastSync || null, error: c.error || null, pending: !!c.pending };
  }

  function start() {
    window.App.store.onChange(schedule);
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flush();
    });
    if (isConnected()) {
      if (cfg().pending) setTimeout(upload, 3000);
    }
  }

  cloud.normalizeRepo = normalizeRepo;
  cloud.toBase64 = toBase64;
  cloud.connect = connect;
  cloud.disconnect = disconnect;
  cloud.upload = upload;
  cloud.restoreFromCloud = restoreFromCloud;
  cloud.status = status;
  cloud.start = start;
})(window.App.cloud);
