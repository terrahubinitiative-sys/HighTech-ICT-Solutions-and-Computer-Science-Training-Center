import { loadCatalog } from './catalog.js';
import { initTabs } from './tabs.js';
import { mountServicesGrid } from './services-grid.js';
import { mountOrderTab } from './order-tab.js';
import { mountTrackTab } from './track-tab.js';

const tabs = initTabs();
const tracker = mountTrackTab(document.getElementById('pane-track'));

(async () => {
  await loadCatalog();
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
