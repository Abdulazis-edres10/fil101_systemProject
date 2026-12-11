/* =========================================================================
   LAYAG — UI helpers: escaping, toasts, modals, forms, images, art
   ========================================================================= */
(function (S) {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function debounce(fn, ms) {
    let t;
    return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms || 200); };
  }

  function fmtDate(iso, withTime) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleString(undefined, withTime === false
      ? { year: 'numeric', month: 'short', day: 'numeric' }
      : { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-6h5v6"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5L7 20"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    inbox: '<path d="M4 4h16v12h-4l-2 3h-4l-2-3H4z"/><path d="M4 16v4h16v-4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5.5"/>',
    grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
    chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M21 20H3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    collapse: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><path d="m14 9-3 3 3 3"/>',
    expand: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><path d="m13 9 3 3-3 3"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    alert: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
    chevronLeft: '<polyline points="15 18 9 12 15 6"/>',
    chevronRight: '<polyline points="9 18 15 12 9 6"/>'
  };

  function icon(name, size) {
    const s = size || 18;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.grid}</svg>`;
  }

  function paginate(items, page, perPage) {
    const total = items.length;
    const pages = Math.max(1, Math.ceil(total / perPage));
    const current = Math.min(Math.max(1, page || 1), pages);
    const start = (current - 1) * perPage;
    return { items: items.slice(start, start + perPage), page: current, pages, total };
  }

  function paginationHTML(p) {
    if (!p || p.pages <= 1) return '';
    return `<nav class="pagination" aria-label="Pagination">
      <button type="button" class="btn btn--ghost btn--small" data-page="${p.page - 1}" ${p.page <= 1 ? 'disabled' : ''}>${icon('chevronLeft', 16)} Prev</button>
      <span class="pagination__info">Page <strong>${p.page}</strong> of ${p.pages}</span>
      <button type="button" class="btn btn--ghost btn--small" data-page="${p.page + 1}" ${p.page >= p.pages ? 'disabled' : ''}>Next ${icon('chevronRight', 16)}</button>
    </nav>`;
  }

  function badge(status) {
    const cls = { Pending: 'badge--pending', Approved: 'badge--approved', Rejected: 'badge--rejected',
      active: 'badge--approved', suspended: 'badge--rejected', admin: 'badge--admin', user: 'badge--neutral' }[status] || 'badge--neutral';
    return `<span class="badge ${cls}"><span class="badge__dot" aria-hidden="true"></span>${esc(String(status).charAt(0).toUpperCase() + String(status).slice(1))}</span>`;
  }

  function truncate(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  }

  /* ---------- Toasts ---------- */
  function toast(message, type) {
    const host = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast toast--' + (type || 'info');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = `<span class="toast__icon" aria-hidden="true">${icon({ success: 'check', error: 'alert', info: 'alert' }[type || 'info'], 14)}</span><span>${esc(message)}</span>`;
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-in'));
    setTimeout(() => { el.classList.remove('is-in'); setTimeout(() => el.remove(), 300); }, type === 'error' ? 5000 : 3200);
  }

  /* ---------- Modal (native <dialog>) ---------- */
  let lastFocus = null;

  function openModal({ title, body, footer, wide, onClose }) {
    const dlg = $('#modal');
    if (dlg.open) runOnClose(); else lastFocus = document.activeElement;
    dlg.className = 'modal' + (wide ? ' modal--wide' : '');
    dlg.innerHTML = `
      <div class="modal__inner">
        <header class="modal__head">
          <h2 id="modal-title" class="modal__title">${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Close dialog">${icon('close', 18)}</button>
        </header>
        <div class="modal__body"></div>
        ${footer ? `<footer class="modal__foot">${footer}</footer>` : ''}
      </div>`;
    const bodyEl = $('.modal__body', dlg);
    if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);

    dlg.onclick = (e) => {
      if (e.target === dlg || e.target.closest('[data-close]')) closeModal();
    };
    // `close` fires asynchronously (e.g. after Esc). If another modal was opened
    // in the meantime the dialog is open again, so the stale event is ignored.
    dlg.onclose = () => { if (!dlg.open) runOnClose(); };
    currentOnClose = onClose || null;
    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    }
    const first = $('input, select, textarea, button:not([data-close])', bodyEl) || $('[data-close]', dlg);
    if (first) first.focus();
    return dlg;
  }

  let currentOnClose = null;
  function runOnClose() {
    const fn = currentOnClose;
    currentOnClose = null;
    if (fn) fn();
  }

  function closeModal() {
    const dlg = $('#modal');
    runOnClose();
    if (dlg.open) { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); }
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
  }

  /** Promise-based confirm. With `input`, resolves to the entered text. */
  function confirmDialog({ title, message, confirmText, danger, input }) {
    return new Promise(resolve => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      const body = `
        <form class="stack" id="confirm-form" novalidate>
          <p>${esc(message)}</p>
          ${input ? `<div class="field">
            <label for="confirm-input">${esc(input.label)}</label>
            <textarea id="confirm-input" rows="3" ${input.required ? 'required' : ''} placeholder="${esc(input.placeholder || '')}"></textarea>
            <p class="field__error" id="confirm-error" hidden>This field is required.</p>
          </div>` : ''}
        </form>`;
      const dlg = openModal({
        title, body,
        footer: `<button type="button" class="btn btn--ghost" data-close>Cancel</button>
                 <button type="submit" form="confirm-form" class="btn ${danger ? 'btn--danger' : 'btn--primary'}">${esc(confirmText || 'Confirm')}</button>`,
        onClose: () => finish(false)
      });
      $('#confirm-form', dlg).addEventListener('submit', (e) => {
        e.preventDefault();
        let value = true;
        if (input) {
          value = $('#confirm-input', dlg).value.trim();
          if (input.required && !value) { $('#confirm-error', dlg).hidden = false; $('#confirm-input', dlg).focus(); return; }
        }
        finish(value);
        closeModal();
      });
    });
  }

  /* ---------- Forms from schema ----------
     field: { name, label, type, options, required, placeholder, help, full, rows, showIf } */
  function optionList(options) {
    return (options || []).map(o => typeof o === 'string' ? { value: o, label: o } : o);
  }

  function fieldsHTML(schema, values, idPrefix) {
    values = values || {};
    const p = idPrefix || 'f';
    return schema.map(f => {
      const id = `${p}-${f.name}`;
      const v = values[f.name] == null ? (f.default || '') : values[f.name];
      const req = f.required ? 'required' : '';
      const star = f.required ? ' <span class="req" aria-hidden="true">*</span>' : '';
      const help = f.help ? `<p class="field__help" id="${id}-help">${esc(f.help)}</p>` : '';
      const described = f.help ? `aria-describedby="${id}-help"` : '';
      let control;
      if (f.type === 'textarea') {
        control = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" ${req} ${described} placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
      } else if (f.type === 'select') {
        control = `<select id="${id}" name="${f.name}" ${req} ${described}>
          ${f.required ? '' : '<option value="">— Select —</option>'}
          ${optionList(f.options).map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>`;
      } else if (f.type === 'file') {
        control = `<input id="${id}" name="${f.name}" type="file" accept="image/*" ${described}>
          <div class="file-preview" data-preview="${f.name}">${v ? `<img src="${esc(v)}" alt="Current image"><button type="button" class="btn btn--small btn--ghost" data-clear-image="${f.name}">Remove image</button>` : ''}</div>
          <input type="hidden" name="${f.name}__current" value="${esc(v)}">`;
      } else {
        control = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${req} ${described} placeholder="${esc(f.placeholder || '')}" ${f.autocomplete ? `autocomplete="${f.autocomplete}"` : ''}>`;
      }
      return `<div class="field ${f.full || f.type === 'textarea' || f.type === 'file' ? 'field--full' : ''}" data-field="${f.name}" ${f.showIf ? `data-show-if="${esc(f.showIf)}"` : ''}>
        <label for="${id}">${esc(f.label)}${star}</label>${control}${help}
      </div>`;
    }).join('');
  }

  /** Wires live image preview / removal for file fields inside a form. */
  function wireFileFields(form) {
    form.addEventListener('change', async (e) => {
      const input = e.target;
      if (input.type !== 'file' || !input.files[0]) return;
      const preview = $(`[data-preview="${input.name}"]`, form);
      try {
        const url = await readImage(input.files[0]);
        input.dataset.dataUrl = url;
        preview.innerHTML = `<img src="${url}" alt="Selected image preview"><button type="button" class="btn btn--small btn--ghost" data-clear-image="${input.name}">Remove image</button>`;
      } catch (err) {
        input.value = '';
        delete input.dataset.dataUrl;
        toast(err.message, 'error');
      }
    });
    form.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-clear-image]');
      if (!btn) return;
      const name = btn.dataset.clearImage;
      const input = form.elements[name];
      input.value = ''; delete input.dataset.dataUrl;
      form.elements[name + '__current'].value = '';
      $(`[data-preview="${name}"]`, form).innerHTML = '';
    });
  }

  /** Validates required visible fields; returns object of values. */
  function readFields(form, schema) {
    let firstBad = null;
    const data = {};
    schema.forEach(f => {
      const wrap = $(`[data-field="${f.name}"]`, form);
      const visible = !wrap || !wrap.hidden;
      const el = form.elements[f.name];
      if (!el) return;
      let value;
      if (f.type === 'file') {
        value = el.dataset.dataUrl || form.elements[f.name + '__current'].value || '';
      } else {
        value = String(el.value || '').trim();
      }
      wrap && wrap.classList.remove('field--invalid');
      if (visible && f.required && !value) {
        wrap && wrap.classList.add('field--invalid');
        if (!firstBad) firstBad = el;
      }
      if (visible) data[f.name] = value;
    });
    if (firstBad) {
      firstBad.focus();
      throw new Error('Please fill in all required fields.');
    }
    return data;
  }

  /* ---------- Images ---------- */
  const MAX_UPLOAD = 5 * 1024 * 1024; // 5 MB raw file
  const MAX_DIM = 900;                 // px, longest edge after resize

  /** Reads an image file as a data URL, downscaling to keep localStorage small. */
  function readImage(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve('');
      if (!/^image\//.test(file.type)) return reject(new Error('Please choose an image file (JPG, PNG, WebP, GIF).'));
      if (file.size > MAX_UPLOAD) return reject(new Error('Image is larger than 5 MB. Please choose a smaller file.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('The selected file could not be opened as an image.'));
        img.onload = () => {
          const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
          if (scale === 1 && file.size < 250 * 1024) return resolve(reader.result);
          try {
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * scale);
            c.height = Math.round(img.height * scale);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/jpeg', 0.78));
          } catch (e) { resolve(reader.result); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- Placeholder art (minimalist Sama Dilaut geometric motif) ---------- */
  const ART_PALETTE = {
    attire: ['#422B20', '#C5A46D'], food: ['#523629', '#E7D9C5'], music: ['#302017', '#C5A46D'],
    arts: ['#422B20', '#E7D9C5'], history: ['#302017', '#C5A46D'], vocab: ['#422B20', '#C5A46D'], default: ['#302017', '#C5A46D']
  };
  const ART_ICON = { attire: 'gallery', food: 'plus', music: 'clock', arts: 'gallery', history: 'clock', vocab: 'book' };

  function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

  function art(kind, label) {
    const [bg, fg] = ART_PALETTE[kind] || ART_PALETTE.default;
    const r = hashStr(label || kind) % 5;
    const shift = r * 14;
    const path = ICONS[ART_ICON[kind] || 'gallery'];
    return `<svg class="art" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Decorative placeholder for ${esc(label || kind)}">
      <rect width="320" height="200" fill="${bg}"/>
      <g fill="none" stroke="${fg}" stroke-opacity=".14" stroke-width="1.5">
        <path d="M0 ${150 - shift / 3} Q 80 ${125 + shift / 3}, 160 150 T 320 150"/>
        <path d="M0 ${170 - shift / 4} Q 80 ${145 + shift / 4}, 160 170 T 320 170"/>
      </g>
      <g transform="translate(26,28) scale(1.65)" fill="none" stroke="${fg}" stroke-opacity=".85" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${path}</g>
    </svg>`;
  }

  function emptyState(title, text, action) {
    return `<div class="empty">
      <svg class="empty__art" viewBox="0 0 120 60" aria-hidden="true"><path d="M5 45 C 25 15, 45 55, 60 30 S 95 10, 115 35" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="60" cy="30" r="4" fill="currentColor"/></svg>
      <h3>${esc(title)}</h3><p>${esc(text || '')}</p>${action || ''}
    </div>`;
  }

  S.UI = { $, $$, esc, debounce, fmtDate, icon, paginate, paginationHTML, badge, truncate, toast, openModal, closeModal, confirmDialog,
    optionList, fieldsHTML, wireFileFields, readFields, readImage, art, emptyState };
})(window.LAYAG);
