// Small helpers used by both the website and the admin page.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const isVideo = u => /\.(mp4|webm|mov|m4v)$/i.test(String(u || '').split(/[?#]/)[0]);

export function fmtPrice(v) {   // 80000 -> $80,000 ; words like "Free" are left alone
  v = String(v).trim(); if (!/^[\d$,.\s]*$/.test(v)) return v;
  const [whole, ...dec] = v.replace(/[$,\s]/g, '').split('.');
  if (!whole && !dec.length) return '';
  return '$' + (whole || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec.length ? '.' + dec.join('').slice(0, 2) : '');
}
