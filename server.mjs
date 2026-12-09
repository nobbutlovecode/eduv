import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { seed } from './seed.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const publicRoot = resolve(root, 'public');
const day = 86_400_000;
const databasePath = process.env.EDUV_DB || resolve(root, 'data', 'eduv.sqlite');
const demo = process.env.EDUV_DEMO !== '0';
if (databasePath !== ':memory:') mkdirSync(dirname(resolve(databasePath)), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
db.exec(readFileSync(resolve(root, 'db', 'schema.sql'), 'utf8'));
if (demo) seed(db, hashPassword);
if (process.env.EDUV_ADMIN_EMAIL && process.env.EDUV_ADMIN_PASSWORD) bootstrapAdmin();

const subjects = ['Toán', 'Tiếng Anh', 'Ngữ văn', 'Vật lý', 'Hóa học', 'Tin học', 'IELTS', 'Sinh học', 'Lịch sử', 'Địa lý', 'Môn khác'];
const fieldLabels = {
  title: 'Tiêu đề tin đăng', subjects: 'Môn nhận dạy', mode: 'Hình thức dạy', rate: 'Học phí',
  qualification: 'Trình độ / bằng cấp', experience: 'Kinh nghiệm giảng dạy', bio: 'Giới thiệu',
  city: 'Tỉnh / Thành phố', district: 'Quận / Huyện hoặc khu vực', coordinates: 'Vị trí ghim trên bản đồ',
};
const reviewFields = {
  apply: Object.keys(fieldLabels), location: ['city', 'district', 'coordinates'], resign: [],
};
const catalog = JSON.parse(readFileSync(resolve(root, 'db', 'places.json'), 'utf8')).map((row, index) => {
  const [name, city, lat, lng, zoom, kind, aliases] = row;
  return { id: index + 1, name, city, lat, lng, zoom, kind, aliases };
});
const cities = catalog.filter(place => place.kind === 'ADM1');

const accountSelect = `SELECT a.*, CASE WHEN ad.account_id IS NOT NULL THEN 'admin'
  WHEN t.account_id IS NOT NULL THEN 'tutor' WHEN u.account_id IS NOT NULL THEN 'user' END AS role
  FROM accounts a LEFT JOIN admins ad ON ad.account_id = a.id
  LEFT JOIN tutors t ON t.account_id = a.id LEFT JOIN users u ON u.account_id = a.id`;
const listingSelect = `SELECT l.*, a.name, (
  SELECT COUNT(*) FROM conversations c JOIN enrollments e ON e.conversation_id = c.id
  WHERE c.tutor_id = l.account_id AND c.archived_at IS NULL AND e.learner_confirmed = 1 AND e.tutor_confirmed = 1
) AS students FROM listings l JOIN accounts a ON a.id = l.account_id JOIN tutors t ON t.account_id = l.account_id`;
const conversationSelect = `SELECT c.*, learner.name AS learner_name, tutor.name AS tutor_name, l.portrait,
  CASE WHEN c.archived_at IS NOT NULL OR t.account_id IS NULL THEN 'hidden'
    WHEN EXISTS (SELECT 1 FROM requests r WHERE r.account_id = c.tutor_id AND r.kind = 'resign' AND r.status = 'pending') THEN 'readonly'
    ELSE 'open' END AS mode,
  COALESCE(e.learner_confirmed, 0) AS learner_confirmed, COALESCE(e.tutor_confirmed, 0) AS tutor_confirmed
  FROM conversations c JOIN accounts learner ON learner.id = c.learner_id JOIN accounts tutor ON tutor.id = c.tutor_id
  LEFT JOIN tutors t ON t.account_id = c.tutor_id LEFT JOIN listings l ON l.account_id = c.tutor_id
  LEFT JOIN enrollments e ON e.conversation_id = c.id`;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => { throw new HttpError(status, message); };

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

const hashToken = token => createHash('sha256').update(token).digest('hex');
function validPassword(password, hash) {
  const known = hash?.includes(':') ? hash : `00000000000000000000000000000000:${'0'.repeat(128)}`;
  const actual = hashPassword(password, known.split(':')[0]);
  return timingSafeEqual(Buffer.from(known), Buffer.from(actual)) && Boolean(hash);
}

function atomic(run) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = run();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function bootstrapAdmin() {
  const email = process.env.EDUV_ADMIN_EMAIL.trim().toLowerCase();
  const password = process.env.EDUV_ADMIN_PASSWORD;
  if (password.length < 12 || password.length > 128) throw new Error('EDUV_ADMIN_PASSWORD phải có từ 12 đến 128 ký tự.');
  if (db.prepare('SELECT 1 FROM accounts WHERE email = ?').get(email)) return;
  atomic(() => {
    const id = randomUUID();
    db.prepare('INSERT INTO accounts (id, name, email, password_hash) VALUES (?, ?, ?, ?)').run(id, 'Quản trị EduV', email, hashPassword(password));
    db.prepare('INSERT INTO admins VALUES (?)').run(id);
  });
}

function json(res, value, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) fail(415, 'Yêu cầu cần dùng JSON.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 24_000) fail(413, 'Dữ liệu gửi lên quá dài.');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* Input validation below covers invalid JSON. */ }
  fail(400, 'Dữ liệu gửi lên không hợp lệ.');
}

function str(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    fail(400, `${label} cần có từ ${min} đến ${max} ký tự.`);
  }
  return value.trim();
}

