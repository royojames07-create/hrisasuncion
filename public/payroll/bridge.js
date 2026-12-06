/* HRIS bridge for the payroll app.
   The payroll app was written for a page database (db.doc(path).onSnapshot/set/update, db.collection(...)).
   This bridge gives it the same interface on top of the HRIS:
   - employees come from the HRIS employee records (salaried statuses), with payroll-only data (PERA, order,
     fixed contributions, recurring and scheduled deductions) kept in the "payrollemps" collection;
   - offices come from the HRIS office list, with payroll-only data (heads, approvers, order) kept with the setup;
   - setup, deduction types and payroll periods are kept in the "payroll" and "payrollperiods" collections. */
(function () {
  'use strict';
  var HRIS = (window.parent && window.parent !== window && window.parent.__HRIS__) || { employees: [], settings: {} };
  var SALARIED = { 'REGULAR - PERMANENT': 'Permanent', CASUAL: 'Casual', TEMPORARY: 'Temporary', COTERMINOUS: 'Coterminous', ELECTIVE: 'Elective' };
  // fields owned by the HRIS employee record; the payroll keeps only its own data
  var HRIS_KEYS = ['name', 'position', 'dept', 'status', 'sg', 'step', 'rate', 'tin', 'gsisBp', 'hdmfId', 'phicId'];

  function api(method, url, body) {
    return fetch(url, { method: method, cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (r.status === 404 && method === 'GET') return null; if (!r.ok) { var e = new Error('HTTP ' + r.status); e.code = r.status === 401 ? 'invalid_argument' : 'unavailable'; throw e; } return r.json(); });
  }
  var clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };
  function merge(t, s) { // deep merge; null removes a key
    for (var k in s) { var v = s[k];
      if (v === null) { delete t[k]; continue; }
      if (v && typeof v === 'object' && !Array.isArray(v)) { if (!t[k] || typeof t[k] !== 'object' || Array.isArray(t[k])) t[k] = {}; merge(t[k], v); }
      else t[k] = v; }
    return t;
  }
  function route(path) { // -> [collection, id]
    var p = path.split('/');
    if (p[0] === 'config') return ['payroll', p[1]];
    if (p[0] === 'periods') return ['payrollperiods', p[1]];
    if (p[0] === 'employees') return ['payrollemps', p[1]];
    throw new Error('Unknown path ' + path);
  }

  var cache = {}, listeners = {}, extras = null, empListeners = [];
  var r2 = function (x) { return Math.round((+x || 0) * 100) / 100; };

  // ---- offices: HRIS list + payroll extras ----
  function departments(stored) {
    var ext = {}; ((stored && stored.list) || []).forEach(function (d) { ext[d.code] = d; });
    var hidden = (stored && stored.hidden) || []; // offices deleted from the payroll
    var offices = ((HRIS.settings && HRIS.settings.offices) || []).filter(function (o) { return hidden.indexOf(o.code) < 0; });
    var list = offices.map(function (o, i) { var x = ext[o.code] || {}; delete ext[o.code]; return Object.assign({ order: i + 1 }, x, { code: o.code, name: x.name || o.name }); });
    Object.keys(ext).forEach(function (k) { if (hidden.indexOf(k) < 0) list.push(ext[k]); });
    return { list: list, hidden: hidden };
  }
  // ---- employees: HRIS salaried employees + payroll extras ----
  function employee(e, x) {
    x = x || {};
    var monthly = r2((+String(e.actualSalary || '').replace(/,/g, '') || 0) / 12);
    var active = (e.status || 'Active') === 'Active' && x.active !== false;
    return Object.assign({ seq: 999, section: '', pera: 2000, recurring: {}, overrides: {}, schedule: {}, claims: {} }, x, {
      id: e.id, name: e.name, position: e.position || '', dept: e.office || '', status: SALARIED[e.employmentStatus] || e.employmentStatus,
      sg: e.sg || '', step: e.step || '', rate: monthly, tin: e.tin || '', gsisBp: e.gsis || '', hdmfId: e.pagibig || '', phicId: e.philhealth || '', active: active,
    });
  }
  function loadExtras() {
    if (extras) return Promise.resolve(extras);
    return api('GET', '/api/data/payrollemps').then(function (rows) { extras = {}; (rows || []).forEach(function (r) { var id = r.id; delete r.id; extras[id] = r; }); return extras; });
  }
  function empSnapshot() {
    var docs = (HRIS.employees || []).filter(function (e) { return SALARIED[e.employmentStatus]; })
      .map(function (e) { var d = employee(e, extras[e.id]); return { id: e.id, data: function () { return clone(d); } }; });
    return { docs: docs };
  }
  function notifyEmps() { var s = empSnapshot(); empListeners.forEach(function (cb) { try { cb(s); } catch (err) { console.error(err); } }); }

  function load(path) {
    if (cache[path] !== undefined) return Promise.resolve(cache[path]);
    var c = route(path);
    if (c[0] === 'payrollemps') return loadExtras().then(function (x) { cache[path] = x[c[1]] || null; return cache[path]; });
    return api('GET', '/api/data/' + c[0] + '/' + encodeURIComponent(c[1])).then(function (r) { if (r) delete r.id; cache[path] = r || null; return cache[path]; });
  }
  function view(path, data) {
    if (path === 'config/departments') return departments(data);
    return data;
  }
  function snap(path) { var d = view(path, cache[path]); return { exists: d != null, id: path.split('/')[1], data: function () { return clone(d); } }; }
  function notify(path) { (listeners[path] || []).forEach(function (cb) { try { cb(snap(path)); } catch (err) { console.error(err); } }); }

  var chain = {};
  function save(path, data) {
    var c = route(path), body = clone(data);
    if (c[0] === 'payrollemps') HRIS_KEYS.concat(['id', '_new']).forEach(function (k) { delete body[k]; });
    cache[path] = body;
    if (c[0] === 'payrollemps') { extras[c[1]] = body; notifyEmps(); }
    notify(path);
    var p = (chain[path] || Promise.resolve()).then(function () { return api('PUT', '/api/data/' + c[0] + '/' + encodeURIComponent(c[1]), { data: body }); });
    chain[path] = p.catch(function () {});
    return p;
  }

  var db = {
    doc: function (path) {
      return {
        onSnapshot: function (cb, onErr) {
          (listeners[path] = listeners[path] || []).push(cb);
          load(path).then(function () { cb(snap(path)); }, function (e) { onErr && onErr(e); });
          return function () { listeners[path] = (listeners[path] || []).filter(function (f) { return f !== cb; }); };
        },
        set: function (data) { return load(path).catch(function () {}).then(function () { return save(path, data); }); },
        update: function (patch) { return load(path).then(function (cur) { return save(path, merge(clone(cur) || {}, clone(patch))); }); },
        get: function () { return load(path).then(function () { return snap(path); }); },
      };
    },
    collection: function (name) {
      if (name !== 'employees') throw new Error('Unknown collection ' + name);
      return { onSnapshot: function (cb, onErr) { empListeners.push(cb); loadExtras().then(function () { cb(empSnapshot()); }, function (e) { onErr && onErr(e); }); return function () {}; } };
    },
  };

  // Printable reports open in a new window (print dialog appears); other files download.
  var downloads = {
    save: function (o) {
      var name = o.filename || 'file', data = o.data;
      if (/\.html?$/i.test(name) && typeof data === 'string') {
        var w = window.open('', '_blank');
        if (w) { w.document.open(); w.document.write(data); w.document.close(); return Promise.resolve(); }
      }
      var blob = data instanceof Blob ? data : new Blob([data], { type: /\.csv$/i.test(name) ? 'text/csv' : /\.json$/i.test(name) ? 'application/json' : 'text/html' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return Promise.resolve();
    },
  };

  window.claude = { use: function (k) { return Promise.resolve(k === 'db' ? db : k === 'downloads' ? downloads : k === 'user' ? { can: function () { return Promise.resolve(true); } } : null); } };
  window.__PAYROLL_HRIS_KEYS__ = HRIS_KEYS;
  // Active employees for picking office heads: name as signed (JUAN D. DELA CRUZ, JR.) and position title
  function signName(e) {
    var last = String(e.cscLast || '').trim(), first = String(e.cscFirst || '').trim(), mid = String(e.cscMiddle || '').trim();
    if (!last) {
      var parts = String(e.name || '').split(','), rest = (parts.slice(1).join(' ') || '').trim().split(/\s+/).filter(Boolean);
      last = parts[0].trim();
      if (rest.length > 1) { mid = rest.pop(); }
      first = rest.join(' ');
    }
    var ext = '', m = first.match(/\s+(JR\.?|SR\.?|II|III|IV|V|VI|VII)$/i);
    if (m) { ext = m[1].toUpperCase().replace(/^(JR|SR)$/, '$1.'); first = first.slice(0, m.index); }
    var mi = mid ? mid.replace(/\./g, '').charAt(0) + '. ' : '';
    return (first + ' ' + mi + last + (ext ? ', ' + ext : '')).replace(/\s+/g, ' ').trim().toUpperCase();
  }
  window.__HRIS_PEOPLE__ = (HRIS.employees || []).filter(function (e) { return (e.status || 'Active') === 'Active'; })
    .map(function (e) { return { name: signName(e), position: e.position || '' }; })
    .sort(function (a, b) { return a.name.localeCompare(b.name); });
})();
