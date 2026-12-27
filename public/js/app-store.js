const filterBar = document.getElementById('appFilters');
const grid = document.getElementById('appGrid');
const installBtn = document.getElementById('pwaInstallBtn');

let deferredPrompt = null;
let activeFilter = 'all';
let apps = [];

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});

installBtn?.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    return;
  }
  alert('Open your browser menu and tap "Add to Home screen" or "Install app".');
});

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderFilters() {
  const tabs = [
    ['all', 'All'],
    ['pwa', 'PWAs'],
    ['apk', 'Android APKs']
  ];
  filterBar.innerHTML = tabs.map(([key, label]) =>
    `<button class="filter-btn ${key === activeFilter ? 'active' : ''}" type="button" data-filter="${key}">${label}</button>`
  ).join('');
  filterBar.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      renderFilters();
      renderApps();
    });
  });
}

function renderApps() {
  const list = activeFilter === 'all' ? apps : apps.filter(a => a.type === activeFilter);
  if (!list.length) {
    grid.innerHTML = '<div class="panel" style="color:#64748b">No releases here yet.</div>';
    return;
  }
  grid.innerHTML = list.map(app => {
    const isApk = app.type === 'apk';
    const actionHtml = isApk
      ? (app.available
          ? `<a class="btn btn-navy" href="${esc(app.url)}" download>Get APK</a>`
          : `<span class="pill">Coming Soon</span>`)
      : `<a class="btn btn-wa" href="${esc(app.url)}">Open PWA</a>`;

    return `
      <article class="app-card">
        <div class="app-card-head">
          <div class="app-icon ${isApk ? 'apk' : 'pwa'}">${isApk ? 'APK' : 'PWA'}</div>
          <div>
            <h3 class="app-title">${esc(app.name)}</h3>
            <p class="app-sub">v${esc(app.version || '1.0.0')} · ${esc(app.size || (isApk ? 'Android' : 'Web App'))}</p>
          </div>
        </div>
        <p class="app-desc">${esc(app.summary || '')}</p>
        <div class="app-pills">
          <span class="pill ${isApk ? 'blue' : 'green'}">${esc(app.badge || app.type.toUpperCase())}</span>
          <span class="pill">${isApk ? 'Sideload' : 'Auto-update'}</span>
        </div>
        <div class="app-card-foot">
          <span style="font-size:11px;color:#64748b;font-weight:600">${app.available || !isApk ? '● Ready' : '○ Pending upload'}</span>
          ${actionHtml}
        </div>
      </article>
    `;
  }).join('');
}

(async () => {
  renderFilters();
  try {
    const res = await fetch('/api/apps');
    const data = await res.json();
    apps = Array.isArray(data?.apps) ? data.apps : [];
  } catch {
    apps = [];
  }
  renderApps();
})();
