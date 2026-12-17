/* =========================================================================
   LAYAG — Storage layer
   Shared data lives in Supabase. Everything is loaded into an in-memory
   cache at startup so views can read synchronously; writes update the cache
   immediately and are sent to Supabase in the background.
   Analytics and theme stay in this browser's localStorage.
   ========================================================================= */
(function (S) {
  'use strict';

  const PREFIX = 'layag_';
  const KEYS = { analytics: 'analytics' };

  const TABLE = {
    vocab: 'vocab', culture: 'culture', history: 'history', timeline: 'timeline',
    contributions: 'contributions', users: 'profiles'
  };
  const PRIVATE = ['contributions', 'users'];
  const cache = { vocab: [], culture: [], history: [], timeline: [], contributions: [], users: [] };
  let totalUsers = 0;
  let db = null;

  function client() {
    if (!db) {
      const cfg = S.CONFIG || {};
      if (!window.supabase || !/^https:\/\//.test(cfg.supabaseUrl || '')) {
        throw new Error('Supabase is not configured.');
      }
      // PKCE keeps recovery codes in the query string instead of the hash,
      // so they do not collide with the app's #/ hash routing.
      db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { flowType: 'pkce' } });
    }
    return db;
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Local (per-browser) storage ---------- */
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      throw new Error('Could not save data to browser storage.');
    }
  }

  function remove(key) { try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ } }

  /* ---------- Row mapping ---------- */
  function fromRow(name, row) {
    const rec = Object.assign({}, row.data, { id: row.id });
    if (name === 'users') { rec.role = row.role; rec.status = row.status; }
    if (name === 'contributions') { rec.userId = row.user_id; rec.status = row.status; }
    return rec;
  }

  function toRow(name, rec) {
    const { id, ...data } = rec;
    if (name === 'users') {
      const { role, status, ...rest } = data;
      return { id, role, status, data: rest };
    }
    if (name === 'contributions') {
      const { userId, status, ...rest } = data;
      return { id, user_id: userId, status, data: rest, created_at: rec.createdAt };
    }
    return { id, data, created_at: rec.createdAt };
  }

  /* ---------- Loading ---------- */
  async function loadAll() {
    const c = client();
    const { data: auth } = await c.auth.getSession();
    const names = Object.keys(TABLE).filter(n => (auth && auth.session) || !PRIVATE.includes(n));
    if (!(auth && auth.session)) clearPrivate();
    const results = await Promise.all(names.map(n =>
      c.from(TABLE[n]).select('*').order('created_at', { ascending: false })));
    results.forEach((res, i) => {
      if (res.error) throw new Error(res.error.message);
      cache[names[i]] = res.data.map(row => fromRow(names[i], row));
    });
    const count = await c.rpc('user_count');
    totalUsers = count.error ? cache.users.length : count.data;
  }

  function clearPrivate() { PRIVATE.forEach(n => { cache[n] = []; }); }

  /* ---------- Background sync ---------- */
  function reportSyncError(err) {
    console.error('LAYAG: could not save to Supabase', err);
    const msg = 'Could not save to the server: ' + ((err && err.message) || err) + '. Please reload and try again.';
    if (S.UI && S.UI.toast) S.UI.toast(msg, 'error');
  }

  // Writes run one after another so an insert always lands before a
  // follow-up update of the same row.
  let queue = Promise.resolve();
  function sync(task) {
    queue = queue
      .then(task)
      .then(res => { if (res && res.error) reportSyncError(res.error); }, reportSyncError);
  }

  function flush() { return queue; }

  /* ---------- Images → Supabase Storage ---------- */
  // Uploaded pictures arrive as data: URLs. Storing those inside rows made
  // every page load download megabytes, so they go to Storage and the row
  // keeps only the public URL.
  const BUCKET = 'images';
  const IMAGE_FIELDS = ['image', 'avatar'];
  const isDataUrl = v => typeof v === 'string' && v.startsWith('data:image/');

  async function uploadDataUrl(dataUrl, prefix) {
    const blob = await (await fetch(dataUrl)).blob();
    const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    const path = `${prefix}-${Date.now().toString(36)}.${ext}`;
    const bucket = client().storage.from(BUCKET);
    const { error } = await bucket.upload(path, blob, { contentType: blob.type });
    if (error) throw new Error(error.message);
    return bucket.getPublicUrl(path).data.publicUrl;
  }

  async function uploadImages(name, rec) {
    for (const field of IMAGE_FIELDS) {
      if (isDataUrl(rec[field])) rec[field] = await uploadDataUrl(rec[field], `${name}/${rec.id}`);
    }
  }

  /* ---------- Collection helpers ---------- */
  const COLLECTION_PREFIX = { vocab: 'voc', culture: 'cul', history: 'his', timeline: 'tl', contributions: 'con' };

  function all(name) { return cache[name].slice(); }
  function byId(name, id) { return cache[name].find(x => x.id === id) || null; }

  function insert(name, item) {
    const now = new Date().toISOString();
    const rec = Object.assign({ id: uid(COLLECTION_PREFIX[name]), createdAt: now, updatedAt: now }, item);
    cache[name].unshift(rec);
    sync(async () => {
      await uploadImages(name, rec);
      return client().from(TABLE[name]).insert(toRow(name, rec));
    });
    return rec;
  }

  function update(name, id, patch) {
    const list = cache[name];
    const i = list.findIndex(x => x.id === id);
    if (i < 0) throw new Error('Record not found.');
    const rec = list[i] = Object.assign({}, list[i], patch, { id, updatedAt: new Date().toISOString() });
    sync(async () => {
      await uploadImages(name, rec);
      const row = toRow(name, rec);
      delete row.created_at;
      return client().from(TABLE[name]).update(row).eq('id', id);
    });
    return rec;
  }

  function destroy(name, id) {
    cache[name] = cache[name].filter(x => x.id !== id);
    sync(() => client().from(TABLE[name]).delete().eq('id', id));
  }

  function userCount() { return Math.max(totalUsers, cache.users.length); }

  /* ---------- Analytics (per browser) ---------- */
  const DAY_MS = 864e5;
  const dayKey = value => new Date(value).toISOString().slice(0, 10);

  function analytics() {
    const a = read(KEYS.analytics, { logins: [], visits: {} });
    a.logins = a.logins || [];
    a.visits = a.visits || {};
    a.dailyVisits = a.dailyVisits || {};
    ensureDailyVisits(a);
    return a;
  }

  // Older demo data only has lifetime visit totals. Spread those totals over
  // the last 14 days (weighted by login activity) so the daily chart is useful.
  function ensureDailyVisits(a) {
    a.dailyVisits = a.dailyVisits || {};
    if (Object.keys(a.dailyVisits).length || !Object.keys(a.visits || {}).length) return;
    const now = Date.now();
    const keys = [];
    const weights = [];
    for (let i = 13; i >= 0; i--) {
      const key = dayKey(now - i * DAY_MS);
      keys.push(key);
      weights.push(1 + (a.logins || []).filter(l => dayKey(l.at) === key).length * 2);
    }
    const totalWeight = weights.reduce((s, w) => s + w, 0);
    keys.forEach((key, i) => {
      const row = {};
      Object.entries(a.visits).forEach(([section, n]) => {
        row[section] = { admin: 0, visitor: Math.round(n * weights[i] / totalWeight) };
      });
      a.dailyVisits[key] = row;
    });
    try { write(KEYS.analytics, a); } catch (e) { /* best-effort */ }
  }

  function recordLogin(userId) {
    const a = analytics();
    a.logins.push({ userId, at: new Date().toISOString() });
    if (a.logins.length > 1000) a.logins = a.logins.slice(-1000);
    try { write(KEYS.analytics, a); } catch (e) { /* analytics is best-effort */ }
  }

  function recordVisit(section, kind) {
    const a = analytics();
    a.visits[section] = (a.visits[section] || 0) + 1;
    const key = dayKey(Date.now());
    a.dailyVisits[key] = a.dailyVisits[key] || {};
    let row = a.dailyVisits[key][section] || { admin: 0, visitor: 0 };
    if (typeof row === 'number') row = { admin: 0, visitor: row };
    row[kind === 'admin' ? 'admin' : 'visitor'] = (row[kind === 'admin' ? 'admin' : 'visitor'] || 0) + 1;
    a.dailyVisits[key][section] = row;
    try { write(KEYS.analytics, a); } catch (e) { /* best-effort */ }
  }

  /* ---------- Startup ---------- */
  async function init() {
    client();
    await S.Auth.restore();
    await loadAll();
  }

  /* ---------- Theme preference ---------- */
  const THEME_KEY = PREFIX + 'theme';

  function getTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) { /* ignore storage errors */ }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function setTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* best-effort */ }
    return next;
  }

  S.Store = { KEYS, uid, read, write, remove, client, loadAll, clearPrivate, flush, all, byId, insert, update, destroy,
    userCount, analytics, recordLogin, recordVisit, init, getTheme, setTheme };
})(window.LAYAG);
