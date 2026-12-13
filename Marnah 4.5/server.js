const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const tls = require('node:tls');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;

/* ------------------------------------------------------------------ *
 *  environment
 * ------------------------------------------------------------------ */
function loadEnv() {
  try {
    for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  } catch {}
}
loadEnv();

const PORT = Number(process.env.PORT || 4173);
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const BOT_USERNAME = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY || '';
const SMTP_HOST = process.env.SMTP_HOST || '';
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_SECURE = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || SMTP_PORT === 465;
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const MAIL_FROM = process.env.MAIL_FROM || '';
const ADMIN_KEY = process.env.ADMIN_KEY || '';
// The public demo key keeps the site usable out of the box; set TMDB_API_KEY to use your own.
const TMDB_KEY = process.env.TMDB_API_KEY || '1f5c75ede29b58182d00c61da442c1a2';
const TMDB_BASE = 'https://api.themoviedb.org/3';

const otpStore = new Map();
const sessions = new Map();
const limits = new Map();
const tmdbCache = new Map();

/* Sessions are persisted so a restart does not sign everybody out. */
const SESSIONS_FILE = path.join(ROOT, '.marnah-sessions.json');
let sessionsDirty = false;
function loadSessions() {
  try {
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8') || '{}');
    const list = raw && typeof raw === 'object' && raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {};
    const now = Date.now();
    sessions.clear();
    for (const [sid, value] of Object.entries(list)) {
      if (value && value.expires > now && value.user && value.user.login) sessions.set(sid, value);
    }
  } catch {}
}
function saveSessions() {
  if (!sessionsDirty) return;
  sessionsDirty = false;
  try {
    const tmp = SESSIONS_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, sessions: Object.fromEntries(sessions) }, null, 2), 'utf8');
    fs.renameSync(tmp, SESSIONS_FILE);
  } catch {}
}
setInterval(saveSessions, 5000).unref?.();

/* Local accounts keep the site usable without a Telegram bot.
   Passwords are stored as scrypt hashes in a file outside the static root. */