function num(value, label, min, max, integer = false) {
  if (value === '' || value === null || !['number', 'string'].includes(typeof value)) fail(400, `Vui lòng nhập ${label.toLowerCase()}.`);
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max || (integer && !Number.isInteger(result))) fail(400, `${label} không hợp lệ.`);
  return result;
}

function defaultCookie(value, age) {
  return `eduv_session=${value}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${age}${process.env.EDUV_SECURE_COOKIE === '1' ? '; Secure' : ''}`;
}

function cookieHash(req) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)eduv_session=([0-9a-f]{64})(?:;|$)/)?.[1];
  return token ? hashToken(token) : null;
}

function currentAccount(tokenHash) {
  if (!tokenHash) return null;
  return db.prepare(`${accountSelect} JOIN sessions s ON s.account_id = a.id WHERE s.token_hash = ? AND s.expires_at > ?`).get(tokenHash, Date.now()) ?? null;
}

function requireRole(account, ...roles) {
  if (!account) fail(401, 'Vui lòng đăng nhập để tiếp tục.');
  if (roles.length && !roles.includes(account.role)) fail(403, 'Tài khoản của bạn không có quyền thực hiện thao tác này.');
}

function startSession(req, res, id) {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  atomic(() => {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?').run(now, cookieHash(req));
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hashToken(token), id, now + 7 * day);
  });
  res.setHeader('Set-Cookie', defaultCookie(token, 7 * 86400));
  return accountStatus(db.prepare(`${accountSelect} WHERE a.id = ?`).get(id));
}

function fold(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9,]+/g, ' ').trim();
}
const placeKey = value => fold(value).replace(/^(?:thanh pho|tinh|quan|huyen|thi xa|tp|q)\s+/, '');
const placeKeys = place => [place.name, ...place.aliases].map(placeKey);
const cleanPlace = ({ aliases, ...place }) => place;

function findAreas(query) {
  if (!query) return cities.map(cleanPlace);
  const [name, city] = query.split(',', 2).map(placeKey);
  if (!name) return [];
  const cityMatch = city && cities.find(place => placeKeys(place).includes(city));
  const candidates = city ? catalog.filter(place => place.city === cityMatch?.city || placeKey(place.city) === city) : catalog;
  const exact = candidates.filter(place => placeKeys(place).includes(name));
  const matches = exact.length ? exact : candidates.filter(place => placeKeys(place).some(key => key.startsWith(name)));
  return matches.slice(0, 24).map(cleanPlace);
}

