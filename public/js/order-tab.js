import { escapeHtml } from './helpers.js';
import { getCatalogState } from './catalog.js';
import { downloadReceiptPdf } from './receipt-pdf.js';

const DRAFT_KEY = 'ht_landing_draft_v1';
const RECEIPT_KEY = 'ht_landing_receipt_v1';

export function mountOrderTab(container, onSubmitted) {
  const draft = (() => {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}'); } catch { return {}; }
  })();
  const services = getCatalogState().services || [];
  const currentSvc = draft.serviceName || services[0]?.title || 'KRA Application';

  container.innerHTML = `
    <h3 style="margin:0 0 6px">Submit a Service Order</h3>
    <form id="orderForm">
      <div class="row2">
        <input name="customerName" placeholder="Full Name" value="${escapeHtml(draft.customerName || '')}" required />
        <input name="whatsapp" placeholder="Service / WhatsApp Number (07...)" value="${escapeHtml(draft.whatsapp || '')}" required />
      </div>
      <div class="row2">
        <input name="email" type="email" placeholder="Email Address" value="${escapeHtml(draft.email || '')}" required />
        <input name="paymentRef" placeholder="M-Pesa Ref (optional)" value="${escapeHtml(draft.paymentRef || '')}" />
      </div>
      <div class="row2">
        <select id="svcSelect" name="serviceName">
          ${services.map(s => `<option value="${escapeHtml(s.title)}" ${s.title === currentSvc ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('')}
        </select>
        <input id="pagesInput" type="number" min="1" value="${escapeHtml(draft.pages || 1)}" placeholder="Pages (Printing)" />
      </div>
      <input id="orderFile" type="file" />
      <div id="priceTag" class="tag" style="justify-self:start">Pricing: Flexible</div>
      <textarea name="notes" rows="3" placeholder="Details or instructions...">${escapeHtml(draft.notes || '')}</textarea>
      <button class="btn btn-lime" type="submit">Submit &amp; Download Receipt PDF →</button>
    </form>
    <div id="orderStatus" style="margin-top:12px"></div>
  `;

  const form = container.querySelector('#orderForm');
  const sel = container.querySelector('#svcSelect');
  const pagesEl = container.querySelector('#pagesInput');
  const tag = container.querySelector('#priceTag');
  const statusEl = container.querySelector('#orderStatus');

  function selectedServiceTitle() {
    const opt = sel.options[sel.selectedIndex];
    return String((opt ? opt.value : sel.value) || '').trim();
  }

  function calc() {
    const chosen = selectedServiceTitle();
    const rate = getCatalogState().printingRatePerPage || 10;
    const svc = (getCatalogState().services || []).find(s => s.title === chosen);
    if (svc?.pricingType === 'per_page' || chosen === 'Printing') {
      pagesEl.disabled = false;
      const pages = Math.max(1, Number(pagesEl.value || 1));
      tag.textContent = `Printing Estimate: ${pages} × KES ${rate} = KES ${pages * rate}`;
      return { pages, estimatedTotal: pages * rate, priceLabel: `KES ${rate}/page` };
    }
    pagesEl.disabled = true;
    const label = svc?.priceLabel || 'Flexible';
    tag.textContent = `Pricing: ${label}`;
    return { pages: null, estimatedTotal: null, priceLabel: label };
  }

  function saveDraft() {
    const fd = new FormData(form);
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      customerName: fd.get('customerName') || '',
      whatsapp: fd.get('whatsapp') || '',
      email: fd.get('email') || '',
      paymentRef: fd.get('paymentRef') || '',
      serviceName: selectedServiceTitle(),
      pages: pagesEl.value,
      notes: fd.get('notes') || ''
    }));
  }

  calc();
  form.addEventListener('input', saveDraft);
  sel.addEventListener('change', () => { calc(); saveDraft(); });

  const last = (() => {
    try { return JSON.parse(localStorage.getItem(RECEIPT_KEY) || 'null'); } catch { return null; }
  })();
  if (last?.id) {
    statusEl.innerHTML = `<span class="tag">Code: ${escapeHtml(last.id)}</span> <button id="rePdf" class="btn" type="button">⬇ Receipt PDF</button>`;
    statusEl.querySelector('#rePdf')?.addEventListener('click', () => downloadReceiptPdf(last));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('button[type="submit"]');
    const chosenService = selectedServiceTitle();
    if (!chosenService) {
      statusEl.innerHTML = '<span style="color:#f87171">Please select one service.</span>';
      return;
    }

    const fd = new FormData(form);
    const file = container.querySelector('#orderFile').files[0];
    const pricing = calc();

    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Submitting...'; }
    statusEl.innerHTML = '<small style="color:var(--muted)">Saving order...</small>';

    let res, data;
    try {
      res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: fd.get('customerName'),
          whatsapp: fd.get('whatsapp'),
          email: fd.get('email'),
          serviceName: chosenService,
          priceLabel: pricing.priceLabel,
          pages: pricing.pages,
          estimatedTotal: pricing.estimatedTotal,
          paymentRef: fd.get('paymentRef'),
          notes: fd.get('notes'),
          fileName: file ? file.name : 'None'
        })
      });
      data = await res.json();
    } catch {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Submit & Download Receipt PDF →'; }
      statusEl.innerHTML = '<span style="color:#f87171">Network error submitting order.</span>';
      return;
    }

    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Submit & Download Receipt PDF →'; }
    if (!res.ok) {
      statusEl.innerHTML = `<span style="color:#f87171">${escapeHtml(data?.error || 'Submit failed.')}</span>`;
      return;
    }

    localStorage.removeItem(DRAFT_KEY);
    localStorage.setItem(RECEIPT_KEY, JSON.stringify(data));
    downloadReceiptPdf(data);
    statusEl.innerHTML = `<span class="tag">Code: ${escapeHtml(data.id)}</span> <small style="color:#4ade80">Saved for ${escapeHtml(data.serviceName)}. Receipt PDF downloaded.</small>`;
    form.reset();
    calc();
    onSubmitted(data.id);
  });

  return {
    selectService(title) {
      const opt = Array.from(sel.options).find(o => o.value === title);
      if (opt) {
        sel.value = opt.value;
        sel.dispatchEvent(new Event('change'));
      }
    }
  };
}
