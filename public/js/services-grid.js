import { CATEGORIES, escapeHtml } from './helpers.js';
import { getCatalogState } from './catalog.js';

const WA_PHONE = '254768556875';

const KEYWORDS = {
  kra: ['kra'],
  ecitizen: ['ecitizen', 'citizen'],
  sha: ['sha', 'health'],
  chama: ['chama', 'bosl'],
  helb: ['helb', 'loan'],
  ntsa: ['ntsa', 'tims', 'dl'],
  printing: ['print', 'printer'],
  typing: ['typ', 'cv', 'resume', 'doc']
};

export function mountServicesGrid(filterBar, grid, onApply) {
  let activeCat = 'Popular Services';
  let availableAssets = [];

  async function detectAssets() {
    try {
      const res = await fetch('/api/assets-manifest');
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) availableAssets = list;
      }
    } catch {}
  }

  function findAsset(svc) {
    const idKey = String(svc.id || '').toLowerCase();
    const titleKey = String(svc.title || '').toLowerCase();
    const keys = KEYWORDS[idKey] || [idKey, titleKey.split(/\s+/)[0]].filter(Boolean);

    // Exact stem match first (e.g. kra.jpg, kra.png, kra.webp)
    for (const k of keys) {
      const exact = availableAssets.find(f => f.toLowerCase().replace(/\.[^.]+$/, '') === k);
      if (exact) return `/assets/${exact}`;
    }
    // Partial match fallback (e.g. helb-logo.png)
    for (const k of keys) {
      const partial = availableAssets.find(f => f.toLowerCase().includes(k));
      if (partial) return `/assets/${partial}`;
    }
    return '';
  }

  function renderFilters() {
    filterBar.innerHTML = CATEGORIES.map(c =>
      `<button class="filter-btn ${c === activeCat ? 'active' : ''}" type="button" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
    ).join('');
    filterBar.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => { activeCat = btn.dataset.cat; renderFilters(); renderCards(); });
    });
  }

  function renderBanner(svc) {
    const assetUrl = findAsset(svc);
    if (assetUrl) {
      return `<div class="svc-banner" style="overflow:hidden;padding:6px"><img src="${escapeHtml(assetUrl)}" alt="${escapeHtml(svc.title)}" style="max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;display:block" /></div>`;
    }
    return `<div class="svc-banner">${escapeHtml(svc.icon || '⚡')}</div>`;
  }

  function renderCards() {
    const services = getCatalogState().services || [];
    const list = activeCat === 'All Services' ? services : services.filter(s => (s.cat || []).includes(activeCat));
    grid.innerHTML = list.map(s => {
      const msg = encodeURIComponent(`Hello HighTech ICT Solutions, I need assistance with ${s.title}.`);
      const waUrl = `https://wa.me/${WA_PHONE}?text=${msg}`;
      return `
        <article class="svc-card" data-title="${escapeHtml(s.title)}" data-wa="${waUrl}">
          <div>
            ${renderBanner(s)}
            <h3>${escapeHtml(s.title)}</h3>
            <ul>${(s.items || []).map(i => `<li>• ${escapeHtml(i)}</li>`).join('')}</ul>
          </div>
          <div class="svc-foot">
            <span class="tag">${escapeHtml(s.priceLabel || s.badge || 'Flexible')}</span>
            <a class="btn btn-wa apply-wa" href="${waUrl}" target="_blank" rel="noopener">WhatsApp →</a>
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('.svc-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const title = card.dataset.title;
        const waUrl = card.dataset.wa;
        if (e.target.closest('.apply-wa')) {
          onApply(title, { skipWa: true });
          return;
        }
        window.open(waUrl, '_blank', 'noopener');
        onApply(title, { skipWa: true });
      });
    });
  }

  return {
    render: async () => {
      await detectAssets();
      renderFilters();
      renderCards();
    }
  };
}