const USERS_FILE = path.join(ROOT, '.marnah-users.json');
let users = {};
function loadUsers() {
  try {
    const raw = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8') || '{}');
    users = raw && typeof raw === 'object' && raw.users && typeof raw.users === 'object' ? raw.users : {};
  } catch { users = {}; }
}
function saveUsers() {
  const tmp = USERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, users }, null, 2), 'utf8');
  fs.renameSync(tmp, USERS_FILE);
}
function scryptHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function makePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: scryptHash(password, salt) };
}
function checkPassword(password, user) {
  try {
    const expected = Buffer.from(user.hash, 'hex');
    const actual = Buffer.from(scryptHash(password, user.salt), 'hex');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch { return false; }
}
function userMessages(user) {
  if (!user || !Array.isArray(user.messages)) return [];
  return user.messages;
}
function defaultUserData() {
  return { favorites: [], history: [], positions: {}, sources: [], prefs: {}, updatedAt: 0 };
}
function sanitizeList(value, max) {
  if (!Array.isArray(value)) return [];
  return value.filter(x => x && typeof x === 'object').slice(0, max);
}
function sanitizeUserData(input) {
  const base = defaultUserData();
  if (!input || typeof input !== 'object') return base;
  const prefs = input.prefs && typeof input.prefs === 'object' ? {
    preview: Boolean(input.prefs.preview),
    motion: Boolean(input.prefs.motion),
    consent: Boolean(input.prefs.consent),
    lang: input.prefs.lang === 'en' ? 'en' : 'ar',
  } : base.prefs;
  const positions = {};
  if (input.positions && typeof input.positions === 'object') {
    let n = 0;
    for (const [k, v] of Object.entries(input.positions)) {
      if (n++ > 800) break;
      if (typeof k !== 'string' || k.length > 200) continue;
      if (!v || typeof v !== 'object') continue;
      const t = Number(v.t), d = Number(v.d);
      if (!Number.isFinite(t) || t < 0) continue;
      positions[k.slice(0, 200)] = { t: Math.round(t * 10) / 10, d: Number.isFinite(d) ? Math.round(d * 10) / 10 : 0, at: Number(v.at) || Date.now() };
    }
  }
  return {
    favorites: sanitizeList(input.favorites, 300),
    history: sanitizeList(input.history, 120),
    positions,
    sources: sanitizeList(input.sources, 100),
    prefs,
    updatedAt: Date.now(),
  };
}
function ensureUserData(user) {
  if (!user) return null;
  if (!user.data || typeof user.data !== 'object') user.data = defaultUserData();
  return user.data;
}
function unreadMessages(user) {
  return userMessages(user).filter(m => !m.read).length;
}
function pushMessage(user, subject, body, channel = 'site') {
  if (!user) return null;
  if (!Array.isArray(user.messages)) user.messages = [];
  const message = {
    id: crypto.randomBytes(10).toString('hex'),
    subject: String(subject || '').trim().slice(0, 120) || 'رسالة من مرناه',
    body: String(body || '').trim().slice(0, 4000),
    channel,
    createdAt: Date.now(),
    read: false,
  };
  user.messages.unshift(message);
  if (user.messages.length > 60) user.messages.length = 60;
  return message;
}
function publicUser(user) {
  if (!user) return null;
  return {
    login: user.login,
    name: user.name,
    via: user.telegramId ? 'telegram' : 'local',
    telegramId: user.telegramId || null,
    email: user.email || null,
    unread: unreadMessages(user),
    createdAt: user.createdAt || null,
  };
}
function startSession(res, user) {
  const sid = crypto.randomBytes(32).toString('hex');
  const safe = { ...publicUser(user) };
  sessions.set(sid, { user: safe, telegramId: safe.telegramId || null, expires: Date.now() + 30 * 24 * 60 * 60_000 });
  sessionsDirty = true;
  saveSessions();
  return sessionCookie(sid, 30 * 24 * 60 * 60);
}
function sessionUser(req) {
  const session = currentSession(req);
  if (!session?.user?.login) return null;
  return users[session.user.login] || null;
}
function mailFromAddress() {
  const m = /<([^>]+)>/.exec(MAIL_FROM || '');
  return (m ? m[1] : (MAIL_FROM || '')).trim();
}
function headerSafe(value) {
  return String(value || '').replace(/[\r\n]+/g, ' ').slice(0, 400);
}
function encodeHeader(value) {
  const text = headerSafe(value);
  return /[^\x20-\x7e]/.test(text) ? `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=` : text;
}
/* Minimal dependency-free SMTP client (STARTTLS + AUTH LOGIN/PLAIN). */
function smtpSend({ host, port, secure, user, pass, from, to, subject, text }) {
  return new Promise((resolve, reject) => {
    let socket;
    let buffer = '';
    const pending = [];
    let settled = false;
    const timer = setTimeout(() => finish(new Error('SMTP timeout')), 25_000);
    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.end(); } catch {}
      error ? reject(error) : resolve(true);
    }
    function attach(sock) {
      socket = sock;
      sock.setEncoding('utf8');
      sock.on('data', chunk => {
        buffer += chunk;
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index).replace(/\r$/, '');
          buffer = buffer.slice(index + 1);
          if (!pending.length) continue;
          const waiter = pending[0];
          waiter.lines.push(line);
          if (/^\d{3} /.test(line)) { pending.shift(); waiter.resolve(waiter.lines); }
        }
      });
      sock.on('error', finish);
      sock.on('close', () => { if (!settled) finish(new Error('SMTP connection closed')); });
      sock.on('timeout', () => finish(new Error('SMTP timeout')));
      sock.setTimeout?.(25_000);
    }
    const read = () => new Promise((res, rej) => pending.push({ lines: [], resolve: res, reject: rej }));
    const write = line => { try { socket.write(line + '\r\n'); } catch (e) { finish(e); } };
    const expect = (response, code) => {
      const line = response[response.length - 1] || '';
      if (!line.startsWith(String(code))) throw new Error(`SMTP ${code}: ${line}`);
      return response.join('\n');
    };

    (async () => {
      attach(secure
        ? tls.connect({ host, port, servername: host })
        : net.connect({ host, port }));
      expect(await read(), 220);
      const ehlo = async () => { write('EHLO marnah.local'); return expect(await read(), 250); };
      let capabilities = await ehlo();
      if (!secure && /STARTTLS/i.test(capabilities)) {
        write('STARTTLS');
        expect(await read(), 220);
        const raw = socket;
        raw.removeAllListeners('data');
        raw.removeAllListeners('error');
        raw.removeAllListeners('close');
        raw.removeAllListeners('timeout');
        const upgraded = tls.connect({ socket: raw, servername: host });
        attach(upgraded);
        await new Promise((res, rej) => { upgraded.once('secureConnect', res); upgraded.once('error', rej); });
        capabilities = await ehlo();
      }
      if (user && pass) {
        if (/AUTH[^\n]*PLAIN/i.test(capabilities)) {
          write('AUTH PLAIN ' + Buffer.from(`\u0000${user}\u0000${pass}`, 'utf8').toString('base64'));
          expect(await read(), 235);
        } else {
          write('AUTH LOGIN');
          expect(await read(), 334);
          write(Buffer.from(user, 'utf8').toString('base64'));
          expect(await read(), 334);
          write(Buffer.from(pass, 'utf8').toString('base64'));
          expect(await read(), 235);
        }
      }
      write(`MAIL FROM:<${mailFromAddress()}>`);
      expect(await read(), 250);
      write(`RCPT TO:<${to}>`);
      expect(await read(), 250);
      write('DATA');
      expect(await read(), 354);
      const body = Buffer.from(String(text || ''), 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
      const message = [
        `From: ${headerSafe(MAIL_FROM)}`,
        `To: ${headerSafe(to)}`,
        `Subject: ${encodeHeader(subject)}`,
        `Date: ${new Date().toUTCString()}`,
        `Message-ID: <${crypto.randomBytes(12).toString('hex')}@marnah.local>`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        body,
      ].join('\r\n');
      write(message);
      write('.');
      expect(await read(), 250);
      write('QUIT');
      finish();
    })().catch(finish);
  });
}
async function sendMail(to, subject, text) {
  if (!MAIL_FROM || !to) return false;
  if (SMTP_HOST) {
    try {
      await smtpSend({ host: SMTP_HOST, port: SMTP_PORT, secure: SMTP_SECURE, user: SMTP_USER, pass: SMTP_PASS, from: MAIL_FROM, to, subject, text });
      return true;
    } catch (error) { console.error('[marnah] SMTP failed:', error.message); }
  }
  if (RESEND_API_KEY) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text }),
      });
      if (response.ok) return true;
    } catch {}
  }
  if (SENDGRID_API_KEY) {
    try {
      const from = mailFromAddress();
      const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: from, name: (MAIL_FROM.match(/^(.*?)\s*</) || [])[1] || 'Marnah Cinema' },
          subject,
          content: [{ type: 'text/plain', value: text }],
        }),
      });
      if (response.ok) return true;
    } catch {}
  }
  return false;
}
const WELCOME_SUBJECT = 'أهلاً بك في مرناه — عالمك السينمائي';
const welcomeBody = name => [
  `أهلاً ${name || 'بك'} في مرناه.`,
  '',
  'عالمك السينمائي في مرناه صار جاهزاً: قائمتك، سجل مشاهدتك، وتقدمك محفوظون مع حسابك.',
  'ابدأ بالاكتشاف، احفظ ما تحب، وشاهد عناوين مكتبة مرناه داخل المشغل.',
  'وإن أردت العودة لاحقاً، سجّل الدخول باسم المستخدم نفسه من أي جهاز.',
  '',
  'هذه رسالة ترحيب فورية من مرناه، وستجد نسخة منها دائماً داخل «رسائلي» في الموقع.',
  '',
  'نتمنى لك ليلة سينمائية تستحق الحكاية.',
].join('\n');
const MARNAH_SITE_URL = process.env.MARNAH_SITE_URL || `http://127.0.0.1:${PORT}`;
function telegramWelcome(chatId, displayName = '') {
  return [
    `أهلاً ${displayName || 'بك'} في مرناه — عالمك السينمائي.`,
    '',
    'مرناه ليست مجرد قائمة أفلام؛ إنها مساحتك لاكتشاف ما يستحق المشاهدة، حفظ ما تحب، ومتابعة تقدمك حتى آخر مشهد.',
    'من هنا يمكنك الدخول إلى حسابك في الموقع بأمان عبر تيليجرام، بخطوتين فقط:',
    '',
    '١. اضغط Start في هذا البوت (أو أرسل /login).',
    '٢. انسخ رقم Telegram ID الظاهر في هذه الرسالة، والصقه في خانة Telegram ID داخل صفحة الدخول في الموقع.',
    '٣. ارجع إلى هذه المحادثة وأدخل رمز التحقق المكوّن من ٦ أرقام.',
    '',
    `رقم Telegram ID الخاص بك: ${chatId}`,
    '',
    `رابط مرناه: ${MARNAH_SITE_URL}`,
    '',
    'ملاحظة أمنية: لا تشارك هذا الرقم أو رمز التحقق مع أي شخص. مرناه لا تطلب كلمة المرور عبر تيليجرام أبداً.',
    '',
    'نتمنى لك مشاهدة ممتعة. 🎬',
  ].join('\n');
}
loadUsers();
loadSessions();
// Give accounts created before the inbox existed a welcome message and a data
// container once, then persist the migration.
let usersMigrated = false;
for (const user of Object.values(users)) {
  if (!Array.isArray(user.messages)) {
    user.messages = [];
    pushMessage(user, WELCOME_SUBJECT, welcomeBody(user.name), 'site');
    usersMigrated = true;
  }
  if (!user.data || typeof user.data !== 'object') {
    user.data = defaultUserData();
    usersMigrated = true;
  }
}
if (usersMigrated) { try { saveUsers(); } catch {} }

