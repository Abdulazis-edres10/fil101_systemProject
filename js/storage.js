/* =========================================================================
   LAYAG — Storage layer (localStorage persistence + seeding)
   ========================================================================= */
(function (S) {
  'use strict';

  const PREFIX = 'layag_';
  const KEYS = {
    version: 'version',
    users: 'users',
    session: 'session',
    vocab: 'vocab',
    culture: 'culture',
    history: 'history',
    timeline: 'timeline',
    contributions: 'contributions',
    analytics: 'analytics'
  };

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      console.warn('LAYAG: could not read', key, e);
      return fallback;
    }
  }

  /** Writes a value; throws a friendly Error when storage is full. */
  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      const full = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
      throw new Error(full
        ? 'Browser storage is full. Try a smaller image or remove some entries.'
        : 'Could not save data to browser storage.');
    }
  }

  function remove(key) { localStorage.removeItem(PREFIX + key); }

  /* ---------- Generic collection helpers ---------- */
  const COLLECTION_PREFIX = { vocab: 'voc', culture: 'cul', history: 'his', timeline: 'tl', contributions: 'con', users: 'usr' };

  function all(name) { return read(name, []); }
  function byId(name, id) { return all(name).find(x => x.id === id) || null; }

  function insert(name, item) {
    const list = all(name);
    const now = new Date().toISOString();
    const rec = Object.assign({ id: uid(COLLECTION_PREFIX[name]), createdAt: now, updatedAt: now }, item);
    list.unshift(rec);
    write(name, list);
    return rec;
  }

  function update(name, id, patch) {
    const list = all(name);
    const i = list.findIndex(x => x.id === id);
    if (i < 0) throw new Error('Record not found.');
    list[i] = Object.assign({}, list[i], patch, { id, updatedAt: new Date().toISOString() });
    write(name, list);
    return list[i];
  }

  function destroy(name, id) {
    write(name, all(name).filter(x => x.id !== id));
  }

  /* ---------- Analytics ---------- */
  const DAY_MS = 864e5;
  const dayKey = value => new Date(value).toISOString().slice(0, 10);

  function analytics() {
    const a = read(KEYS.analytics, { logins: [], visits: {} });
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
    ensureDailyVisits(a);
    a.visits[section] = (a.visits[section] || 0) + 1;
    const key = dayKey(Date.now());
    a.dailyVisits[key] = a.dailyVisits[key] || {};
    let row = a.dailyVisits[key][section] || { admin: 0, visitor: 0 };
    if (typeof row === 'number') row = { admin: 0, visitor: row };
    row[kind === 'admin' ? 'admin' : 'visitor'] = (row[kind === 'admin' ? 'admin' : 'visitor'] || 0) + 1;
    a.dailyVisits[key][section] = row;
    try { write(KEYS.analytics, a); } catch (e) { /* best-effort */ }
  }

  /* ---------- Seeding ---------- */
  async function seed() {
    const now = Date.now();
    // Stagger timestamps so seed order is stable when sorted by createdAt.
    const stamp = (list, pre) => list.map((x, i) => Object.assign({
      id: pre + '_seed' + (i + 1),
      createdAt: new Date(now - i * 1000).toISOString(),
      updatedAt: new Date(now - i * 1000).toISOString(),
      source: x.source || 'LAYAG seed data — verify with Sama Dilaut community sources'
    }, x));

    write(KEYS.vocab, stamp(S.SEED.vocab, 'voc'));
    write(KEYS.culture, stamp(S.SEED.culture, 'cul'));
    write(KEYS.history, stamp(S.SEED.history, 'his'));
    write(KEYS.timeline, stamp(S.SEED.timeline, 'tl'));

    const users = [];
    for (let i = 0; i < S.SEED.users.length; i++) {
      const u = S.SEED.users[i];
      const salt = S.Auth.makeSalt();
      users.push({
        id: 'usr_seed' + (i + 1),
        name: u.name, email: u.email, role: u.role, status: 'active',
        bio: u.bio, affiliation: u.affiliation,
        salt, passwordHash: await S.Auth.hash(u.password, salt),
        createdAt: new Date(now - i * 1000).toISOString()
      });
    }
    write(KEYS.users, users);

    // One sample contribution so the review queue isn't empty on first run.
    write(KEYS.contributions, [{
      id: 'con_seed1', userId: 'usr_seed2', type: 'vocabulary', status: 'Pending',
      title: 'Lepa', category: 'Objects & Tools',
      payload: { filipino: 'tradisyonal na bangkang-bahay', english: 'traditional houseboat', pos: 'Noun',
        meaning: 'Traditional Sama Dilaut houseboat used for living and sailing across the sea.', usage: 'Submitted as a sample — needs verification.' },
      source: 'Demo submission — please verify with a Sinama speaker.',
      image: '', createdAt: new Date(now - 3600e3).toISOString(), updatedAt: new Date(now - 3600e3).toISOString()
    }]);

    write(KEYS.analytics, { logins: [], visits: {}, dailyVisits: {} });
    remove(KEYS.session);
    write(KEYS.version, S.SEED_VERSION);
  }

  async function init() {
    if (read(KEYS.version, null) !== S.SEED_VERSION || !read(KEYS.users, null)) {
      await seed();
    }
  }

  async function resetAll() {
    Object.values(KEYS).forEach(remove);
    await seed();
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

  S.Store = { KEYS, uid, read, write, remove, all, byId, insert, update, destroy,
    analytics, recordLogin, recordVisit, init, resetAll, getTheme, setTheme };
})(window.LAYAG);
