import { loadCatalog } from './catalog.js';
import { initTabs } from './tabs.js';
import { mountServicesGrid } from './services-grid.js';
import { mountOrderTab } from './order-tab.js';
import { mountTrackTab } from './track-tab.js';

const tabs = initTabs();
const tracker = mountTrackTab(document.getElementById('pane-track'));

(async () => {
  const catalogData = await loadCatalog();
  const c = catalogData?.contact;
  if (c?.phone && c?.email) {
    const topLeft = document.querySelector(".topbar .wrap > div:first-child");
    if (topLeft) topLeft.textContent = "📞 " + c.phone + "   ✉️ " + c.email;
    const footerContact = document.querySelector("footer .footer-inner > div:nth-child(3)");
    const extraTxt = (c.extraContacts || []).map(x => x.label + ": " + x.value).join(" · ");
    if (footerContact) footerContact.textContent = "📍 Kenya · 📞 " + c.phone + " · ✉️ " + c.email + (extraTxt ? " · " + extraTxt : "");
  }
  let orderApi = null;
  const gridApi = mountServicesGrid(
    document.getElementById('filter-bar'),
    document.getElementById('services-grid'),
    (title) => { tabs.openTab('order'); orderApi?.selectService?.(title); }
  );
  gridApi.render();
  orderApi = mountOrderTab(document.getElementById('pane-order'), (id) => {
    tabs.openTab('track', true);
    tracker.lookup(id);
  });

  const restored = tracker.restoreSaved();
  if (restored) {
    tabs.openTab('track', false);
  }
})();
