import { api, avatar, controlSelector, emptyState, escape, formatDate, icon, modes, money, requestKinds, roles } from './ui.js';
import { createLocationPicker } from './map.js';

const button = (label, command, options = {}) => `<button type="button" class="button ${options.style || 'button-quiet'}" data-dialog="${command}"${options.id ? ` data-value="${escape(options.id)}"` : ''}>${options.icon ? icon(options.icon) : ''}${label}</button>`;
const note = (copy, type = '') => `<p class="notice ${type}">${icon(type === 'warn' ? 'warning' : 'shield')}${escape(copy)}</p>`;
const error = '<p class="form-error" role="alert" tabindex="-1" hidden></p>';
const field = (label, input) => `<label class="field"><span>${label}</span>${input}</label>`;
const input = (name, value, props = '') => `<input name="${name}" value="${escape(value)}" ${props}>`;
const statusLabel = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã từ chối' };

export function createDialogs(context) {
  const dialog = document.getElementById('dialog');
  let kind = '';
  let opener = null;
  const toast = document.getElementById('toast');
  let revision = 0;
  let authNext = null;
  let areaMatches = [];
  let reviewRecords = [];
  let activeChat = '';
  let noticeChat = '';
  let inboxSequence = 0;
  let picker = null;
  let inboxSession = 0;

  function close() { if (dialog.open) dialog.close(); }

  function show(next, title, content, { wide = false, description = '' } = {}) {
    picker?.remove();
    picker = null;
    const sameView = dialog.open && kind === next;
    const selector = sameView && controlSelector(document.activeElement);
    const scrollTop = sameView ? dialog.scrollTop : 0;
    if (!dialog.open) opener = document.activeElement;
    kind = next;
    const currentRevision = ++revision;
    dialog.classList.toggle('wide', wide);
    dialog.innerHTML = `<div class="dialog-head"><div><h2 id="dialog-title" tabindex="-1">${escape(title)}</h2>${description ? `<p>${escape(description)}</p>` : ''}</div><button type="button" data-dialog="close" class="icon-button" aria-label="Đóng">${icon('x')}</button></div><div class="dialog-body">${content}</div><div class="sr-only" role="status" data-submit-status></div>`;
    dialog.append(toast);
    if (!dialog.open) dialog.showModal();
    const focusTarget = selector && dialog.querySelector(selector);
    (focusTarget || dialog.querySelector('#dialog-title')).focus({ preventScroll: true });
    dialog.scrollTop = scrollTop;
    return currentRevision;
  }

  function showError(target, problem) {
    const message = target.querySelector('.form-error');
    if (!message) return context.toast(problem.message);
    message.textContent = problem.message;
    message.hidden = false;
    if (target.isConnected) message.focus();
  }

  async function doing(form, submitter, run) {
    if (form.getAttribute('aria-busy') === 'true') return;
    const message = form.querySelector('.form-error');
    if (message) message.hidden = true;
    const status = dialog.querySelector('[data-submit-status]');
    status.textContent = form.dataset.form === 'area' ? 'Đang tìm khu vực…' : 'Đang gửi…';
    const buttons = [...form.querySelectorAll('button[type="submit"]:enabled'), ...dialog.querySelectorAll('[data-dialog="demo"]:enabled')];
    form.setAttribute('aria-busy', 'true');
    buttons.forEach(button => { button.disabled = true; });
    submitter?.setAttribute('aria-busy', 'true');
    try { await run(); }
    catch (problem) { showError(form, problem); }
    finally {
      status.textContent = '';
      form.removeAttribute('aria-busy');
      buttons.forEach(button => { button.disabled = false; });
      submitter?.removeAttribute('aria-busy');
      if (submitter?.isConnected && !dialog.contains(document.activeElement)) submitter.focus();
    }
  }

  function auth(register = false, next = authNext) {
    authNext = next;
    const demoAvailable = context.getConfig()?.demo;
    show('auth', register ? 'Tạo tài khoản EduV' : 'Đăng nhập EduV', `<form class="form" data-form="${register ? 'register' : 'login'}">
      ${register ? field('Họ và tên', input('name', '', 'autocomplete="name" minlength="2" maxlength="90" required')) : ''}
      ${field('Email', input('email', '', 'type="email" autocomplete="email" maxlength="160" required'))}
      ${field('Mật khẩu', input('password', '', `type="password" autocomplete="${register ? 'new-password' : 'current-password'}" ${register ? 'minlength="8" placeholder="Ít nhất 8 ký tự"' : ''} maxlength="128" required`))}
      ${error}<button class="button button-primary" type="submit">${register ? 'Đăng ký' : 'Đăng nhập'}</button></form>
      <div class="auth-switch"><span>${register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}</span> <button type="button" class="text-button" data-dialog="auth-switch" data-value="${register ? 'login' : 'register'}">${register ? 'Đăng nhập' : 'Đăng ký'}</button></div>
      ${!register && demoAvailable ? `<div class="demo-options"><p>Thử bằng tài khoản mẫu</p>${button('Người dùng', 'demo', { id: 'hvien' })}${button('Gia sư', 'demo', { id: 'linh' })}${button('Quản trị viên', 'demo', { id: 'admin' })}</div>` : ''}`,
    { description: register ? 'Tài khoản mới có vai trò Người dùng.' : 'Đăng nhập để nhắn tin hoặc quản lý hồ sơ.' });
  }

  function account() {
    const me = context.getAccount();
    if (!me) return auth(false, null);
    show('account', 'Tài khoản của tôi', `<div class="dialog-profile">${avatar(me.name, me.listing?.portrait)}<div><h3>${escape(me.name)}</h3><p>${escape(me.email)}</p><span class="tag">${roles[me.role]}</span></div></div><div class="form-actions split">${button(me.role === 'admin' ? 'Duyệt yêu cầu' : 'Trung tâm gia sư', 'work', { icon: 'cap' })}${button('Đăng xuất', 'logout', { style: 'button-danger' })}</div>`);
  }

  async function detail(id) {
    const request = show('detail', 'Hồ sơ gia sư', '<p class="loading" role="status">Đang tải hồ sơ…</p>');
    try {
      const t = await api(`/listings/${encodeURIComponent(id)}`);
      if (revision !== request) return;
      const saved = context.getFavorites().has(t.id);
      const canChat = !context.getAccount() || context.getAccount().role === 'user';
      show('detail', 'Hồ sơ gia sư', `<div class="dialog-profile">${avatar(t.name, t.portrait)}<div><h3>${escape(t.name)} <span class="verified" role="img" aria-label="Hồ sơ đã duyệt">${icon('badge')}</span></h3><p>${escape(t.title)}</p><p>${icon('pin')} ${escape(t.district)}, ${escape(t.city)}</p></div></div>
        <div class="tags">${t.subjects.map(name => `<span class="tag">${escape(name)}</span>`).join('')}<span class="tag mode">${modes[t.mode]}</span></div>
        <div class="profile-stats"><div><span>Học phí</span><strong class="price">${money(t.rate)} / giờ</strong></div><div><span>Đang dạy</span><strong>${t.students} học viên</strong></div><div><span>Kinh nghiệm</span><strong>${t.experience} năm</strong></div></div>
        <div class="detail-copy"><h3>Giới thiệu</h3><p>${escape(t.bio)}</p><h3>Trình độ / bằng cấp</h3><p>${escape(t.qualification)}</p></div>
        <div class="form-actions split"><button type="button" class="button button-quiet" data-action="favorite" data-id="${escape(t.id)}" data-detail-favorite aria-pressed="${saved}">${icon('heart')}${saved ? 'Đã lưu' : 'Lưu hồ sơ'}</button>${canChat ? button('Nhắn tin cho gia sư', 'chat-start', { style: 'button-primary', id, icon: 'messages' }) : ''}</div>`);
    } catch (problem) { if (revision === request) show('detail', 'Hồ sơ gia sư', note(problem.message, 'warn') + button('Thử tải lại hồ sơ', 'detail-retry', { id })); }
  }

  function saved() {
    const { loading, loadError } = context.getCatalogState();
    if (loading) return show('saved', 'Gia sư đã lưu', '<p class="loading" role="status">Đang tải gia sư…</p>');
    if (loadError) return show('saved', 'Gia sư đã lưu', emptyState('warning', 'Không thể tải gia sư', loadError, '<button type="button" class="text-button" data-action="refresh">Thử lại</button>'));
    const favorites = context.getFavorites();
    const records = context.getListings().filter(tutor => favorites.has(tutor.id));
    show('saved', 'Gia sư đã lưu', records.length ? `<div class="tutor-grid">${records.map(tutor => context.card(tutor, favorites)).join('')}</div>` : emptyState('heart', 'Chưa lưu gia sư nào', 'Chọn biểu tượng trái tim trên hồ sơ để xem lại sau.'), { wide: records.length > 1 });
  }

  function subjects() {
    const config = context.getConfig();
    if (!config) {
      const { loadError } = context.getCatalogState();
      return show('subjects', 'Tất cả môn học', loadError
        ? emptyState('warning', 'Không thể tải môn học', loadError, '<button class="text-button" type="button" data-action="refresh">Thử lại</button>')
        : '<p class="loading" role="status">Đang tải môn học…</p>');
    }
    const subjects = config.subjects;
    show('subjects', 'Tất cả môn học', `<div class="tags subject-dialog">${subjects.map(name => button(escape(name), 'choose-subject', { id: name })).join('')}</div>`);
  }

  function area(required = false, message = '') {
    const label = required ? 'Nhập khu vực của bạn' : 'Chọn khu vực';
    areaMatches = [];
    show('area', label, `${message ? note(message, 'warn') : ''}<form class="form" data-form="area">
      ${field('Tỉnh / Thành phố hoặc Quận / Huyện', input('query', '', 'type="search" placeholder="Ví dụ: Quận 3, TP. Hồ Chí Minh" maxlength="100" required'))}
      ${error}<button type="submit" class="button button-primary">Tìm khu vực</button></form>
      <div class="area-results" aria-live="polite"></div>
      ${required ? '' : `<div class="form-actions">${context.getAccount()?.role === 'admin' ? button('Toàn quốc', 'nationwide', { icon: 'map' }) : ''}${button('Dùng vị trí của tôi', 'gps', { icon: 'locate' })}</div>`}
      <p class="attribution">Địa danh từ <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a></p>`);
    dialog.querySelector('[name="query"]').focus();
  }

  async function searchArea(queryValue) {
    const request = revision;
    const matches = await api(`/areas?q=${encodeURIComponent(queryValue)}`);
    if (revision !== request) return;
    areaMatches = matches;
    const target = dialog.querySelector('.area-results');
    target.innerHTML = matches.length ? `<p class="results-label">Chọn một kết quả</p>${matches.map(place => `<button type="button" class="area-option" data-dialog="choose-area" data-value="${place.id}">${icon('pin')}<span><strong>${escape(place.name)}</strong>${place.city !== place.name ? `<small>${escape(place.city)}</small>` : ''}</span>${icon('check')}</button>`).join('')}` : '<p class="loading">Không tìm thấy địa danh. Hãy thử tên khác hoặc thêm tên tỉnh sau dấu phẩy.</p>';
    if (matches.length) target.querySelector('button').focus();
  }

  function history(me) {
    if (!me.requests.length) return '';
    const labels = context.getConfig()?.fieldLabels ?? {};
    return `<section class="request-history"><h3>Lịch sử yêu cầu</h3>${me.requests.map(record => `<article class="history-item"><div><strong>${requestKinds[record.kind]}</strong><span class="status ${record.status}">${statusLabel[record.status]}</span></div><small>${formatDate(record.createdAt)}</small>${record.fields.length ? `<ul>${record.fields.map(key => `<li>${escape(labels[key])}</li>`).join('')}</ul>` : ''}${record.note ? `<p>${escape(record.note)}</p>` : ''}</article>`).join('')}</section>`;
  }

  function work() {
    const me = context.getAccount();
    if (!me) return auth(false, work);
    if (me.role === 'admin') return reviews();
    const pending = me.requests.find(record => record.status === 'pending');
    const wait = me.blockedUntil > Date.now();
    const title = me.role === 'user' ? 'Trở thành gia sư' : 'Quản lý gia sư';
    let content = '';
    if (pending) {
      const explanation = { apply: 'Hồ sơ sẽ hiển thị sau khi được duyệt.', location: 'Bản đồ vẫn dùng vị trí đã duyệt.', resign: 'Tin đăng vẫn hiển thị. Các cuộc trò chuyện hiện chỉ đọc.' };
      content += note(`${requestKinds[pending.kind]} đang chờ Admin duyệt. ${explanation[pending.kind]}`);
    }
    if (wait) content += note(`Bạn có thể nộp lại hồ sơ từ ${formatDate(me.blockedUntil)}. Xem các mục cần bổ sung trong lịch sử.`, 'warn');
    if (me.role === 'user' && !pending && !wait) content += `<p class="loading">Gửi thông tin giảng dạy, bằng cấp và ghim vị trí để Admin xét duyệt hồ sơ.</p><div class="form-actions">${button('Điền hồ sơ gia sư', 'request', { id: 'apply', style: 'button-primary', icon: 'cap' })}</div>`;
    if (me.role === 'tutor') content += `<div class="work-listing"><h3>${escape(me.listing?.title)}</h3><p>${icon('pin')} ${escape(me.listing?.district)}, ${escape(me.listing?.city)}</p><div class="form-actions">${pending?.kind !== 'resign' ? button('Sửa tin đăng', 'request', { id: 'edit' }) : ''}${!pending && !wait ? button('Đổi vị trí', 'request', { id: 'location', icon: 'pin' }) : ''}${!pending ? button('Ngừng làm gia sư', 'request', { id: 'resign', style: 'button-danger' }) : ''}</div></div>`;
    show('work', title, `${content}${history(me)}`);
  }

  function listingFields(value = {}) {
    const options = context.getConfig()?.subjects ?? [];
    return `<div class="form-grid">
      <div class="full">${field('Tiêu đề tin đăng', input('title', value.title, 'required minlength="6" maxlength="110" placeholder="Ví dụ: Gia sư Toán THCS và THPT"'))}</div>
      <fieldset class="check-list full"><legend>Môn nhận dạy</legend><div>${options.map(subject => `<label><input type="checkbox" name="subjects" value="${escape(subject)}"${value.subjects?.includes(subject) ? ' checked' : ''}> ${escape(subject)}</label>`).join('')}</div></fieldset>
      ${field('Hình thức dạy', `<select name="mode" required><option value="">Chọn hình thức</option>${Object.entries(modes).map(([key, label]) => `<option value="${key}" ${value.mode === key ? 'selected' : ''}>${label}</option>`).join('')}</select>`)}
      ${field('Học phí (đ/giờ)', input('rate', value.rate, 'type="number" min="1000" max="10000000" required'))}
      ${field('Trình độ / bằng cấp', input('qualification', value.qualification, 'required minlength="2" maxlength="160"'))}
      ${field('Số năm kinh nghiệm', input('experience', value.experience, 'type="number" min="0" max="80" required'))}
      <div class="full">${field('Giới thiệu', `<textarea name="bio" required minlength="12" maxlength="1500" rows="3">${escape(value.bio)}</textarea>`)}</div>
    </div>`;
  }

  async function requestForm(type) {
    const me = context.getAccount();
    if (!me) return auth(false, work);
    if (type === 'resign') {
      show('request', 'Ngừng làm gia sư', `<form class="form" data-form="request" data-kind="resign">${note('Trong thời gian chờ duyệt, tin đăng vẫn hiển thị và tin nhắn chỉ đọc. Sau khi được duyệt, tin đăng và cuộc trò chuyện sẽ được ẩn, lịch sử vẫn được lưu.', 'warn')}${field('Lý do (không bắt buộc)', '<textarea name="reason" maxlength="500" rows="3"></textarea>')}${error}<div class="form-actions split">${button('Quay lại', 'work')}<button type="submit" class="button button-danger">Gửi yêu cầu ngừng dạy</button></div></form>`);
      return;
    }
    const title = type === 'edit' ? 'Sửa tin đăng' : requestKinds[type];
    const request = show('request', title, '<p class="loading" role="status">Đang tải biểu mẫu…</p>', { wide: true });
    try {
      const cities = type === 'edit' ? [] : await api('/areas');
      if (request !== revision) return;
      const recent = me.requests.find(record => record.kind === type && record.status === 'rejected');
      const location = recent?.payload ?? me.listing ?? {};
      const city = cities.find(item => item.city === (location.city ?? context.getArea().city)) ?? cities[0];
      const viaMap = type === 'edit' ? '' : `<section class="location-fields"><h3>Vị trí dạy</h3><p>Vị trí đã duyệt sẽ được hiển thị công khai. Chọn điểm dạy hoặc điểm hẹn trên bản đồ.</p><div class="form-grid">
        ${field('Tỉnh / Thành phố', `<select name="city" required>${cities.map(item => `<option value="${escape(item.name)}" ${item.id === city.id ? 'selected' : ''}>${escape(item.name)}</option>`).join('')}</select>`)}
        ${field('Quận / Huyện hoặc khu vực', input('district', location.district, 'maxlength="100" placeholder="Ví dụ: Quận 3" required'))}</div>
        <div id="location-map" class="location-map" aria-label="Nhấp vào bản đồ để đặt ghim" role="region"></div>
        <div class="form-grid">${field('Vĩ độ', input('lat', location.lat, 'type="number" min="-90" max="90" step="any" required'))}${field('Kinh độ', input('lng', location.lng, 'type="number" min="-180" max="180" step="any" required'))}</div></section>`;
      show('request', title, `<form class="form" data-form="request" data-kind="${type}">
        ${type === 'location' ? note('Bản đồ sẽ giữ vị trí hiện tại đến khi Admin duyệt thay đổi.') : listingFields(type === 'edit' ? me.listing : recent?.payload)}
        ${viaMap}${error}<div class="form-actions split">${button('Quay lại', 'work')}<button type="submit" class="button button-primary">${type === 'edit' ? 'Lưu tin đăng' : 'Gửi Admin duyệt'}</button></div></form>`, { wide: true });
      if (city) {
        const form = dialog.querySelector('form');
        const latitude = form.elements.lat;
        const longitude = form.elements.lng;
        picker = createLocationPicker(dialog.querySelector('#location-map'), context.getConfig().tileUrl, city, location, ({ lat, lng }) => {
          latitude.value = lat.toFixed(6);
          longitude.value = lng.toFixed(6);
        });
        form.elements.city.addEventListener('change', event => {
          latitude.value = '';
          longitude.value = '';
          picker?.center(cities.find(item => item.city === event.target.value));
        });
        for (const coordinate of [latitude, longitude]) coordinate.addEventListener('change', () => {
          if (latitude.value && longitude.value && latitude.validity.valid && longitude.validity.valid) picker?.pin(latitude.valueAsNumber, longitude.valueAsNumber);
        });
      }
    } catch (problem) { if (request === revision) show('request', title, note(problem.message, 'warn') + button('Thử tải lại biểu mẫu', 'request', { id: type })); }
  }

  async function reviews(quiet = false) {
    if (context.getAccount()?.role !== 'admin') return;
    const request = quiet ? revision : show('reviews', 'Duyệt yêu cầu', '<p class="loading" role="status">Đang tải yêu cầu…</p>', { wide: true });
    try {
      const records = await api('/reviews');
      if (revision !== request) return;
      reviewRecords = records;
      const pending = records.filter(record => record.status === 'pending').length;
      const empty = emptyState('shield', 'Chưa có yêu cầu', 'Hồ sơ gia sư, thay đổi vị trí và yêu cầu ngừng dạy sẽ xuất hiện ở đây.');
      show('reviews', 'Duyệt yêu cầu', records.length ? `<div class="review-list">${records.map(record => `<article class="review-item"><div><h3>${escape(record.name)}</h3><p>${requestKinds[record.kind]} · ${formatDate(record.createdAt)}</p></div><span class="status ${record.status}">${statusLabel[record.status]}</span>${button(record.status === 'pending' ? 'Xem và duyệt' : 'Xem chi tiết', 'review-detail', { id: record.id })}</article>`).join('')}</div>` : empty, { wide: true, description: `${pending} yêu cầu đang chờ duyệt` });
    } catch (problem) { if (request === revision) show('reviews', 'Duyệt yêu cầu', note(problem.message, 'warn') + button('Thử tải lại yêu cầu', 'reviews')); }
  }

  function reviewDetail(id) {
    const record = reviewRecords.find(item => item.id === id);
    if (!record) return reviews();
    const labels = context.getConfig().fieldLabels;
    const allowed = context.getConfig().reviewFields[record.kind];
    const payload = record.payload;
    const values = { ...payload, subjects: payload.subjects?.join(', '), mode: modes[payload.mode], rate: payload.rate ? `${money(payload.rate)} / giờ` : '', coordinates: `${payload.lat}, ${payload.lng}` };
    const coordinates = `https://www.openstreetmap.org/?mlat=${payload.lat}&amp;mlon=${payload.lng}#map=16/${payload.lat}/${payload.lng}`;
    const details = record.kind === 'resign' ? `<p class="loading">${escape(payload.reason || 'Gia sư chưa nhập lý do.')}</p>` : `<dl class="review-details">${allowed.map(key => `<div><dt>${escape(labels[key])}</dt><dd>${key === 'coordinates' ? `<a href="${coordinates}" target="_blank" rel="noreferrer">${escape(values[key])} · Xem trên bản đồ</a>` : escape(values[key])}</dd></div>`).join('')}</dl>`;
    const form = record.status === 'pending' ? `<form class="form" data-form="review" data-id="${escape(id)}"><p>${icon('warning')} Khi từ chối hồ sơ hoặc vị trí, tài khoản phải chờ 24 giờ để nộp lại.</p>
      ${allowed.length ? `<fieldset class="check-list"><legend>Đánh dấu mục cần bổ sung nếu từ chối</legend><div>${allowed.map(key => `<label><input type="checkbox" name="fields" value="${key}"> ${escape(labels[key])}</label>`).join('')}</div></fieldset>` : ''}
      ${field('Ghi chú phản hồi', '<textarea name="note" rows="2" maxlength="600" placeholder="Giải thích phần cần bổ sung hoặc chỉnh sửa"></textarea>')}${error}<div class="form-actions split">${button('Quay lại', 'reviews')}<div class="form-actions"><button type="submit" name="decision" value="rejected" class="button button-danger">Từ chối</button><button type="submit" name="decision" value="approved" class="button button-primary">Phê duyệt</button></div></div></form>` : `<div class="form-actions split">${button('Quay lại', 'reviews')}<span class="status ${record.status}">${statusLabel[record.status]}</span></div>${record.fields.length ? `<p class="loading">Mục cần bổ sung · ${record.fields.map(key => escape(labels[key])).join(', ')}</p>` : ''}${record.note ? note(record.note) : ''}`;
    show('review-detail', requestKinds[record.kind], `${details}${form}`, { wide: true, description: `${record.name} · ${record.email}` });
  }

  async function startChat(id) {
    if (!context.getAccount()) return auth(false, () => startChat(id));
    try {
      const { id: chatId } = await api('/conversations', { tutorId: id });
      inbox(chatId);
    } catch (problem) { context.toast(problem.message); }
  }

  function inbox(id = '') {
    if (!context.getAccount()) return auth(false, inbox);
    activeChat = id;
    noticeChat = '';
    inboxSession = show('inbox', 'Tin nhắn', '<div class="chat-layout"><div class="chat-list" role="group" aria-label="Cuộc trò chuyện"></div><div class="chat-main"><p class="loading" role="status">Đang tải tin nhắn…</p></div></div>', { wide: true });
    refreshInbox();
  }

  function chatPanel(chat) {
    const me = context.getAccount();
    const readonly = chat.mode === 'readonly';
    const confirmed = chat.learner ? chat.learnerConfirmed : chat.tutorConfirmed;
    const state = chat.learnerConfirmed && chat.tutorConfirmed ? 'Đã xác nhận hai chiều' : confirmed ? 'Đang chờ xác nhận từ người còn lại' : 'Xác nhận khi hai bên đã thống nhất lịch học.';
    const messages = chat.messages.length ? chat.messages.map(message => `<div class="bubble-line ${me.id === message.senderId ? 'mine' : ''}"><div class="bubble"><p>${escape(message.body)}</p><time datetime="${new Date(message.sentAt).toISOString()}">${formatDate(message.sentAt)}</time></div></div>`).join('') : '<p class="loading">Chưa có tin nhắn. Mở đầu bằng một lời chào.</p>';
    return `<div class="chat-peer">${avatar(chat.peerName, chat.portrait)}<h3>${escape(chat.peerName)}</h3>${readonly ? '<span class="status pending">Chỉ đọc</span>' : ''}</div>
      <div class="chat-confirm"><p>${escape(state)}</p>${!readonly && !confirmed ? button(chat.learner ? 'Xác nhận học' : 'Xác nhận dạy', 'confirm-class', { id: chat.id, icon: 'check' }) : ''}</div>
      <div class="chat-messages" aria-live="polite">${messages}</div>
      ${readonly ? note('Gia sư đang chờ duyệt ngừng dạy. Cuộc trò chuyện chỉ đọc.', 'warn') : `<form class="chat-form" data-form="message" data-id="${escape(chat.id)}"><input name="body" aria-label="Tin nhắn" placeholder="Nhập tin nhắn…" maxlength="2000" required><button class="button button-primary" type="submit" aria-label="Gửi tin nhắn">${icon('send')}</button>${error}</form>`}`;
  }

  async function refreshInbox() {
    const sequence = ++inboxSequence;
    const currentRevision = inboxSession;
    try {
      const result = await api('/conversations');
      if (kind !== 'inbox' || currentRevision !== revision || sequence !== inboxSequence) return;
      const { conversations, unavailable } = result;
      if (activeChat && !conversations.some(chat => chat.id === activeChat)) {
        if (unavailable.some(item => item.id === activeChat)) noticeChat = activeChat;
        activeChat = '';
      }
      if (!activeChat && !noticeChat) activeChat = conversations[0]?.id ?? '';
      const sidebar = dialog.querySelector('.chat-list');
      const selectedControl = sidebar.contains(document.activeElement) && controlSelector(document.activeElement);
      sidebar.innerHTML = `${conversations.map(chat => `<button type="button" aria-current="${chat.id === activeChat}" class="chat-row ${chat.id === activeChat ? 'current' : ''}" data-dialog="chat-open" data-value="${escape(chat.id)}">${avatar(chat.peerName, chat.portrait)}<span><strong>${escape(chat.peerName)}</strong><small>${chat.mode === 'readonly' ? 'Chỉ đọc' : 'Cuộc trò chuyện'}</small></span></button>`).join('')}${unavailable.map(item => `<button class="chat-tombstone" type="button" data-dialog="chat-unavailable" data-value="${escape(item.id)}">${icon('warning')}${escape(item.message)}</button>`).join('') || (!conversations.length ? '<p class="loading">Chưa có cuộc trò chuyện</p>' : '')}`;
      if (selectedControl) (sidebar.querySelector(selectedControl) ?? dialog.querySelector('#dialog-title')).focus({ preventScroll: true });
      const panel = dialog.querySelector('.chat-main');
      if (!activeChat) {
        panel.innerHTML = noticeChat ? emptyState('warning', 'Gia sư không tồn tại', 'Cuộc trò chuyện đã được ẩn.') : emptyState('messages', 'Hộp thư EduV', 'Mở hồ sơ gia sư để bắt đầu trò chuyện.');
        return;
      }
      const chat = await api(`/conversations/${encodeURIComponent(activeChat)}`);
      if (kind !== 'inbox' || currentRevision !== revision || sequence !== inboxSequence) return;
      const existingInput = panel.querySelector(`form[data-id="${chat.id}"] input`);
      const composer = existingInput?.form;
      const focused = existingInput && document.activeElement === existingInput;
      const selection = focused ? [existingInput.selectionStart, existingInput.selectionEnd] : null;
      const previousScroll = panel.querySelector('.chat-messages');
      const keepScroll = previousScroll && existingInput && previousScroll.scrollHeight - previousScroll.scrollTop - previousScroll.clientHeight > 40;
      panel.innerHTML = chatPanel(chat);
      const newComposer = panel.querySelector('.chat-form');
      if (composer && newComposer) newComposer.replaceWith(composer);
      const thread = panel.querySelector('.chat-messages');
      thread.scrollTop = keepScroll ? previousScroll.scrollTop : thread.scrollHeight;
      const nextInput = panel.querySelector('.chat-form input');
      if (focused && nextInput) { nextInput.focus(); nextInput.setSelectionRange(...selection); }
    } catch (problem) {
      if (kind !== 'inbox' || currentRevision !== revision || sequence !== inboxSequence) return;
      if (problem.status === 404) {
        noticeChat = activeChat;
        activeChat = '';
        return refreshInbox();
      }
      dialog.querySelector('.chat-main').innerHTML = note(problem.message, 'warn') + button('Thử tải lại tin nhắn', 'inbox-retry');
    }
  }

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    picker?.remove();
    picker = null;
    kind = '';
    document.body.append(toast);
    if (opener && !opener.isConnected) {
      const selector = controlSelector(opener);
      (selector && document.querySelector(selector) || document.getElementById('explore-title')).focus({ preventScroll: true });
    }
    opener = null;
    revision++;
  });

  dialog.addEventListener('click', async event => {
    const clicked = event.target.closest('[data-dialog]');
    if (!clicked) return;
    const { dialog: action, value } = clicked.dataset;
    const pending = ['logout', 'chat-start', 'confirm-class'].includes(action);
    if (pending) {
      clicked.disabled = true;
      clicked.setAttribute('aria-busy', 'true');
    }
    try {
      if (action === 'close') close();
      if (action === 'detail-retry') detail(value);
      if (action === 'inbox-retry') inbox(activeChat);
      if (action === 'auth-switch') auth(value === 'register');
      if (action === 'demo') {
        const form = dialog.querySelector('form');
        form.elements.email.value = `${value}@eduv.test`;
        form.elements.password.value = 'EduvDemo2026!';
        form.requestSubmit(form.querySelector('[type="submit"]'));
      }
      if (action === 'logout') {
        await api('/logout', {});
        context.onAccount(null);
        close();
        context.toast('Đã đăng xuất.');
      }
      if (action === 'work') work();
      if (action === 'request') requestForm(value);
      if (action === 'reviews') reviews();
      if (action === 'review-detail') reviewDetail(value);
      if (action === 'gps') context.locate();
      if (action === 'nationwide' && context.getAccount()?.role === 'admin') { context.showNationwide(); close(); }
      if (action === 'choose-subject') { close(); context.setSubject(value); }
      if (action === 'choose-area') {
        const place = areaMatches.find(item => item.id === Number(value));
        if (place) { context.setArea(place); close(); }
      }
      if (action === 'chat-start') await startChat(value);
      if (action === 'chat-open') { activeChat = value; noticeChat = ''; refreshInbox(); }
      if (action === 'chat-unavailable') { noticeChat = value; activeChat = ''; refreshInbox(); }
      if (action === 'confirm-class') {
        await api(`/conversations/${encodeURIComponent(value)}/confirm`, {});
        await refreshInbox();
      }
    } catch (problem) { context.toast(problem.message); }
    finally {
      if (pending) {
        clicked.disabled = false;
        clicked.removeAttribute('aria-busy');
      }
    }
  });

  dialog.addEventListener('submit', event => {
    const form = event.target;
    const action = form.dataset.form;
    if (!action) return;
    event.preventDefault();
    const values = new FormData(form);
    const data = Object.fromEntries(values);
    doing(form, event.submitter, async () => {
      if (action === 'login' || action === 'register') {
        const me = await api(`/${action}`, data);
        const next = authNext;
        authNext = null;
        context.onAccount(me);
        context.toast(action === 'login' ? 'Đã đăng nhập.' : 'Đã tạo tài khoản.');
        close();
        if (next) await next();
      }
      if (action === 'area') await searchArea(data.query);
      if (action === 'request') {
        const type = form.dataset.kind;
        data.subjects = values.getAll('subjects');
        if (type === 'edit') await api('/my-listing', data, 'PUT');
        else await api('/requests', { ...data, kind: type });
        await context.refreshAccount();
        work();
        context.toast(type === 'edit' ? 'Đã lưu tin đăng.' : 'Đã gửi yêu cầu cho Admin.');
      }
      if (action === 'review') {
        await api(`/reviews/${encodeURIComponent(form.dataset.id)}`, { note: data.note, decision: event.submitter.value, fields: values.getAll('fields') });
        await reviews();
        context.toast('Đã lưu kết quả duyệt.');
      }
      if (action === 'message') {
        await api(`/conversations/${encodeURIComponent(form.dataset.id)}/messages`, { body: data.body });
        const current = form.elements.body;
        if (current.value === data.body) current.value = '';
        await refreshInbox();
      }
    });
  });

  function refresh(target) {
    if (!dialog.open) return;
    if (kind === 'inbox' && target === 'inbox') refreshInbox();
    if (kind === 'work' && target === 'account') work();
    if (kind === 'account' && target === 'account') account();
    if (kind === 'reviews' && target === 'reviews') reviews(true);
    if (kind === 'saved' && target === 'saved') saved();
    if (kind === 'subjects' && target === 'config') subjects();
    if (kind === 'detail' && target === 'saved') {
      const trigger = dialog.querySelector('[data-detail-favorite]');
      if (trigger) {
        const saved = context.getFavorites().has(trigger.dataset.id);
        trigger.innerHTML = `${icon('heart')}${saved ? 'Đã lưu' : 'Lưu hồ sơ'}`;
        trigger.setAttribute('aria-pressed', saved);
      }
    }
  }

  return { current: () => kind, close, account, detail, saved, subjects, area, work, inbox, refresh };
}
