/* =========================================================================
   SKAMI — Authentication & session management
   NOTE: Client-side auth in localStorage is for demonstration only. It is
   not secure against anyone with access to the browser's dev tools.
   ========================================================================= */
(function (S) {
  'use strict';

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function makeSalt() {
    const bytes = new Uint8Array(12);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(bytes)
      : bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  /** SHA-256 via Web Crypto when available; FNV-1a based fallback otherwise
   *  (e.g. some browsers restrict crypto.subtle on file:// pages). */
  async function hash(password, salt) {
    const input = salt + ':' + password;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
        return 'sha256$' + Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
      } catch (e) { /* fall through */ }
    }
    let h = 0x811c9dc5, out = '';
    for (let round = 0; round < 4; round++) {
      for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i) + round;
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      out += h.toString(16).padStart(8, '0');
    }
    return 'fnv$' + out;
  }

  async function verify(password, user) {
    return (await hash(password, user.salt)) === user.passwordHash;
  }

  function findByEmail(email) {
    const e = String(email || '').trim().toLowerCase();
    return S.Store.all('users').find(u => u.email.toLowerCase() === e) || null;
  }

  async function register({ name, email, password, confirm, affiliation }) {
    name = String(name || '').trim();
    email = String(email || '').trim().toLowerCase();
    if (name.length < 2) throw new Error('Please enter your full name.');
    if (!EMAIL_RE.test(email)) throw new Error('Please enter a valid email address.');
    if (String(password || '').length < 6) throw new Error('Password must be at least 6 characters.');
    if (password !== confirm) throw new Error('Passwords do not match.');
    if (findByEmail(email)) throw new Error('An account with this email already exists.');

    const salt = makeSalt();
    const user = S.Store.insert('users', {
      name, email, role: 'user', status: 'active', bio: '', affiliation: String(affiliation || '').trim(),
      salt, passwordHash: await hash(password, salt)
    });
    startSession(user);
    return user;
  }

  async function login(email, password) {
    const user = findByEmail(email);
    if (!user || !(await verify(String(password || ''), user))) {
      throw new Error('Incorrect email or password.');
    }
    if (user.status === 'suspended') {
      throw new Error('This account is suspended. Please contact an administrator.');
    }
    startSession(user);
    return user;
  }

  function startSession(user) {
    S.Store.write(S.Store.KEYS.session, { userId: user.id, loginAt: new Date().toISOString() });
    S.Store.update('users', user.id, { lastLoginAt: new Date().toISOString() });
    S.Store.recordLogin(user.id);
  }

  function logout() { S.Store.remove(S.Store.KEYS.session); }

  /** Returns the logged-in user, or null. Ends the session if the account
   *  was deleted or suspended since login. */
  function current() {
    const sess = S.Store.read(S.Store.KEYS.session, null);
    if (!sess) return null;
    const user = S.Store.byId('users', sess.userId);
    if (!user || user.status === 'suspended') { logout(); return null; }
    return user;
  }

  async function changePassword(user, currentPw, nextPw) {
    if (!(await verify(currentPw, user))) throw new Error('Current password is incorrect.');
    if (String(nextPw || '').length < 6) throw new Error('New password must be at least 6 characters.');
    const salt = makeSalt();
    S.Store.update('users', user.id, { salt, passwordHash: await hash(nextPw, salt) });
  }

  /** Strips secrets before a user object is rendered anywhere. */
  function publicUser(u) {
    if (!u) return null;
    const { salt, passwordHash, ...rest } = u;
    return rest;
  }

  S.Auth = { EMAIL_RE, makeSalt, hash, register, login, logout, current, changePassword, publicUser, findByEmail };
})(window.SKAMI);
