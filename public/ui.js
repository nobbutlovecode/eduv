const icons = {
  brand: '<path d="M12 7c-3.1-2.1-6.2-2.5-9-1.6v12c3.1-.8 6.2-.3 9 1.7 2.8-2 5.9-2.5 9-1.7v-12c-2.8-.9-5.9-.5-9 1.6v12.1M6.5 9.3l2.2.4M6.5 12.5l2.2.4m6.6-3.2 2.2-.4m-2.2 3.6 2.2-.4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.1 5.5-5.5 2.1 2.1-5.5 5.5-2.1Z"/>',
  heart: '<path d="M20.8 8.6c0 4.1-8.8 9.4-8.8 9.4S3.2 12.7 3.2 8.6a4.7 4.7 0 0 1 8.8-2.4 4.7 4.7 0 0 1 8.8 2.4Z"/>',
  messages: '<path d="M8 19H4l1.2-3.2A7 7 0 0 1 4 12c0-4 3.6-7 8-7s8 3 8 7-3.6 7-8 7c-1.4 0-2.8-.3-4-.9Z"/><path d="M8.5 12h.01m3.5 0h.01m3.5 0h.01" stroke-width="2.6"/>',
  cap: '<path d="m2 10 10-5 10 5-10 5-10-5Zm4 2v5c3.4 2.1 8.6 2.1 12 0v-5m4-2v6"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20v-1.2c0-3.3 3.4-5.1 7.5-5.1s7.5 1.8 7.5 5.1V20"/>',
  sparkles: '<path d="M10 2.5 12 8l5.5 2-5.5 2-2 5.5L8 12l-5.5-2L8 8l2-5.5Zm7 11.5 1 2.5 2.5 1L18 19l-1 2.5-1-2.5-2.5-1.5 2.5-1 1-2.5ZM19 3v4m-2-2h4"/>',
  search: '<circle cx="10.7" cy="10.7" r="6.5"/><path d="m16 16 4.1 4.1"/>',
  shield: '<path d="M12 22s7.5-3.5 7.5-10.5V5.8L12 3 4.5 5.8v5.7C4.5 18.5 12 22 12 22Z"/><path d="m8.7 12.2 2.2 2.2 4.5-4.7"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>', 'chevron-right': '<path d="m9 6 6 6-6 6"/>',
  calculator: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8m-8 4h1m6 0h1m-8 3h1m6 0h1m-8 3h1m6 0h1"/>',
  languages: '<path d="M3 6h12M9 3v3m4 0c-1 6-4 9-10 12m2-9c1 3 4 5.5 7 7m1 5 4-10 4 10m-6.5-3h5"/>',
  book: '<path d="M12 6c-3-2-6-2.5-9-1.5V19c3-1 6-.5 9 1.5 3-2 6-2.5 9-1.5V4.5C18 3.5 15 4 12 6v14.5"/>',
  atom: '<circle cx="12" cy="12" r="1"/><ellipse cx="12" cy="12" rx="9" ry="3.8"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)"/>',
  flask: '<path d="M9 3h6m-5 0v6L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9V3M7 15h10"/>',
  laptop: '<rect x="5" y="4" width="14" height="12" rx="1.5"/><path d="M2.5 20h19l-2.5-4H5l-2.5 4Z"/>',
  grid: '<rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><rect x="14.5" y="14.5" width="6" height="6" rx="1"/>',
  video: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 9 5-3v12l-5-3"/>',
  'person-pin': '<circle cx="12" cy="10" r="2"/><path d="M20 10.5c0 5.2-8 11-8 11s-8-5.8-8-11a8 8 0 0 1 16 0ZM8 16c0-2 1.7-3 4-3s4 1 4 3"/>',
  users: '<path d="M14.5 20v-1.4c0-2.5-2.5-3.8-5.5-3.8s-5.5 1.3-5.5 3.8V20m17.2 0v-1.2c0-2-1.2-3.3-3.6-3.8m-1.8-10a3.5 3.5 0 0 1 0 6.8"/><circle cx="9" cy="8.5" r="3.5"/>',
  star: '<path d="m12 3 2.7 5.7 6.3.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.3-.9L12 3Z"/>',
  badge: '<path fill="currentColor" stroke="none" d="m12 1 2.7 2 3.3.2 1.3 3 2.7 2-.6 3.2.6 3.4-2.7 2-1.3 3-3.3.2-2.7 2-2.7-2-3.3-.2-1.3-3-2.7-2 .6-3.4-.6-3.2 2.7-2 1.3-3 3.3-.2L12 1Z"/><path d="m7.7 11.9 2.8 2.7 5.3-5.2" stroke="white" stroke-width="2.4"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>', check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2"/>',
  send: '<path d="m3 11 18-8-8 18-2.5-7.5L3 11Zm7.5 2.5L21 3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  warning: '<path d="m12 3 10 17H2L12 3Z"/><path d="M12 9v4m0 3h.01"/>',
};

export function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name] ?? ''}</svg>`;
}

export function hydrateIcons(root = document) {
  for (const item of root.querySelectorAll('[data-icon],[data-icon-before]')) {
    if (item.dataset.icon) item.innerHTML = icon(item.dataset.icon);
    else if (!item.querySelector('.icon')) item.insertAdjacentHTML('afterbegin', icon(item.dataset.iconBefore));
  }
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = (value = '') => String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
export const fold = (value = '') => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
export const areaKey = (value = '') => fold(value).replace(/^(?:thanh pho|tinh|quan|huyen|thi xa|tp|q)\s+/, '');
export const modes = { online: 'Online', offline: 'Offline', both: 'Online & Offline' };
export const requestKinds = { apply: 'Đăng ký làm gia sư', location: 'Đổi vị trí dạy', resign: 'Ngừng làm gia sư' };
export const roles = { user: 'Người dùng', tutor: 'Gia sư', admin: 'Quản trị viên' };
export const money = amount => `${new Intl.NumberFormat('vi-VN').format(amount)}đ`;
export const formatDate = epoch => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }).format(epoch);

export function avatar(name, portrait) {
  const initials = name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase();
  if (Number.isInteger(portrait) && portrait >= 0 && portrait <= 5) return `<span class="avatar avatar-photo portrait-${portrait}" aria-hidden="true"></span>`;
  return `<span class="avatar" aria-hidden="true">${escape(initials)}</span>`;
}

export function emptyState(symbol, heading, copy, action = '') {
  return `<div class="empty">${icon(symbol)}<h3>${escape(heading)}</h3><p>${escape(copy)}</p>${action}</div>`;
}

// A catalog or dialog refresh may replace the button that currently has focus.
export function controlSelector(control) {
  if (!control?.matches('[data-action], [data-dialog]')) return '';
  return ['data-action', 'data-dialog', 'data-value', 'data-id', 'aria-label']
    .filter(name => control.hasAttribute(name))
    .map(name => `[${name}="${CSS.escape(control.getAttribute(name))}"]`).join('');
}

export async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  let response, result;
  try {
    response = await fetch(`/api${path}`, { method, ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }) });
    result = await response.json();
  } catch {
    throw new Error('Chưa kết nối được với EduV. Hãy kiểm tra kết nối và thử lại.');
  }
  if (!response.ok) throw Object.assign(new Error(result.error ?? 'Không thể kết nối với EduV.'), { status: response.status });
  return result;
}