/* ------------------------------------------------------------------ *
 *  helpers
 * ------------------------------------------------------------------ */
function baseHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' https://cdn.jsdelivr.net",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://image.tmdb.org https://www.themoviedb.org https://archive.org https://*.archive.org",
      "media-src 'self' blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https:",
      "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://vidlink.pro https://*.vidlink.pro https://vidfast.pro https://*.vidfast.pro https://vidfast.vc https://*.vidfast.vc https://vidcore.io https://*.vidcore.io https://vidnest.fun https://*.vidnest.fun https://www.viduki.net https://*.viduki.net https://vidsrc.su https://*.vidsrc.su https://vixsrc.to https://*.vixsrc.to https://vidsrc.to https://*.vidsrc.to",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
    ...extra,
  };
}
function json(res, status, data, headers = {}) {
  res.writeHead(status, { ...baseHeaders(), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}
function text(res, status, body, headers = {}) {
  res.writeHead(status, { ...baseHeaders(), 'Content-Type': 'text/plain; charset=utf-8', ...headers });
  res.end(body);
}
function readBody(req, limit = 20_000) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > limit) { req.destroy(); reject(new Error('الطلب كبير جداً')); } });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('بيانات الطلب غير صالحة')); } });
    req.on('error', reject);
  });
}
function rateLimit(req, res, bucket, max = 8) {
  const ip = req.socket.remoteAddress || 'unknown';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const hit = limits.get(key) || { count: 0, reset: now + 10 * 60_000 };
  if (now > hit.reset) { hit.count = 0; hit.reset = now + 10 * 60_000; }
  hit.count++;
  limits.set(key, hit);
  if (hit.count > max) { json(res, 429, { error: 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.' }); return false; }
  return true;
}
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === req.headers.host;
  } catch {
    return false;
  }
}
async function telegram(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || 'تعذر التواصل مع بوت تيليجرام');
  return result.result;
}
async function pollBot() {
  if (!BOT_TOKEN) return;
  let offset = 0, pause = 1_500;
  while (true) {
    try {
      const updates = await telegram('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
      pause = 1_500;
      for (const update of updates) {
        offset = Math.max(offset, update.update_id + 1);
        const message = update.message;
        if (!message || message.chat?.type !== 'private' || !/^\/(start|login|id|myid|help)(@\w+)?(\s|$)/i.test(message.text || '')) continue;
        await telegram('sendMessage', {
          chat_id: message.chat.id,
          text: telegramWelcome(message.chat.id, message.from?.first_name || ''),
          disable_web_page_preview: true,
        });
      }
    } catch (error) {
      console.error(`تعذر استطلاع بوت تيليجرام: ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, pause));
      pause = Math.min(pause * 2, 30_000);
    }
  }
}
function cookieValue(req, name) {
  return (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(`${name}=`))?.slice(name.length + 1) || '';
}
function currentSession(req) {
  const sid = cookieValue(req, 'mashhad_session');
  const session = sessions.get(sid);
  if (!session || session.expires < Date.now()) { sessions.delete(sid); return null; }
  return { sid, ...session };
}
function sessionCookie(value, maxAge) {
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  return `mashhad_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

/* ------------------------------------------------------------------ *
 *  TMDB proxy — allowlisted read-only endpoints with short caching
 * ------------------------------------------------------------------ */
const TMDB_PATH = /^\/(?:trending\/(?:all|movie|tv)\/(?:day|week)|discover\/(?:movie|tv)|(?:movie|tv)\/(?:popular|top_rated|upcoming|now_playing|airing_today|on_the_air)|search\/(?:multi|movie|tv|person)|genre\/(?:movie|tv)\/list|collection\/\d+|(?:movie|tv)\/\d+(?:\/(?:videos|credits|watch\/providers|similar|recommendations|images|reviews|keywords|season\/\d+(?:\/episode\/\d+)?|episode_groups))?)\/?$/;
const TMDB_PARAM = /^[a-zA-Z0-9_.-]{1,48}$/;

function tmdbQuery(searchParams) {
  const out = new URLSearchParams();
  for (const [k, v] of searchParams.entries()) {
    if (k === 'path' || k === 'api_key') continue;
    if (!TMDB_PARAM.test(k)) continue;
    if (typeof v !== 'string' || v.length > 300) continue;
    out.set(k, v);
  }
  out.set('api_key', TMDB_KEY);
  return out;
}
async function handleTmdb(req, res, url) {
  const rawPath = url.searchParams.get('path') || '';
  // Accept both "/movie/123" and "movie/123".
  const clean = '/' + rawPath.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!TMDB_PATH.test(clean)) return json(res, 400, { error: 'مسار TMDB غير مسموح.' });

  const query = tmdbQuery(url.searchParams);
  const key = clean + '?' + query.toString();
  const hit = tmdbCache.get(key);
  if (hit && Date.now() - hit.t < 5 * 60_000) return json(res, 200, { data: hit.data, cached: true });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const upstream = await fetch(`${TMDB_BASE}${clean}?${query.toString()}`, {
      headers: { Accept: 'application/json' }, signal: controller.signal,
    });
    const data = await upstream.json().catch(() => null);
    if (!upstream.ok || !data) {
      return json(res, upstream.status === 401 ? 502 : upstream.status, { error: (data && data.status_message) || 'تعذر جلب البيانات من TMDB.' });
    }
    if (tmdbCache.size > 400) {
      const oldest = [...tmdbCache.entries()].sort((a, b) => a[1].t - b[1].t).slice(0, 120);
      for (const [k] of oldest) tmdbCache.delete(k);
    }
    tmdbCache.set(key, { t: Date.now(), data });
    return json(res, 200, { data });
  } catch (error) {
    return json(res, 504, { error: error.name === 'AbortError' ? 'انتهت مهلة الاتصال بـ TMDB.' : 'تعذر الاتصال بـ TMDB.' });
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ *
 *  subtitle proxy — Archive.org only, SRT → WebVTT
 * ------------------------------------------------------------------ */
function srtToVtt(input) {
  let s = String(input).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (/^WEBVTT\b/i.test(s)) return s;
  s = s.replace(/^\d+\s*\n/gm, '');
  s = s.replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  s = s.replace(/(\d{1,2}:\d{2}),(\d{3})/g, '$1.$2');
  s = s.replace(/<font[^>]*>/gi, '').replace(/<\/font>/gi, '');
  s = s.replace(/\{\\[^}]*\}/g, '');
  return 'WEBVTT\n\n' + s.trim() + '\n';
}
async function handleSubtitles(req, res, url) {
  const raw = url.searchParams.get('u') || '';
  let target;
  try { target = new URL(raw); } catch { return json(res, 400, { error: 'رابط الترجمة غير صالح.' }); }
  if (!/^https?:$/.test(target.protocol)) return json(res, 400, { error: 'بروتوكول غير مدعوم.' });
  const host = target.hostname.toLowerCase();
  if (host !== 'archive.org' && !host.endsWith('.archive.org')) {
    return json(res, 403, { error: 'الترجمة الخارجية مسموحة من archive.org فقط.' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const upstream = await fetch(target.toString(), {
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'text/plain,text/vtt,*/*', 'User-Agent': 'MarnahCinema/1.0 (+subtitle-proxy)' },
    });
    if (!upstream.ok) return json(res, 502, { error: 'تعذر تحميل ملف الترجمة.' });
    const finalHost = new URL(upstream.url).hostname.toLowerCase();
    if (finalHost !== 'archive.org' && !finalHost.endsWith('.archive.org')) {
      return json(res, 403, { error: 'تم رفض إعادة التوجيه خارج archive.org.' });
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > 6 * 1024 * 1024) return json(res, 413, { error: 'ملف الترجمة كبير جداً.' });
    const body = srtToVtt(buf.toString('utf8'));
    res.writeHead(200, {
      ...baseHeaders(),
      'Content-Type': 'text/vtt; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(body);
  } catch (error) {
    return json(res, 504, { error: error.name === 'AbortError' ? 'انتهت مهلة تحميل الترجمة.' : 'تعذر تحميل الترجمة.' });
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ *
 *  Arabic catalogue (best effort)
 *  Resolves a direct MP4 for a TMDB id and proxies it with the referer the
 *  CDN expects. The site still stores no video files of its own.
 * ------------------------------------------------------------------ */
const ARABIC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ARABIC_BASES = [process.env.ARABIC_BASE, 'https://b.alooytv17.xyz', 'https://ex.alooytv12.xyz', 'https://alooytv12.xyz'].filter(Boolean);
const arabicStreamCache = new Map();
const arabicTitleCache = new Map();
let arabicBase = '';
let arabicBaseAt = 0;

async function arabicFetchText(url, referer = '', timeout = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const headers = {
      'User-Agent': ARABIC_UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar-SA,ar;q=0.9,en-US;q=0.8,en;q=0.7',
    };
    if (referer) headers.Referer = referer;
    const response = await fetch(url, { headers, redirect: 'follow', signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function arabicResolveBase() {
  if (arabicBase && Date.now() - arabicBaseAt < 30 * 60_000) return arabicBase;
  const candidates = [...ARABIC_BASES];
  try {
    const landing = await arabicFetchText('https://ilooytv.com/', '', 8000);
    const match = landing.match(/https:\/\/(?:b|ex)\.alooytv\d+\.xyz/);
    if (match) candidates.unshift(match[0]);
  } catch {}
  for (const base of [...new Set(candidates)]) {
    try {
      const html = await arabicFetchText(base + '/', '', 8000);
      if (/\/watch\/[a-z0-9]+\.html/i.test(html)) {
        arabicBase = base;
        arabicBaseAt = Date.now();
        return base;
      }
    } catch {}
  }
  arabicBase = candidates[0] || 'https://b.alooytv17.xyz';
  arabicBaseAt = Date.now();
  return arabicBase;
}

async function arabicTitles(id, type) {
  const key = `${type}:${id}`;
  const hit = arabicTitleCache.get(key);
  if (hit && Date.now() < hit.expires) return hit.value;
  const get = async language => {
    const response = await fetch(`https://api.themoviedb.org/3/${type}/${encodeURIComponent(id)}?api_key=${encodeURIComponent(TMDB_KEY)}&language=${language}`, {
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error(`TMDB ${response.status}`);
    return response.json();
  };
  const ar = await get('ar').catch(() => ({}));
  const en = await get('en-US').catch(() => ({}));
  const value = {
    ar: ar.title || ar.name || '',
    en: en.title || en.name || '',
    original: ar.original_title || ar.original_name || en.original_title || en.original_name || '',
  };
  arabicTitleCache.set(key, { value, expires: Date.now() + 60 * 60_000 });
  return value;
}

async function arabicSearch(base, query) {
  const html = await arabicFetchText(`${base}/search?q=${encodeURIComponent(query)}`, `${base}/`);
  const links = [];
  for (const match of html.matchAll(/href=["']([^"']*\/watch\/[^"']+\.html)["']/gi)) {
    try { links.push(new URL(match[1].replace(/&amp;/g, '&'), base).href); } catch {}
  }
  return [...new Set(links)];
}

function arabicKeyEntries(html, pageUrl) {
  const entries = [];
  for (const match of html.matchAll(/href=["']([^"']*[?&]key=([a-z0-9]+))["'][^>]*>([^<]*)<\/a>/gi)) {
    let url;
    try { url = new URL(match[1].replace(/&amp;/g, '&'), pageUrl).href; } catch { continue; }
    entries.push({ url, key: match[2], label: (match[3] || '').replace(/<[^>]*>/g, '').trim() });
  }
  return entries;
}

async function arabicEpisodeIndex(id, season, episode) {
  if (!season || season <= 1) return episode;
  try {
    const response = await fetch(`https://api.themoviedb.org/3/tv/${encodeURIComponent(id)}?api_key=${encodeURIComponent(TMDB_KEY)}&language=en-US`, {
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) return episode;
    const data = await response.json();
    let index = episode;
    for (const item of data.seasons || []) {
      const number = Number(item.season_number) || 0;
      if (number > 0 && number < season) index += Number(item.episode_count) || 0;
    }
    return index;
  } catch {
    return episode;
  }
}

function arabicStreamFromHtml(html) {
  const found = [];
  const add = value => {
    const url = String(value || '').replace(/&amp;/g, '&').trim();
    if (/^https?:\/\//i.test(url) && !found.includes(url)) found.push(url);
  };
  for (const match of html.matchAll(/<(?:source|iframe|embed)[^>]+src=["']([^"']+)["']/gi)) add(match[1]);
  for (const match of html.matchAll(/(?:src|data-src|href)=["']([^"']*(?:zvde-dsn|\.mp4|\.m3u8)[^"']*)["']/gi)) add(match[1]);
  for (const match of html.matchAll(/(https?:\/\/[^"'\s<>]+\.(?:mp4|m3u8)[^"'\s<>]*)/gi)) add(match[1]);
  const mp4 = found.find(url => /\.mp4(?:[?#]|$)/i.test(url));
  if (mp4) return mp4;
  const hls = found.find(url => /\.m3u8(?:[?#]|$)/i.test(url));
  if (hls) return hls;
  return found.find(url => /zvde-dsn/i.test(url) && /\.jpe?g(?:[?#]|$)/i.test(url)) || '';
}

function arabicSeasonHint(html, link) {
  const title = (html.match(/<title>([^<]*)/i) || [])[1] || '';
  const numeric = Number((link.match(/-(\d+)\.html$/i) || [])[1]) || 0;
  if (numeric >= 1 && numeric <= 20) return numeric;
  const part = title.match(/الجزء\s*(\d+)/);
  if (part) return Number(part[1]) || 0;
  const words = { 'الأول': 1, 'الاول': 1, 'الثاني': 2, 'الثانى': 2, 'الثالث': 3, 'الرابع': 4, 'الخامس': 5, 'السادس': 6, 'السابع': 7, 'الثامن': 8, 'التاسع': 9, 'العاشر': 10 };
  for (const [word, number] of Object.entries(words)) {
    if (title.includes(`الجزء ${word}`)) return number;
  }
  return 0;
}

async function arabicPickPage(base, links, type, season, episode, id) {
  if (type === 'movie' || links.length <= 1) return { link: links[0], keys: [] };
  const episodeIndex = await arabicEpisodeIndex(id, season, episode);
  const pages = [];
  for (const link of links.slice(0, 10)) {
    try {
      const html = await arabicFetchText(link, `${base}/`, 10000);
      const keys = arabicKeyEntries(html, link);
      if (!keys.length) continue;
      const labels = keys.map(entry => entry.label);
      const hasGlobal = labels.some(label => new RegExp(`Ep#${episodeIndex}(?!\\d)`, 'i').test(label));
      const hasLocal = labels.some(label => new RegExp(`Ep#${episode}(?!\\d)`, 'i').test(label));
      const guessed = arabicSeasonHint(html, link);
      const firstSeasonPage = Number(season) === 1 && guessed === 0 ? 1 : 0;
      pages.push({
        link,
        keys,
        rank: [
          hasGlobal ? 1 : 0,
          episodeIndex <= keys.length ? 1 : 0,
          guessed === Number(season) ? 1 : 0,
          firstSeasonPage,
          hasLocal ? 1 : 0,
          episode <= keys.length ? 1 : 0,
          Math.min(keys.length, 999),
        ],
      });
    } catch {}
  }
  if (!pages.length) return { link: links[0], keys: [] };
  pages.sort((a, b) => {
    for (let i = 0; i < a.rank.length; i++) {
      if (a.rank[i] !== b.rank[i]) return b.rank[i] - a.rank[i];
    }
    return 0;
  });
  return pages[0];
}

async function arabicResolve(id, type, season, episode) {
  const cacheKey = `${type}:${id}:${season}:${episode}`;
  const hit = arabicStreamCache.get(cacheKey);
  if (hit && Date.now() < hit.expires) return hit.value;
  const base = await arabicResolveBase();
  const titles = await arabicTitles(id, type);
  const queries = [];
  if (type === 'tv' && season > 1) queries.push(`${titles.ar || titles.en} ${season}`);
  if (titles.ar) queries.push(titles.ar);
  if (titles.en) queries.push(titles.en);
  if (titles.original) queries.push(titles.original);
  let links = [];
  for (const query of [...new Set(queries.filter(Boolean))]) {
    try { links = await arabicSearch(base, query); } catch {}
    if (links.length) break;
  }
  if (!links.length) throw new Error('لم نجد هذا العمل في السيرفر العربي.');
  const page = await arabicPickPage(base, links, type, season, episode, id);
  const keys = page.keys.length
    ? page.keys
    : arabicKeyEntries(await arabicFetchText(page.link, `${base}/`, 12000), page.link);
  if (!keys.length) throw new Error('لا توجد حلقات متاحة في السيرفر العربي.');
  let candidates = [];
  if (type === 'movie') {
    candidates = keys.slice(0, 3).map(entry => entry.url);
  } else {
    const episodeIndex = await arabicEpisodeIndex(id, season, episode);
    const exact = keys.find(entry => new RegExp(`Ep#${episodeIndex}(?!\\d)`, 'i').test(entry.label))
      || keys.find(entry => new RegExp(`Ep#${episode}(?!\\d)`, 'i').test(entry.label));
    if (exact) candidates = [exact.url];
    else {
      const first = keys[Math.min(Math.max(episodeIndex, 1), keys.length) - 1];
      const second = keys[Math.min(Math.max(episode, 1), keys.length) - 1];
      candidates = [...new Set([first && first.url, second && second.url].filter(Boolean))];
    }
  }
  for (const link of candidates) {
    try {
      const html = await arabicFetchText(link, page.link, 12000);
      const stream = arabicStreamFromHtml(html);
      if (stream) {
        const value = { url: stream, referer: `${base}/`, quality: 'Auto' };
        arabicStreamCache.set(cacheKey, { value, expires: Date.now() + 10 * 60_000 });
        return value;
      }
    } catch {}
  }
  throw new Error('تعذر استخراج رابط البث من السيرفر العربي.');
}

async function handleArabicStream(req, res, url) {
  const id = String(url.searchParams.get('id') || '').trim();
  const type = url.searchParams.get('type') === 'tv' ? 'tv' : 'movie';
  if (!/^\d{1,10}$/.test(id)) return json(res, 400, { error: 'معرّف TMDB غير صالح.' });
  if (!rateLimit(req, res, 'arabic', 10)) return;
  const season = Math.max(1, Math.min(99, parseInt(url.searchParams.get('s'), 10) || 1));
  const episode = Math.max(1, Math.min(9999, parseInt(url.searchParams.get('e'), 10) || 1));
  try {
    return json(res, 200, await arabicResolve(id, type, season, episode));
  } catch (error) {
    return json(res, 404, { error: error.message || 'السيرفر العربي غير متاح لهذا العمل.' });
  }
}

function handleArabicProxy(req, res, url) {
  let target;
  try { target = new URL(url.searchParams.get('url') || ''); } catch { return text(res, 400, 'Bad stream URL'); }
  if (!/^https?:$/.test(target.protocol)) return text(res, 400, 'Bad stream URL');
  if (!/(^|\.)zvde-dsn-[^.]+\.xyz$/i.test(target.hostname) && !/(^|\.)alooytv\d*\.xyz$/i.test(target.hostname)) {
    return text(res, 403, 'Blocked stream host');
  }
  const referer = url.searchParams.get('ref') || 'https://b.alooytv17.xyz/';
  const headers = { 'User-Agent': ARABIC_UA, 'Accept': '*/*', 'Referer': referer };
  if (req.headers.range) headers.Range = req.headers.range;
  const method = req.method === 'HEAD' ? 'HEAD' : 'GET';
  const go = (streamUrl, hops = 0) => {
    const client = streamUrl.protocol === 'http:' ? http : https;
    const upstream = client.request(streamUrl, { method, headers }, remote => {
      const status = remote.statusCode || 502;
      if ([301, 302, 303, 307, 308].includes(status) && remote.headers.location && hops < 4) {
        remote.resume();
        let next;
        try { next = new URL(remote.headers.location, streamUrl); } catch { return text(res, 502, 'Bad redirect'); }
        return go(next, hops + 1);
      }
      const type = String(remote.headers['content-type'] || 'video/mp4').split(';')[0];
      const output = {
        'Content-Type': (/\.jpe?g(?:[?#]|$)/i.test(streamUrl.pathname) && !/^video\//i.test(type)) ? 'video/mp4' : type,
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Accept-Ranges': remote.headers['accept-ranges'] || 'bytes',
      };
      if (remote.headers['content-length']) output['Content-Length'] = remote.headers['content-length'];
      if (remote.headers['content-range']) output['Content-Range'] = remote.headers['content-range'];
      res.writeHead(status, output);
      if (method === 'HEAD') { remote.resume(); res.end(); return; }
      remote.pipe(res);
      remote.on('error', () => res.destroy());
    });
    upstream.on('error', () => {
      if (!res.headersSent) text(res, 502, 'stream error');
      else res.destroy();
    });
    upstream.setTimeout(30000, () => upstream.destroy());
    upstream.end();
  };
  go(target);
}

/* ------------------------------------------------------------------ *
 *  static files
 * ------------------------------------------------------------------ */
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.vtt': 'text/vtt; charset=utf-8', '.srt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.m3u8': 'application/vnd.apple.mpegurl', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json; charset=utf-8',
};
const BLOCKED = new Set(['server.js', 'package.json', 'package-lock.json', '.env', '.env.example', '.gitignore', 'readme.md']);
function safeStatic(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { decoded = '/'; }
  if (decoded === '/') decoded = '/index.html';
  const file = path.resolve(ROOT, `.${decoded}`);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null;
  const base = path.basename(file).toLowerCase();
  if (base.startsWith('.') || BLOCKED.has(base)) return null;
  if (file.startsWith(path.join(ROOT, 'node_modules') + path.sep) || file.startsWith(path.join(ROOT, '.git') + path.sep)) return null;
  return file;
}
function serveFile(req, res, file, status = 200) {
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return notFound(req, res);
    const ext = path.extname(file).toLowerCase();
    const dynamic = ['.html', '.js', '.css', '.json', '.webmanifest'].includes(ext);
    const headers = baseHeaders({
      'Content-Type': mime[ext] || 'application/octet-stream',
      'Cache-Control': dynamic ? 'no-cache' : 'public, max-age=3600',
    });
    if (req.method === 'HEAD') { res.writeHead(status, headers); return res.end(); }
    res.writeHead(status, headers);
    fs.createReadStream(file).pipe(res);
  });
}
function notFound(req, res) {
  // Deep links fall back to the single-page app.
  if (req.method === 'GET' && !path.extname(new URL(req.url, 'http://x').pathname)) {
    return serveFile(req, res, path.join(ROOT, 'index.html'));
  }
  text(res, 404, 'Not found');
}

/* ------------------------------------------------------------------ *
 *  server
 * ------------------------------------------------------------------ */
const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); } catch { return text(res, 400, 'Bad request'); }

  if (url.pathname.startsWith('/api/')) {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const mailReady = Boolean(MAIL_FROM && (SMTP_HOST || RESEND_API_KEY || SENDGRID_API_KEY));
      return json(res, 200, { ok: true, telegramReady: Boolean(BOT_TOKEN), botUrl: BOT_USERNAME ? `https://t.me/${BOT_USERNAME}` : '', mailReady, mailProvider: SMTP_HOST ? 'smtp' : RESEND_API_KEY ? 'resend' : SENDGRID_API_KEY ? 'sendgrid' : 'none', adminBroadcast: Boolean(ADMIN_KEY), tmdbReady: Boolean(TMDB_KEY), localAuth: true, accounts: Object.keys(users).length });
    }
    if (req.method === 'GET' && url.pathname === '/api/tmdb') return handleTmdb(req, res, url);
    if (req.method === 'GET' && url.pathname === '/api/subtitles') return handleSubtitles(req, res, url);
    if (req.method === 'GET' && url.pathname === '/api/arabic-stream') return handleArabicStream(req, res, url);
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/api/arabic-proxy') return handleArabicProxy(req, res, url);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, baseHeaders({ 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }));
      return res.end();
    }

    // SameSite=Strict already blocks most cross-site POSTs. This second layer
    // rejects any state-changing request whose Origin is not this exact host.
    if (req.method === 'POST' && !sameOrigin(req)) {
      return json(res, 403, { error: 'طلب غير موثوق. أعد المحاولة من صفحة مرناه.' });
    }

    if (req.method === 'POST' && url.pathname === '/api/register') {
      if (!rateLimit(req, res, 'register', 12)) return;
      let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: e.message }); }
      const login = String(body.login || '').trim().toLowerCase();
      const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const password = String(body.password || '');
      const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
      if (!/^[\p{L}\p{N}._-]{3,30}$/u.test(login)) {
        return json(res, 400, { error: 'اسم المستخدم يجب أن يكون بين 3 و30 حرفاً (حروف، أرقام، . _ -).' });
      }
      if (name.length < 2) return json(res, 400, { error: 'الاسم المعروض يجب أن يكون حرفين على الأقل.' });
      if (password.length < 6 || password.length > 128) return json(res, 400, { error: 'كلمة المرور يجب أن تكون بين 6 و128 حرفاً.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(res, 400, { error: 'أدخل بريداً إلكترونياً صحيحاً لاستلام رسالة الترحيب.' });
      if (users[login]) return json(res, 409, { error: 'اسم المستخدم مستخدم بالفعل. جرّب اسماً آخر أو سجّل الدخول.' });
      const emailOwner = Object.values(users).find(u => u && String(u.email || '').toLowerCase() === email);
      if (emailOwner) return json(res, 409, { error: 'هذا البريد مرتبط بحساب مرناه موجود. سجّل الدخول أو استخدم بريداً آخر.' });
      const creds = makePassword(password);
      const user = { login, name, email, salt: creds.salt, hash: creds.hash, messages: [], data: defaultUserData(), createdAt: Date.now(), lastLogin: Date.now() };
      const welcome = pushMessage(user, WELCOME_SUBJECT, welcomeBody(name), 'site+email');
      users[login] = user;
      try { saveUsers(); } catch { delete users[login]; return json(res, 500, { error: 'تعذر حفظ الحساب على الخادم.' }); }
      // The account is committed before this fire-and-forget attempt. A missing
      // provider or a delivery failure never blocks registration or login.
      sendMail(email, WELCOME_SUBJECT, welcome?.body || welcomeBody(name)).catch(() => {});
      return json(res, 200, { ok: true, user: publicUser(user), welcomeInbox: true }, { 'Set-Cookie': startSession(res, user) });
    }
    if (req.method === 'POST' && url.pathname === '/api/auth') {
      if (!rateLimit(req, res, 'auth', 14)) return;
      let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: e.message }); }
      const login = String(body.login || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = users[login] || Object.values(users).find(u => u && String(u.email || '').toLowerCase() === login);
      if (!user || !checkPassword(password, user)) return json(res, 401, { error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
      user.lastLogin = Date.now();
      try { saveUsers(); } catch {}
      return json(res, 200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': startSession(res, user) });
    }
    if (req.method === 'POST' && url.pathname === '/api/login') {
      if (!rateLimit(req, res, 'login')) return;
      if (!BOT_TOKEN) return json(res, 503, { error: 'تسجيل تيليجرام يحتاج ضبط TELEGRAM_BOT_TOKEN في ملف .env' });
      let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: e.message }); }
      const chatId = String(body.telegramId || '').trim();
      if (!/^\d{5,20}$/.test(chatId)) return json(res, 400, { error: 'أدخل رقم Telegram ID صحيحاً.' });
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      try {
        await telegram('sendMessage', { chat_id: chatId, text: `رمز تسجيل الدخول إلى مرناه: ${code}\nصالح لمدة 5 دقائق. لا تشاركه مع أحد.` });
        otpStore.set(chatId, { hash: crypto.createHash('sha256').update(code).digest('hex'), expires: Date.now() + 5 * 60_000, attempts: 0 });
        return json(res, 200, { ok: true, message: 'أرسلنا رمز التحقق إلى محادثة البوت.' });
      } catch (e) {
        const startUrl = BOT_USERNAME ? `https://t.me/${BOT_USERNAME}?start=login` : '';
        const detail = e.message.toLowerCase();
        const message = detail.includes('chat not found') || detail.includes("can't initiate")
          ? 'لم يجد البوت هذه المحادثة. افتح البوت واضغط Start أو أرسل /start، ثم أعد المحاولة.'
          : detail.includes('unauthorized') ? 'توكن البوت غير صالح. حدّث TELEGRAM_BOT_TOKEN في .env ثم أعد تشغيل الموقع.'
          : detail.includes('blocked') ? 'أزل حظر البوت في تيليجرام، ثم أعد المحاولة.'
          : e.message;
        return json(res, 400, { error: message, startUrl });
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/verify') {
      if (!rateLimit(req, res, 'verify', 15)) return;
      let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: e.message }); }
      const chatId = String(body.telegramId || '').trim(), code = String(body.code || '').trim(), record = otpStore.get(chatId);
      if (!record || record.expires < Date.now() || record.attempts >= 5) { otpStore.delete(chatId); return json(res, 400, { error: 'انتهت صلاحية الرمز. اطلب رمزاً جديداً.' }); }
      record.attempts++;
      const hash = crypto.createHash('sha256').update(code).digest('hex');
      const valid = /^[0-9]{6}$/.test(code) && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(record.hash));
      if (!valid) return json(res, 401, { error: 'الرمز غير صحيح.' });
      otpStore.delete(chatId);
      const login = 'tg:' + chatId;
      let user = users[login];
      if (!user) {
        user = { login, name: 'عضو مرناه', telegramId: chatId, messages: [], data: defaultUserData(), createdAt: Date.now(), lastLogin: Date.now() };
        pushMessage(user, WELCOME_SUBJECT, welcomeBody(user.name), 'site+telegram');
        users[login] = user;
        try { saveUsers(); } catch {}
        if (BOT_TOKEN) telegram('sendMessage', { chat_id: chatId, text: telegramWelcome(chatId) + '\n\nحسابك في مرناه جاهز الآن، وستجد رسالة الترحيب أيضاً داخل الموقع في «رسائلي».' }).catch(() => {});
      } else {
        user.lastLogin = Date.now();
        try { saveUsers(); } catch {}
      }
      return json(res, 200, { ok: true, user: publicUser(user), telegramId: chatId }, { 'Set-Cookie': startSession(res, user) });
    }
    if (req.method === 'GET' && url.pathname === '/api/session') {
      const session = currentSession(req);
      const user = session?.user?.login ? users[session.user.login] : null;
      return json(res, 200, {
        loggedIn: Boolean(session),
        user: session?.user ? { ...session.user, unread: unreadMessages(user) } : null,
        unread: unreadMessages(user),
        telegramId: session?.user?.telegramId || null,
        localAuth: true,
        hasData: Boolean(user && user.data && (user.data.updatedAt || user.data.favorites?.length || user.data.history?.length)),
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/userdata') {
      const user = sessionUser(req);
      if (!user) return json(res, 401, { error: 'سجل الدخول أولاً.' });
      return json(res, 200, { ok: true, data: ensureUserData(user) });
    }
    if (req.method === 'PUT' && url.pathname === '/api/userdata') {
      const user = sessionUser(req);
      if (!user) return json(res, 401, { error: 'سجل الدخول أولاً.' });
      if (!rateLimit(req, res, 'userdata', 240)) return;
      let body; try { body = await readBody(req, 2_000_000); } catch (e) { return json(res, 400, { error: e.message }); }
      user.data = sanitizeUserData(body.data || body);
      try { saveUsers(); } catch { return json(res, 500, { error: 'تعذر حفظ بياناتك على الخادم.' }); }
      return json(res, 200, { ok: true, updatedAt: user.data.updatedAt });
    }
    if (req.method === 'POST' && url.pathname === '/api/logout') {
      const session = currentSession(req); if (session) { sessions.delete(session.sid); sessionsDirty = true; saveSessions(); }
      return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
    }
    if (req.method === 'GET' && url.pathname === '/api/messages') {
      const user = sessionUser(req);
      if (!user) return json(res, 401, { error: 'سجل الدخول أولاً.' });
      return json(res, 200, { ok: true, messages: userMessages(user), unread: unreadMessages(user) });
    }
    if (req.method === 'POST' && url.pathname === '/api/messages/read') {
      const user = sessionUser(req);
      if (!user) return json(res, 401, { error: 'سجل الدخول أولاً.' });
      let body = {};
      try { body = await readBody(req); } catch {}
      const id = String(body.id || '');
      const all = Boolean(body.all) || !id;
      let changed = 0;
      for (const message of userMessages(user)) {
        if (all || message.id === id) { if (!message.read) changed++; message.read = true; }
      }
      try { saveUsers(); } catch {}
      return json(res, 200, { ok: true, changed, unread: unreadMessages(user) });
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/broadcast') {
      if (!ADMIN_KEY) return json(res, 503, { error: 'البث يحتاج ضبط ADMIN_KEY في ملف .env' });
      if (req.headers['x-admin-key'] !== ADMIN_KEY) return json(res, 401, { error: 'مفتاح الإدارة غير صحيح.' });
      let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: e.message }); }
      const subject = String(body.subject || '').trim().slice(0, 120);
      const text = String(body.body || body.message || '').trim().slice(0, 4000);
      if (!subject || !text) return json(res, 400, { error: 'أدخل عنوان الرسالة ونصها.' });
      const recipients = Object.values(users);
      let mailSent = 0, telegramSent = 0;
      for (const user of recipients) {
        pushMessage(user, subject, text, 'broadcast');
        if (user.email && MAIL_FROM && (SMTP_HOST || RESEND_API_KEY || SENDGRID_API_KEY)) {
          try { if (await sendMail(user.email, subject, text)) mailSent++; } catch {}
        }
        if (user.telegramId && BOT_TOKEN) {
          try { await telegram('sendMessage', { chat_id: user.telegramId, text: `${subject}\n\n${text}` }); telegramSent++; } catch {}
        }
      }
      try { saveUsers(); } catch { return json(res, 500, { error: 'تمت الإضافة لكن تعذر حفظ الملف.' }); }
      return json(res, 200, { ok: true, recipients: recipients.length, mailSent, telegramSent });
    }
    if (req.method === 'POST' && url.pathname === '/api/activity') {
      const session = currentSession(req);
      if (!session) return json(res, 401, { error: 'سجل الدخول أولاً.' });
      let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: e.message }); }
      const allowed = new Set(['فتح التفاصيل', 'بدء الإعلان', 'أضاف للمفضلة', 'أزال من المفضلة', 'حفظ التقدم', 'فتح منصة مشاهدة', 'بدء المشاهدة', 'استئناف المشاهدة', 'تسجيل الدخول']);
      const action = String(body.action || '');
      const title = String(body.title || '').trim().slice(0, 120);
      if (!allowed.has(action) || !title) return json(res, 400, { error: 'نشاط غير صالح.' });
      if (!session.user?.telegramId) return json(res, 200, { ok: true, delivered: false });
      const progress = body.progress ? ` — التقدم ${Math.max(1, Math.min(99, Number(body.progress) || 1))}%` : '';
      try {
        await telegram('sendMessage', { chat_id: session.user.telegramId, text: `🎬 مرناه\n${action}: ${title}${progress}` });
        return json(res, 200, { ok: true, delivered: true });
      } catch (e) { return json(res, 502, { error: e.message }); }
    }
    return json(res, 404, { error: 'المسار غير موجود.' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return text(res, 405, 'Method not allowed');
  const file = safeStatic(url.pathname);
  if (!file) return text(res, 404, 'Not found');
  return serveFile(req, res, file);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`مرناه يعمل على http://127.0.0.1:${PORT}`);
  console.log(`TMDB proxy: ${TMDB_KEY ? 'ready' : 'missing key'} · Telegram OTP: ${BOT_TOKEN ? 'ready' : 'not configured (guest mode)'}`);
  if (BOT_TOKEN) pollBot();
});
