import { escapeHtml } from './helpers.js';
import { downloadReceiptPdf } from './receipt-pdf.js';

const STAGES = ['Submitted', 'In Progress', 'Approved', 'Completed'];
const ACTIVE_CODE_KEY = 'ht_active_track_code_v1';

export function mountTrackTab(container) {
  let code = '';
  let lastSignature = '';
  let pollTimer = null;
  let isTyping = false;

  container.innerHTML = `
    <h3 style="margin:0 0 10px">Track Your Application</h3>
    <form id="trackForm" style="display:flex;gap:8px">
      <input id="trackInput" placeholder="HT-2026-1234" />
      <button class="btn btn-lime" type="submit">Track</button>
    </form>
    <div class="stepper" id="stepper">${STAGES.map(s => `<div class="step">${s}</div>`).join('')}</div>
    <div id="trackMeta" style="font-size:13px;color:var(--muted)">Enter your order code to view status.</div>
    <div id="trackActions" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px"></div>
    <div id="trackThread" style="margin-top:10px;display:grid;gap:6px;max-height:280px;overflow-y:auto"></div>
    <form id="replyForm" class="hidden" style="display:flex;gap:8px;margin-top:8px">
      <input id="replyInput" placeholder="Reply to HighTech desk..." required />
      <button class="btn btn-lime" type="submit">Send</button>
    </form>
    <div id="syncNote" style="margin-top:6px;font-size:11px;color:var(--muted)"></div>
  `;

  const input = container.querySelector('#trackInput');
  const meta = container.querySelector('#trackMeta');
  const actions = container.querySelector('#trackActions');
  const thread = container.querySelector('#trackThread');
  const replyForm = container.querySelector('#replyForm');
  const replyInput = container.querySelector('#replyInput');
  const syncNote = container.querySelector('#syncNote');

  function renderMsgs(msgs) {
    const list = Array.isArray(msgs) ? msgs : [];
    const sig = JSON.stringify(list.map(m => [m.sender, m.text, m.at]));
    if (sig === lastSignature) return;
    lastSignature = sig;

    const nearBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 60;
    thread.innerHTML = list.length
      ? list.map(m => {
          const isAdmin = m.sender === 'admin';
          const align = isAdmin
            ? 'justify-self:start;background:var(--panel-2);border:1px solid var(--line)'
            : 'justify-self:end;background:rgba(132,204,22,.18);border:1px solid var(--lime)';
          return `<div style="padding:8px 10px;border-radius:10px;max-width:85%;font-size:13px;${align}"><strong>${isAdmin ? 'Admin' : 'You'}:</strong> ${escapeHtml(m.text)}</div>`;
        }).join('')
      : '<small style="color:var(--muted)">No messages yet.</small>';

    if (nearBottom || list.length <= 2) {
      thread.scrollTop = thread.scrollHeight;
    }
  }

  function startPolling(targetCode) {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!code || code !== targetCode) return;
      if (document.hidden || isTyping) return;
      lookup(targetCode, { silent: true });
    }, 5000);
  }

  async function lookup(target, opts = {}) {
    const clean = String(target ?? input.value ?? '').trim().toUpperCase();
    if (!clean) return;

    const changedOrder = clean !== code;
    code = clean;
    input.value = clean;
    if (changedOrder) lastSignature = '';

    try { localStorage.setItem(ACTIVE_CODE_KEY, clean); } catch {}
    if (location.hash !== `#track=${encodeURIComponent(clean)}`) {
      history.replaceState(null, '', `#track=${encodeURIComponent(clean)}`);
    }

    if (!opts.silent) syncNote.textContent = 'Syncing conversation...';

    try {
      const res = await fetch('/api/orders/' + encodeURIComponent(clean));
      const data = await res.json();
      if (!res.ok) {
        replyForm.classList.add('hidden');
        actions.innerHTML = '';
        meta.innerHTML = `<span style="color:#f87171">${escapeHtml(data.error || 'Order not found.')}</span>`;
        syncNote.textContent = '';
        return;
      }

      const stageSource = data.decision === 'Approved' ? 'Approved' : data.status;
      const idx = Math.max(0, STAGES.indexOf(stageSource));
      container.querySelectorAll('#stepper .step').forEach((el, i) => el.classList.toggle('done', i <= idx));

      meta.innerHTML = `<strong>${escapeHtml(data.id)}</strong> · ${escapeHtml(data.serviceName)} · <span class="tag">${escapeHtml(data.status)}</span> · <span class="tag">${escapeHtml(data.decision || 'Pending')}</span>`;

      actions.innerHTML = '';
      const receiptBtn = document.createElement('button');
      receiptBtn.type = 'button';
      receiptBtn.className = 'btn';
      receiptBtn.textContent = '🧾 Download Receipt PDF';
      receiptBtn.addEventListener('click', () => downloadReceiptPdf(data));
      actions.appendChild(receiptBtn);

      if (data.deliverable?.name) {
        const dl = document.createElement('a');
        dl.className = 'btn btn-lime';
        dl.href = `/api/orders/${encodeURIComponent(data.id)}/deliverable`;
        dl.download = data.deliverable.name;
        dl.textContent = `⬇ Download Result (${data.deliverable.name})`;
        actions.appendChild(dl);
      }

      renderMsgs(data.messages);
      replyForm.classList.remove('hidden');
      syncNote.textContent = 'Live sync active (every 5s)';
      startPolling(clean);
    } catch {
      if (!opts.silent) syncNote.textContent = 'Offline — will retry automatically.';
    }
  }

  replyInput.addEventListener('focus', () => { isTyping = true; });
  replyInput.addEventListener('blur', () => { isTyping = false; });

  container.querySelector('#trackForm').addEventListener('submit', e => {
    e.preventDefault();
    lookup();
  });

  replyForm.addEventListener('submit', async e => {
    e.preventDefault();
    const text = replyInput.value.trim();
    if (!code || !text) return;
    syncNote.textContent = 'Sending...';
    const res = await fetch('/api/orders/' + encodeURIComponent(code) + '/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    const data = await res.json();
    if (res.ok) {
      replyInput.value = '';
      renderMsgs(data.messages);
      syncNote.textContent = 'Sent · Live sync active';
    } else {
      syncNote.textContent = data.error || 'Could not send.';
    }
  });

  return {
    lookup,
    restoreSaved() {
      const hashMatch = (location.hash || '').match(/^#track=([^&]+)/i);
      const fromHash = hashMatch ? decodeURIComponent(hashMatch[1]).trim() : '';
      let fromStorage = '';
      try { fromStorage = (localStorage.getItem(ACTIVE_CODE_KEY) || '').trim(); } catch {}
      const saved = fromHash || fromStorage;
      if (saved) {
        lookup(saved, { silent: true });
        return saved;
      }
      return '';
    }
  };
}
