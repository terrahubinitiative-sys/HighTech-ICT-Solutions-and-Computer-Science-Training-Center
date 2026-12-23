import { esc, fmtTime } from './utils.js';
import { state } from './state.js';

export function renderClientsTab(container) {
  container.innerHTML = `
    <h3 style="margin:0 0 12px">Client Directory (${state.clients.length})</h3>
    <div style="display:grid;gap:8px">
      ${state.clients.length ? state.clients.map(c => `
        <div class="order-card" style="cursor:default">
          <strong>${esc(c.name)}</strong> · <span class="tag">${c.orderCount} order(s)</span>
          <div style="font-size:13px;color:var(--muted);margin-top:4px">
            Phone: ${esc(c.whatsapp)} · Email: ${esc(c.email || 'N/A')}
          </div>
          <div style="font-size:11px;color:var(--muted)">Last Order: ${esc(c.lastOrderId)} · ${esc(fmtTime(c.lastSeen))}</div>
        </div>
      `).join('') : '<div style="color:var(--muted)">No clients recorded yet.</div>'}
    </div>
  `;
}