function formatListing(row) {
  const { account_id, updated_at, latitude, longitude, subjects: tags, review_count, visible, ...fields } = row;
  return { id: account_id, ...fields, lat: latitude, lng: longitude, subjects: JSON.parse(tags), reviewCount: review_count, updatedAt: updated_at };
}

function readRequest(row) {
  if (!row) return null;
  const { account_id, created_at, reviewed_at, reviewed_by, ...record } = row;
  return { ...record, accountId: account_id, createdAt: created_at, reviewedAt: reviewed_at, payload: JSON.parse(row.payload), fields: JSON.parse(row.fields) };
}

function accountStatus(account) {
  if (!account) return null;
  const recent = db.prepare('SELECT * FROM requests WHERE account_id = ? ORDER BY created_at DESC LIMIT 8').all(account.id);
  const ownListing = account.role === 'tutor' ? db.prepare(`${listingSelect} WHERE l.account_id = ?`).get(account.id) : null;
  return { id: account.id, name: account.name, email: account.email, role: account.role, blockedUntil: account.blocked_until,
    ...(account.role === 'admin' && { accountCounts: db.prepare(`SELECT
      (SELECT COUNT(*) FROM accounts) AS total, (SELECT COUNT(*) FROM users) AS user,
      (SELECT COUNT(*) FROM tutors) AS tutor, (SELECT COUNT(*) FROM admins) AS admin`).get() }),
    requests: recent.map(readRequest), listing: ownListing ? formatListing(ownListing) : null };
}

function validateLocation(data) {
  const city = str(data.city, fieldLabels.city, 2, 100);
  const district = str(data.district, fieldLabels.district, 1, 100);
  const canonical = cities.find(place => placeKeys(place).includes(placeKey(city)));
  if (!canonical) fail(400, 'Vui lòng nhập tên Tỉnh / Thành phố tại Việt Nam.');
  return { city: canonical.city, district, lat: num(data.lat, 'Vĩ độ', -90, 90), lng: num(data.lng, 'Kinh độ', -180, 180) };
}

function validateListing(data) {
  const title = str(data.title, fieldLabels.title, 6, 110);
  const tags = Array.isArray(data.subjects) ? [...new Set(data.subjects)] : [];
  if (!tags.length || !tags.every(subject => subjects.includes(subject))) fail(400, 'Vui lòng chọn ít nhất một môn nhận dạy hợp lệ.');
  if (!['online', 'offline', 'both'].includes(data.mode)) fail(400, 'Vui lòng chọn hình thức dạy.');
  return { title, subjects: tags, mode: data.mode, rate: num(data.rate, 'Học phí', 1000, 10_000_000, true),
    qualification: str(data.qualification, fieldLabels.qualification, 2, 160),
    experience: num(data.experience, 'Số năm kinh nghiệm', 0, 80, true), bio: str(data.bio, 'Giới thiệu', 12, 1500) };
}

function liveConversation(id, account) {
  requireRole(account);
  const row = db.prepare(`${conversationSelect} WHERE c.id = ? AND (c.learner_id = ? OR c.tutor_id = ?)`).get(id, account.id, account.id);
  if (!row || row.mode === 'hidden') fail(404, 'Gia sư không tồn tại');
  return row;
}

function formatConversation(row, account) {
  const learner = row.learner_id === account.id;
  return { id: row.id, mode: row.mode, learner, peerName: learner ? row.tutor_name : row.learner_name,
    portrait: learner ? row.portrait : null, updatedAt: row.updated_at,
    learnerConfirmed: row.learner_confirmed === 1, tutorConfirmed: row.tutor_confirmed === 1 };
}

