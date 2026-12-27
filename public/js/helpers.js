export const CATEGORIES = [
  'Popular Services',
  'All Services',
  'Government',
  'Payments',
  'Education',
  'Transport',
  'Printing & Docs'
, 'Tech & AI'];

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}
