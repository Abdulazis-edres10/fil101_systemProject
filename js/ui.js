/* =========================================================================
   SKAMI — UI helpers: escaping, toasts, modals, forms, images, art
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

  function badge(status) {
    const cls = { Pending: 'badge--pending', Approved: 'badge--approved', Rejected: 'badge--rejected',
      active: 'badge--approved', suspended: 'badge--rejected', admin: 'badge--admin', user: 'badge--neutral' }[status] || 'badge--neutral';
    const icon = { Pending: '◷', Approved: '✓', Rejected: '✕', active: '●', suspended: '⏸' }[status] || '';
    return `<span class="badge ${cls}">${icon ? `<span aria-hidden="true">${icon}</span> ` : ''}${esc(String(status).charAt(0).toUpperCase() + String(status).slice(1))}</span>`;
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
    el.innerHTML = `<span class="toast__icon" aria-hidden="true">${{ success: '✓', error: '!', info: 'i' }[type || 'info']}</span><span>${esc(message)}</span>`;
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
          <button type="button" class="icon-btn" data-close aria-label="Close dialog">✕</button>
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

  /* ---------- Placeholder art (okir-inspired SVG) ---------- */
  const ART_PALETTE = {
    attire: ['#8c2a3c', '#e3b23c'], food: ['#a8541f', '#f0c96b'], music: ['#1f5c4d', '#e8c26a'],
    arts: ['#4a2f6b', '#e0a84c'], history: ['#173f5f', '#e4b45a'], vocab: ['#7a3b1d', '#efc66d'], default: ['#173f5f', '#e4b45a']
  };
  const ART_GLYPH = { attire: '▤', food: '◍', music: '◉', arts: '❋', history: '☾', vocab: 'Aa' };

  function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

  function art(kind, label) {
    const [bg, fg] = ART_PALETTE[kind] || ART_PALETTE.default;
    const r = hashStr(label || kind) % 360;
    return `<svg class="art" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Decorative placeholder for ${esc(label || kind)}">
      <rect width="320" height="200" fill="${bg}"/>
      <g fill="none" stroke="${fg}" stroke-opacity=".55" stroke-width="2.2" transform="rotate(${r % 30 - 15} 160 100)">
        <path d="M-20 150 C 40 90, 90 190, 150 120 S 250 60, 340 110"/>
        <path d="M-20 170 C 50 120, 100 210, 160 140 S 260 90, 340 140" stroke-opacity=".3"/>
        <path d="M150 120 c -14 -26 10 -46 28 -32 c 14 11 2 30 -12 22"/>
        <path d="M90 150 c -10 -20 8 -34 22 -24 c 10 8 1 22 -9 16"/>
        <path d="M240 82 c -12 -22 9 -40 24 -28 c 12 10 2 26 -10 19"/>
      </g>
      <g opacity=".9">
        <rect y="186" width="320" height="4" fill="${fg}"/><rect y="192" width="320" height="2" fill="#f5ecd9" opacity=".6"/>
      </g>
      <text x="24" y="58" font-family="Georgia, serif" font-size="40" fill="${fg}" opacity=".85">${ART_GLYPH[kind] || '❋'}</text>
    </svg>`;
  }

  function emptyState(title, text, action) {
    return `<div class="empty">
      <svg class="empty__art" viewBox="0 0 120 60" aria-hidden="true"><path d="M5 45 C 25 15, 45 55, 60 30 S 95 10, 115 35" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="60" cy="30" r="4" fill="currentColor"/></svg>
      <h3>${esc(title)}</h3><p>${esc(text || '')}</p>${action || ''}
    </div>`;
  }

  S.UI = { $, $$, esc, debounce, fmtDate, badge, truncate, toast, openModal, closeModal, confirmDialog,
    optionList, fieldsHTML, wireFileFields, readFields, readImage, art, emptyState };
})(window.SKAMI);
