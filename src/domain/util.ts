import type { Format, FLine, PersonaCode, ContentStatus, PublishStatus, RunStatus, ItemStatus } from './types';

// cyrb53 – hash xác định cho content_hash trong bản demo (không phải bảo mật mật mã)
export function hash(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return n.toString(16).padStart(14, '0');
}
export const shortHash = (h: string) => h.slice(0, 8);

let counter = 0;
export function uid(prefix = 'id'): string {
  counter = (counter + 1) % 1e6;
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rnd}`;
}
export const requestId = () => 'req_' + Math.random().toString(36).slice(2, 10);

export function seeded(seedStr: string) {
  let s = parseInt(hash(seedStr).slice(0, 8), 16) || 1;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}
export function pick<T>(arr: T[], r: () => number): T { return arr[Math.floor(r() * arr.length) % arr.length]; }

export const TZ = 'Asia/Ho_Chi_Minh';
export function fmtDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const opts: Intl.DateTimeFormatOptions = { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit', hour12: false });
  return new Intl.DateTimeFormat('vi-VN', opts).format(d);
}
export function vnDateKey(d = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return p; // YYYY-MM-DD theo giờ VN
}
export function vnd(n: number | null | undefined): string {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return new Intl.NumberFormat('vi-VN').format(Math.round(n)) + '₫';
}
export function num(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || isNaN(n)) return 'N/A';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits }).format(n);
}
export function pct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !isFinite(n)) return 'N/A';
  return (n * 100).toFixed(digits).replace('.', ',') + '%';
}
export function ratio(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator === 0) return null;
  return numerator / denominator;
}
export function secToTc(s: number): string {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
export function srtTime(s: number): string {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60), ms = Math.round((s % 1) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}
export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
export function sanitizeFileName(s: string): string { return slugify(s) || 'file'; }
export function normalize(s: string): string { return s.toLowerCase().normalize('NFC'); }

export const FORMAT_LABEL: Record<Format, string> = {
  FACEBOOK_POST: 'Bài Facebook', SALES_POST: 'Bài bán hàng', STORY_POST: 'Storytelling', EDU_POST: 'Bài kiến thức',
  SEO_ARTICLE: 'Bài SEO', PRODUCT_DESC: 'Mô tả sản phẩm', ADS_COPY: 'Ads copy', EMAIL_ZALO: 'Email/Zalo',
  VIRAL_BUSINESS: 'Bài phân tích', TIKTOK_SCRIPT: 'Kịch bản TikTok', AFFILIATE_SCRIPT: 'Kịch bản Affiliate/KOC',
  UGC_SCRIPT: 'Kịch bản UGC', VIDEO_ADS_SCRIPT: 'Kịch bản video ads', DEMO_SCRIPT: 'Kịch bản demo SP',
  EDU_VIDEO: 'Video giáo dục', CAROUSEL: 'Carousel',
};
export const WRITING_FORMATS: Format[] = ['FACEBOOK_POST', 'VIRAL_BUSINESS', 'SALES_POST', 'STORY_POST', 'EDU_POST', 'SEO_ARTICLE', 'PRODUCT_DESC', 'ADS_COPY', 'EMAIL_ZALO'];
export const SCRIPT_FORMATS: Format[] = ['TIKTOK_SCRIPT', 'AFFILIATE_SCRIPT', 'UGC_SCRIPT', 'VIDEO_ADS_SCRIPT', 'DEMO_SCRIPT', 'EDU_VIDEO'];
export const isScript = (f: Format) => SCRIPT_FORMATS.includes(f);
export const FORMAT_CHANNEL: Record<Format, string> = {
  FACEBOOK_POST: 'Facebook', SALES_POST: 'Facebook', STORY_POST: 'Facebook', EDU_POST: 'Facebook', SEO_ARTICLE: 'Website',
  PRODUCT_DESC: 'Sàn TMĐT', ADS_COPY: 'Meta Ads', EMAIL_ZALO: 'Email/Zalo', VIRAL_BUSINESS: 'Facebook', TIKTOK_SCRIPT: 'TikTok',
  AFFILIATE_SCRIPT: 'TikTok', UGC_SCRIPT: 'TikTok', VIDEO_ADS_SCRIPT: 'Meta Ads', DEMO_SCRIPT: 'TikTok', EDU_VIDEO: 'YouTube', CAROUSEL: 'Instagram',
};
// Rate card DEMO (giả định) – VND / item, dùng để dự toán; không phải giá provider thật
export const RATE_CARD_DEMO: Record<Format, number> = {
  FACEBOOK_POST: 1500, SALES_POST: 1500, STORY_POST: 1800, EDU_POST: 2000, SEO_ARTICLE: 4000, PRODUCT_DESC: 1200,
  ADS_COPY: 1000, EMAIL_ZALO: 1000, VIRAL_BUSINESS: 2500, TIKTOK_SCRIPT: 2500, AFFILIATE_SCRIPT: 2500, UGC_SCRIPT: 2500,
  VIDEO_ADS_SCRIPT: 2500, DEMO_SCRIPT: 2500, EDU_VIDEO: 3000, CAROUSEL: 2000,
};
export const F_LABEL: Record<FLine, string> = { F1: 'F1 · Sẵn sàng từ lần đầu', F2: 'F2 · Chủ động cho ngày đến lớp', F3: 'F3 · Cả lớp cùng sẵn sàng' };
export const PERSONA_LABEL: Record<PersonaCode, string> = { A: 'Mẹ/phụ huynh', B: 'Teen', C: 'Thầy cô' };

export const CONTENT_STATUS_LABEL: Record<ContentStatus, string> = {
  DRAFT: 'Nháp', GENERATING: 'Đang sinh', QA_PENDING: 'Chờ QA', QA_FAILED: 'Bị chặn', QA_PASSED: 'QA đạt',
  REVIEW_PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', ARCHIVED: 'Lưu trữ',
};
export const PUBLISH_STATUS_LABEL: Record<PublishStatus, string> = {
  DRAFT_SCHEDULE: 'Lịch nháp', SCHEDULED: 'Đã lên lịch', PREFLIGHT: 'Preflight', MANUAL_PENDING: 'Chờ đăng thủ công',
  SENDING: 'Đang gửi', PUBLISHED_CONFIRMED: 'Đã đăng xác nhận', MANUAL_CONFIRMED: 'Đã đăng (thủ công)', FAILED: 'Lỗi',
  UNKNOWN: 'Chưa xác minh', CANCELLED: 'Đã hủy',
};
export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  PLANNED: 'Kế hoạch', QUEUED: 'Đợi', RUNNING: 'Đang chạy', SUCCEEDED: 'Thành công', PARTIAL: 'Một phần', FAILED: 'Lỗi', CANCELLED: 'Hủy', PAUSED: 'Tạm dừng',
};
export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = {
  QUEUED: 'Đợi', RUNNING: 'Đang chạy', QA: 'Kiểm duyệt', SUCCEEDED: 'Thành công', FAILED: 'Lỗi', PAUSED: 'Tạm dừng', CANCELLED: 'Hủy',
};
export function download(name: string, content: BlobPart, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function toCsv(rows: (string | number | null)[][]): string {
  return '\uFEFF' + rows.map(r => r.map(c => {
    const s = c === null || c === undefined ? '' : String(c);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
}
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cur = ''; let q = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}
// PII redaction (FR-026/047; SRS 03)
export function redactPII(s: string): { text: string; count: number } {
  let count = 0;
  const rep = (re: RegExp, label: string) => { s = s.replace(re, () => { count++; return label; }); };
  rep(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email đã ẩn]');
  rep(/(\+?84|0)(\s?\d){8,10}/g, '[SĐT đã ẩn]');
  rep(/@[a-zA-Z0-9_.]{3,30}/g, '[handle đã ẩn]');
  rep(/\b\d{1,2}\s?(tuổi)\b/gi, '[tuổi đã ẩn]');
  rep(/\b(lớp|lop)\s?\d{1,2}[a-zA-Z]?\d?\b/gi, '[lớp đã ẩn]');
  return { text: s, count };
}
// SSRF guard cho URL nguồn (SRS 06)
export function validateSourceUrl(u: string): { ok: boolean; reason?: string } {
  let url: URL;
  try { url = new URL(u); } catch { return { ok: false, reason: 'URL không hợp lệ' }; }
  if (!/^https?:$/.test(url.protocol)) return { ok: false, reason: 'Chỉ chấp nhận http/https' };
  const h = url.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h === '169.254.169.254' || h === 'metadata.google.internal') return { ok: false, reason: 'Chặn địa chỉ nội bộ/metadata (SSRF)' };
  if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|169\.254\.)/.test(h) || h === '[::1]') return { ok: false, reason: 'Chặn dải IP nội bộ (SSRF)' };
  if (/(login|signin|account|auth)/.test(url.pathname)) return { ok: false, reason: 'Nguồn cần đăng nhập – hãy tải file được phép thay vì truy cập vượt quyền' };
  return { ok: true };
}
export const ALLOWED_UPLOAD = { ext: ['csv', 'xlsx', 'txt', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'mp4', 'mp3', 'wav', 'srt', 'vtt', 'md'], maxBytes: 50 * 1024 * 1024 };
export function validateUpload(name: string, size: number, head?: Uint8Array): { ok: boolean; reason?: string } {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_UPLOAD.ext.includes(ext)) return { ok: false, reason: `Định dạng .${ext} không nằm trong allowlist` };
  if (size > ALLOWED_UPLOAD.maxBytes) return { ok: false, reason: 'Vượt dung lượng tối đa 50 MB' };
  if (head && head.length >= 4) {
    const sig = Array.from(head.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join('');
    const text = new TextDecoder().decode(head.slice(0, 64)).toLowerCase();
    if (text.includes('<script') || text.includes('<html') || text.includes('<!doctype')) return { ok: false, reason: 'Phát hiện HTML/script trong file – bị cách ly' };
    if (sig.startsWith('504b0304') && !['xlsx'].includes(ext)) return { ok: false, reason: 'File nén ZIP không được phép ở đây' };
    if (sig.startsWith('4d5a')) return { ok: false, reason: 'File thực thi bị chặn' };
    if (ext === 'pdf' && !sig.startsWith('25504446')) return { ok: false, reason: 'Magic bytes không khớp PDF' };
    if (ext === 'png' && !sig.startsWith('89504e47')) return { ok: false, reason: 'Magic bytes không khớp PNG' };
  }
  return { ok: true };
}
