import { esc } from './utils.js';
import { state } from './state.js';

export function renderOrdersList(container, onSelect, onFilterChange) {
  const filters = ['ALL', 'Pending', 'Approved', 'Rejected'];
  const filtered = state.orderFilter === 'ALL'
    ? state.orders
    : state.orders.filter(o => (o.decision || 'Pending') === state.orderFilter);

  container.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
      ${filters.map(f => `<button class="filter-btn ${state.orderFilter === f ? 'active' : ''}" data-f="${f}" type="button">${f}</button>`).join('')}
    </div>
    <div>
      ${filtered.length ? filtered.map(o => `
        <div class="order-card ${o.id === state.selectedOrderId ? 'active' : ''}" data-id="${esc(o.id)}">
          <div style="display:flex;justify-content:space-between;gap:8px">
            <strong>${esc(o.id)}</strong>
            <span class="tag badge-${esc(o.decision || 'Pending')}">${esc(o.decision || 'Pending')}</span>
          </div>
          <div style="font-size:13px;margin-top:4px">${esc(o.customerName)} · ${esc(o.whatsapp)}</div>
          <div style="font-size:12px;color:var(--muted)">${esc(o.email || 'No email')} · ${esc(o.serviceName)}</div>
        </div>
      `).join('') : '<div style="color:var(--muted);font-size:13px">No orders in this filter.</div>'}
    </div>
  `;

  container.querySelectorAll('[data-f]').forEach(btn => {
    btn.addEventListener('click', () => onFilterChange(btn.dataset.f));
  });
  container.querySelectorAll('.order-card').forEach(card => {
    card.addEventListener('click', () => onSelect(card.dataset.id));
  });
}
