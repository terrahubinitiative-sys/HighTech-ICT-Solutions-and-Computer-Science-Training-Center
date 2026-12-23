import { adminFetch } from './api.js';
import { esc } from './utils.js';
import { state } from './state.js';

export function renderServicesTab(container, onUnauthorized) {
  container.innerHTML = `
    <h3 style="margin:0 0 8px">Printing Rate (1 Page = KES)</h3>
    <form id="rateForm" class="row2" style="margin-bottom:18px">
      <input id="rateInput" type="number" min="1" value="${esc(state.printingRatePerPage || 10)}" required />
      <button class="btn btn-lime" type="submit">Save Printing Rate</button>
    </form>
    <div id="rateMsg" style="font-size:12px;margin:-10px 0 16px"></div>

    <h3 style="margin:0 0 8px">Add or Update Service</h3>
    <form id="svcForm">
      <div class="row2">
        <input id="svcTitle" placeholder="Service title (e.g. Chama Registration)" required />
        <select id="svcType">
          <option value="flexible">Flexible</option>
          <option value="per_page">Per Page (uses Printing Rate)</option>
        </select>
      </div>
      <div class="row2">
        <input id="svcLabel" placeholder="Badge / Price label (e.g. Flexible)" />
        <input id="svcCat" placeholder="Category (e.g. Government)" value="Government" />
      </div>
      <input id="svcItems" placeholder="Bullets separated by commas (e.g. Fast filing, Receipt)" />
      <button class="btn btn-lime" type="submit">Save Service</button>
    </form>
    <div id="svcMsg" style="font-size:12px;margin:8px 0"></div>

    <div id="svcList" style="display:grid;gap:8px;margin-top:12px">
      ${state.services.map(s => `
        <div class="order-card" style="display:flex;justify-content:space-between;align-items:center;cursor:default">
          <div><strong>${esc(s.title)}</strong> · <span class="tag">${esc(s.priceLabel || 'Flexible')}</span></div>
          <button class="btn del-btn" data-id="${esc(s.id)}" type="button">Remove</button>
        </div>
      `).join('')}
    </div>
  `;

  container.querySelector('#rateForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/pricing', {
      method: 'POST',
      body: JSON.stringify({ printingRatePerPage: Number(container.querySelector('#rateInput').value) })
    });
    if (res.status === 401) return onUnauthorized();
    const msg = container.querySelector('#rateMsg');
    msg.style.color = res.ok ? '#4ade80' : '#f87171';
    if (res.ok) state.printingRatePerPage = res.data.printingRatePerPage;
    msg.textContent = res.ok ? `Saved: 1 page = KES ${state.printingRatePerPage}` : res.data.error;
  });

  container.querySelector('#svcForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/services', {
      method: 'POST',
      body: JSON.stringify({
        title: container.querySelector('#svcTitle').value.trim(),
        pricingType: container.querySelector('#svcType').value,
        priceLabel: container.querySelector('#svcLabel').value.trim(),
        category: container.querySelector('#svcCat').value.trim(),
        items: container.querySelector('#svcItems').value
      })
    });
    if (res.status === 401) return onUnauthorized();
    if (res.ok && res.data.services) {
      state.services = res.data.services;
      renderServicesTab(container, onUnauthorized);
    } else {
      container.querySelector('#svcMsg').textContent = res.data.error || 'Failed to save service.';
    }
  });

  container.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const res = await adminFetch(`/api/admin/services/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
      if (res.status === 401) return onUnauthorized();
      if (res.ok && res.data.services) {
        state.services = res.data.services;
        renderServicesTab(container, onUnauthorized);
      }
    });
  });
}
