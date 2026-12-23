import { adminFetch } from './api.js';
import { esc, fmtTime } from './utils.js';
import { state } from './state.js';

export function renderOrderChat(container, onRefresh, onUnauthorized) {
  const o = state.orders.find(x => x.id === state.selectedOrderId);
  if (!o) {
    container.innerHTML = `<h3 style="margin:0 0 6px">Order Messenger</h3><p style="color:var(--muted);font-size:13px">Select an order on the left to chat, approve/reject, and upload PDF/DOC/DOCX.</p>`;
    return;
  }

  const msgs = Array.isArray(o.messages) ? o.messages : [];
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div>
        <strong>${esc(o.id)} — ${esc(o.customerName)}</strong><br>
        <small style="color:var(--muted)">Phone: ${esc(o.whatsapp)} · Email: ${esc(o.email || 'N/A')} · ${esc(o.serviceName)}</small>
      </div>
      <span class="tag badge-${esc(o.decision || 'Pending')}">${esc(o.decision || 'Pending')}</span>
    </div>

    <div id="chatThread" class="chat-thread">
      ${msgs.length ? msgs.map(m => `
        <div class="bubble ${m.sender === 'admin' ? 'admin' : 'client'}">
          <strong>${m.sender === 'admin' ? 'Admin' : 'Client'}:</strong> ${esc(m.text)}
          <div style="font-size:10px;color:var(--muted);margin-top:3px">${esc(fmtTime(m.at))}</div>
        </div>
      `).join('') : '<small style="color:var(--muted)">No messages yet.</small>'}
    </div>

    <form id="replyForm" style="display:flex;gap:8px">
      <input id="replyInput" placeholder="Write message to client..." required />
      <button class="btn btn-lime" type="submit">Send</button>
    </form>

    <div class="row2" style="margin-top:10px">
      <button id="approveBtn" class="btn btn-approve" type="button">Approve &amp; Save</button>
      <button id="rejectBtn" class="btn btn-reject" type="button">Reject &amp; Save</button>
    </div>

    <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
      <label style="font-size:13px;display:block;margin-bottom:6px">Upload Final Deliverable (PDF, DOC, DOCX)</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <input id="deliverableFile" type="file" accept=".pdf,.doc,.docx" />
        <button id="uploadBtn" class="btn btn-lime" type="button">Upload File</button>
      </div>
      <div id="chatMsg" style="margin-top:6px;font-size:12px;color:var(--muted)"></div>
      ${o.deliverable ? `<div style="margin-top:6px;font-size:12px;color:#4ade80">Saved: <a style="color:var(--lime)" href="/api/orders/${esc(o.id)}/deliverable">${esc(o.deliverable.name)}</a></div>` : ''}
    </div>
  `;

  const thread = container.querySelector('#chatThread');
  thread.scrollTop = thread.scrollHeight;
  const msgEl = container.querySelector('#chatMsg');

  async function patchOrder(payload) {
    const res = await adminFetch(`/api/admin/orders/${encodeURIComponent(o.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
    if (res.status === 401) return onUnauthorized();
    if (!res.ok) { msgEl.style.color = '#f87171'; msgEl.textContent = res.data.error || 'Update failed.'; return; }
    await onRefresh();
  }

  container.querySelector('#replyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = container.querySelector('#replyInput').value.trim();
    if (!text) return;
    await patchOrder({ replyText: text });
  });
  container.querySelector('#approveBtn').addEventListener('click', () => patchOrder({ decision: 'Approved' }));
  container.querySelector('#rejectBtn').addEventListener('click', () => patchOrder({ decision: 'Rejected' }));

  container.querySelector('#uploadBtn').addEventListener('click', () => {
    const file = container.querySelector('#deliverableFile').files[0];
    if (!file) { msgEl.style.color = '#f87171'; msgEl.textContent = 'Choose a PDF, DOC, or DOCX first.'; return; }
    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = String(reader.result).split(',')[1] || '';
      const res = await adminFetch(`/api/admin/orders/${encodeURIComponent(o.id)}/deliverable`, {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, base64Data })
      });
      if (res.status === 401) return onUnauthorized();
      if (!res.ok) { msgEl.style.color = '#f87171'; msgEl.textContent = res.data.error || 'Upload failed.'; return; }
      msgEl.style.color = '#4ade80';
      msgEl.textContent = 'File uploaded.';
      await onRefresh();
    };
    reader.readAsDataURL(file);
  });
}
