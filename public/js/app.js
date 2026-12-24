import { loadCatalog } from './catalog.js';
import { initTabs } from './tabs.js';
import { mountServicesGrid } from './services-grid.js';
import { mountOrderTab } from './order-tab.js';
import { mountTrackTab } from './track-tab.js';

const tabs = initTabs();
const tracker = mountTrackTab(document.getElementById('pane-track'));

function renderExtraContacts(contact) {
  const footerInner = document.querySelector('footer .footer-inner');
  if (!footerInner) return;
  let bar = footerInner.querySelector('#extra-contacts-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'extra-contacts-bar';
    bar.style.cssText = 'width:100%;display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;';
    footerInner.appendChild(bar);
  }
  const extras = Array.isArray(contact?.extraContacts) ? contact.extraContacts : [];
  bar.innerHTML = extras.map(item => {
    const label = String(item.label || 'Desk').replace(/[<&>"]/g, '');
    const val = String(item.value || '').trim();
    if (!val) return '';
    const href = val.includes('@') ? 'mailto:' + val : 'tel:' + val.replace(/[^+0-9]/g, '');
    return `<a class="btn" href="${href}">${label}: ${val.replace(/[<&>"]/g, '')}</a>`;
  }).join('');
}

(async () => {
  const catalogData = await loadCatalog();
  const c = catalogData?.contact;
  if (c?.phone && c?.email) {
    const topLeft = document.querySelector('.topbar .wrap > div:first-child');
    if (topLeft) topLeft.textContent = `📞 ${"Hidden (Tap Desk)"}   ✉️ ${c.email}`;
    const footerContact = document.querySelector('footer .footer-inner > div:nth-child(3)');
    if (footerContact) footerContact.textContent = `📍 Kenya · 📞 ${"Hidden (Tap Desk)"} · ✉️ ${c.email}`;
    renderExtraContacts(c);
  }

  let orderApi = null;
  const gridApi = mountServicesGrid(
    document.getElementById('filter-bar'),
    document.getElementById('services-grid'),
    (title) => {
      orderApi?.selectService?.(title);
      tabs.openTab('track', true);
    }
  );
  gridApi.render();

  orderApi = mountOrderTab(document.getElementById('pane-order'), (id) => {
    tabs.openTab('track', true);
    tracker.lookup(id);
  });

  const revealBtn = document.getElementById('revealDeskBtn');
  const deskBox = document.getElementById('deskNumberBox');
  if (revealBtn && deskBox) {
    revealBtn.addEventListener('click', () => {
      const phone = c?.phone || '0768 556875';
      const email = c?.email || 'info@hightechict.co.ke';
      deskBox.classList.remove('hidden');
      deskBox.innerHTML = 'Desk: <strong>' + phone + '</strong> · Email: <strong>' + email + '</strong>';
    });
  }
  const restored = tracker.restoreSaved();
  if (restored) tabs.openTab('track', false);
})();
