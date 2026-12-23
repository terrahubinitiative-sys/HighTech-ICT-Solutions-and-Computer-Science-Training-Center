import { adminFetch } from './api.js';
import { esc } from './utils.js';
import { state } from './state.js';

export function renderContactTab(container, onUnauthorized) {
  const contact = state.contact || { phone: '0700 123 456', email: 'info@hightechict.co.ke', extraContacts: [] };
  const extras = Array.isArray(contact.extraContacts) ? contact.extraContacts : [];

  container.innerHTML = `
    <h3 style="margin:0 0 8px">Service Contact &amp; Email</h3>
    <p style="color:var(--muted);font-size:13px;margin:0 0 12px">
      Update the main desk number and email, and add extra lines (WhatsApp, M-Pesa desk, support).
    </p>
    <form id="contactForm">
      <div class="row2">
        <input id="mainPhone" placeholder="Primary Phone (e.g. 0700 123 456)" value="${esc(contact.phone)}" required />
        <input id="mainEmail" type="email" placeholder="Primary Email (e.g. info@hightechict.co.ke)" value="${esc(contact.email)}" required />
      </div>
      <div id="extraRows" style="display:grid;gap:8px;margin-top:4px">
        ${extras.map((item, idx) => `
          <div class="row2 extra-row" data-idx="${idx}">
            <input class="extra-label" placeholder="Label (e.g. WhatsApp)" value="${esc(item.label || '')}" />
            <input class="extra-value" placeholder="Number or email" value="${esc(item.value || '')}" />
          </div>
        `).join('')}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
        <button id="addExtraBtn" class="btn" type="button">+ Add Contact / Email</button>
        <button class="btn btn-lime" type="submit">Save Contact Settings</button>
      </div>
    </form>
    <div id="contactMsg" style="margin-top:8px;font-size:13px"></div>
  `;

  const extraRows = container.querySelector('#extraRows');
  container.querySelector('#addExtraBtn').addEventListener('click', () => {
    const row = document.createElement('div');
    row.className = 'row2 extra-row';
    row.innerHTML = `
      <input class="extra-label" placeholder="Label (e.g. Support Email)" />
      <input class="extra-value" placeholder="Phone or email" />
    `;
    extraRows.appendChild(row);
  });

  container.querySelector('#contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = container.querySelector('#mainPhone').value.trim();
    const email = container.querySelector('#mainEmail').value.trim();
    const extraContacts = Array.from(container.querySelectorAll('.extra-row')).map(row => ({
      label: row.querySelector('.extra-label')?.value.trim() || 'Desk',
      value: row.querySelector('.extra-value')?.value.trim() || ''
    })).filter(c => c.value);

    const res = await adminFetch('/api/admin/contact', {
      method: 'POST',
      body: JSON.stringify({ phone, email, extraContacts })
    });
    if (res.status === 401) return onUnauthorized();
    const msg = container.querySelector('#contactMsg');
    msg.style.color = res.ok ? '#4ade80' : '#f87171';
    if (res.ok) {
      state.contact = res.data.contact;
      msg.textContent = 'Contact details saved and synced to storefront.';
      renderContactTab(container, onUnauthorized);
    } else {
      msg.textContent = res.data.error || 'Could not save contact settings.';
    }
  });
}