function conversationPeers(tutorId) {
  const rows = db.prepare('SELECT learner_id FROM conversations WHERE tutor_id = ? AND archived_at IS NULL').all(tutorId);
  return [tutorId, ...rows.map(row => row.learner_id)];
}

const streams = new Set();
function events(req, res, tokenHash) {
  if (streams.size >= 120) fail(503, 'Kết nối cập nhật đang bận.');
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('event: ready\ndata: {}\n\n');
  const stream = { res, tokenHash };
  streams.add(stream);
  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);
  res.on('close', () => { streams.delete(stream); clearInterval(heartbeat); });
}

function notify(event, ids) {
  for (const { res, tokenHash } of streams) {
    if (!ids) {
      res.write(`event: ${event}\ndata: {}\n\n`);
    } else {
      const account = currentAccount(tokenHash);
      if (account && (ids === 'admin' ? account.role === 'admin' : ids.includes(account.id))) {
        res.write(`event: ${event}\ndata: {}\n\n`);
      }
    }
  }
}

const attempts = new Map();
function authenticate(req, data, register) {
  const key = req.socket.remoteAddress;
  const now = Date.now();
  for (const [address, entry] of attempts) if (entry.until <= now) attempts.delete(address);
  const limit = attempts.get(key) ?? { count: 0, until: now + 60_000 };
  if (limit.count >= 15) fail(429, 'Vui lòng chờ một phút rồi thử lại.');
  limit.count++;
  attempts.set(key, limit);
  const email = str(data.email, 'Email', 3, 160).toLowerCase();
  const password = data.password;
  const minimum = register ? 8 : 1;
  if (typeof password !== 'string' || password.length < minimum || password.length > 128) {
    fail(400, `Mật khẩu cần có từ ${minimum} đến 128 ký tự.`);
  }
  if (!register) {
    const account = db.prepare('SELECT id, password_hash FROM accounts WHERE email = ?').get(email);
    if (!validPassword(password, account?.password_hash)) fail(401, 'Email hoặc mật khẩu không đúng.');
    return account.id;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Email không hợp lệ.');
  const name = str(data.name, 'Họ và tên', 2, 90);
  const id = randomUUID();
  atomic(() => {
    if (db.prepare('SELECT 1 FROM accounts WHERE email = ?').get(email)) fail(409, 'Email đã được sử dụng.');
    db.prepare('INSERT INTO accounts (id, name, email, password_hash) VALUES (?, ?, ?, ?)').run(id, name, email, hashPassword(password));
    db.prepare('INSERT INTO users VALUES (?)').run(id);
  });
  notify('account', 'admin');
  return id;
}

function submitRequest(account, data) {
  requireRole(account, 'user', 'tutor');
  const { kind } = data;
  if (account.role === 'user' ? kind !== 'apply' : !['location', 'resign'].includes(kind)) fail(403, 'Tài khoản không thể gửi loại yêu cầu này.');
  const now = Date.now();
  if (kind !== 'resign' && account.blocked_until > now) fail(423, 'Bạn cần chờ đủ 24 giờ kể từ khi hồ sơ bị từ chối.');
  let payload;
  if (kind === 'apply') payload = { ...validateListing(data), ...validateLocation(data) };
  if (kind === 'location') payload = validateLocation(data);
  if (kind === 'resign') payload = { reason: str(data.reason ?? '', 'Lý do', 0, 500) };
  const id = randomUUID();
  atomic(() => {
    if (db.prepare("SELECT 1 FROM requests WHERE account_id = ? AND status = 'pending'").get(account.id)) fail(409, 'Bạn đã có một yêu cầu đang chờ duyệt.');
    db.prepare('INSERT INTO requests (id, account_id, kind, payload, created_at) VALUES (?, ?, ?, ?, ?)').run(id, account.id, kind, JSON.stringify(payload), now);
  });
  if (kind === 'resign') notify('inbox', conversationPeers(account.id));
  notify('account', [account.id]);
  notify('reviews', 'admin');
  return readRequest(db.prepare('SELECT * FROM requests WHERE id = ?').get(id));
}

function reviewRequest(account, id, data) {
  requireRole(account, 'admin');
  const { decision } = data;
  if (!['approved', 'rejected'].includes(decision)) fail(400, 'Quyết định không hợp lệ.');
  const note = str(data.note ?? '', 'Ghi chú', 0, 600);
  const now = Date.now();
  const { record, peers } = atomic(() => {
    const record = readRequest(db.prepare('SELECT * FROM requests WHERE id = ?').get(id));
    if (!record) fail(404, 'Không tìm thấy yêu cầu.');
    if (record.status !== 'pending') fail(409, 'Yêu cầu này đã được xử lý.');
    const { kind, accountId, payload } = record;
    const peers = kind === 'resign' ? conversationPeers(accountId) : [];
    const fields = decision === 'rejected' && Array.isArray(data.fields) ? [...new Set(data.fields)] : [];
    const requiresFields = decision === 'rejected' && kind !== 'resign';
    if ((requiresFields && fields.length === 0) || !fields.every(field => reviewFields[kind].includes(field))) {
      fail(400, 'Vui lòng tích chọn các mục chưa đạt hoặc còn thiếu.');
    }
    if (decision === 'rejected' && kind !== 'resign') db.prepare('UPDATE accounts SET blocked_until = ? WHERE id = ?').run(now + day, accountId);
    if (decision === 'approved' && kind === 'apply') {
      db.prepare('DELETE FROM users WHERE account_id = ?').run(accountId);
      db.prepare('INSERT INTO tutors VALUES (?)').run(accountId);
      db.prepare(`INSERT INTO listings (account_id, title, subjects, mode, rate, qualification, experience, bio, city, district, latitude, longitude, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (account_id) DO UPDATE SET title = excluded.title,
        subjects = excluded.subjects, mode = excluded.mode, rate = excluded.rate, qualification = excluded.qualification,
        experience = excluded.experience, bio = excluded.bio, city = excluded.city, district = excluded.district,
        latitude = excluded.latitude, longitude = excluded.longitude, visible = 1, updated_at = excluded.updated_at`)
        .run(accountId, payload.title, JSON.stringify(payload.subjects), payload.mode, payload.rate, payload.qualification,
          payload.experience, payload.bio, payload.city, payload.district, payload.lat, payload.lng, now);
    }
    if (decision === 'approved' && kind === 'location') {
      db.prepare('UPDATE listings SET city = ?, district = ?, latitude = ?, longitude = ?, updated_at = ? WHERE account_id = ?')
        .run(payload.city, payload.district, payload.lat, payload.lng, now, accountId);
    }
    if (decision === 'approved' && kind === 'resign') {
      db.prepare('UPDATE listings SET visible = 0, updated_at = ? WHERE account_id = ?').run(now, accountId);
      db.prepare('UPDATE conversations SET archived_at = ?, updated_at = ? WHERE tutor_id = ? AND archived_at IS NULL').run(now, now, accountId);
      db.prepare('DELETE FROM tutors WHERE account_id = ?').run(accountId);
      db.prepare('INSERT INTO users VALUES (?)').run(accountId);
    }
    db.prepare('UPDATE requests SET status = ?, fields = ?, note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?')
      .run(decision, JSON.stringify(fields), note, account.id, now, id);
    return { record, peers };
  });
  notify('account', [record.accountId]);
  if (decision === 'approved' && record.kind !== 'location') notify('account', 'admin');
  notify('reviews', 'admin');
  if (peers.length) notify('inbox', peers);
  if (record.kind === 'resign' && decision === 'approved') notify('tutor-unavailable', peers.slice(1));
  if (decision === 'approved') notify('catalog');
}

async function api(req, res, url) {
  const path = url.pathname;
  const { method } = req;
  const tokenHash = cookieHash(req);
  if (!['GET', 'HEAD'].includes(method) && req.headers.origin) {
    const origin = URL.parse(req.headers.origin);
    if (!origin || origin.host !== req.headers.host) fail(403, 'Nguồn yêu cầu không hợp lệ.');
  }
  const get = method === 'GET';
  if (get && path === '/api/events') return events(req, res, tokenHash);
  if (get && path === '/api/config') return json(res, { subjects, fieldLabels, reviewFields, demo,
    tileUrl: process.env.EDUV_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' });
  if (get && path === '/api/me') return json(res, accountStatus(currentAccount(tokenHash)));
  if (get && path === '/api/areas') return json(res, findAreas((url.searchParams.get('q') ?? '').trim().slice(0, 100)));
  if (get && path === '/api/listings') return json(res, db.prepare(`${listingSelect} WHERE l.visible = 1 ORDER BY l.updated_at DESC`).all().map(formatListing));
  if (get && /^\/api\/listings\/[\w-]+$/.test(path)) {
    const row = db.prepare(`${listingSelect} WHERE l.visible = 1 AND l.account_id = ?`).get(path.split('/').at(-1));
    if (!row) fail(404, 'Gia sư không tồn tại');
    return json(res, formatListing(row));
  }
  if (method === 'POST' && ['/api/login', '/api/register'].includes(path)) {
    const id = authenticate(req, await readBody(req), path === '/api/register');
    return json(res, startSession(req, res, id), path === '/api/register' ? 201 : 200);
  }
  if (method === 'POST' && path === '/api/logout') {
    if (tokenHash) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.setHeader('Set-Cookie', defaultCookie('', 0));
    return json(res, { ok: true });
  }
  if (method === 'POST' && path === '/api/requests') {
    const data = await readBody(req);
    return json(res, submitRequest(currentAccount(tokenHash), data), 201);
  }
  if (get && path === '/api/reviews') {
    requireRole(currentAccount(tokenHash), 'admin');
    return json(res, db.prepare(`SELECT r.*, a.name, a.email FROM requests r JOIN accounts a ON a.id = r.account_id
      ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC`).all().map(readRequest));
  }
  const review = path.match(/^\/api\/reviews\/([\w-]+)$/);
  if (method === 'POST' && review) {
    const data = await readBody(req);
    reviewRequest(currentAccount(tokenHash), review[1], data);
    return json(res, { ok: true });
  }
  if (method === 'PUT' && path === '/api/my-listing') {
    const raw = await readBody(req);
    const account = currentAccount(tokenHash);
    requireRole(account, 'tutor');
    const data = validateListing(raw);
    if (db.prepare("SELECT 1 FROM requests WHERE account_id = ? AND kind = 'resign' AND status = 'pending'").get(account.id)) fail(409, 'Bạn có yêu cầu từ bỏ vai trò đang chờ duyệt.');
    db.prepare('UPDATE listings SET title = ?, subjects = ?, mode = ?, rate = ?, qualification = ?, experience = ?, bio = ?, updated_at = ? WHERE account_id = ?')
      .run(data.title, JSON.stringify(data.subjects), data.mode, data.rate, data.qualification, data.experience, data.bio, Date.now(), account.id);
    notify('catalog');
    return json(res, accountStatus(account));
  }
  if (get && path === '/api/conversations') {
    const account = currentAccount(tokenHash);
    requireRole(account);
    const rows = db.prepare(`${conversationSelect} WHERE c.learner_id = ? OR c.tutor_id = ? ORDER BY c.updated_at DESC`).all(account.id, account.id);
    return json(res, {
      conversations: rows.filter(row => row.mode !== 'hidden' && !row.learner_id.startsWith('sample-')).map(row => formatConversation(row, account)),
      unavailable: rows.filter(row => row.learner_id === account.id && row.mode === 'hidden').map(row => ({ id: row.id, message: 'Gia sư không tồn tại' })),
    });
  }
  if (method === 'POST' && path === '/api/conversations') {
    const { tutorId } = await readBody(req);
    const account = currentAccount(tokenHash);
    requireRole(account, 'user');
    if (typeof tutorId !== 'string' || tutorId === account.id) fail(400, 'Gia sư không hợp lệ.');
    const id = atomic(() => {
      if (!db.prepare(`${listingSelect} WHERE l.account_id = ? AND l.visible = 1`).get(tutorId)) fail(404, 'Gia sư không tồn tại');
      const existing = db.prepare('SELECT id FROM conversations WHERE learner_id = ? AND tutor_id = ? AND archived_at IS NULL').get(account.id, tutorId);
      if (existing) return existing.id;
      if (db.prepare("SELECT 1 FROM requests WHERE account_id = ? AND kind = 'resign' AND status = 'pending'").get(tutorId)) fail(409, 'Gia sư đang chờ duyệt ngừng dạy và hiện không nhận tin nhắn mới.');
      const id = randomUUID();
      db.prepare('INSERT INTO conversations (id, learner_id, tutor_id, updated_at) VALUES (?, ?, ?, ?)').run(id, account.id, tutorId, Date.now());
      return id;
    });
    notify('inbox', [account.id, tutorId]);
    return json(res, { id }, 201);
  }
  const chat = path.match(/^\/api\/conversations\/([\w-]+)(?:\/(messages|confirm))?$/);
  if (chat) {
    const [, id, action] = chat;
    if (get && !action) {
      const account = currentAccount(tokenHash);
      const row = liveConversation(id, account);
      const messages = db.prepare('SELECT id, sender_id AS senderId, body, sent_at AS sentAt FROM messages WHERE conversation_id = ? ORDER BY sent_at, rowid').all(id);
      return json(res, { ...formatConversation(row, account), messages });
    }
    if (method === 'POST' && action) {
      const data = action === 'messages' ? await readBody(req) : {};
      const account = currentAccount(tokenHash);
      const row = atomic(() => {
        const row = liveConversation(id, account);
        if (row.mode === 'readonly') fail(409, 'Cuộc trò chuyện đang ở chế độ chỉ đọc.');
        if (action === 'messages') {
          const body = str(data.body, 'Tin nhắn', 1, 2000);
          db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?)').run(randomUUID(), id, account.id, body, Date.now());
        } else {
          const learner = row.learner_id === account.id;
          const column = learner ? 'learner_confirmed' : 'tutor_confirmed';
          db.prepare(`INSERT INTO enrollments (conversation_id, ${column}) VALUES (?, 1)
            ON CONFLICT (conversation_id) DO UPDATE SET ${column} = 1`).run(id);
        }
        db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(Date.now(), id);
        return row;
      });
      notify('inbox', [row.learner_id, row.tutor_id]);
      if (action === 'confirm') notify('catalog');
      return json(res, { ok: true });
    }
  }
  fail(404, 'Không tìm thấy yêu cầu.');
}

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };

function staticFile(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method)) fail(405, 'Phương thức không được hỗ trợ.');
  const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const path = resolve(publicRoot, `.${pathname}`);
  const type = mime[extname(path)];
  if (!path.startsWith(publicRoot + sep) || !type) fail(404, 'Không tìm thấy trang.');
  const file = statSync(path, { throwIfNoEntry: false });
  if (!file?.isFile()) fail(404, 'Không tìm thấy tệp.');
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': file.size,
    'Cache-Control': pathname.startsWith('/vendor/') ? 'public, max-age=86400' : 'no-cache' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(path).pipe(res);
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else staticFile(req, res, url);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    if (!(error instanceof HttpError)) console.error(error);
    json(res, { error: error instanceof HttpError ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.' }, error.status ?? 500);
  }
});

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
server.listen(port, host, () => console.log(`EduV · http://${host}:${server.address().port}`));
