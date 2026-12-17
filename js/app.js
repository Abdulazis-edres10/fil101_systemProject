/* =========================================================================
   LAYAG — Application: router, navigation and views
   ========================================================================= */
(function (S) {
  'use strict';

  const { UI, Store, Auth, CATEGORIES: C } = S;
  const { $, $$, esc, debounce, fmtDate, badge, truncate, toast, openModal, closeModal, confirmDialog,
    fieldsHTML, wireFileFields, readFields, art, emptyState } = UI;

  const CONTRIB_TYPES = { vocabulary: 'Vocabulary', culture: 'Cultural Heritage', history: 'Historical Entry' };
  const entries = obj => Object.entries(obj).map(([value, label]) => ({ value, label }));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const matches = (item, keys, q) => !q || keys.some(k => norm(item[k]).includes(q));
  const byNewest = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt));

  /** Per-view filter state, kept while navigating between views. */
  const state = {
    wika: { q: '', category: '', pos: '', context: '', letter: '', page: 1 },
    kultura: { q: '', category: '', page: 1 },
    kasaysayan: { q: '', section: '', status: '' },
    my: { status: '' },
    adminContrib: { status: 'Pending', type: '' },
    crud: {}
  };

  /* =====================================================================
     Schemas (shared by admin CRUD forms)
     ===================================================================== */
  const SCHEMA = {
    vocab: [
      { name: 'word', label: 'Sinama word / phrase', required: true },
      { name: 'pos', label: 'Part of speech', type: 'select', options: C.vocabPos, required: true },
      { name: 'filipino', label: 'Filipino translation', required: true },
      { name: 'english', label: 'English translation', required: true },
      { name: 'category', label: 'Category', type: 'select', options: C.vocabCategory, required: true },
      { name: 'context', label: 'Context', type: 'select', options: C.vocabContext, required: true, help: 'Maritime, folk tale or community context where relevant.' },
      { name: 'meaning', label: 'Meaning', type: 'textarea', rows: 3, required: true },
      { name: 'usage', label: 'Usage notes', type: 'textarea', rows: 3 },
      { name: 'source', label: 'Reference / source note', full: true }
    ],
    culture: [
      { name: 'category', label: 'Gallery category', type: 'select', options: entries(C.culture), required: true },
      { name: 'name', label: 'Name', required: true },
      { name: 'subtype', label: 'Type / classification', placeholder: 'e.g., Garment, Dance, Condiment' },
      { name: 'origin', label: 'Origin / history notes' },
      { name: 'description', label: 'Description', type: 'textarea', rows: 3, required: true },
      { name: 'materials', label: 'Materials / construction', type: 'textarea', rows: 2 },
      { name: 'ingredients', label: 'Ingredients (for food)', type: 'textarea', rows: 2 },
      { name: 'uses', label: 'Uses / occasions', type: 'textarea', rows: 2 },
      { name: 'significance', label: 'Cultural significance', type: 'textarea', rows: 3, required: true },
      { name: 'source', label: 'Reference / source note', full: true },
      { name: 'image', label: 'Image (optional)', type: 'file', help: 'JPG/PNG up to 5 MB. Large images are resized automatically.' }
    ],
    history: [
      { name: 'section', label: 'Section', type: 'select', options: entries(C.history), required: true },
      { name: 'title', label: 'Title', required: true },
      { name: 'period', label: 'Period / era', placeholder: 'e.g., Traditional, Late 19th century' },
      { name: 'summary', label: 'Summary', type: 'textarea', rows: 2, required: true },
      { name: 'details', label: 'Details', type: 'textarea', rows: 5 },
      { name: 'source', label: 'Reference / source note', full: true },
      { name: 'image', label: 'Image (optional)', type: 'file', help: 'JPG/PNG up to 5 MB. Large images are resized automatically. Shown only when the topic is opened.' }
    ],
    timeline: [
      { name: 'date', label: 'Date / era', required: true, help: 'Use an approximate era unless the date is verified.' },
      { name: 'title', label: 'Event title', required: true },
      { name: 'status', label: 'Verification status', type: 'select', options: C.timelineStatus, required: true },
      { name: 'description', label: 'Description', type: 'textarea', rows: 3, required: true },
      { name: 'source', label: 'Reference / source note', full: true }
    ],
    contribution: [
      { name: 'type', label: 'Contribution type', type: 'select', options: entries(CONTRIB_TYPES), required: true },
      { name: 'title', label: 'Term / title', required: true, placeholder: 'Sinama word, item name or historical topic' },
      { name: 'v_category', label: 'Vocabulary category', type: 'select', options: C.vocabCategory, required: true, showIf: 'type:vocabulary' },
      { name: 'c_category', label: 'Gallery category', type: 'select', options: entries(C.culture), required: true, showIf: 'type:culture' },
      { name: 'h_category', label: 'History section', type: 'select', options: entries(C.history), required: true, showIf: 'type:history' },
      { name: 'pos', label: 'Part of speech', type: 'select', options: C.vocabPos, required: true, showIf: 'type:vocabulary' },
      { name: 'filipino', label: 'Filipino translation', required: true, showIf: 'type:vocabulary' },
      { name: 'english', label: 'English translation', required: true, showIf: 'type:vocabulary' },
      { name: 'meaning', label: 'Meaning', type: 'textarea', rows: 3, required: true, showIf: 'type:vocabulary' },
      { name: 'usage', label: 'Usage notes / example context', type: 'textarea', rows: 2, showIf: 'type:vocabulary' },
      { name: 'subtype', label: 'Type / classification', placeholder: 'e.g., Garment, Dance, Dish', showIf: 'type:culture' },
      { name: 'description', label: 'Description', type: 'textarea', rows: 3, required: true, showIf: 'type:culture' },
      { name: 'materials', label: 'Ingredients / materials', type: 'textarea', rows: 2, showIf: 'type:culture' },
      { name: 'significance', label: 'Cultural significance', type: 'textarea', rows: 2, showIf: 'type:culture' },
      { name: 'period', label: 'Period / era', placeholder: 'Approximate if unverified', showIf: 'type:history' },
      { name: 'details', label: 'Historical account / details', type: 'textarea', rows: 5, required: true, showIf: 'type:history' },
      { name: 'source', label: 'Reference / source note', type: 'textarea', rows: 2, required: true, help: 'Who or what is the source? e.g., "Told by my grandmother from Sitangkai", a book, or a museum.' },
      { name: 'image', label: 'Image (optional)', type: 'file', help: 'JPG/PNG up to 5 MB. Large images are resized automatically.' }
    ]
  };

  /* =====================================================================
     Routing
     ===================================================================== */
  const ROUTES = {
    '/':                    { title: 'Home', view: viewLanding, access: 'public' },
    '/login':               { title: 'Login', view: v => viewAuth(v, 'login'), access: 'guest' },
    '/register':            { title: 'Register', view: v => viewAuth(v, 'register'), access: 'guest' },
    '/reset-password':      { title: 'Reset Password', view: viewResetPassword, access: 'public' },
    '/wika':                { title: 'Language Preservation', view: viewWika, access: 'user' },
    '/kultura':             { title: 'Cultural Heritage Gallery', view: viewKultura, access: 'user' },
    '/kasaysayan':          { title: 'History', view: viewKasaysayan, access: 'user' },
    '/contribute':          { title: 'Community Contribution', view: viewContribute, access: 'user' },
    '/my-contributions':    { title: 'My Contributions', view: viewMyContributions, access: 'user' },
    '/profile':             { title: 'User Profile', view: viewProfile, access: 'user' },
    '/admin':               { title: 'Admin Dashboard', view: viewDashboard, access: 'admin' },
    '/admin/analytics':     { title: 'Admin Dashboard', view: viewDashboard, access: 'admin' },
    '/admin/language':      { title: 'Language Management', view: viewAdminLanguage, access: 'admin' },
    '/admin/culture':       { title: 'Cultural Content Management', view: viewAdminCulture, access: 'admin' },
    '/admin/history':       { title: 'History Management', view: viewAdminHistory, access: 'admin' },
    '/admin/contributions': { title: 'Contribution Management', view: viewAdminContributions, access: 'admin' },
    '/admin/users':         { title: 'User Management', view: viewAdminUsers, access: 'admin' }
  };

  const NAV = {
    user: [
      { group: 'Discover', items: [
        { path: '/wika', label: 'Wika', sub: 'Language Preservation', icon: 'Aa' },
        { path: '/kultura', label: 'Kultura', sub: 'Cultural Heritage Gallery', icon: '❋' },
        { path: '/kasaysayan', label: 'Kasaysayan', sub: 'History & Timeline', icon: '☾' }
      ] },
      { group: 'Community', items: [
        { path: '/contribute', label: 'Contribute', sub: 'Share knowledge', icon: '＋' },
        { path: '/my-contributions', label: 'My Contributions', sub: 'Track submissions', icon: '◷' }
      ] },
      { group: 'Account', items: [
        { path: '/profile', label: 'Profile', sub: 'Account details', icon: '◉' }
      ] }
    ],
    admin: [
      { group: 'Administration', items: [
        { path: '/admin', label: 'Dashboard', sub: 'Overview & analytics', icon: '▦' },
        { path: '/admin/contributions', label: 'Contributions', sub: 'Review queue', icon: '◷', badge: () => Store.all('contributions').filter(c => c.status === 'Pending').length },
        { path: '/admin/users', label: 'Users', sub: 'Accounts & access', icon: '◉' }
      ] },
      { group: 'Content', items: [
        { path: '/admin/language', label: 'Language', sub: 'Vocabulary CRUD', icon: 'Aa' },
        { path: '/admin/culture', label: 'Cultural Content', sub: 'Gallery CRUD', icon: '❋' },
        { path: '/admin/history', label: 'History', sub: 'Records & timeline', icon: '☾' }
      ] },
      { group: 'Preview user views', items: [
        { path: '/wika', label: 'Wika', sub: 'Language', icon: '↗' },
        { path: '/kultura', label: 'Kultura', sub: 'Gallery', icon: '↗' },
        { path: '/kasaysayan', label: 'Kasaysayan', sub: 'History', icon: '↗' },
        { path: '/profile', label: 'Profile', sub: 'Your account', icon: '↗' }
      ] }
    ]
  };

  let redirectAfterLogin = null;

  const go = path => { location.hash = '#' + path; };
  const currentPath = () => (location.hash.replace(/^#/, '') || '/').split('?')[0];
  const homeFor = user => (user && user.role === 'admin' ? '/admin' : '/wika');

  // Only these visitor-facing sections are counted in the daily visit chart.
  const VISITOR_SECTIONS = [
    ['Landpage', ['Landpage', 'Home']],
    ['wika', ['wika', 'Language Preservation']],
    ['kultura', ['kultura', 'Cultural Heritage Gallery']],
    ['kasaysayan', ['kasaysayan', 'History']],
    ['contribution', ['contribution', 'Community Contribution']],
    ['profile', ['profile', 'User Profile']]
  ];
  const sectionForPath = path => {
    if (path === '/') return 'Landpage';
    if (path === '/wika') return 'wika';
    if (path === '/kultura') return 'kultura';
    if (path === '/kasaysayan') return 'kasaysayan';
    if (path === '/contribute' || path === '/my-contributions') return 'contribution';
    if (path === '/profile') return 'profile';
    return '';
  };
  const recordSectionVisit = path => {
    const section = sectionForPath(path);
    if (!section) return;
    Store.recordVisit(section, Auth.current() && Auth.current().role === 'admin' ? 'admin' : 'visitor');
  };

  function render() {
    const path = currentPath();
    const route = ROUTES[path];
    const user = Auth.current();

    if (!route) { go(user ? homeFor(user) : '/'); return; }
    if (route.access === 'guest' && user) { go(homeFor(user)); return; }
    if ((route.access === 'user' || route.access === 'admin') && !user) {
      redirectAfterLogin = path;
      toast('Please log in to continue.', 'info');
      go('/login'); return;
    }
    if (route.access === 'admin' && user.role !== 'admin') {
      toast('That area is for administrators only.', 'error');
      go('/wika'); return;
    }

    closeModal();
    closeVocabOverlay();
    closeCultureOverlay();
    if (landingCleanup) { landingCleanup(); landingCleanup = null; }
    renderChrome(user, path);
    const main = $('#main');
    const existingAuth = route.access === 'guest' ? $('.auth-split', main) : null;
    if (existingAuth && typeof existingAuth._setAuthMode === 'function') {
      existingAuth._setAuthMode(path === '/register' ? 'register' : 'login');
      document.title = `${route.title} · Layag Project MSU`;
      recordSectionVisit(path);
      return;
    }
    // Each route renders into a fresh container so listeners never accumulate.
    const view = document.createElement('div');
    view.className = 'view';
    main.replaceChildren(view);
    route.view(view, user);
    document.title = `${route.title} · Layag Project MSU`;
    recordSectionVisit(path);
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    syncTopbarScroll();
  }

  /* ---------- Header + side navigation ---------- */
  let lastDrawerFocus = null;

  function syncTopbarScroll() {
    const topbar = $('#topbar');
    if (!topbar) return;
    const scrolled = document.body.classList.contains('is-landing') && window.scrollY > 40;
    topbar.classList.toggle('is-scrolled', scrolled);
  }

  function setActiveLandingNav(key) {
    $$('[data-landing-nav]').forEach(el => {
      const match = !!key && el.dataset.landingNav === key;
      el.classList.toggle('is-active', match);
      if (match) el.setAttribute('aria-current', 'location');
      else el.removeAttribute('aria-current');
    });
  }

  function scrollToLandingSection(id, key) {
    const target = document.getElementById(id);
    if (!target) return;
    setActiveLandingNav(key);
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  function setLandingDrawer(open) {
    const drawer = $('#landing-drawer');
    const btn = $('#landing-menu-toggle');
    if (!drawer || !btn) return;
    const wasOpen = !drawer.hidden;
    if (open && !wasOpen) lastDrawerFocus = document.activeElement;
    drawer.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close main navigation menu' : 'Open main navigation menu');
    document.body.classList.toggle('menu-open', open);
    if (open) {
      const closeBtn = $('#landing-drawer-close');
      if (closeBtn) closeBtn.focus();
    } else if (wasOpen) {
      const target = (lastDrawerFocus && document.contains(lastDrawerFocus)) ? lastDrawerFocus : btn;
      lastDrawerFocus = null;
      if (target && target.focus) target.focus();
    }
  }

  function avatarMarkup(user, cls) {
    return user.avatar
      ? `<span class="${cls} avatar--photo"><img src="${esc(user.avatar)}" alt=""></span>`
      : `<span class="${cls}" aria-hidden="true">${esc(initials(user.name))}</span>`;
  }

  function bindAvatarButtons(scope, user) {
    $$('[data-change-avatar]', scope).forEach(btn => {
      btn.addEventListener('click', () => openAvatarPicker(user));
    });
  }

  function openAvatarPicker(user) {
    const dlg = openModal({
      title: 'Change profile picture',
      body: `
        <div class="avatar-picker">
          <div class="avatar-picker__preview" id="avatar-preview">${avatarMarkup(user, 'avatar avatar--lg')}</div>
          <div class="field"><label for="avatar-file">Choose an image</label>
            <input id="avatar-file" type="file" accept="image/*"></div>
          <p class="muted">JPG, PNG, WebP or GIF up to 5 MB. The image is resized and saved to your account.</p>
          ${user.avatar ? '<button type="button" class="btn btn--ghost btn--small" data-remove-avatar>Remove current picture</button>' : ''}
        </div>`,
      footer: `<button type="button" class="btn btn--ghost" data-close>Cancel</button>
               <button type="button" class="btn btn--primary" data-save-avatar>Save picture</button>`
    });

    let pending = '';
    const file = $('#avatar-file', dlg);
    const preview = $('#avatar-preview', dlg);
    if (file) file.addEventListener('change', async () => {
      try {
        if (!file.files || !file.files[0]) return;
        const src = await UI.readImage(file.files[0]);
        pending = src;
        preview.innerHTML = `<span class="avatar avatar--lg avatar--photo"><img src="${esc(src)}" alt=""></span>`;
      } catch (ex) { toast(ex.message, 'error'); file.value = ''; }
    });
    const remove = $('[data-remove-avatar]', dlg);
    if (remove) remove.addEventListener('click', () => {
      pending = '__remove__';
      preview.innerHTML = avatarMarkup({ name: user.name }, 'avatar avatar--lg');
    });
    const save = $('[data-save-avatar]', dlg);
    if (save) save.addEventListener('click', () => {
      try {
        if (!pending) throw new Error('Please choose an image first.');
        Store.update('users', user.id, { avatar: pending === '__remove__' ? '' : pending });
        closeModal();
        toast(pending === '__remove__' ? 'Profile picture removed.' : 'Profile picture updated.', 'success');
        render();
      } catch (ex) { toast(ex.message, 'error'); }
    });
  }

  function renderChrome(user, path) {
    const topnav = $('#topnav');
    const side = $('#sidenav');
    const menuBtn = $('#menu-toggle');
    const landingNav = $('#landing-nav');
    const landingMenuBtn = $('#landing-menu-toggle');
    const drawerActions = $('#landing-drawer-actions');
    const isLanding = path === '/';
    const isAuth = path === '/login' || path === '/register' || path === '/reset-password';
    const displayName = user ? (String(user.name || '').replace(/^LAYAG\s+/i, '') || user.name) : '';
    const roleLabel = user ? (user.role === 'admin' ? 'Administrator' : 'Registered User') : '';

    document.body.classList.toggle('is-landing', isLanding);
    document.body.classList.toggle('is-auth', isAuth);
    document.body.classList.toggle('has-sidenav', !!user && !isLanding && !isAuth);

    if (landingNav) landingNav.hidden = !isLanding;
    if (landingMenuBtn) landingMenuBtn.hidden = !isLanding;

    if (isLanding) {
      side.hidden = true;
      menuBtn.hidden = true;
      setMenu(false);
      setLandingDrawer(false);
      setActiveLandingNav('');

      if (!user) {
        topnav.innerHTML = `
          <a class="btn btn--landing-outline" href="#/register">Register</a>
          <a class="btn btn--landing-gold" href="#/login">Log in</a>`;
        if (drawerActions) {
          drawerActions.innerHTML = `
            <a class="btn btn--landing-outline btn--block btn--lg" href="#/register">Register</a>
            <a class="btn btn--landing-gold btn--block btn--lg" href="#/login">Log in</a>`;
        }
      } else {
        const dash = `#${homeFor(user)}`;
        topnav.innerHTML = `
          <span class="landing-user-name" title="${esc(user.email)}">${esc(displayName)}</span>
          <a class="btn btn--landing-gold" href="${dash}">Go to dashboard</a>`;
        if (drawerActions) {
          drawerActions.innerHTML = `
            <p class="landing-drawer__user">${esc(displayName)} · ${esc(roleLabel)}</p>
            <a class="btn btn--landing-gold btn--block btn--lg" href="${dash}">Go to dashboard</a>`;
        }
      }
      syncTopbarScroll();
      return;
    }

    setLandingDrawer(false);
    syncTopbarScroll();

    if (!user) {
      topnav.innerHTML = `
        <a class="btn btn--ghost btn--small ${path === '/login' ? 'is-active' : ''}" href="#/login">Log in</a>
        <a class="btn btn--primary btn--small ${path === '/register' ? 'is-active' : ''}" href="#/register">Register</a>`;
      side.hidden = true; menuBtn.hidden = true;
      return;
    }

    topnav.innerHTML = `
      <span class="user-chip" title="${esc(user.email)}">
        <button type="button" class="avatar avatar-btn" data-change-avatar aria-label="Change profile picture">${user.avatar ? `<img src="${esc(user.avatar)}" alt="">` : esc(initials(displayName))}</button>
        <span class="user-chip__text"><strong>${esc(displayName)}</strong><small>${esc(user.email)}</small></span>
      </span>
      <button type="button" class="btn btn--ghost btn--small" id="logout-btn">Log out</button>`;
    bindAvatarButtons(topnav, user);
    $('#logout-btn').addEventListener('click', () => {
      Auth.logout();
      toast('You have been logged out. Salamat!', 'success');
      go('/');
    });

    const groups = NAV[user.role === 'admin' ? 'admin' : 'user'];
    const collapsed = document.body.classList.contains('is-sidebar-collapsed');
    side.innerHTML = `
      <div class="sidenav__head">
        <a href="#/" class="sidenav__brand sidenav__logo-wrap" aria-label="LAYAG home">
          <img class="sidenav__logo" src="assets/logo.png" alt="LAYAG" width="1000" height="500">
          <span class="sidenav__wordmark" hidden>LAYAG</span>
        </a>
        <button type="button" class="sidenav__toggle" id="sidebar-collapse" aria-label="${collapsed ? 'Expand sidebar' : 'Collapse sidebar'}" aria-expanded="${String(!collapsed)}" title="${collapsed ? 'Expand sidebar' : 'Collapse sidebar'}">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
        </button>
      </div>
      <div class="sidenav__body">
        ${groups.map(g => `
          <div class="sidenav__group">
            <p class="sidenav__label">${esc(g.group)}</p>
            <ul>
              ${g.items.map(it => {
                const count = it.badge ? it.badge() : 0;
                const active = it.path === path;
                return `<li><a href="#${it.path}" class="sidenav__link ${active ? 'is-active' : ''}" data-nav-label="${esc(it.label)}" data-nav-sub="${esc(it.sub)}" ${active ? 'aria-current="page"' : ''}>
                  <span class="sidenav__icon" aria-hidden="true">${it.icon}</span>
                  <span class="sidenav__text"><strong>${esc(it.label)}</strong><small>${esc(it.sub)}</small></span>
                  ${count ? `<span class="count" aria-label="${count} pending">${count}</span>` : ''}
                </a></li>`;
              }).join('')}
            </ul>
          </div>`).join('')}
      </div>`;
    const collapseBtn = $('#sidebar-collapse');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', () => {
        const next = !document.body.classList.contains('is-sidebar-collapsed');
        setSidebarCollapsed(next);
      });
    }
    side.hidden = false; menuBtn.hidden = false;
    setMenu(false);
  }

  function setMenu(open) {
    const side = $('#sidenav'), scrim = $('#scrim'), btn = $('#menu-toggle');
    side.classList.toggle('is-open', open);
    scrim.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    document.body.classList.toggle('menu-open', open);
  }

  function setSidebarCollapsed(collapsed) {
    document.body.classList.toggle('is-sidebar-collapsed', collapsed);
    try { localStorage.setItem('layag_sidebar_collapsed', collapsed ? '1' : '0'); } catch (e) {}
    const btn = $('#sidebar-collapse');
    if (btn) {
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
      btn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    }
    const tip = $('#sidenav-tip');
    if (tip) tip.hidden = true;
  }

  function initSidebarTooltip() {
    const side = $('#sidenav');
    if (!side) return;
    let tip = $('#sidenav-tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'sidenav-tip';
      tip.className = 'sidenav-tip';
      tip.setAttribute('role', 'tooltip');
      tip.hidden = true;
      document.body.appendChild(tip);
    }
    const show = link => {
      if (!document.body.classList.contains('is-sidebar-collapsed') || window.innerWidth < 1024) return;
      const label = link.dataset.navLabel;
      if (!label) return;
      const sub = link.dataset.navSub;
      tip.innerHTML = `<strong>${esc(label)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}`;
      const rect = link.getBoundingClientRect();
      tip.style.top = `${Math.round(rect.top + rect.height / 2)}px`;
      tip.style.left = `${Math.round(rect.right + 10)}px`;
      tip.hidden = false;
    };
    const hide = () => { tip.hidden = true; };
    side.addEventListener('mouseover', e => {
      const link = e.target.closest('.sidenav__link');
      if (link) show(link); else hide();
    });
    side.addEventListener('mouseleave', hide);
    side.addEventListener('focusin', e => {
      const link = e.target.closest('.sidenav__link');
      if (link) show(link);
    });
    side.addEventListener('focusout', hide);
  }

  function initials(name) {
    return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  function pageHeader(kicker, title, intro, actions) {
    return `<header class="page-head">
      <div>
        <p class="kicker">${esc(kicker)}</p>
        <h1>${esc(title)}</h1>
        ${intro ? `<p class="lede">${esc(intro)}</p>` : ''}
      </div>
      ${actions ? `<div class="page-head__actions">${actions}</div>` : ''}
    </header>`;
  }

  /* Brand emblem (assets/logo.png). Removes itself if the file is absent, so
     the pages still work when the logo has not been added yet. */
  function brandLogo() {
    const img = document.createElement('img');
    img.className = 'logo';
    img.src = 'assets/logo.png';
    img.alt = 'LAYAG — Sailing Sama Dilaut Heritage Into the Digital Age';
    img.decoding = 'async';
    img.addEventListener('error', () => img.remove());
    return img;
  }

  const seedNote = text => `<aside class="note" role="note"><span class="note__icon" aria-hidden="true">i</span><p>${esc(text || 'Seed content is for demonstration and should be verified with Sama Dilaut elders and community members before public use.')}</p></aside>`;

  /* =====================================================================
     Public views
     ===================================================================== */
  let landingObserver = null;
  let landingCleanup = null;
  let vocabOverlay = null;
  let cultureOverlay = null;

  function initFeatureStack(root) {
    const stack = $('#features-stack', root);
    if (!stack) return null;
    const cards = $$('[data-feature-card]', stack);
    const pills = $$('[data-feature-step]', root);
    const revealEls = $$('[data-reveal]', root);
    if (!cards.length) return null;

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let revealObserver = null;
    let lastActive = -1;

    if ('IntersectionObserver' in window && !reducedMotion) {
      revealObserver = new IntersectionObserver(entriesList => {
        entriesList.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
      revealEls.forEach(el => revealObserver.observe(el));
    } else {
      revealEls.forEach(el => el.classList.add('is-revealed'));
    }

    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

    const setActiveStep = activeIdx => {
      if (activeIdx === lastActive) return;
      lastActive = activeIdx;
      cards.forEach((c, i) => c.classList.toggle('is-active', i === activeIdx));
      pills.forEach((p, i) => {
        const on = i === activeIdx;
        p.classList.toggle('is-active', on);
        p.setAttribute('aria-selected', String(on));
        p.tabIndex = on ? 0 : -1;
      });
    };

    const resetCards = () => {
      cards.forEach(c => {
        c.style.transform = '';
        c.style.opacity = '';
      });
    };

    // Each module sits in normal document flow. As it travels toward the
    // middle of the viewport it grows to full size; as it leaves it shrinks
    // and drifts up. Nothing stacks behind another card.
    const update = () => {
      rafId = 0;
      if (reducedMotion) { resetCards(); return; }

      const vh = window.innerHeight || 1;
      const stackTop = stack.getBoundingClientRect().top;
      let closest = 0;
      let closestDist = Infinity;

      cards.forEach((card, i) => {
        // offsetTop/offsetHeight are layout values, unaffected by transforms,
        // so the scroll animation cannot feed back into its own measurements.
        const layoutCenter = stackTop + card.offsetTop + card.offsetHeight / 2;
        const dist = (layoutCenter - vh / 2) / vh;
        const abs = Math.min(Math.abs(dist), 1.5);
        const scale = clamp(1 - abs * 0.36, 0.6, 1);
        const opacity = clamp(1 - abs * 0.5, 0.4, 1);

        card.style.transform = `translate3d(0, ${(-dist * 18).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        card.style.opacity = opacity.toFixed(3);

        if (abs < closestDist) { closestDist = abs; closest = i; }
      });

      setActiveStep(closest);
    };

    const requestUpdate = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    const goToStep = idx => {
      const card = cards[idx];
      if (!card) return;
      setActiveStep(idx);
      card.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
    };

    pills.forEach(btn => {
      btn.addEventListener('click', () => goToStep(Number(btn.dataset.featureStep || 0)));
    });

    // Roving tab navigation for the progress tabs (standard tablist behaviour).
    const tablist = pills.length ? pills[0].parentElement : null;
    const onTabKeydown = e => {
      const currentIdx = pills.indexOf(document.activeElement);
      if (currentIdx < 0) return;
      let next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (currentIdx + 1) % pills.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (currentIdx - 1 + pills.length) % pills.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = pills.length - 1;
      if (next == null) return;
      e.preventDefault();
      pills[next].focus();
      goToStep(next);
    };
    if (tablist) tablist.addEventListener('keydown', onTabKeydown);

    let resizeObserver = null;
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(requestUpdate);
      resizeObserver.observe(stack);
      cards.forEach(c => resizeObserver.observe(c));
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    const onResize = () => requestUpdate();
    window.addEventListener('resize', onResize, { passive: true });

    update();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', requestUpdate);
      window.removeEventListener('resize', onResize);
      if (tablist) tablist.removeEventListener('keydown', onTabKeydown);
      if (resizeObserver) resizeObserver.disconnect();
      if (revealObserver) revealObserver.disconnect();
    };
  }

  function viewLanding(root, user) {
    const vocab = Store.all('vocab');
    const word = vocab.length ? vocab[Math.floor(Date.now() / 864e5) % vocab.length] : null;
    const counts = {
      vocab: vocab.length,
      culture: Store.all('culture').length,
      history: Store.all('history').length + Store.all('timeline').length,
      users: Store.userCount()
    };
    const heroActions = user
      ? `<a class="btn btn--gold btn--lg" href="#${homeFor(user)}">Go to my ${user.role === 'admin' ? 'dashboard' : 'workspace'}</a>`
      : `<a class="btn btn--gold btn--lg" href="#/register">Create a free account</a>`;

    const featureModules = [
      ['01', 'Wika', 'Language Preservation',
        'Sinama words and expressions with Filipino and English translations, meanings, and everyday maritime usage notes.',
        '/wika', 'assets/wika.webp', 'Sama Dilaut community coastal stilt-house settlement and wooden boats', 'center 48%'],
      ['02', 'Kultura', 'Cultural Heritage Gallery',
        'Traditional attire, cuisine, music and dance, weaving, and lepa boat craftsmanship — each with its story and significance.',
        '/kultura', 'assets/Kultura.jfif', 'Traditional colorful Sama Dilaut lepa boat during a maritime celebration', 'center 42%'],
      ['03', 'Kasaysayan', 'History & Timeline',
        'Origins, maritime heritage, oral traditions, and community governance paired with an interactive historical timeline.',
        '/kasaysayan', 'assets/kasaysayan.jfif', 'Historical black-and-white photograph of the Sama Dilaut community in traditional attire', 'center 25%']
    ];

    root.innerHTML = `
      <section class="hero" id="hero" aria-labelledby="hero-title">
        <div class="hero__bg" aria-hidden="true">
          <img class="hero__img" src="assets/hero.jpg" alt="" width="1024" height="797" loading="eager" decoding="async" fetchpriority="high">
          <div class="hero__atmosphere"></div>
          <div class="hero__waves"></div>
        </div>
        <div class="hero__overlay" aria-hidden="true"></div>
        <div class="hero__glow" aria-hidden="true"></div>
        <div class="hero__inner">
          <div class="hero__content">
            <p class="hero__eyebrow">Tuklasin · Pangalagaan · Ipamana</p>
            <h1 id="hero-title" class="cinematic-heading">The <span class="hero__accent">living heritage</span> of the people of the sea.</h1>
            <p class="hero__lede">LAYAG is a digital home for the Sama Dilaut language, culture, and history — from the words and expressions of Sinama to the maritime traditions, traditional lepa boats, and rich heritage of the Sama Dilaut people.</p>
            <div class="hero__actions">${heroActions}</div>
          </div>
        </div>
        <a class="hero__scroll" href="#about" aria-label="Scroll to About section">
          <span>Scroll</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </a>
      </section>

      <section class="landing-section landing-section--about section" id="about" aria-labelledby="about-title">
        <div class="container landing-about">
          <div>
            <p class="kicker">About LAYAG</p>
            <h2 id="about-title" class="section__title">Sailing Sama Dilaut heritage into the digital age</h2>
            <p class="landing-section__lede">LAYAG brings together community-documented Sinama vocabulary, maritime and cultural traditions, and historical accounts in one accessible digital archive. Registered members can explore every module and submit cultural knowledge for community review.</p>
          </div>
          <div class="stats-row stats-row--landing" aria-label="Collection at a glance">
            ${[['Vocabulary entries', counts.vocab], ['Cultural items', counts.culture], ['History records', counts.history], ['Community members', counts.users]]
              .map(([l, n]) => `<div class="stat"><span class="stat__num">${n}</span><span class="stat__label">${l}</span></div>`).join('')}
          </div>
        </div>
      </section>

      <section class="landing-section landing-section--features section" id="features" aria-labelledby="features-title">
        <div class="features-ambient" aria-hidden="true"></div>
        <div class="container features-shell">
          <div class="landing-section__head features-head" data-reveal>
            <div>
              <p class="kicker">Features</p>
              <h2 id="features-title" class="section__title cinematic-heading">Core preservation modules</h2>
              <p class="landing-section__lede">Log in or create an account to search the Sinama lexicon, browse cultural traditions, and trace Sama Dilaut history.</p>
            </div>
            <div class="features-progress" role="tablist" aria-label="Preservation module sequence" aria-orientation="horizontal">
              ${featureModules.map(([num, t], idx) => `
                <button type="button" role="tab" id="feature-tab-${idx}" class="features-progress__btn ${idx === 0 ? 'is-active' : ''}" data-feature-step="${idx}" aria-selected="${idx === 0 ? 'true' : 'false'}" aria-controls="feature-panel-${idx}" tabindex="${idx === 0 ? '0' : '-1'}">
                  <span class="features-progress__num">${num}</span>
                  <span>${esc(t)}</span>
                </button>`).join('')}
            </div>
          </div>
          <div class="features-stack" id="features-stack">
            ${featureModules.map(([num, t, s, d, p, imgSrc, imgAlt, objPos], idx) => `
              <article class="feature-card ${idx === 0 ? 'is-active' : ''}" id="feature-panel-${idx}" role="tabpanel" aria-labelledby="feature-tab-${idx}" data-feature-card="${idx}" style="--card-index:${idx};">
                <div class="feature-card__label">
                  <span class="feature-card__num">${num}</span>
                  <span class="feature-card__sub">${esc(s)}</span>
                </div>
                <div class="feature-card__media">
                  <img src="${imgSrc}" alt="${esc(imgAlt)}" loading="${idx === 0 ? 'eager' : 'lazy'}" decoding="async" style="object-position: ${objPos};">
                </div>
                <div class="feature-card__body">
                  <h3 class="feature-card__title">${esc(t)}</h3>
                  <p class="feature-card__desc">${esc(d)}</p>
                  <a class="feature-card__link" href="#${p}">Explore ${esc(t)}</a>
                </div>
              </article>`).join('')}
          </div>
        </div>
      </section>

      <section class="container section word-section" aria-label="Word of the day">
        ${word ? `
          <div class="word-flip" id="word-flip" role="button" tabindex="0" aria-pressed="false" aria-label="Word of the day: ${esc(word.word)}. Activate to flip and reveal the meaning and usage.">
            <div class="word-flip__inner">
              <div class="word-flip__face word-flip__front">
                <p class="kicker">Word of the day</p>
                <h2 class="word-day__word">${esc(word.word)}</h2>
                <p class="word-day__pos">${esc(word.pos)} · ${esc(word.category)}</p>
                <p class="word-flip__hint">Click to reveal meaning &amp; usage</p>
              </div>
              <div class="word-flip__face word-flip__back">
                <p class="kicker">Meaning &amp; usage</p>
                <h3 class="word-day__back-word">${esc(word.word)}</h3>
                <p class="word-day__meaning">${esc(word.meaning)}</p>
                <p class="word-day__usage"><strong>Usage:</strong> ${esc(word.usage || 'Everyday community and maritime usage notes are still being documented.')}</p>
                <p class="word-flip__hint">Click to flip back</p>
              </div>
            </div>
          </div>` : ''}
      </section>`;

    const heroImg = $('.hero__img', root);
    if (heroImg) {
      const dropImg = () => heroImg.remove();
      if (heroImg.complete && heroImg.naturalWidth === 0) dropImg();
      else heroImg.addEventListener('error', dropImg, { once: true });
    }

    const scrollLink = $('.hero__scroll', root);
    if (scrollLink) {
      scrollLink.addEventListener('click', e => {
        e.preventDefault();
        scrollToLandingSection('about', 'about');
      });
    }

    const wordFlip = $('#word-flip', root);
    const toggleWordFlip = () => {
      if (!wordFlip) return;
      const flipped = wordFlip.classList.toggle('is-flipped');
      wordFlip.setAttribute('aria-pressed', String(flipped));
    };
    const onWordFlipKey = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleWordFlip();
      }
    };
    if (wordFlip) {
      wordFlip.addEventListener('click', toggleWordFlip);
      wordFlip.addEventListener('keydown', onWordFlipKey);
    }

    if (landingObserver) landingObserver.disconnect();
    if ('IntersectionObserver' in window) {
      landingObserver = new IntersectionObserver(entriesList => {
        entriesList.forEach(entry => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          if (id === 'hero') setActiveLandingNav('');
          else if (id === 'about' || id === 'features') setActiveLandingNav(id);
        });
      }, { rootMargin: '-35% 0px -50% 0px', threshold: 0 });
      ['hero', 'about', 'features'].forEach(id => {
        const el = document.getElementById(id);
        if (el) landingObserver.observe(el);
      });
    }

    const stackCleanup = initFeatureStack(root);
    landingCleanup = () => {
      if (landingObserver) { landingObserver.disconnect(); landingObserver = null; }
      if (wordFlip) {
        wordFlip.removeEventListener('click', toggleWordFlip);
        wordFlip.removeEventListener('keydown', onWordFlipKey);
      }
      if (stackCleanup) stackCleanup();
    };
  }

  function viewAuth(root, mode) {
    const EYE_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_OFF_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';
    const authBrand = () => `
      <a class="auth__brand" href="#/" aria-label="LAYAG — Back to home" title="Back to LAYAG home">
        <img src="assets/logo.png" alt="LAYAG" width="1000" height="500">
        <span class="auth__brand-wordmark" hidden>LAYAG</span>
      </a>`;
    const pwToggleBtn = label => `
      <button type="button" class="pw__icon-btn" aria-label="${label}" aria-pressed="false" data-toggle-pw>${EYE_SVG}</button>`;

    const isReg = mode === 'register';
    root.innerHTML = `
      <div class="auth-split ${isReg ? 'is-register' : ''}">
        <section class="auth-visual" aria-hidden="true">
          <div class="auth-visual__slide auth-visual__slide--login">
            <img class="auth-visual__img" src="assets/auth-login.jpg" alt="" width="641" height="478" loading="eager" decoding="async">
            <div class="auth-visual__overlay"></div>
            <div class="auth-visual__content">
              <p class="auth-visual__label">LAYAG</p>
              <p class="auth-visual__greeting">Maayong adlaw!</p>
              <h2 class="auth-visual__title">Welcome back.</h2>
              <p class="auth-visual__desc">Continue exploring the Sama Dilaut language, culture, and maritime heritage.</p>
            </div>
          </div>
          <div class="auth-visual__slide auth-visual__slide--register">
            <img class="auth-visual__img" src="assets/auth-register.jpg" alt="" width="680" height="451" loading="eager" decoding="async">
            <div class="auth-visual__overlay"></div>
            <div class="auth-visual__content">
              <p class="auth-visual__label">LAYAG</p>
              <p class="auth-visual__greeting">Amangan kita!</p>
              <h2 class="auth-visual__title">Keeping Our Heritage.</h2>
              <p class="auth-visual__desc">Register to explore every module and help preserve Sama Dilaut language, traditions, and stories for future generations.</p>
            </div>
          </div>
        </section>

        <section class="auth-form-pane">
          <div class="auth-form-stack">
            <div class="auth-panel auth-panel--login ${!isReg ? 'is-active' : ''}" aria-labelledby="login-title">
              ${authBrand()}
              <h1 id="login-title" class="auth__title" tabindex="-1">Log in to LAYAG</h1>
              <form id="login-form" class="auth-form" novalidate>
                <div class="field">
                  <label for="login-email">Email</label>
                  <input id="login-email" name="email" type="email" autocomplete="email" placeholder="name@example.com" required>
                </div>
                <div class="field">
                  <label for="login-password">Password</label>
                  <div class="pw">
                    <input id="login-password" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required>
                    ${pwToggleBtn('Show password')}
                  </div>
                </div>
                <p class="form__error" id="login-error" role="alert" hidden></p>
                <button type="submit" class="btn auth-submit btn--block">Log in</button>
                <button type="button" class="auth-forgot" id="forgot-toggle">Forgot password?</button>
              </form>
              <form id="forgot-form" class="auth-form" novalidate hidden>
                <p class="field__help">Enter your email and we'll send you a link to reset your password.</p>
                <div class="field">
                  <label for="forgot-email">Email</label>
                  <input id="forgot-email" name="email" type="email" autocomplete="email" placeholder="name@example.com" required>
                </div>
                <p class="form__error" id="forgot-error" role="alert" hidden></p>
                <p class="form__success" id="forgot-success" role="status" hidden></p>
                <button type="submit" class="btn auth-submit btn--block">Send reset link</button>
                <button type="button" class="auth-forgot" id="forgot-back">← Back to log in</button>
              </form>
              <p class="auth-switch">Don't have an account? <a href="#/register" data-auth-switch="register">Create an account</a></p>
            </div>

            <div class="auth-panel auth-panel--register ${isReg ? 'is-active' : ''}" aria-labelledby="register-title">
              ${authBrand()}
              <h1 id="register-title" class="auth__title" tabindex="-1">Create your account</h1>
              <form id="register-form" class="auth-form" novalidate>
                <div class="field">
                  <label for="reg-name">Full name <span class="req" aria-hidden="true">*</span></label>
                  <input id="reg-name" name="name" type="text" autocomplete="name" placeholder="Enter your full name" required>
                </div>
                <div class="field">
                  <label for="reg-email">Email <span class="req" aria-hidden="true">*</span></label>
                  <input id="reg-email" name="email" type="email" autocomplete="email" placeholder="name@example.com" required>
                </div>
                <div class="field">
                  <label for="reg-affiliation">Affiliation</label>
                  <input id="reg-affiliation" name="affiliation" type="text" placeholder="School, community, or organization">
                </div>
                <div class="field">
                  <label for="reg-password">Password <span class="req" aria-hidden="true">*</span></label>
                  <div class="pw">
                    <input id="reg-password" name="password" type="password" autocomplete="new-password" placeholder="Create a password" minlength="6" required aria-describedby="reg-pw-help">
                    ${pwToggleBtn('Show password')}
                  </div>
                  <p class="field__help" id="reg-pw-help">At least 6 characters.</p>
                </div>
                <div class="field">
                  <label for="reg-confirm">Confirm password <span class="req" aria-hidden="true">*</span></label>
                  <div class="pw">
                    <input id="reg-confirm" name="confirm" type="password" autocomplete="new-password" placeholder="Re-enter your password" required>
                    ${pwToggleBtn('Show confirm password')}
                  </div>
                </div>
                <p class="form__error" id="register-error" role="alert" hidden></p>
                <button type="submit" class="btn auth-submit btn--block">Create account</button>
              </form>
              <p class="auth-switch">Already have an account? <a href="#/login" data-auth-switch="login">Log in</a></p>
            </div>
          </div>
        </section>
      </div>`;

    const split = $('.auth-split', root);
    const loginPanel = $('.auth-panel--login', split);
    const regPanel = $('.auth-panel--register', split);
    const loginForm = $('#login-form', split);
    const regForm = $('#register-form', split);
    const loginErr = $('#login-error', split);
    const regErr = $('#register-error', split);
    const forgotForm = $('#forgot-form', split);
    const forgotEmail = $('#forgot-email', split);
    const forgotErr = $('#forgot-error', split);
    const forgotSuccess = $('#forgot-success', split);
    const forgotToggle = $('#forgot-toggle', split);
    const forgotBack = $('#forgot-back', split);

    // Graceful image fallbacks for welcome backgrounds and brand wordmarks.
    $$('.auth-visual__img', split).forEach(img => {
      const drop = () => img.remove();
      if (img.complete && img.naturalWidth === 0) drop();
      else img.addEventListener('error', drop, { once: true });
    });
    $$('.auth__brand img', split).forEach(img => {
      const fallback = () => {
        img.hidden = true;
        const wm = img.parentElement && $('.auth__brand-wordmark', img.parentElement);
        if (wm) wm.hidden = false;
      };
      if (img.complete && img.naturalWidth === 0) fallback();
      else img.addEventListener('error', fallback, { once: true });
    });

    function syncPanels(activeMode, moveFocus) {
      const reg = activeMode === 'register';
      forgotForm.hidden = true;
      loginForm.hidden = false;
      forgotErr.hidden = true;
      forgotSuccess.hidden = true;
      split.classList.toggle('is-register', reg);
      loginPanel.classList.toggle('is-active', !reg);
      regPanel.classList.toggle('is-active', reg);
      loginPanel.inert = reg;
      regPanel.inert = !reg;
      loginPanel.setAttribute('aria-hidden', String(reg));
      regPanel.setAttribute('aria-hidden', String(!reg));
      if (moveFocus) {
        const heading = reg ? $('#register-title', regPanel) : $('#login-title', loginPanel);
        if (heading) heading.focus({ preventScroll: true });
      }
    }

    syncPanels(mode, false);
    split._setAuthMode = nextMode => syncPanels(nextMode, true);

    split.addEventListener('click', e => {
      const toggle = e.target.closest('[data-toggle-pw]');
      if (toggle) {
        const input = toggle.previousElementSibling;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        toggle.innerHTML = show ? EYE_OFF_SVG : EYE_SVG;
        toggle.setAttribute('aria-pressed', String(show));
        const isConfirm = input.name === 'confirm';
        toggle.setAttribute('aria-label', show
          ? (isConfirm ? 'Hide confirm password' : 'Hide password')
          : (isConfirm ? 'Show confirm password' : 'Show password'));
      }
    });

    function clearFormState(form, errBox) {
      errBox.hidden = true;
      $$('.field--invalid', form).forEach(f => f.classList.remove('field--invalid'));
    }

    function failField(input, errBox, message) {
      const wrap = input && input.closest('.field');
      if (wrap) wrap.classList.add('field--invalid');
      errBox.textContent = message;
      errBox.hidden = false;
      if (input) input.focus();
    }

    [loginForm, regForm, forgotForm].forEach(form => {
      form.addEventListener('input', e => {
        const wrap = e.target.closest('.field');
        if (wrap) wrap.classList.remove('field--invalid');
      });
    });

    forgotToggle.addEventListener('click', () => {
      loginForm.hidden = true;
      forgotForm.hidden = false;
      loginErr.hidden = true;
      forgotErr.hidden = true;
      forgotSuccess.hidden = true;
      forgotEmail.value = '';
      forgotEmail.focus();
    });
    forgotBack.addEventListener('click', () => {
      forgotForm.hidden = true;
      loginForm.hidden = false;
      loginForm.elements.email.focus();
    });

    forgotForm.addEventListener('submit', async e => {
      e.preventDefault();
      clearFormState(forgotForm, forgotErr);
      forgotSuccess.hidden = true;
      const email = String(forgotEmail.value || '').trim();
      if (!Auth.EMAIL_RE.test(email)) {
        failField(forgotEmail, forgotErr, 'Please enter a valid email address.');
        return;
      }
      const btn = forgotForm.querySelector('[type=submit]');
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Sending…';
      try {
        await Auth.requestPasswordReset(email);
        forgotSuccess.textContent = `If an account exists for ${email}, a reset link has been sent. Check your inbox and spam folder.`;
        forgotSuccess.hidden = false;
        forgotEmail.value = '';
      } catch (ex) {
        forgotErr.textContent = ex.message;
        forgotErr.hidden = false;
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    });

    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      clearFormState(loginForm, loginErr);
      const emailEl = loginForm.elements.email;
      const pwEl = loginForm.elements.password;
      const email = String(emailEl.value || '').trim();
      const password = String(pwEl.value || '');

      if (!email) { failField(emailEl, loginErr, 'Please enter your email address.'); return; }
      if (!Auth.EMAIL_RE.test(email)) { failField(emailEl, loginErr, 'Please enter a valid email address.'); return; }
      if (!password) { failField(pwEl, loginErr, 'Please enter your password.'); return; }

      const btn = loginForm.querySelector('[type=submit]');
      const origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Logging in…';
      try {
        const user = await Auth.login(email, password);
        toast(`Welcome back, ${user.name}!`, 'success');
        const target = redirectAfterLogin && (ROUTES[redirectAfterLogin].access !== 'admin' || user.role === 'admin')
          ? redirectAfterLogin : homeFor(user);
        redirectAfterLogin = null;
        go(target);
      } catch (ex) {
        loginErr.textContent = ex.message;
        loginErr.hidden = false;
        btn.disabled = false;
        btn.textContent = origLabel;
      }
    });

    regForm.addEventListener('submit', async e => {
      e.preventDefault();
      clearFormState(regForm, regErr);
      const nameEl = regForm.elements.name;
      const emailEl = regForm.elements.email;
      const affEl = regForm.elements.affiliation;
      const pwEl = regForm.elements.password;
      const confirmEl = regForm.elements.confirm;

      const name = String(nameEl.value || '').trim();
      const email = String(emailEl.value || '').trim();
      const affiliation = String(affEl.value || '').trim();
      const password = String(pwEl.value || '');
      const confirm = String(confirmEl.value || '');

      if (name.length < 2) { failField(nameEl, regErr, 'Please enter your full name.'); return; }
      if (!Auth.EMAIL_RE.test(email)) { failField(emailEl, regErr, 'Please enter a valid email address.'); return; }
      if (password.length < 6) { failField(pwEl, regErr, 'Password must be at least 6 characters.'); return; }
      if (password !== confirm) { failField(confirmEl, regErr, 'Passwords do not match.'); return; }

      const btn = regForm.querySelector('[type=submit]');
      const origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Creating account…';
      try {
        const user = await Auth.register({ name, email, affiliation, password, confirm });
        toast(`Account created. Welcome, ${user.name}!`, 'success');
        const target = redirectAfterLogin && (ROUTES[redirectAfterLogin].access !== 'admin' || user.role === 'admin')
          ? redirectAfterLogin : homeFor(user);
        redirectAfterLogin = null;
        go(target);
      } catch (ex) {
        if (/email/i.test(ex.message)) failField(emailEl, regErr, ex.message);
        else { regErr.textContent = ex.message; regErr.hidden = false; }
        btn.disabled = false;
        btn.textContent = origLabel;
      }
    });
  }

  /* =====================================================================
     Password reset (from the link sent by Supabase Auth)
     ===================================================================== */
  function viewResetPassword(root) {
    root.innerHTML = `
      <section class="section">
        <div class="container container--narrow">
          <div class="auth-reset-card">
            <h1 class="auth__title" tabindex="-1">Set a new password</h1>
            <p class="field__help">Choose a new password for your LAYAG account.</p>
            <form id="reset-form" class="auth-form" novalidate>
              <div class="field">
                <label for="reset-password">New password</label>
                <input id="reset-password" name="password" type="password" autocomplete="new-password" placeholder="At least 6 characters" minlength="6" required>
              </div>
              <div class="field">
                <label for="reset-confirm">Confirm new password</label>
                <input id="reset-confirm" name="confirm" type="password" autocomplete="new-password" placeholder="Re-enter your new password" required>
              </div>
              <p class="form__error" id="reset-error" role="alert" hidden></p>
              <button type="submit" class="btn auth-submit btn--block">Update password</button>
            </form>
            <p class="auth-switch"><a href="#/login">Back to log in</a></p>
          </div>
        </div>
      </section>`;

    const form = $('#reset-form', root);
    const err = $('#reset-error', root);
    const pw = form.elements.password;
    const confirm = form.elements.confirm;

    form.addEventListener('input', e => {
      const wrap = e.target.closest('.field');
      if (wrap) wrap.classList.remove('field--invalid');
      err.hidden = true;
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      err.hidden = true;
      $$('.field--invalid', form).forEach(f => f.classList.remove('field--invalid'));
      const next = String(pw.value || '');
      if (next.length < 6) {
        pw.closest('.field').classList.add('field--invalid');
        err.textContent = 'Password must be at least 6 characters.';
        err.hidden = false;
        pw.focus();
        return;
      }
      if (next !== String(confirm.value || '')) {
        confirm.closest('.field').classList.add('field--invalid');
        err.textContent = 'Passwords do not match.';
        err.hidden = false;
        confirm.focus();
        return;
      }
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Updating…';
      try {
        await Auth.resetPassword(next);
        Auth.logout();
        toast('Password updated. Please log in with your new password.', 'success');
        go('/login');
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Update password';
      }
    });
  }

  /* =====================================================================
     Registered user views
     ===================================================================== */
  function filterBar(controls) {
    return `<div class="filters" role="search">${controls}</div>`;
  }

  function searchControl(id, label, value, placeholder) {
    return `<div class="field field--search"><label for="${id}" class="visually-hidden">${esc(label)}</label>
      <span class="search-icon" aria-hidden="true">⌕</span>
      <input id="${id}" type="search" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></div>`;
  }

  function selectControl(id, label, options, value, allLabel) {
    return `<div class="field field--inline"><label for="${id}">${esc(label)}</label>
      <select id="${id}"><option value="">${esc(allLabel || 'All')}</option>
      ${UI.optionList(options).map(o => `<option value="${esc(o.value)}" ${o.value === value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
      </select></div>`;
  }

  function pagerHTML(total, page, size) {
    const pages = Math.max(1, Math.ceil(total / size));
    if (pages <= 1) return '';
    const cur = Math.max(1, Math.min(page || 1, pages));
    const btn = (p, label, opts) => `<button type="button" class="pager__btn ${opts.active ? 'is-active' : ''}" data-page="${p}" ${opts.disabled ? 'disabled' : ''} ${opts.active ? 'aria-current="page"' : ''} aria-label="${opts.aria || label}">${label}</button>`;
    let nums = '';
    for (let i = 1; i <= pages; i++) nums += btn(i, String(i), { active: i === cur, aria: `Page ${i}` });
    return `<nav class="pager" aria-label="Pagination">
      ${btn(cur - 1, '‹', { disabled: cur === 1, aria: 'Previous page' })}${nums}${btn(cur + 1, '›', { disabled: cur === pages, aria: 'Next page' })}
    </nav>`;
  }

  /* ---------- Wika ---------- */
  function viewWika(root) {
    const st = state.wika;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    root.innerHTML = `
      ${pageHeader('Wika', 'Language Preservation', 'Sinama words and phrases with Filipino and English translations, meanings and usage notes.')}
      ${filterBar(`
        ${searchControl('w-q', 'Search vocabulary', st.q, 'Search Sinama, Filipino or English…')}
        ${selectControl('w-cat', 'Category', C.vocabCategory, st.category)}
        ${selectControl('w-pos', 'Part of speech', C.vocabPos, st.pos)}
        ${selectControl('w-ctx', 'Context', C.vocabContext, st.context)}
      `)}
      <div class="wika-alpha" id="w-alpha" role="group" aria-label="Filter by first letter">
        ${alphabet.map(l => `<button type="button" class="wika-alpha__btn ${st.letter === l ? 'is-active' : ''}" data-letter="${l}" aria-pressed="${st.letter === l}">${l}</button>`).join('')}
      </div>
      <p class="results-count" id="w-count" aria-live="polite"></p>
      <div class="wika-grid" id="w-list"></div>
      <div id="w-pager"></div>
      ${seedNote('Vocabulary entries are sourced from the Sinama-English Dictionary (sinama.org/projects/educating-sama/sinama-english-dictionary/) and should be verified with Sama Dilaut elders and native speakers.')}`;

    const list = $('#w-list', root);
    const alpha = $('#w-alpha', root);
    const syncAlpha = () => $$('.wika-alpha__btn', alpha).forEach(b => {
      const on = b.dataset.letter === st.letter;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });

    const draw = () => {
      const q = norm(st.q);
      const items = Store.all('vocab').filter(v =>
        matches(v, ['word', 'filipino', 'english', 'meaning', 'usage'], q) &&
        (!st.category || v.category === st.category) &&
        (!st.pos || v.pos === st.pos) &&
        (!st.context || v.context === st.context) &&
        (!st.letter || norm(v.word).charAt(0).toUpperCase() === st.letter));
      items.sort((a, b) => a.word.localeCompare(b.word));
      const perPage = 12;
      const pages = Math.max(1, Math.ceil(items.length / perPage));
      st.page = Math.max(1, Math.min(st.page || 1, pages));
      $('#w-count', root).textContent = `${items.length} ${items.length === 1 ? 'entry' : 'entries'}`;
      $('#w-pager', root).innerHTML = pagerHTML(items.length, st.page, perPage);
      list.innerHTML = items.length ? items.slice((st.page - 1) * perPage, st.page * perPage).map(v => `
        <article class="wika-card" data-id="${v.id}" tabindex="0" role="button" aria-label="View details for ${esc(v.word)}">
          <h3 class="wika-card__word">${esc(String(v.word).toUpperCase())}</h3>
          <span class="wika-card__pos">${esc(v.pos)}</span>
          <div class="wika-card__trans">
            <span class="wika-card__fil">${esc(v.filipino)}</span>
            <span class="wika-card__en">${esc(v.english)}</span>
          </div>
          <span class="wika-card__cat">${esc(v.category)}</span>
        </article>`).join('')
        : emptyState('No words found', 'Try a different search term, letter or filters.', '<button type="button" class="btn btn--ghost" data-clear>Clear filters</button>');
    };

    bindFilters(root, st, { 'w-q': 'q', 'w-cat': 'category', 'w-pos': 'pos', 'w-ctx': 'context' }, draw);
    alpha.addEventListener('click', e => {
      const b = e.target.closest('[data-letter]');
      if (!b) return;
      st.letter = st.letter === b.dataset.letter ? '' : b.dataset.letter;
      st.page = 1;
      syncAlpha();
      draw();
    });
    $('#w-pager', root).addEventListener('click', e => {
      const b = e.target.closest('[data-page]');
      if (b) { st.page = Number(b.dataset.page); draw(); }
    });
    const openFromEvent = e => {
      const card = e.target.closest('.wika-card');
      if (card) showVocab(Store.byId('vocab', card.dataset.id));
    };
    list.addEventListener('click', e => {
      if (e.target.closest('[data-clear]')) { Object.assign(st, { q: '', category: '', pos: '', context: '', letter: '', page: 1 }); syncAlpha(); viewWika(root); return; }
      openFromEvent(e);
    });
    list.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.wika-card')) { e.preventDefault(); openFromEvent(e); }
    });
    draw();
  }

  function closeVocabOverlay() {
    if (!vocabOverlay) return;
    const el = vocabOverlay;
    vocabOverlay = null;
    if (el._onKey) document.removeEventListener('keydown', el._onKey);
    if (el._onResize) window.removeEventListener('resize', el._onResize);
    el.classList.remove('is-open');
    document.body.classList.remove('vocab-open');
    const remove = () => el.remove();
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) remove();
    else setTimeout(remove, 360);
  }

  function showVocab(v) {
    if (!v) return;
    closeVocabOverlay();

    const overlay = document.createElement('div');
    overlay.className = 'vocab-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `${v.word} — word details`);
    overlay.innerHTML = `
      <button type="button" class="vocab-overlay__close" aria-label="Close word details">✕</button>
      <div class="vocab-overlay__scroll">
        <div class="vocab-overlay__content">
          <div class="vocab-hero">
            <p class="vocab-kicker">${esc(v.category)}</p>
            <h2 class="vocab-word">${esc(String(v.word).toUpperCase())}</h2>
            <div class="vocab-labels">
              <span class="vocab-label">${esc(v.pos)}</span>
              <span class="vocab-label">${esc(v.context || 'General')}</span>
            </div>
            <p class="vocab-scroll-hint">Scroll for meaning &amp; usage ↓</p>
          </div>
          <div class="vocab-details">
            <div class="vocab-trans">
              <div class="vocab-trans__box vocab-trans__box--fil"><span>Filipino</span><strong>${esc(v.filipino || '—')}</strong></div>
              <div class="vocab-trans__box vocab-trans__box--en"><span>English</span><strong>${esc(v.english || '—')}</strong></div>
            </div>
            <div class="vocab-detail-block">
              <p class="vocab-detail-label">Definition</p>
              <p>${esc(v.meaning || 'No definition is recorded for this entry yet.')}</p>
            </div>
            <div class="vocab-detail-block">
              <p class="vocab-detail-label">Usage context</p>
              <p>${esc(v.usage || 'Everyday community and maritime usage notes are still being documented.')}</p>
            </div>
            ${v.contributedBy ? `<div class="vocab-detail-block"><p class="vocab-detail-label">Contributed by</p><p>${esc(v.contributedBy)}</p></div>` : ''}
            <div class="vocab-detail-block">
              <p class="vocab-detail-label">Source</p>
              <p>${esc(v.source || 'Community documentation — verify with Sama Dilaut elders and native speakers.')}</p>
            </div>
          </div>
        </div>
      </div>`;

    document.body.appendChild(overlay);
    vocabOverlay = overlay;
    document.body.classList.add('vocab-open');
    requestAnimationFrame(() => overlay.classList.add('is-open'));

    // Scroll-driven reveal: the huge word lifts and shrinks while the
    // details below grow into view; scrolling back reverses both.
    const scroller = $('.vocab-overlay__scroll', overlay);
    const hero = $('.vocab-hero', overlay);
    const wordEl = $('.vocab-word', overlay);
    const detailsEl = $('.vocab-details', overlay);
    const updateReveal = () => {
      if (!scroller || !wordEl || !detailsEl) return;
      const span = (hero && hero.offsetHeight ? hero.offsetHeight : window.innerHeight) * 0.85;
      const p = Math.max(0, Math.min(1, scroller.scrollTop / span));
      if (wordEl.style.transition !== 'opacity .25s ease') wordEl.style.transition = 'opacity .25s ease';
      wordEl.style.transform = `translate3d(0, ${(-p * 44).toFixed(2)}px, 0) scale(${(1 - p * 0.5).toFixed(4)})`;
      wordEl.style.opacity = String(1 - p * 0.3);
      detailsEl.style.transform = `scale(${(0.72 + p * 0.28).toFixed(4)})`;
      detailsEl.style.opacity = String(0.5 + p * 0.5);
    };
    if (scroller) scroller.addEventListener('scroll', updateReveal, { passive: true });
    overlay._onResize = updateReveal;
    window.addEventListener('resize', updateReveal, { passive: true });

    const closeBtn = $('.vocab-overlay__close', overlay);
    if (closeBtn) {
      closeBtn.addEventListener('click', closeVocabOverlay);
      requestAnimationFrame(() => closeBtn.focus());
    }
    overlay.addEventListener('click', e => { if (e.target === overlay) closeVocabOverlay(); });
    overlay._onKey = e => { if (e.key === 'Escape') closeVocabOverlay(); };
    document.addEventListener('keydown', overlay._onKey);
  }

  function dl(pairs) {
    const rows = pairs.filter(([, val]) => val);
    return rows.length ? `<dl class="meta">${rows.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>` : '';
  }

  /** Binds inputs (by id) to keys on a state object and redraws on change. */
  function bindFilters(root, st, map, draw) {
    Object.entries(map).forEach(([id, key]) => {
      const el = $('#' + id, root);
      if (!el) return;
      const handler = () => { st[key] = el.value; if ('page' in st) st.page = 1; draw(); };
      el.addEventListener(el.type === 'search' ? 'input' : 'change', el.type === 'search' ? debounce(handler, 150) : handler);
    });
  }

  /* ---------- Kultura ---------- */
  function viewKultura(root) {
    const st = state.kultura;
    const cats = entries(C.culture);
    root.innerHTML = `
      ${pageHeader('Kultura', 'Cultural Heritage Gallery', 'Traditional boats, fishing and maritime livelihood, clothing, food, music and dance, crafts, and settlements of the Sama Dilaut — each with its description and significance.')}
      <div class="chips" role="group" aria-label="Filter by category" id="k-chips">
        <button type="button" class="chip" data-cat="" aria-pressed="${!st.category}">All</button>
        ${cats.map(c => `<button type="button" class="chip" data-cat="${c.value}" aria-pressed="${st.category === c.value}">${esc(c.label)}</button>`).join('')}
      </div>
      ${filterBar(searchControl('k-q', 'Search gallery', st.q, 'Search by name, material, ingredient…'))}
      <div id="k-note"></div>
      <p class="results-count" id="k-count" aria-live="polite"></p>
      <div class="kultura-grid" id="k-list"></div>
      <div id="k-pager"></div>
      ${seedNote()}`;

    const list = $('#k-list', root);
    const draw = () => {
      const q = norm(st.q);
      const items = Store.all('culture').filter(c =>
        (!st.category || c.category === st.category) &&
        matches(c, ['name', 'subtype', 'description', 'significance', 'materials', 'ingredients', 'uses', 'origin'], q));
      $$('.chip', root).forEach(ch => ch.setAttribute('aria-pressed', String(ch.dataset.cat === st.category)));
      $('#k-note', root).innerHTML = st.category === 'food' ? foodNote() : '';
      const perPage = 12;
      const pages = Math.max(1, Math.ceil(items.length / perPage));
      st.page = Math.max(1, Math.min(st.page || 1, pages));
      $('#k-count', root).textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
      $('#k-pager', root).innerHTML = pagerHTML(items.length, st.page, perPage);
      list.innerHTML = items.length ? items.slice((st.page - 1) * perPage, st.page * perPage).map(c => `
        <article class="kultura-card ${c.image ? '' : 'kultura-card--text'}" data-id="${c.id}" tabindex="0" role="button" aria-label="View details for ${esc(c.name)}">
          ${c.image ? `<div class="kultura-card__art"><img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy"></div>` : ''}
          <p class="kultura-card__cat">${esc(C.culture[c.category] || c.category)}</p>
          <h3 class="kultura-card__name">${esc(c.name)}</h3>
          ${c.subtype ? `<span class="kultura-card__sub">${esc(c.subtype)}</span>` : ''}
        </article>`).join('')
        : emptyState('Nothing in the gallery matches', 'Try another keyword or category.');
    };

    $('#k-chips', root).addEventListener('click', e => {
      const ch = e.target.closest('[data-cat]');
      if (ch) { st.category = ch.dataset.cat; st.page = 1; draw(); }
    });
    $('#k-pager', root).addEventListener('click', e => {
      const b = e.target.closest('[data-page]');
      if (b) { st.page = Number(b.dataset.page); draw(); }
    });
    bindFilters(root, st, { 'k-q': 'q' }, draw);
    const openFromEvent = e => {
      const card = e.target.closest('.kultura-card');
      if (card) showCulture(Store.byId('culture', card.dataset.id));
    };
    list.addEventListener('click', openFromEvent);
    list.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.kultura-card')) { e.preventDefault(); openFromEvent(e); }
    });
    draw();
  }

  const foodNote = () => `<aside class="note note--warm" role="note"><span class="note__icon" aria-hidden="true">!</span>
    <p>Recipes, ingredients and even dish names can vary across Sama Dilaut families and communities. The descriptions here are general and are not presented as the only “authentic” version.</p></aside>`;

  function closeCultureOverlay() {
    if (!cultureOverlay) return;
    const el = cultureOverlay;
    cultureOverlay = null;
    if (el._onKey) document.removeEventListener('keydown', el._onKey);
    if (el._onResize) window.removeEventListener('resize', el._onResize);
    el.classList.remove('is-open');
    document.body.classList.remove('vocab-open');
    const remove = () => el.remove();
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) remove();
    else setTimeout(remove, 360);
  }

  function showCulture(c) {
    if (!c) return;
    showDetail({
      kicker: C.culture[c.category] || c.category, name: c.name, image: c.image, label: c.subtype,
      ariaLabel: `${c.name} — cultural heritage details`, lede: c.description,
      pairs: [['Origin / history', c.origin], ['Materials / construction', c.materials], ['Ingredients', c.ingredients],
        ['Uses / occasions', c.uses], ['Significance', c.significance], ['Contributed by', c.contributedBy], ['Reference / source', c.source]],
      extra: c.category === 'food' ? foodNote() : ''
    });
  }

  /** Full-screen detail reveal shared by Kultura and Kasaysayan. The image box only renders when an image exists. */
  function showDetail(d) {
    closeCultureOverlay();

    const overlay = document.createElement('div');
    overlay.className = 'vocab-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', d.ariaLabel || d.name);
    overlay.innerHTML = `
      <button type="button" class="vocab-overlay__close" aria-label="Close details">✕</button>
      <div class="vocab-overlay__scroll">
        <div class="vocab-overlay__content">
          <div class="vocab-hero culture-hero ${d.image ? '' : 'culture-hero--text'}">
            <p class="vocab-kicker">${esc(d.kicker)}</p>
            ${d.image ? `<div class="culture-hero__media"><img src="${esc(d.image)}" alt="${esc(d.name)}"></div>` : ''}
            <h2 class="culture-hero__name">${esc(d.name)}</h2>
            ${d.label ? `<div class="vocab-labels"><span class="vocab-label">${esc(d.label)}</span></div>` : ''}
            <p class="vocab-scroll-hint">Scroll for details ↓</p>
          </div>
          <div class="vocab-details culture-details">
            <div class="culture-lede">${esc(d.lede)}</div>
            ${dl(d.pairs || [])}
            ${d.extra || ''}
          </div>
        </div>
      </div>`;

    document.body.appendChild(overlay);
    cultureOverlay = overlay;
    document.body.classList.add('vocab-open');
    requestAnimationFrame(() => overlay.classList.add('is-open'));

    const scroller = $('.vocab-overlay__scroll', overlay);
    const hero = $('.culture-hero', overlay);
    const media = $('.culture-hero__media', overlay);
    const nameEl = $('.culture-hero__name', overlay);
    const detailsEl = $('.culture-details', overlay);
    const updateReveal = () => {
      if (!scroller || !detailsEl) return;
      const span = (hero && hero.offsetHeight ? hero.offsetHeight : window.innerHeight) * 0.85;
      const p = Math.max(0, Math.min(1, scroller.scrollTop / span));
      if (media) {
        media.style.transform = `translate3d(0, ${(-p * 34).toFixed(2)}px, 0) scale(${(1 - p * 0.42).toFixed(4)})`;
        media.style.opacity = String(1 - p * 0.35);
      }
      if (nameEl) {
        if (nameEl.style.transition !== 'opacity .25s ease') nameEl.style.transition = 'opacity .25s ease';
        nameEl.style.transform = `translate3d(0, ${(-p * 24).toFixed(2)}px, 0) scale(${(1 - p * 0.22).toFixed(4)})`;
      }
      detailsEl.style.transform = `scale(${(0.72 + p * 0.28).toFixed(4)})`;
      detailsEl.style.opacity = String(0.5 + p * 0.5);
    };
    if (scroller) scroller.addEventListener('scroll', updateReveal, { passive: true });
    overlay._onResize = updateReveal;
    window.addEventListener('resize', updateReveal, { passive: true });

    const closeBtn = $('.vocab-overlay__close', overlay);
    if (closeBtn) {
      closeBtn.addEventListener('click', closeCultureOverlay);
      requestAnimationFrame(() => closeBtn.focus());
    }
    overlay._onKey = e => { if (e.key === 'Escape') closeCultureOverlay(); };
    document.addEventListener('keydown', overlay._onKey);
  }

  /* ---------- Kasaysayan ---------- */
  function viewKasaysayan(root) {
    const st = state.kasaysayan;
    const sections = entries(C.history);
    root.innerHTML = `
      ${pageHeader('Kasaysayan', 'History', 'Origins, maritime lifestyle, community leadership, oral literature, and the changes and challenges faced by the Sama Dilaut, with a historical timeline.')}
      <div class="chips" role="group" aria-label="Filter by section" id="h-chips">
        <button type="button" class="chip" data-sec="" aria-pressed="${!st.section}">All topics</button>
        ${sections.map(s => `<button type="button" class="chip" data-sec="${s.value}" aria-pressed="${st.section === s.value}">${esc(s.label)}</button>`).join('')}
      </div>
      ${filterBar(searchControl('h-q', 'Search history', st.q, 'Search topics and timeline…'))}
      <section aria-labelledby="h-tl-title" class="timeline-wrap">
        <div class="timeline-head">
          <h2 id="h-tl-title" class="section__title">Historical Timeline</h2>
        </div>
        <p class="timeline-hint">Scroll sideways to explore the events</p>
        <div class="timeline" id="h-timeline"><ol class="timeline__track"></ol></div>
      </section>

      <section class="topics-section" aria-labelledby="h-topics-title">
        <h2 id="h-topics-title" class="section__title">Topics</h2>
        <div id="h-list" class="history-cards"></div>
      </section>
      ${seedNote('Dates marked “Needs local verification” are approximate or unconfirmed. Editors should confirm them with historians and primary sources before publication.')}`;

    const draw = () => {
      const q = norm(st.q);
      $$('.chip', root).forEach(ch => ch.setAttribute('aria-pressed', String(ch.dataset.sec === st.section)));
      const items = Store.all('history').filter(h =>
        (!st.section || h.section === st.section) && matches(h, ['title', 'summary', 'details', 'period'], q));
      const groups = sections.filter(s => !st.section || s.value === st.section)
        .map(s => ({ s, items: items.filter(i => i.section === s.value) })).filter(g => g.items.length);

      $('#h-list', root).innerHTML = groups.length ? groups.map(g => `
        <div class="history-group">
          <h3 class="history-group__title">${esc(g.s.label)}</h3>
          <div class="history-cards__row">
            ${g.items.map(h => `
              <article class="history-card" data-id="${h.id}" tabindex="0" role="button" aria-label="View details for ${esc(h.title)}">
                <h4 class="history-card__title">${esc(h.title)}</h4>
                ${h.period ? `<span class="history-card__period">${esc(h.period)}</span>` : ''}
                <p class="history-card__summary">${esc(h.summary)}</p>
                <span class="history-card__hint">Click to view details</span>
              </article>`).join('')}
          </div>
        </div>`).join('')
        : emptyState('No topics match', 'Try another keyword or section.');

      const tl = Store.all('timeline').filter(t =>
        (!st.status || t.status === st.status) && matches(t, ['title', 'description', 'date'], q));
      $('.timeline__track', root).innerHTML = tl.length ? tl.map(t => `
        <li class="timeline__item ${t.status === 'Widely documented' ? '' : 'is-unverified'}">
          <p class="timeline__date">${esc(t.date)}</p>
          <h3 class="timeline__title">${esc(t.title)}</h3>
          <p class="timeline__desc">${esc(t.description)}</p>
          <span class="badge ${t.status === 'Widely documented' ? 'badge--approved' : 'badge--pending'}">${t.status === 'Widely documented' ? '✓' : '?'} ${esc(t.status)}</span>
        </li>`).join('')
        : `<li class="timeline__empty">${emptyState('No timeline events match', '')}</li>`;

      timelineCards = $$('.timeline__item', timeline);
      updateTimelineScale();
    };

    const timeline = $('#h-timeline', root);
    let timelineCards = [];
    const updateTimelineScale = () => {
      if (!timeline || !timelineCards.length) return;
      const track = $('.timeline__track', timeline);
      const trackLeft = track ? track.offsetLeft : 0;
      const center = timeline.scrollLeft + timeline.clientWidth / 2;
      timelineCards.forEach(item => {
        const itemCenter = trackLeft + item.offsetLeft + item.offsetWidth / 2;
        const dist = Math.min(Math.abs(itemCenter - center) / (timeline.clientWidth / 2 || 1), 1.6);
        const scale = Math.max(0.74, 1 - dist * 0.32);
        item.style.transform = `scale(${scale.toFixed(4)})`;
        item.style.opacity = String(Math.max(0.5, 1 - dist * 0.3));
      });
    };
    const centerFirstEvent = () => {
      const first = timelineCards[0];
      if (first && timeline) {
        const track = $('.timeline__track', timeline);
        const left = (track ? track.offsetLeft : 0) + first.offsetLeft;
        timeline.scrollLeft = left - (timeline.clientWidth - first.offsetWidth) / 2;
      }
    };

    $('#h-chips', root).addEventListener('click', e => {
      const ch = e.target.closest('[data-sec]');
      if (ch) { st.section = ch.dataset.sec; draw(); }
    });
    bindFilters(root, st, { 'h-q': 'q' }, draw);
    if (timeline) {
      timeline.addEventListener('scroll', updateTimelineScale, { passive: true });
      const onTimelineResize = () => {
        if (document.contains(timeline)) updateTimelineScale();
        else window.removeEventListener('resize', onTimelineResize);
      };
      window.addEventListener('resize', onTimelineResize, { passive: true });
    }
    const openHistory = e => {
      const card = e.target.closest('.history-card');
      const h = card && Store.byId('history', card.dataset.id);
      if (!h) return;
      showDetail({
        kicker: C.history[h.section] || h.section, name: h.title, image: h.image, label: h.period,
        ariaLabel: `${h.title} — history details`, lede: h.details || h.summary,
        pairs: [['Summary', h.details ? h.summary : ''], ['Contributed by', h.contributedBy], ['Reference / source', h.source]]
      });
    };
    const list = $('#h-list', root);
    list.addEventListener('click', openHistory);
    list.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.history-card')) {
        e.preventDefault();
        openHistory(e);
      }
    });
    draw();
    centerFirstEvent();
    updateTimelineScale();
  }

  /* ---------- Community contribution ---------- */
  function viewContribute(root, user) {
    const schema = SCHEMA.contribution;
    root.innerHTML = `
      ${pageHeader('Ambag', 'Community Contribution', 'Share a word, a cultural tradition or a piece of history. An administrator will review your submission before it is published.')}
      <div class="contribute-layout">
        <form id="c-form" class="panel form form--grid" novalidate>
          ${fieldsHTML(schema, { type: 'vocabulary' }, 'c')}
          <div class="form__actions field--full">
            <button type="reset" class="btn btn--ghost">Clear</button>
            <button type="submit" class="btn btn--primary">Submit for review</button>
          </div>
        </form>
        <aside class="panel panel--soft">
          <h2 class="panel__title">Guidelines</h2>
          <ul class="checklist">
            <li>Write the Sinama term as it is spoken in your community, and note spelling variants.</li>
            <li>Always add a source: an elder, a book, a museum, or your own family tradition.</li>
            <li>Mark uncertain dates as approximate. Do not guess.</li>
            <li>Recipes and practices vary by family — say whose version it is.</li>
            <li>Only upload images you took or have permission to share.</li>
          </ul>
          <p class="muted">Track the status of your submissions in <a href="#/my-contributions">My Contributions</a>.</p>
        </aside>
      </div>`;

    const form = $('#c-form', root);
    const applyType = () => {
      const type = form.elements.type.value;
      $$('[data-show-if]', form).forEach(w => {
        const [, vals] = w.dataset.showIf.split(':');
        w.hidden = !vals.split('|').includes(type);
      });
      $('label[for="c-title"]', form).firstChild.textContent =
        { vocabulary: 'Sinama term ', culture: 'Item name ', history: 'Historical topic / title ' }[type];
    };
    form.elements.type.addEventListener('change', applyType);
    form.addEventListener('reset', () => setTimeout(() => {
      $$('[data-preview]', form).forEach(p => { p.innerHTML = ''; });
      form.elements.image__current.value = ''; delete form.elements.image.dataset.dataUrl;
      applyType();
    }));
    wireFileFields(form);
    applyType();

    form.addEventListener('submit', e => {
      e.preventDefault();
      try {
        const d = readFields(form, schema);
        const { type, title, source, image } = d;
        const category = d.v_category || d.c_category || d.h_category;
        const payload = {};
        ['pos', 'filipino', 'english', 'meaning', 'usage', 'subtype', 'description', 'materials', 'significance', 'period', 'details']
          .forEach(k => { if (d[k]) payload[k] = d[k]; });
        Store.insert('contributions', { userId: user.id, type, title, category, payload, source, image, status: 'Pending' });
        toast('Thank you! Your contribution was submitted for review.', 'success');
        go('/my-contributions');
      } catch (ex) { toast(ex.message, 'error'); }
    });
  }

  function categoryLabel(type, cat) {
    if (type === 'culture') return C.culture[cat] || cat;
    if (type === 'history') return C.history[cat] || cat;
    return cat;
  }

  function contributionDetailHTML(c, showUser) {
    const p = c.payload || {};
    const author = showUser ? Store.byId('users', c.userId) : null;
    return `
      <div class="detail ${c.image ? 'detail--media' : ''}">
        ${c.image ? `<div class="detail__art"><img src="${esc(c.image)}" alt="Image submitted with ${esc(c.title)}"></div>` : ''}
        <div>
          <div class="card__meta"><span class="tag tag--gold">${esc(CONTRIB_TYPES[c.type])}</span><span class="tag">${esc(categoryLabel(c.type, c.category))}</span>${badge(c.status)}</div>
          ${dl([
            ['Submitted by', author ? `${author.name} (${author.email})` : (showUser ? 'Deleted user' : '')],
            ['Submitted', fmtDate(c.createdAt)],
            ['Part of speech', p.pos], ['Filipino', p.filipino], ['English', p.english],
            ['Meaning', p.meaning], ['Usage notes', p.usage],
            ['Type / classification', p.subtype], ['Description', p.description], ['Ingredients / materials', p.materials], ['Significance', p.significance],
            ['Period / era', p.period], ['Details', p.details],
            ['Reference / source', c.source],
            ['Reviewed', c.reviewedAt ? fmtDate(c.reviewedAt) : '']
          ])}
          ${c.status === 'Rejected' && c.rejectionReason ? `<div class="reason"><strong>Reason for rejection</strong><p>${esc(c.rejectionReason)}</p></div>` : ''}
        </div>
      </div>`;
  }

  /* ---------- My Contributions ---------- */
  function viewMyContributions(root, user) {
    const st = state.my;
    root.innerHTML = `
      ${pageHeader('Ambag', 'My Contributions', 'Track the review status of everything you have shared.', '<a class="btn btn--primary" href="#/contribute">＋ New contribution</a>')}
      <div class="chips" role="group" aria-label="Filter by status" id="m-chips"></div>
      <div id="m-list" class="stack"></div>`;

    const draw = () => {
      const mine = Store.all('contributions').filter(c => c.userId === user.id).sort(byNewest);
      const count = s => mine.filter(c => !s || c.status === s).length;
      $('#m-chips', root).innerHTML = ['', 'Pending', 'Approved', 'Rejected'].map(s =>
        `<button type="button" class="chip" data-status="${s}" aria-pressed="${st.status === s}">${s || 'All'} <span class="chip__count">${count(s)}</span></button>`).join('');
      const items = mine.filter(c => !st.status || c.status === st.status);
      $('#m-list', root).innerHTML = items.length ? items.map(c => `
        <article class="contrib contrib--${c.status.toLowerCase()}">
          <div class="contrib__main">
            <div class="card__meta"><span class="tag tag--gold">${esc(CONTRIB_TYPES[c.type])}</span><span class="tag">${esc(categoryLabel(c.type, c.category))}</span></div>
            <h3>${esc(c.title)}</h3>
            <p class="muted">Submitted ${esc(fmtDate(c.createdAt))}${c.reviewedAt ? ` · Reviewed ${esc(fmtDate(c.reviewedAt))}` : ''}</p>
            ${c.status === 'Rejected' ? `<div class="reason"><strong>Reason for rejection</strong><p>${esc(c.rejectionReason || 'No reason given.')}</p></div>` : ''}
            ${c.status === 'Approved' ? `<p class="success-text">Published to ${{ vocabulary: 'Wika', culture: 'Kultura', history: 'Kasaysayan' }[c.type]}. Salamat!</p>` : ''}
          </div>
          <div class="contrib__side">
            ${badge(c.status)}
            <button type="button" class="btn btn--ghost btn--small" data-view="${c.id}">View</button>
            ${c.status === 'Pending' ? `<button type="button" class="btn btn--ghost btn--small btn--danger-text" data-withdraw="${c.id}">Withdraw</button>` : ''}
          </div>
        </article>`).join('')
        : emptyState(st.status ? `No ${st.status.toLowerCase()} contributions` : 'No contributions yet',
          'Share a Sinama word, tradition or story with the community.', '<a class="btn btn--primary" href="#/contribute">Make a contribution</a>');
    };

    root.addEventListener('click', async e => {
      const chip = e.target.closest('[data-status]');
      if (chip) { st.status = chip.dataset.status; draw(); return; }
      const v = e.target.closest('[data-view]');
      if (v) {
        const c = Store.byId('contributions', v.dataset.view);
        openModal({ title: c.title, wide: !!c.image, body: contributionDetailHTML(c, false) });
        return;
      }
      const w = e.target.closest('[data-withdraw]');
      if (w && await confirmDialog({ title: 'Withdraw contribution?', message: 'This pending submission will be removed from the review queue.', confirmText: 'Withdraw', danger: true })) {
        Store.destroy('contributions', w.dataset.withdraw);
        toast('Contribution withdrawn.', 'success');
        draw();
      }
    });
    draw();
  }

  /* ---------- Profile ---------- */
  function viewProfile(root, user) {
    const mine = Store.all('contributions').filter(c => c.userId === user.id);
    const n = s => mine.filter(c => c.status === s).length;
    root.innerHTML = `
      ${pageHeader('Account', 'User Profile', 'Manage your account information.')}
      <div class="profile-layout">
        <aside class="panel profile-card">
          <button type="button" class="avatar avatar--lg avatar-btn" data-change-avatar aria-label="Change profile picture">${user.avatar ? `<img src="${esc(user.avatar)}" alt="">` : esc(initials(user.name))}</button>
          <h2>${esc(user.name)}</h2>
          <p class="muted">${esc(user.email)}</p>
          ${badge(user.role === 'admin' ? 'admin' : 'user')}
          ${dl([['Affiliation', user.affiliation], ['Member since', fmtDate(user.createdAt, false)], ['Last login', fmtDate(user.lastLoginAt)]])}
          <div class="mini-stats">
            <div><strong>${mine.length}</strong><span>Submitted</span></div>
            <div><strong>${n('Approved')}</strong><span>Approved</span></div>
            <div><strong>${n('Pending')}</strong><span>Pending</span></div>
          </div>
        </aside>
        <div class="stack">
          <form id="p-form" class="panel form form--grid" novalidate>
            <h2 class="panel__title field--full">Basic information</h2>
            ${fieldsHTML([
              { name: 'name', label: 'Display name', required: true, autocomplete: 'name' },
              { name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'email' },
              { name: 'affiliation', label: 'Affiliation', full: true, placeholder: 'School, community or organization' },
              { name: 'bio', label: 'Short bio', type: 'textarea', rows: 3 }
            ], user, 'p')}
            <div class="form__actions field--full"><button type="submit" class="btn btn--primary">Save changes</button></div>
          </form>
          <form id="pw-form" class="panel form form--grid" novalidate>
            <h2 class="panel__title field--full">Change password</h2>
            <div class="field field--full"><label for="pw-cur">Current password</label><input id="pw-cur" name="current" type="password" autocomplete="current-password" required></div>
            <div class="field"><label for="pw-new">New password</label><input id="pw-new" name="next" type="password" autocomplete="new-password" minlength="6" required></div>
            <div class="field"><label for="pw-conf">Confirm new password</label><input id="pw-conf" name="confirm" type="password" autocomplete="new-password" required></div>
            <div class="form__actions field--full"><button type="submit" class="btn btn--ghost">Update password</button></div>
          </form>
        </div>
      </div>`;

    bindAvatarButtons(root, user);

    $('#p-form', root).addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const d = readFields(e.target, [{ name: 'name', required: true }, { name: 'email', required: true }, { name: 'affiliation' }, { name: 'bio' }]);
        d.email = d.email.toLowerCase();
        if (!Auth.EMAIL_RE.test(d.email)) throw new Error('Please enter a valid email address.');
        const other = Auth.findByEmail(d.email);
        if (other && other.id !== user.id) throw new Error('That email is already used by another account.');
        if (d.email !== String(user.email || '').toLowerCase() && !(await Auth.changeEmail(d.email))) {
          d.email = user.email;
          toast('Check your inbox to confirm the new email address.', 'info');
        }
        Store.update('users', user.id, d);
        toast('Profile updated.', 'success');
        render();
      } catch (ex) { toast(ex.message, 'error'); }
    });

    $('#pw-form', root).addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      try {
        if (f.next.value !== f.confirm.value) throw new Error('New passwords do not match.');
        await Auth.changePassword(Store.byId('users', user.id), f.current.value, f.next.value);
        f.reset();
        toast('Password updated.', 'success');
      } catch (ex) { toast(ex.message, 'error'); }
    });
  }

  /* =====================================================================
     Administrator views
     ===================================================================== */
  function viewDashboard(root) {
    const con = Store.all('contributions');
    const users = Store.all('users');
    const cnt = s => con.filter(c => c.status === s).length;
    const cards = [
      ['Vocabulary entries', Store.all('vocab').length, '/admin/language', 'ا'],
      ['Cultural items', Store.all('culture').length, '/admin/culture', '❋'],
      ['Historical entries', Store.all('history').length, '/admin/history', '☾'],
      ['Timeline events', Store.all('timeline').length, '/admin/history', '⟟'],
      ['Pending contributions', cnt('Pending'), '/admin/contributions', '◷', 'pending'],
      ['Approved contributions', cnt('Approved'), '/admin/contributions', '✓', 'approved'],
      ['Rejected contributions', cnt('Rejected'), '/admin/contributions', '✕', 'rejected'],
      ['Registered users', users.length, '/admin/users', '◉']
    ];
    const pending = con.filter(c => c.status === 'Pending').sort(byNewest).slice(0, 5);

    // Daily analytics — visitor section visits and logins (last 14 days).
    const a = Store.analytics();
    const now = Date.now();
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * 864e5);
      const key = d.toISOString().slice(0, 10);
      days.push({
        key,
        label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        logins: a.logins.filter(l => String(l.at).slice(0, 10) === key).length,
        sections: a.dailyVisits[key] || {}
      });
    }
    // Only visitor activity in these six sections is counted.
    const sectionNames = VISITOR_SECTIONS.map(([label]) => label);
    const aliases = Object.fromEntries(VISITOR_SECTIONS);
    const palette = ['#E3BD67', '#C5A46D', '#D4A02A', '#8C6B3F', '#F0D58A', '#A97E3C'];
    const visitorCount = (day, name) => {
      let total = 0;
      (aliases[name] || [name]).forEach(key => {
        const row = day.sections[key];
        if (!row) return;
        total += typeof row === 'number' ? row : (row.visitor || 0);
      });
      return total;
    };
    const dayTotal = day => sectionNames.reduce((s, n) => s + visitorCount(day, n), 0);
    const maxDaily = Math.max(1, ...days.map(dayTotal));
    const maxLogins = Math.max(1, ...days.map(d => d.logins));
    const legend = sectionNames.map((n, i) => `<span class="chart-legend__item"><i style="background:${palette[i % palette.length]}"></i>${esc(n)}</span>`).join('');
    const visitChart = sectionNames.length ? `
      <div class="stack-bars" role="img" aria-label="Stacked bar chart of visitor section visits per day for the last 14 days">
        ${days.map((day, i) => `
          <div class="stack-bars__col">
            ${sectionNames.map((name, si) => {
              const n = visitorCount(day, name);
              return n ? `<span class="stack-bars__seg" style="height:${(n / maxDaily * 100).toFixed(2)}%;background:${palette[si % palette.length]}" data-tip="${esc(name)} — ${esc(day.label)}: ${n} visit${n === 1 ? '' : 's'}"></span>` : '';
            }).join('')}
            <span class="stack-bars__label">${(13 - i) % 2 === 0 ? esc(day.label) : ''}</span>
          </div>`).join('')}
        <span class="stack-bars__max" aria-hidden="true">${maxDaily}</span>
      </div>
      <div class="chart-legend">${legend}</div>`
      : emptyState('No visits recorded yet', 'Visits are counted as visitors open each module.');

    root.innerHTML = `
      ${pageHeader('Administrator', 'Dashboard', 'An overview of LAYAG content, contributions and community, with daily visit and login analytics.')}
      <div class="grid grid--4 summary">
        ${cards.map(([l, n, p, i, tone]) => `
          <a class="summary-card ${tone ? 'summary-card--' + tone : ''}" href="#${p}">
            <span class="summary-card__icon" aria-hidden="true">${i}</span>
            <span class="summary-card__num">${n}</span>
            <span class="summary-card__label">${esc(l)}</span>
          </a>`).join('')}
      </div>

      <div class="chart-grid">
        <section class="panel chart-panel">
          <div class="panel__head"><h2 class="panel__title">Visitor section visits per day</h2><small class="muted">Last 14 days</small></div>
          ${visitChart}
        </section>
        <section class="panel chart-panel">
          <div class="panel__head"><h2 class="panel__title">Logins per day</h2><small class="muted">Last 14 days</small></div>
          <div class="vbars" role="img" aria-label="Column chart of logins per day for the last 14 days.">
            ${days.map((d, i) => `
              <div class="vbars__col" tabindex="0" data-tip="${esc(d.label)}: ${d.logins} login${d.logins === 1 ? '' : 's'}">
                <span class="vbars__bar" style="height:${d.logins ? Math.max(4, d.logins / maxLogins * 100) : 0}%"></span>
                <span class="vbars__label">${(13 - i) % 2 === 0 ? esc(d.label) : ''}</span>
              </div>`).join('')}
            <span class="vbars__max" aria-hidden="true">${maxLogins}</span>
          </div>
        </section>
      </div>

      <div class="split">
        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Awaiting review</h2><a class="link-arrow" href="#/admin/contributions">Open queue</a></div>
          ${pending.length ? `<ul class="list">${pending.map(c => {
            const u = Store.byId('users', c.userId);
            return `<li><div><strong>${esc(c.title)}</strong><span class="muted"> · ${esc(CONTRIB_TYPES[c.type])}</span>
              <br><small class="muted">by ${esc(u ? u.name : 'Deleted user')} · ${esc(fmtDate(c.createdAt))}</small></div>${badge(c.status)}</li>`;
          }).join('')}</ul>` : emptyState('Queue is clear', 'No contributions are waiting for review.')}
        </section>
        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Newest members</h2><a class="link-arrow" href="#/admin/users">Manage users</a></div>
          <ul class="list">${users.slice().sort(byNewest).slice(0, 5).map(u => `
            <li><div><strong>${esc(u.name)}</strong><br><small class="muted">${esc(u.email)} · joined ${esc(fmtDate(u.createdAt, false))}</small></div>${badge(u.role)}</li>`).join('')}</ul>
        </section>
      </div>`;
  }

  /* ---------- Generic CRUD panel ---------- */
  function crudPanel(host, cfg) {
    const st = state.crud[cfg.key] = state.crud[cfg.key] || { q: '', filter: '', page: 1 };
    if (st.page == null) st.page = 1;
    host.innerHTML = `
      <div class="crud">
        <div class="crud__bar">
          ${searchControl(cfg.key + '-q', 'Search ' + cfg.noun + 's', st.q, `Search ${cfg.noun}s…`)}
          ${cfg.filter ? selectControl(cfg.key + '-f', cfg.filter.label, cfg.filter.options, st.filter) : ''}
          <button type="button" class="btn btn--primary" data-add>＋ Add ${esc(cfg.noun)}</button>
        </div>
        <p class="results-count" data-count aria-live="polite"></p>
        <div class="table-wrap" data-table></div>
        <div data-pager></div>
      </div>`;

    const draw = () => {
      const q = norm(st.q);
      const items = Store.all(cfg.collection).filter(x =>
        matches(x, cfg.searchKeys, q) && (!cfg.filter || !st.filter || x[cfg.filter.key] === st.filter));
      const perPage = 10;
      const pages = Math.max(1, Math.ceil(items.length / perPage));
      st.page = Math.max(1, Math.min(st.page, pages));
      $('[data-count]', host).textContent = `${items.length} ${cfg.noun}${items.length === 1 ? '' : 's'}`;
      $('[data-pager]', host).innerHTML = pagerHTML(items.length, st.page, perPage);
      $('[data-table]', host).innerHTML = items.length ? `
        <table class="table">
          <thead><tr>${cfg.columns.map(c => `<th scope="col">${esc(c.label)}</th>`).join('')}<th scope="col" class="t-right">Actions</th></tr></thead>
          <tbody>${items.slice((st.page - 1) * perPage, st.page * perPage).map(x => `<tr>
            ${cfg.columns.map((c, i) => `<td data-label="${esc(c.label)}">${i === 0 ? `<strong>${c.render(x)}</strong>` : c.render(x)}</td>`).join('')}
            <td class="t-right t-actions">
              <button type="button" class="btn btn--ghost btn--small" data-edit="${x.id}" aria-label="Edit ${esc(x[cfg.titleKey])}">Edit</button>
              <button type="button" class="btn btn--ghost btn--small btn--danger-text" data-del="${x.id}" aria-label="Delete ${esc(x[cfg.titleKey])}">Delete</button>
            </td></tr>`).join('')}
          </tbody>
        </table>` : emptyState(`No ${cfg.noun}s found`, st.q || st.filter ? 'Try clearing the search or filter.' : `Add the first ${cfg.noun}.`);
    };

    const openForm = (item) => {
      const editing = !!item;
      const body = document.createElement('form');
      body.className = 'form form--grid';
      body.id = 'crud-form';
      body.noValidate = true;
      body.innerHTML = fieldsHTML(cfg.schema, item || cfg.defaults || {}, 'm');
      wireFileFields(body);
      openModal({
        title: `${editing ? 'Edit' : 'Add'} ${cfg.noun}`, body, wide: true,
        footer: `<button type="button" class="btn btn--ghost" data-close>Cancel</button>
                 <button type="submit" form="crud-form" class="btn btn--primary">${editing ? 'Save changes' : 'Add ' + esc(cfg.noun)}</button>`
      });
      body.addEventListener('submit', e => {
        e.preventDefault();
        try {
          const d = readFields(body, cfg.schema);
          if (editing) Store.update(cfg.collection, item.id, d); else Store.insert(cfg.collection, d);
          closeModal();
          toast(`${cap(cfg.noun)} ${editing ? 'updated' : 'added'}.`, 'success');
          draw();
        } catch (ex) { toast(ex.message, 'error'); }
      });
    };

    host.addEventListener('click', async e => {
      const pg = e.target.closest('[data-page]');
      if (pg) { st.page = Number(pg.dataset.page); draw(); return; }
      if (e.target.closest('[data-add]')) return openForm(null);
      const ed = e.target.closest('[data-edit]');
      if (ed) return openForm(Store.byId(cfg.collection, ed.dataset.edit));
      const del = e.target.closest('[data-del]');
      if (del) {
        const item = Store.byId(cfg.collection, del.dataset.del);
        if (await confirmDialog({ title: `Delete ${cfg.noun}?`, message: `“${item[cfg.titleKey]}” will be permanently removed.`, confirmText: 'Delete', danger: true })) {
          Store.destroy(cfg.collection, item.id);
          toast(`${cap(cfg.noun)} deleted.`, 'success');
          draw();
        }
      }
    });
    bindFilters(host, st, { [cfg.key + '-q']: 'q', [cfg.key + '-f']: 'filter' }, draw);
    draw();
  }

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function viewAdminLanguage(root) {
    root.innerHTML = pageHeader('Content', 'Language Management', 'Create, update and delete Sinama vocabulary entries.') + '<div id="crud"></div>';
    crudPanel($('#crud', root), {
      key: 'vocab', collection: 'vocab', noun: 'word', titleKey: 'word', schema: SCHEMA.vocab,
      defaults: { context: 'General' },
      searchKeys: ['word', 'filipino', 'english', 'meaning'],
      filter: { key: 'category', label: 'Category', options: C.vocabCategory },
      columns: [
        { label: 'Sinama', render: x => esc(x.word) },
        { label: 'Filipino', render: x => esc(x.filipino) },
        { label: 'English', render: x => esc(x.english) },
        { label: 'Category', render: x => `${esc(x.category)}<br><small class="muted">${esc(x.pos)} · ${esc(x.context)}</small>` }
      ]
    });
  }

  function viewAdminCulture(root) {
    root.innerHTML = pageHeader('Content', 'Cultural Content Management', 'Manage Cultural Heritage Gallery entries across all categories.') + '<div id="crud"></div>';
    crudPanel($('#crud', root), {
      key: 'culture', collection: 'culture', noun: 'item', titleKey: 'name', schema: SCHEMA.culture,
      searchKeys: ['name', 'subtype', 'description', 'significance'],
      filter: { key: 'category', label: 'Category', options: entries(C.culture) },
      columns: [
        { label: 'Name', render: x => `<span class="t-thumb">${x.image ? `<img src="${esc(x.image)}" alt="">` : art(x.category, x.name)}</span>${esc(x.name)}` },
        { label: 'Category', render: x => esc(C.culture[x.category] || x.category) },
        { label: 'Type', render: x => esc(x.subtype || '—') },
        { label: 'Updated', render: x => esc(fmtDate(x.updatedAt, false)) }
      ]
    });
  }

  function viewAdminHistory(root) {
    root.innerHTML = `${pageHeader('Content', 'History Management', 'Manage historical records, personalities, oral traditions and timeline events.')}
      <div class="tabs" role="tablist" aria-label="History content">
        <button type="button" role="tab" class="tab is-active" aria-selected="true" aria-controls="crud" data-tab="history">Records & topics</button>
        <button type="button" role="tab" class="tab" aria-selected="false" aria-controls="crud" data-tab="timeline">Timeline events</button>
      </div>
      <div id="crud" role="tabpanel"></div>`;
    const host = () => {
      // Replace the host so listeners from the previous panel are dropped.
      const old = $('#crud', root), fresh = old.cloneNode(false);
      old.replaceWith(fresh);
      return fresh;
    };
    const show = tab => {
      $$('[data-tab]', root).forEach(t => { const on = t.dataset.tab === tab; t.classList.toggle('is-active', on); t.setAttribute('aria-selected', String(on)); });
      if (tab === 'history') {
        crudPanel(host(), {
          key: 'history', collection: 'history', noun: 'record', titleKey: 'title', schema: SCHEMA.history,
          searchKeys: ['title', 'summary', 'details', 'period'],
          filter: { key: 'section', label: 'Section', options: entries(C.history) },
          columns: [
            { label: 'Title', render: x => esc(x.title) },
            { label: 'Section', render: x => esc(C.history[x.section] || x.section) },
            { label: 'Period', render: x => esc(x.period || '—') },
            { label: 'Summary', render: x => `<span class="muted">${esc(truncate(x.summary, 80))}</span>` }
          ]
        });
      } else {
        crudPanel(host(), {
          key: 'timeline', collection: 'timeline', noun: 'event', titleKey: 'title', schema: SCHEMA.timeline,
          defaults: { status: 'Needs local verification' },
          searchKeys: ['title', 'date', 'description'],
          filter: { key: 'status', label: 'Status', options: C.timelineStatus },
          columns: [
            { label: 'Event', render: x => esc(x.title) },
            { label: 'Date / era', render: x => esc(x.date) },
            { label: 'Status', render: x => `<span class="badge ${x.status === 'Widely documented' ? 'badge--approved' : 'badge--pending'}">${esc(x.status)}</span>` }
          ]
        });
      }
    };
    root.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) show(t.dataset.tab); });
    show('history');
  }

  /* ---------- Contribution Management ---------- */
  function publishContribution(c, author) {
    const p = c.payload || {};
    const common = { source: c.source, contributedBy: author ? author.name : 'Community member', contributionId: c.id };
    if (c.type === 'vocabulary') {
      return Store.insert('vocab', Object.assign({ word: c.title, filipino: p.filipino || '', english: p.english || '', pos: p.pos || 'Noun',
        category: c.category, context: 'Community', meaning: p.meaning || '', usage: p.usage || '' }, common));
    }
    if (c.type === 'culture') {
      return Store.insert('culture', Object.assign({ category: c.category, name: c.title, subtype: p.subtype || '', description: p.description || '',
        materials: c.category === 'food' ? '' : (p.materials || ''), ingredients: c.category === 'food' ? (p.materials || '') : '',
        significance: p.significance || 'To be documented.', image: c.image || '' }, common));
    }
    return Store.insert('history', Object.assign({ section: c.category, title: c.title, period: p.period || '',
      summary: truncate(p.details || '', 220), details: p.details || '', image: c.image || '' }, common));
  }

  function viewAdminContributions(root, admin) {
    const st = state.adminContrib;
    root.innerHTML = `
      ${pageHeader('Administrator', 'Contribution Management', 'Review community submissions. Approving publishes the item to its module; rejecting requires a reason the contributor can see.')}
      <div class="filters">
        <div class="chips" role="group" aria-label="Filter by status" id="ac-chips"></div>
        ${selectControl('ac-type', 'Type', entries(CONTRIB_TYPES), st.type, 'All types')}
      </div>
      <div id="ac-list" class="stack"></div>`;

    const draw = () => {
      const all = Store.all('contributions').sort(byNewest);
      const count = s => all.filter(c => (!s || c.status === s) && (!st.type || c.type === st.type)).length;
      $('#ac-chips', root).innerHTML = ['Pending', 'Approved', 'Rejected', ''].map(s =>
        `<button type="button" class="chip" data-status="${s}" aria-pressed="${st.status === s}">${s || 'All'} <span class="chip__count">${count(s)}</span></button>`).join('');
      const items = all.filter(c => (!st.status || c.status === st.status) && (!st.type || c.type === st.type));
      $('#ac-list', root).innerHTML = items.length ? items.map(c => {
        const u = Store.byId('users', c.userId);
        return `<article class="contrib contrib--${c.status.toLowerCase()}">
          <div class="contrib__main">
            <div class="card__meta"><span class="tag tag--gold">${esc(CONTRIB_TYPES[c.type])}</span><span class="tag">${esc(categoryLabel(c.type, c.category))}</span></div>
            <h3>${esc(c.title)}</h3>
            <p class="muted">by ${esc(u ? u.name : 'Deleted user')} · ${esc(fmtDate(c.createdAt))}</p>
            <p>${esc(truncate((c.payload && (c.payload.meaning || c.payload.description || c.payload.details)) || '', 160))}</p>
            ${c.status === 'Rejected' ? `<div class="reason"><strong>Rejection reason</strong><p>${esc(c.rejectionReason)}</p></div>` : ''}
          </div>
          <div class="contrib__side">
            ${badge(c.status)}
            <button type="button" class="btn btn--ghost btn--small" data-view="${c.id}">Review</button>
            ${c.status === 'Pending' ? `
              <button type="button" class="btn btn--success btn--small" data-approve="${c.id}">Approve</button>
              <button type="button" class="btn btn--ghost btn--small btn--danger-text" data-reject="${c.id}">Reject</button>` : ''}
          </div>
        </article>`;
      }).join('') : emptyState(st.status === 'Pending' ? 'Queue is clear' : 'No contributions here', 'Nothing matches this filter.');
    };

    const approve = async id => {
      const c = Store.byId('contributions', id);
      if (!c || c.status !== 'Pending') return;
      const ok = await confirmDialog({ title: 'Approve and publish?', message: `“${c.title}” will be published to ${{ vocabulary: 'Wika (Language)', culture: 'Kultura (Gallery)', history: 'Kasaysayan (History)' }[c.type]}.`, confirmText: 'Approve & publish' });
      if (!ok) return;
      try {
        const rec = publishContribution(c, Store.byId('users', c.userId));
        Store.update('contributions', id, { status: 'Approved', reviewedAt: new Date().toISOString(), reviewedBy: admin.id, publishedId: rec.id, rejectionReason: '' });
        toast(`Approved and published “${c.title}”.`, 'success');
      } catch (ex) { toast(ex.message, 'error'); }
      renderChrome(admin, currentPath());
      draw();
    };

    const reject = async id => {
      const c = Store.byId('contributions', id);
      if (!c || c.status !== 'Pending') return;
      const reason = await confirmDialog({ title: 'Reject contribution', message: `Explain why “${c.title}” is being rejected. The contributor will see this reason.`,
        confirmText: 'Reject', danger: true, input: { label: 'Rejection reason', required: true, placeholder: 'e.g., Please add a source or verify the spelling with an elder.' } });
      if (!reason) return;
      Store.update('contributions', id, { status: 'Rejected', reviewedAt: new Date().toISOString(), reviewedBy: admin.id, rejectionReason: reason });
      toast(`Rejected “${c.title}”.`, 'success');
      renderChrome(admin, currentPath());
      draw();
    };

    root.addEventListener('click', e => {
      const chip = e.target.closest('[data-status]');
      if (chip) { st.status = chip.dataset.status; draw(); return; }
      const v = e.target.closest('[data-view]');
      if (v) {
        const c = Store.byId('contributions', v.dataset.view);
        openModal({
          title: `Review: ${c.title}`, wide: true, body: contributionDetailHTML(c, true),
          footer: c.status === 'Pending' ? `<button type="button" class="btn btn--ghost btn--danger-text" data-reject="${c.id}">Reject</button>
            <button type="button" class="btn btn--success" data-approve="${c.id}">Approve & publish</button>` : '<button type="button" class="btn btn--ghost" data-close>Close</button>'
        });
        return;
      }
      const ap = e.target.closest('[data-approve]'); if (ap) approve(ap.dataset.approve);
      const rj = e.target.closest('[data-reject]'); if (rj) reject(rj.dataset.reject);
    });
    // Buttons inside the review modal live outside `root`.
    const modalHandler = e => {
      const ap = e.target.closest('#modal [data-approve]'); if (ap) approve(ap.dataset.approve);
      const rj = e.target.closest('#modal [data-reject]'); if (rj) reject(rj.dataset.reject);
    };
    document.removeEventListener('click', S._modalContribHandler || (() => {}));
    S._modalContribHandler = modalHandler;
    document.addEventListener('click', modalHandler);
    $('#ac-type', root).addEventListener('change', e => { st.type = e.target.value; draw(); });
    draw();
  }

  /* ---------- User Management ---------- */
  function viewAdminUsers(root, admin) {
    let q = '';
    root.innerHTML = `
      ${pageHeader('Administrator', 'User Management', 'Registered accounts, roles and access. Passwords are never displayed.')}
      ${filterBar(searchControl('u-q', 'Search users', '', 'Search by name or email…'))}
      <div class="table-wrap" id="u-table"></div>`;

    const draw = () => {
      const con = Store.all('contributions');
      const users = Store.all('users').map(Auth.publicUser)
        .filter(u => !q || norm(u.name + ' ' + u.email).includes(q)).sort(byNewest);
      $('#u-table', root).innerHTML = users.length ? `<table class="table">
        <thead><tr><th scope="col">User</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Joined</th><th scope="col">Last login</th><th scope="col">Contributions</th><th scope="col" class="t-right">Actions</th></tr></thead>
        <tbody>${users.map(u => {
          const self = u.id === admin.id;
          return `<tr>
            <td data-label="User"><strong>${esc(u.name)}</strong>${self ? ' <span class="tag">You</span>' : ''}<br><small class="muted">${esc(u.email)}</small></td>
            <td data-label="Role">${badge(u.role)}</td>
            <td data-label="Status">${badge(u.status)}</td>
            <td data-label="Joined">${esc(fmtDate(u.createdAt, false))}</td>
            <td data-label="Last login">${esc(fmtDate(u.lastLoginAt))}</td>
            <td data-label="Contributions">${con.filter(c => c.userId === u.id).length}</td>
            <td class="t-right t-actions">${self ? '<span class="muted">—</span>' : `
              <button type="button" class="btn btn--ghost btn--small" data-role="${u.id}">${u.role === 'admin' ? 'Make user' : 'Make admin'}</button>
              <button type="button" class="btn btn--ghost btn--small ${u.status === 'active' ? 'btn--danger-text' : ''}" data-status="${u.id}">${u.status === 'active' ? 'Suspend' : 'Activate'}</button>`}
            </td></tr>`;
        }).join('')}</tbody></table>` : emptyState('No users found', 'Try another search.');
    };

    $('#u-q', root).addEventListener('input', debounce(e => { q = norm(e.target.value); draw(); }, 150));
    root.addEventListener('click', async e => {
      const s = e.target.closest('[data-status]');
      if (s) {
        const u = Store.byId('users', s.dataset.status);
        const suspend = u.status === 'active';
        if (await confirmDialog({ title: `${suspend ? 'Suspend' : 'Activate'} ${u.name}?`,
          message: suspend ? 'This user will be signed out and unable to log in until reactivated.' : 'This user will be able to log in again.',
          confirmText: suspend ? 'Suspend' : 'Activate', danger: suspend })) {
          Store.update('users', u.id, { status: suspend ? 'suspended' : 'active' });
          toast(`${u.name} is now ${suspend ? 'suspended' : 'active'}.`, 'success');
          draw();
        }
        return;
      }
      const r = e.target.closest('[data-role]');
      if (r) {
        const u = Store.byId('users', r.dataset.role);
        const next = u.role === 'admin' ? 'user' : 'admin';
        if (await confirmDialog({ title: 'Change role?', message: `${u.name} will become ${next === 'admin' ? 'an Administrator' : 'a Registered User'}.`, confirmText: 'Change role' })) {
          Store.update('users', u.id, { role: next });
          toast(`${u.name} is now ${next === 'admin' ? 'an Administrator' : 'a Registered User'}.`, 'success');
          draw();
        }
        return;
      }
    });
    draw();
  }

  /* =====================================================================
     Boot
     ===================================================================== */
  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const btn = $('#theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      btn.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    }
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#18120e' : '#422B20');
  }

  async function boot() {
    applyTheme(Store.getTheme());
    try {
      if (localStorage.getItem('layag_sidebar_collapsed') === '1') {
        document.body.classList.add('is-sidebar-collapsed');
      }
    } catch (e) {}
    initSidebarTooltip();
    const themeBtn = $('#theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(Store.setTheme(next));
      });
    }
    $('#main').innerHTML = `<div class="container section">${emptyState('Loading LAYAG…', 'Connecting to the archive.')}</div>`;
    try {
      await Store.init();
    } catch (e) {
      console.error('LAYAG: startup failed', e);
      $('#main').innerHTML = `<div class="container section">${emptyState('Could not connect to the archive', 'Please check your internet connection, then reload the page.')}</div>`;
      return;
    }
    const skipLink = $('.skip-link');
    if (skipLink) {
      skipLink.addEventListener('click', e => {
        e.preventDefault();
        const main = $('#main');
        if (main) main.focus();
      });
    }

    // Show text wordmark gracefully if assets/logo.png is missing.
    $$('.brand__logo').forEach(img => {
      const fallback = () => {
        img.hidden = true;
        const wm = img.parentElement && $('.brand__wordmark', img.parentElement);
        if (wm) wm.hidden = false;
      };
      if (img.complete && img.naturalWidth === 0) fallback();
      else img.addEventListener('error', fallback, { once: true });
    });

    $('#menu-toggle').addEventListener('click', () => setMenu(!$('#sidenav').classList.contains('is-open')));
    $('#scrim').addEventListener('click', () => setMenu(false));
    const landingMenuBtn = $('#landing-menu-toggle');
    const landingDrawer = $('#landing-drawer');
    const landingDrawerClose = $('#landing-drawer-close');
    if (landingMenuBtn) landingMenuBtn.addEventListener('click', () => setLandingDrawer(landingDrawer.hidden));
    if (landingDrawerClose) landingDrawerClose.addEventListener('click', () => setLandingDrawer(false));

    const wireLandingLinks = container => {
      if (!container) return;
      container.addEventListener('click', e => {
        const link = e.target.closest('a');
        if (!link) return;
        const navKey = link.dataset.landingNav;
        if (navKey === 'about' || navKey === 'features') {
          e.preventDefault();
          setLandingDrawer(false);
          scrollToLandingSection(navKey, navKey);
          return;
        }
        setLandingDrawer(false);
      });
    };
    wireLandingLinks($('#landing-nav'));
    wireLandingLinks(landingDrawer);

    document.addEventListener('keydown', e => {
      if (landingDrawer && !landingDrawer.hidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setLandingDrawer(false);
          return;
        }
        if (e.key === 'Tab') {
          const focusables = $$('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])', landingDrawer)
            .filter(el => !el.hidden && el.offsetParent !== null);
          if (focusables.length) {
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
          return;
        }
      }
      if (e.key === 'Escape' && $('#sidenav').classList.contains('is-open')) setMenu(false);
    });

    window.addEventListener('scroll', syncTopbarScroll, { passive: true });
    window.addEventListener('resize', () => {
      if (window.innerWidth >= 768 && landingDrawer && !landingDrawer.hidden) setLandingDrawer(false);
    });
    // Follow the operating system's light/dark setting live, until the user picks a theme with the toggle.
    if (window.matchMedia) {
      const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
      const onSystemChange = () => {
        let saved = null;
        try { saved = localStorage.getItem('layag_theme'); } catch (e) {}
        if (!saved) applyTheme(Store.getTheme());
      };
      if (systemDark.addEventListener) systemDark.addEventListener('change', onSystemChange);
      else if (systemDark.addListener) systemDark.addListener(onSystemChange);
    }
    // Keep sessions and theme in sync across tabs (e.g. logout or theme switch in another tab).
    window.addEventListener('storage', e => {
      if (e.key === 'layag_theme') applyTheme(Store.getTheme());
    });
    window.addEventListener('hashchange', render);
    render();
  }

  document.addEventListener('DOMContentLoaded', boot);
})(window.LAYAG);
