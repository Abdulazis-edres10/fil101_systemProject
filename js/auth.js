/* =========================================================================
   LAYAG — Authentication & session management (Supabase Auth)
   ========================================================================= */
(function (S) {
  'use strict';

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  let sessionUserId = null;

  const db = () => S.Store.client();

  async function restore() {
    const { data } = await db().auth.getSession();
    sessionUserId = data && data.session ? data.session.user.id : null;
  }

  function findByEmail(email) {
    const e = String(email || '').trim().toLowerCase();
    return S.Store.all('users').find(u => String(u.email || '').toLowerCase() === e) || null;
  }

  async function afterSignIn(authUser) {
    sessionUserId = authUser.id;
    await S.Store.loadAll();
    const user = S.Store.byId('users', authUser.id);
    if (!user) {
      logout();
      throw new Error('Your profile could not be loaded. Please try again.');
    }
    if (user.status === 'suspended') {
      logout();
      throw new Error('This account is suspended. Please contact an administrator.');
    }
    S.Store.recordLogin(user.id);
    return S.Store.update('users', user.id, { lastLoginAt: new Date().toISOString() });
  }

  async function register({ name, email, password, confirm, affiliation }) {
    name = String(name || '').trim();
    email = String(email || '').trim().toLowerCase();
    if (name.length < 2) throw new Error('Please enter your full name.');
    if (!EMAIL_RE.test(email)) throw new Error('Please enter a valid email address.');
    if (String(password || '').length < 6) throw new Error('Password must be at least 6 characters.');
    if (password !== confirm) throw new Error('Passwords do not match.');

    const { data, error } = await db().auth.signUp({
      email, password,
      options: { data: { name, affiliation: String(affiliation || '').trim() } }
    });
    if (error) {
      throw new Error(/already/i.test(error.message) ? 'An account with this email already exists.' : error.message);
    }
    if (!data.session) {
      throw new Error('Account created. Please confirm your email address, then log in.');
    }
    return afterSignIn(data.user);
  }

  async function login(email, password) {
    const { data, error } = await db().auth.signInWithPassword({
      email: String(email || '').trim().toLowerCase(),
      password: String(password || '')
    });
    if (error) {
      throw new Error(/confirm/i.test(error.message) ? 'Please confirm your email address before logging in.' : 'Incorrect email or password.');
    }
    return afterSignIn(data.user);
  }

  async function requestPasswordReset(email) {
    const e = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(e)) throw new Error('Please enter a valid email address.');
    const redirectTo = location.origin + location.pathname + '#/reset-password';
    const { error } = await db().auth.resetPasswordForEmail(e, { redirectTo });
    if (error) throw new Error(error.message);
  }

  async function resetPassword(password) {
    if (String(password || '').length < 6) throw new Error('New password must be at least 6 characters.');
    const { data, error } = await db().auth.getUser();
    if (error || !data || !data.user) {
      throw new Error('This reset link is invalid or has expired. Please request a new one.');
    }
    const { error: updateError } = await db().auth.updateUser({ password: String(password) });
    if (updateError) throw new Error(updateError.message);
  }

  function logout() {
    sessionUserId = null;
    S.Store.clearPrivate();
    db().auth.signOut().catch(e => console.warn('LAYAG: sign-out failed', e));
  }

  /** Returns the logged-in user, or null. Ends the session if the account
   *  was deleted or suspended. */
  function current() {
    if (!sessionUserId) return null;
    const user = S.Store.byId('users', sessionUserId);
    if (!user || user.status === 'suspended') { logout(); return null; }
    return user;
  }

  async function changePassword(user, currentPw, nextPw) {
    if (String(nextPw || '').length < 6) throw new Error('New password must be at least 6 characters.');
    const { data } = await db().auth.getUser();
    const email = (data && data.user && data.user.email) || user.email;
    const check = await db().auth.signInWithPassword({ email, password: String(currentPw || '') });
    if (check.error) throw new Error('Current password is incorrect.');
    const { error } = await db().auth.updateUser({ password: nextPw });
    if (error) throw new Error(error.message);
  }

  /** Returns true when the new email took effect immediately, false when
   *  Supabase is waiting for the user to confirm it by email. */
  async function changeEmail(email) {
    const { data, error } = await db().auth.updateUser({ email });
    if (error) throw new Error(/already/i.test(error.message) ? 'That email is already used by another account.' : error.message);
    return !!(data && data.user && String(data.user.email).toLowerCase() === email);
  }

  /** Strips secrets before a user object is rendered anywhere. */
  function publicUser(u) {
    if (!u) return null;
    const { salt, passwordHash, ...rest } = u;
    return rest;
  }

  S.Auth = { EMAIL_RE, restore, register, login, requestPasswordReset, resetPassword, logout, current, changePassword, changeEmail, publicUser, findByEmail };
})(window.LAYAG);
