import { api, areaKey, avatar, controlSelector, emptyState, escape, fold, hydrateIcons, icon, modes, money } from './ui.js';
import { createDialogs } from './dialogs.js';
import { createMap } from './map.js';

const byId = id => document.getElementById(id);
const defaultArea = { name: 'TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh', lat: 10.7875, lng: 106.6932, zoom: 13, kind: 'ADM1' };
const nationwide = { name: 'Toàn quốc', lat: 16, lng: 106, zoom: 5, kind: 'country' };
const popular = [ ['Toán', 'calculator'], ['Tiếng Anh', 'languages'], ['Ngữ văn', 'book'], ['Vật lý', 'atom'], ['Hóa học', 'flask'], ['Tin học', 'laptop'] ];
const stored = (key, fallback) => {
  try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
let area = stored('eduv-area', defaultArea);
let mustChooseArea = stored('eduv-area-required', false);
let subject = '';
let query = '';
let mode = 'all';
let listings = [];
let account = null;
let config = null;
let map = null;
let events = null;
let timer;
let requestSequence = 0;
let accountSequence = 0;
let loading = true;
let loadError = '';
let previousCards = '';
let locating = false;

function toast(message) {
  const node = byId('toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { node.hidden = true; }, 3800);
}

function favoriteKey() { return `eduv-saved-${account?.id ?? 'guest'}`; }
function getFavorites() {
  try { return new Set(JSON.parse(localStorage.getItem(favoriteKey())) ?? []); } catch { return new Set(); }
}

function toggleFavorite(id) {
  const saved = getFavorites();
  const remove = saved.has(id);
  if (remove) saved.delete(id);
  else saved.add(id);
  localStorage.setItem(favoriteKey(), JSON.stringify([...saved]));
  render();
  dialogs.refresh('saved');
  toast(remove ? 'Đã bỏ lưu gia sư.' : 'Đã lưu gia sư.');
}

function distance(a, b) {
  const radians = angle => angle * Math.PI / 180;
  const h = Math.sin(radians(a.lat - b.lat) / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(a.lng - b.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

function tutorCard(tutor, favorites) {
  const t = tutor;
  const id = escape(t.id);
  const saved = favorites.has(t.id);
  return `<article class="tutor-card" data-card="${id}">
    <button type="button" class="icon-button save ${saved ? 'saved' : ''}" data-action="favorite" data-id="${id}" aria-pressed="${saved}" aria-label="Lưu ${escape(t.name)}">${icon('heart')}</button>
    <div class="card-profile">${avatar(t.name, t.portrait)}<div class="profile-text"><h3 class="profile-name"><button type="button" data-action="detail" data-id="${id}">${escape(t.name)}</button><span class="verified" role="img" title="Hồ sơ đã duyệt" aria-label="Hồ sơ đã duyệt">${icon('badge')}</span></h3><p class="profile-title">${escape(t.title)}</p></div></div>
    <div class="tags">${t.subjects.map(tag => `<span class="tag">${escape(tag)}</span>`).join('')}<span class="tag mode">${icon(t.mode === 'offline' ? 'person-pin' : 'video')}${modes[t.mode]}</span></div>
    <div class="card-meta"><span>${icon('pin')}${escape(t.district)}</span><span>${icon('users')}${t.students} học viên</span>${t.rating == null ? '' : `<span class="rating">${icon('star')}${t.rating.toFixed(1)} <small>(${t.reviewCount})</small></span>`}</div>
    <div class="card-footer"><span class="price">${money(t.rate)} <small>/ giờ</small></span><button type="button" class="button button-quiet" data-action="detail" data-id="${id}" aria-label="Xem hồ sơ ${escape(t.name)}">Xem hồ sơ</button></div>
  </article>`;
}

function matchesArea(tutor) {
  if (area.kind === 'country') return true;
  if (area.kind === 'gps') return distance(tutor, area) <= 25;
  if (areaKey(tutor.city) !== areaKey(area.city)) return false;
  if (area.kind === 'ADM2' || area.kind === 'ADM2H') return areaKey(tutor.district) === areaKey(area.name);
  return area.kind !== 'ADM1H' || distance(tutor, area) <= 55;
}

function filteredListings() {
  if (mustChooseArea) return [];
  const words = fold(query).split(/\s+/).filter(Boolean);
  const list = listings.filter(tutor => {
    if (!matchesArea(tutor)) return false;
    if (subject && !tutor.subjects.includes(subject)) return false;
    if (mode !== 'all' && tutor.mode !== mode && tutor.mode !== 'both') return false;
    const haystack = fold([tutor.name, tutor.title, ...tutor.subjects, tutor.district].join(' '));
    return words.every(word => haystack.includes(word));
  });
  const orders = {
    'price-low': (a, b) => a.rate - b.rate, 'price-high': (a, b) => b.rate - a.rate,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0), students: (a, b) => b.students - a.students,
  };
  const sort = orders[byId('sort').value] ?? (area.kind === 'gps' ? (a, b) => distance(a, area) - distance(b, area) : null);
  return sort ? list.sort(sort) : list;
}

function render() {
  const list = filteredListings();
  const label = mustChooseArea ? 'Chọn khu vực' : area.name;
  byId('hero-area').textContent = label;
  byId('area-label').textContent = label;
  byId('map-area').textContent = label;
  byId('map-title').textContent = area.kind === 'country' ? 'Gia sư toàn quốc' : 'Gia sư quanh bạn';
  const scope = area.kind === 'country' ? 'trên toàn quốc' : area.kind === 'gps' ? 'gần vị trí của bạn' : `tại ${area.name}`;
  const resultCount = loading ? 'Đang tải gia sư…' : loadError ? 'Không thể tải danh sách gia sư' : mustChooseArea ? 'Nhập khu vực để xem gia sư.' : `${list.length} gia sư ${scope}`;
  if (byId('result-count').textContent !== resultCount) byId('result-count').textContent = resultCount;
  byId('map-counter').innerHTML = `<span></span> ${loading ? 'Đang tải' : loadError ? 'Chưa tải được' : `${list.length} gia sư`}`;
  for (const node of document.querySelectorAll('[data-mode]')) {
    const selected = mode === node.dataset.mode;
    node.classList.toggle('selected', selected);
    node.setAttribute('aria-pressed', selected);
  }
  for (const node of document.querySelectorAll('.subjects [data-subject]')) node.setAttribute('aria-pressed', node.dataset.subject === subject);
  const focused = document.activeElement;
  const selector = controlSelector(focused);
  const active = byId('active-filters');
  active.hidden = !query && !subject;
  active.innerHTML = `${subject ? `<button class="filter selected" type="button" data-action="clear-subject">${escape(subject)} ${icon('x')}</button>` : ''}${query ? `<button class="filter selected" type="button" data-action="clear-search">“${escape(query)}” ${icon('x')}</button>` : ''}`;
  const cards = byId('tutor-cards');
  cards.setAttribute('aria-busy', loading);
  const favorites = getFavorites();
  let content;
  if (loading) content = '<div class="tutor-card skeleton" aria-hidden="true"><i></i><i></i><i></i></div>'.repeat(2);
  else if (loadError) content = emptyState('warning', 'Không thể tải gia sư', loadError, '<button class="text-button" type="button" data-action="refresh">Thử lại</button>');
  else if (list.length) content = list.map(tutor => tutorCard(tutor, favorites)).join('');
  else if (mustChooseArea) content = emptyState('pin', 'Chọn khu vực để bắt đầu', 'Nhập Tỉnh / Thành phố hoặc Quận / Huyện.', '<button class="button button-quiet" type="button" data-action="area">Nhập khu vực</button>');
  else content = emptyState('search', 'Chưa có gia sư phù hợp', 'Thử đổi khu vực, môn học hoặc hình thức học.', '<button class="text-button" type="button" data-action="clear">Xóa bộ lọc</button>');
  if (content !== previousCards) {
    cards.innerHTML = content;
    previousCards = content;
  }
  if (selector && !focused.isConnected) {
    (document.querySelector(selector) ?? byId('explore-title')).focus({ preventScroll: true });
  }
  map?.showTutors(loadError || loading ? [] : list, mustChooseArea ? null : area);
}

function setArea(next) {
  area = next;
  mustChooseArea = false;
  if (account?.role !== 'admin') {
    sessionStorage.setItem('eduv-area', JSON.stringify(area));
    sessionStorage.removeItem('eduv-area-required');
  }
  map?.setArea(area);
  render();
}

function locate() {
  if (!navigator.geolocation) return dialogs.area(false, 'Trình duyệt không hỗ trợ GPS. Hãy nhập khu vực.');
  if (locating) return;
  const buttons = document.querySelectorAll('.locate, [data-dialog="gps"]');
  const setPending = pending => {
    locating = pending;
    for (const button of buttons) {
      button.disabled = pending;
      button.setAttribute('aria-busy', String(pending));
    }
  };
  setPending(true);
  const requester = account?.id;
  toast('Đang xác định vị trí của bạn…');
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    setPending(false);
    if (account?.id !== requester) return;
    setArea({ name: 'Vị trí của tôi', kind: 'gps', lat: coords.latitude, lng: coords.longitude, zoom: 13 });
    if (dialogs.current() === 'area') dialogs.close();
  }, error => {
    setPending(false);
    if (account?.id !== requester) return;
    if (error.code === 1) {
      if (account?.role === 'admin') return dialogs.area(false, 'Bạn đã từ chối GPS. Hãy chọn khu vực hoặc xem toàn quốc.');
      mustChooseArea = true;
      sessionStorage.setItem('eduv-area-required', 'true');
      render();
      dialogs.area(true, 'Bạn đã từ chối GPS. Hãy nhập Tỉnh / Thành phố hoặc Quận / Huyện để định vị bản đồ.');
    } else dialogs.area(false, 'EduV chưa nhận được vị trí. Bạn có thể nhập khu vực để tiếp tục.');
  }, { timeout: 8000, maximumAge: 90_000 });
}

async function refreshListings() {
  const sequence = ++requestSequence;
  try {
    const next = await api('/listings');
    if (sequence !== requestSequence) return;
    listings = next;
    loadError = '';
  } catch (error) {
    if (sequence !== requestSequence) return;
    loadError = error.message;
  }
  loading = false;
  render();
  dialogs.refresh('saved');
}

function setAccount(next, reconnect = true) {
  const wasAdmin = account?.role === 'admin';
  account = next;
  const isAdmin = account?.role === 'admin';
  if (wasAdmin !== isAdmin) {
    area = isAdmin ? nationwide : stored('eduv-area', defaultArea);
    mustChooseArea = !isAdmin && stored('eduv-area-required', false);
    map?.setArea(mustChooseArea ? defaultArea : area);
  }
  const overview = byId('account-overview');
  overview.hidden = !isAdmin;
  for (const node of overview.querySelectorAll('[data-count]')) {
    const count = account?.accountCounts?.[node.dataset.count];
    node.textContent = isAdmin ? (Number.isInteger(count) ? count.toLocaleString('vi-VN') : 'Chưa có số liệu') : '';
  }
  const accountButton = byId('account-link');
  accountButton.innerHTML = `${icon('user')}<span>${escape(account ? account.name : 'Đăng nhập')}</span>`;
  const work = byId('work-link');
  work.innerHTML = `${icon(account?.role === 'admin' ? 'shield' : 'cap')}<span>${account?.role === 'admin' ? 'Duyệt yêu cầu' : account?.role === 'tutor' ? 'Quản lý gia sư' : 'Trở thành gia sư'}</span>`;
  render();
  if (reconnect) connectEvents();
}

async function refreshAccount() {
  const sequence = ++accountSequence;
  const next = await api('/me');
  if (sequence !== accountSequence) return;
  setAccount(next, false);
  dialogs.refresh('account');
}

function connectEvents() {
  events?.close();
  events = new EventSource('/api/events');
  const maybeRefreshAccount = () => { if (account) refreshAccount().catch(error => toast(error.message)); };
  events.addEventListener('ready', () => { refreshListings(); maybeRefreshAccount(); dialogs.refresh('inbox'); dialogs.refresh('reviews'); });
  events.addEventListener('catalog', refreshListings);
  events.addEventListener('account', maybeRefreshAccount);
  events.addEventListener('inbox', () => dialogs.refresh('inbox'));
  events.addEventListener('tutor-unavailable', () => toast('Gia sư không tồn tại'));
  events.addEventListener('reviews', () => dialogs.refresh('reviews'));
}

function focusResults() {
  byId('explore-title').focus({ preventScroll: true });
  byId('explore').scrollIntoView({ block: 'start' });
}

function setSubject(next) {
  subject = next === subject ? '' : next;
  render();
  focusResults();
}

const dialogs = createDialogs({
  getConfig: () => config, getAccount: () => account, getArea: () => area, getFavorites, getListings: () => listings, getCatalogState: () => ({ loading, loadError }),
  onAccount: next => { accountSequence++; setAccount(next); }, refreshAccount, setArea, showNationwide: () => setArea(nationwide), setSubject, locate, toast, card: tutorCard,
});

document.addEventListener('click', async event => {
  const trigger = event.target.closest('[data-action],[data-mode],[data-subject]');
  if (!trigger) {
    const card = event.target.closest('#tutor-cards [data-card]');
    if (card && !window.getSelection().toString()) dialogs.detail(card.dataset.card);
    return;
  }
  if (trigger.dataset.mode) { mode = trigger.dataset.mode; render(); return; }
  if (trigger.dataset.subject) { setSubject(trigger.dataset.subject); return; }
  const { action, id } = trigger.dataset;
  try {
    if (action === 'account') dialogs.account();
    if (action === 'work') dialogs.work();
    if (action === 'inbox') dialogs.inbox();
    if (action === 'saved') dialogs.saved();
    if (action === 'detail') dialogs.detail(id);
    if (action === 'favorite') toggleFavorite(id);
    if (action === 'all-subjects') dialogs.subjects();
    if (action === 'area') dialogs.area(mustChooseArea);
    if (action === 'gps') locate();
    if (action === 'refresh' && !loading) {
      loading = true;
      loadError = '';
      render();
      if (!config) dialogs.refresh('config');
      dialogs.refresh('saved');
      if (config) await refreshListings();
      else await start();
    }
    if (['clear', 'clear-subject'].includes(action)) subject = '';
    if (['clear', 'clear-search'].includes(action)) { query = ''; byId('search-input').value = ''; }
    if (action === 'clear') mode = 'all';
    if (action.startsWith('clear')) render();
  } catch (error) { toast(error.message); }
});

byId('search-form').addEventListener('submit', event => {
  event.preventDefault();
  query = byId('search-input').value.trim();
  subject = '';
  render();
  focusResults();
});
byId('search-input').addEventListener('search', event => {
  if (!event.target.value) { query = ''; render(); }
});
byId('sort').addEventListener('change', render);

hydrateIcons();
byId('subject-buttons').innerHTML = popular.map(([name, symbol], index) => `<button type="button" class="subject" data-subject="${escape(name)}" aria-pressed="false"><span class="subject-icon tone-${index}">${icon(symbol)}</span>${escape(name)}</button>`).join('') + `<button type="button" class="subject" data-action="all-subjects"><span class="subject-icon">${icon('grid')}</span>Môn khác</button>`;

async function start() {
  try {
    const [settings, signedIn] = await Promise.all([api('/config'), api('/me')]);
    config = settings;
    dialogs.refresh('config');
    map = createMap(byId('map'), settings.tileUrl, defaultArea);
    map?.setArea(mustChooseArea ? defaultArea : area);
    setAccount(signedIn, false);
    if (mustChooseArea) dialogs.area(true);
    await refreshListings();
    connectEvents();
  } catch (error) {
    loading = false;
    loadError = error.message;
    dialogs.refresh('config');
    render();
    dialogs.refresh('saved');
  }
}

render();
start();
