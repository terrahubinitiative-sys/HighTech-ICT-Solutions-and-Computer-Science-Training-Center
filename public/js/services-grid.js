import { CATEGORIES, escapeHtml } from './helpers.js';
import { getCatalogState } from './catalog.js';

const WA_PHONE = '254768556875';

const EXACT_ASSETS = {
  ecitizen: '/assets/ecitizen.jpg',
  sha: '/assets/sha.jpg',
  helb: '/assets/helb.png',
  ntsa: '/assets/ntsa-logo.png',
  printing: '/assets/printing.jpg',
  typing: '/assets/cv-resume.jpg',
  jobs: '/assets/job-apply.jpg',
  training: '/assets/ict-training.jpg',
  guides: '/assets/cyber-tips.jpg',
  templates: '/assets/templates.jpg',
  web: '/assets/web-skills.jpg'
};

const KEYWORDS = {
  kra: ['kra', 'tax', 'pin', 'itax'],
  ecitizen: ['ecitizen', 'citizen'],
  sha: ['sha', 'health'],
  chama: ['chama', 'bosl', 'group'],
  helb: ['helb', 'loan'],
  ntsa: ['ntsa', 'tims', 'dl'],
  printing: ['print'],
  typing: ['cv', 'resume', 'typ']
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
    if (svc.image) {
      const clean = String(svc.image).replace(/^\/?assets\//i, '');
      const hit = availableAssets.find(f => f.toLowerCase() === clean.toLowerCase());
      if (hit) return `/assets/${hit}`;
    }

    const idKey = String(svc.id || '').toLowerCase();
    if (EXACT_ASSETS[idKey]) {
      const file = EXACT_ASSETS[idKey].split('/').pop().toLowerCase();
      if (!availableAssets.length || availableAssets.some(f => f.toLowerCase() === file)) {
        return EXACT_ASSETS[idKey];
      }
    }

    const keys = KEYWORDS[idKey] || [idKey];
    for (const k of keys) {
      const hit = availableAssets.find(f => f.toLowerCase().includes(k));
      if (hit) return `/assets/${hit}`;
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
    if (svc.id === 'web-apps-ai' || /web.*app|ai/i.test(String(svc.title || ''))) {
      return '<div class="svc-banner" style="padding:0"><div class="svc-anim-banner"><div class="svc-anim-core"><span>WEB · APP · AI</span><small>Schools · Biz · Tech</small></div></div></div>';
    }
    const assetUrl = findAsset(svc);
    const label = escapeHtml((svc.id || svc.title || 'ICT').toUpperCase().slice(0, 8));
    const fallback = `<span style="padding:6px 12px;border-radius:8px;background:var(--navy);color:#fff;font-size:14px;letter-spacing:.06em">${label}</span>`;
    if (assetUrl) {
      return `<div class="svc-banner" style="overflow:hidden;padding:6px"><img src="${escapeHtml(assetUrl)}" alt="${escapeHtml(svc.title)}" style="max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;display:block" onerror="this.outerHTML=${JSON.stringify(fallback)}" /></div>`;
    }
    return `<div class="svc-banner">${fallback}</div>`;
  }

  function renderCards() {
    const services = getCatalogState().services || [];
    const list = activeCat === 'All Services' ? services : services.filter(s => (s.cat || []).includes(activeCat));
    grid.innerHTML = list.map(s => {
      const msg = encodeURIComponent(`Hello HighTech ICT Solutions, I need assistance with ${s.title}.`);
      const waUrl = `https://wa.me/${WA_PHONE}?text=${msg}`;
      return `
        <article class="svc-card" data-title="${escapeHtml(s.title)}" data-wa="${waUrl}">
          <div class="svc-top">
            ${renderBanner(s)}
            <div class="svc-info">
              <h3>${escapeHtml(s.title)}</h3>
              <ul>${(s.items || []).map(i => `<li>• ${escapeHtml(i)}</li>`).join('')}</ul>
            </div>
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
