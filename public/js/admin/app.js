import { adminFetch, getToken, setToken } from './api.js';
import { state } from './state.js';
import { mountLogin } from './login.js';
import { renderOrdersTab } from './orders-tab.js';
import { renderClientsTab } from './clients-tab.js';
import { renderServicesTab } from './services-tab.js';
import { renderContactTab } from './contact-tab.js';
import { renderSecurityTab } from './security-tab.js';

const loginView = document.getElementById('loginView');
const portalView = document.getElementById('portalView');
const lockBtn = document.getElementById('lockBtn');

function lockPortal() {
  setToken('');
  portalView.classList.add('hidden');
  lockBtn.classList.add('hidden');
  loginView.classList.remove('hidden');
}

function openAdminTab(name) {
  document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.atab === name));
  document.querySelectorAll('.admin-pane').forEach(p => p.classList.toggle('open', p.id === 'apane-' + name));
}

async function refreshAll() {
  const [oRes, cRes, catRes] = await Promise.all([
    adminFetch('/api/admin/orders'),
    adminFetch('/api/admin/clients'),
    adminFetch('/api/catalog')
  ]);
  if (oRes.status === 401 || cRes.status === 401) return lockPortal();
  state.orders = Array.isArray(oRes.data) ? oRes.data : [];
  state.clients = Array.isArray(cRes.data) ? cRes.data : [];
  if (Array.isArray(catRes.data?.services)) state.services = catRes.data.services;
  if (Number(catRes.data?.printingRatePerPage) > 0) state.printingRatePerPage = catRes.data.printingRatePerPage;
  if (catRes.data?.contact) state.contact = catRes.data.contact;
  if (!state.selectedOrderId && state.orders.length) state.selectedOrderId = state.orders[0].id;

  renderOrdersTab(document.getElementById('apane-orders'), refreshAll, lockPortal);
  renderClientsTab(document.getElementById('apane-clients'));
  renderServicesTab(document.getElementById('apane-services'), lockPortal);
  renderContactTab(document.getElementById('apane-contact'), lockPortal);
  renderSecurityTab(document.getElementById('apane-security'), lockPortal);
}

function enterPortal() {
  loginView.classList.add('hidden');
  portalView.classList.remove('hidden');
  lockBtn.classList.remove('hidden');
  refreshAll();
}

document.querySelectorAll('.admin-tab-btn').forEach(b => {
  b.addEventListener('click', () => openAdminTab(b.dataset.atab));
});
lockBtn.addEventListener('click', lockPortal);

mountLogin(loginView, enterPortal);
if (getToken()) enterPortal();
