export function initTabs() {
  function openTab(name, focusTrack = false) {
    const valid = ['order', 'track', 'why'].includes(name) ? name : 'order';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === valid));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('open', p.id === 'pane-' + valid));
    document.getElementById('workspace-sec')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusTrack) setTimeout(() => document.getElementById('trackInput')?.focus(), 160);
  }
  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab, b.dataset.tab === 'track')));
  document.querySelectorAll('[data-open-tab]').forEach(el => el.addEventListener('click', e => {
    e.preventDefault();
    const t = el.dataset.openTab;
    openTab(t, t === 'track');
  }));
  return { openTab };
}
