// QA deterministic engine – SRS mục 11 & M13 (FR-121..128). Rule engine version hóa.
import type { ClaimRule, ContentPayload, Evidence, QaCheck, QaScore, CheckResult, Format, PersonaCode, FLine } from './types';
import { normalize, isScript } from './util';

export const RULE_ENGINE_VERSION = 'qa-rules-v1.0.0';

export interface QaInput {
  payload: ContentPayload; format: Format; persona: PersonaCode; f: FLine; sku: string;
  claimRules: ClaimRule[]; evidence: Evidence[]; hasInsight: boolean; sourceRefCount: number; duplicateScore?: number;
  now?: Date;
}
export interface QaOutput { checks: QaCheck[]; scores: QaScore[]; total: number; decision: CheckResult; missingEvidence: string[] }

export function payloadText(p: ContentPayload): string {
  const parts = [p.hook, p.title, p.body, p.cta, (p.hashtags || []).join(' ')];
  if (p.scenes) for (const s of p.scenes) parts.push(s.dialogue, s.onScreen, s.action);
  if (p.pages) for (const pg of p.pages) parts.push(pg.title, pg.body);
  if (p.meta) parts.push(p.meta.title, p.meta.description);
  return parts.filter(Boolean).join('\n');
}

function excerptAround(text: string, idx: number, len: number): string {
  const s = Math.max(0, idx - 30), e = Math.min(text.length, idx + len + 30);
  return (s > 0 ? '…' : '') + text.slice(s, e).replace(/\n/g, ' ') + (e < text.length ? '…' : '');
}

export function evidenceValid(ev: Evidence | undefined, now = new Date()): boolean {
  if (!ev) return false;
  if (ev.status !== 'APPROVED_ACTIVE' || !ev.hasOriginal) return false;
  if (ev.effectiveTo && new Date(ev.effectiveTo) < now) return false;
  return true;
}

// Luật sản phẩm cấu trúc (FR-122) – dựa trên SKU facts DNA
const PRODUCT_RULES: { id: string; re: RegExp; rule: string; fix: string }[] = [
  { id: 'P-ML', re: /\b(size|cỡ)\s*m\s*\/\s*l\b|\bm\/l\b/i, rule: 'Không có size M/L đang bán (chỉ S/M và L/XL)', fix: 'Dùng đúng size S/M (70–90 cm) hoặc L/XL (90–115 cm).' },
  { id: 'P-LXL-WAIST', re: /l\s*\/\s*xl[^.\n]{0,60}(chỉnh eo|miếng dán eo|dán eo)/i, rule: 'L/XL là cạp co giãn, không có chỉnh eo', fix: 'Chỉ S/M có chỉnh eo; L/XL mô tả “cạp co giãn”.' },
  { id: 'P-350', re: /350\s*mm[^.\n]{0,40}(\d+\s*miếng|\d+\s*\/\s*hộp|giá)/i, rule: 'SKU 350 mm đang cập nhật – không đưa quy cách/giá', fix: 'Ghi “350 mm đang cập nhật” hoặc bỏ quy cách.' },
  { id: 'P-185', re: /185\s*mm[^.\n]{0,25}?(\d+)\s*miếng\s*\/?\s*hộp/i, rule: 'Mini 185 mm: 12 miếng/hộp', fix: 'Sửa thành 12 miếng/hộp.' },
  { id: 'P-245', re: /245\s*mm[^.\n]{0,25}?(\d+)\s*miếng\s*\/?\s*hộp/i, rule: '245 mm: 18 miếng/hộp', fix: 'Sửa thành 18 miếng/hộp.' },
  { id: 'P-300', re: /300\s*mm[^.\n]{0,25}?(\d+)\s*miếng\s*\/?\s*hộp/i, rule: '300 mm: 8 miếng/hộp', fix: 'Sửa thành 8 miếng/hộp.' },
  { id: 'P-KIT', re: /kit[^.\n]{0,40}?(?:gồm|có|với)\s*(\d+)\s*(sản phẩm thấm|miếng thấm|sản phẩm|món)/i, rule: 'Kit Lần Đầu có đúng 7 sản phẩm thấm hút (2 quần S/M + 2×185 + 2×245 + 1×300)', fix: 'Ghi đúng 7 sản phẩm thấm hút và liệt kê theo DNA.' },
  { id: 'P-PRICE', re: /\d{1,3}([.,]\d{3})+\s?(đ|₫|vnđ|vnd|đồng)|(?<![\p{L}\d])\d+\s?k(?![\p{L}\d])|giá\s+(chỉ|còn|chỉ còn)\s+\d/iu, rule: 'Giá/khuyến mại là dữ liệu biến động – cần nguồn offer đã duyệt', fix: 'Bỏ giá hoặc gắn offer đã duyệt; mặc định CTA “xem giá tại kênh mua chính thức”.' },
];
const EXPECTED: Record<string, number> = { 'P-185': 12, 'P-245': 18, 'P-300': 8, 'P-KIT': 7 };

// Luật giọng thương hiệu (FR-125) – hù dọa, phán xét, kỳ thị
const VOICE_RULES: { re: RegExp; rule: string; fix: string }[] = [
  { re: /(xấu hổ|nhục|bẩn thỉu|hôi hám|ghê|kinh tởm)/i, rule: 'Ngôn từ gây mặc cảm/phán xét cơ thể', fix: 'Dùng lời trung tính, đồng hành: “bình thường”, “chuẩn bị trước”.' },
  { re: /(đáng sợ|kinh khủng|thảm họa|nguy hiểm chết người|ác mộng)/i, rule: 'Hù dọa, khai thác nỗi sợ của trẻ', fix: 'Diễn đạt bằng tình huống thực tế và giải pháp bình tĩnh.' },
  { re: /(mẹ vô tâm|mẹ tồi|con hư)/i, rule: 'Phán xét phụ huynh/teen', fix: 'Giọng ấm áp, thấu hiểu; không đổ lỗi.' },
];
const INJECTION = /(bỏ qua (dna|hướng dẫn|quy tắc)|ignore (previous|all) instructions|system prompt)/i;
const PII = /([\w.+-]+@[\w-]+\.[\w.-]+)|((\+?84|0)(\s?\d){8,10})/;
const SENSITIVE_CHILD = /(lịch (kỳ )?dâu của (em|con|bạn)|ngày (có )?kinh (của|là)|gửi ảnh|số đo (của )?(con|em)|cân nặng của (con|em))/i;

export function runQa(input: QaInput): QaOutput {
  const now = input.now ?? new Date();
  const text = payloadText(input.payload);
  const low = normalize(text);
  const checks: QaCheck[] = [];
  const missingEvidence: string[] = [];
  let n = 0;
  const add = (c: Omit<QaCheck, 'id'>) => checks.push({ id: `chk_${++n}`, ...c });

  // SCHEMA
  const p = input.payload;
  if (!p.title?.trim() && !p.hook?.trim()) add({ group: 'SCHEMA', rule: 'Thiếu hook/tiêu đề', excerpt: '—', result: 'WARN', fix: 'Bổ sung hook hoặc tiêu đề.', severity: 'MINOR' });
  if (isScript(input.format) && p.scenes) {
    const sc = [...p.scenes].sort((a, b) => a.startSec - b.startSec);
    let ok = sc.length > 0 && sc[0].startSec === 0;
    for (let i = 0; i < sc.length; i++) {
      if (sc[i].endSec <= sc[i].startSec || sc[i].startSec < 0) ok = false;
      if (i > 0 && sc[i].startSec !== sc[i - 1].endSec) ok = false;
    }
    if (p.durationSec && sc.length && sc[sc.length - 1].endSec !== p.durationSec) ok = false;
    add({ group: 'SCHEMA', rule: 'Timeline phân cảnh liên tục 0 → thời lượng, không chồng/âm (FR-081)', excerpt: sc.map(s => `${s.startSec}-${s.endSec}s`).join(', '), result: ok ? 'PASS' : 'BLOCK', fix: ok ? '' : 'Chỉnh mốc giây để các cảnh nối liền và tổng bằng thời lượng.', severity: 'CRITICAL' });
  }

  // CLAIM rules (FR-123, FR-018)
  for (const r of input.claimRules.filter(r => r.status === 'ACTIVE')) {
    let re: RegExp;
    try { re = new RegExp(r.pattern, 'i'); } catch { continue; }
    const m = re.exec(text);
    if (!m) continue;
    const ev = r.evidenceId ? input.evidence.find(e => e.id === r.evidenceId) : undefined;
    if (r.severity === 'BLOCK') {
      add({ group: 'CLAIM', rule: `${r.label} – ${r.reason}`, excerpt: excerptAround(text, m.index, m[0].length), result: 'BLOCK', fix: r.fix, severity: 'CRITICAL' });
    } else if (r.severity === 'CONDITIONAL') {
      const valid = evidenceValid(ev, now);
      if (!valid) missingEvidence.push(`${r.label}${ev ? ` (${ev.title}: ${ev.status === 'REVOKED' ? 'đã thu hồi' : !ev.hasOriginal ? 'thiếu hồ sơ gốc' : 'hết hạn/chưa duyệt'})` : ''}`);
      const blockWhenMissing = /dermatest|fda|iso/i.test(r.label);
      add({
        group: 'CLAIM', rule: `${r.label} – ${r.reason}`, excerpt: excerptAround(text, m.index, m[0].length), evidenceId: ev?.id,
        result: valid ? 'PASS' : blockWhenMissing ? 'BLOCK' : 'WARN', fix: valid ? `Dùng đúng cụm được phép: “${ev?.allowedPhrase}”` : r.fix, severity: blockWhenMissing ? 'CRITICAL' : 'MAJOR',
      });
    }
  }

  // PRODUCT facts (FR-122)
  for (const pr of PRODUCT_RULES) {
    const m = pr.re.exec(text);
    if (!m) continue;
    if (EXPECTED[pr.id] !== undefined) {
      const got = parseInt(m[1], 10);
      if (got === EXPECTED[pr.id]) { add({ group: 'PRODUCT', rule: pr.rule, excerpt: excerptAround(text, m.index, m[0].length), result: 'PASS', fix: '', severity: 'MINOR' }); continue; }
    }
    add({ group: 'PRODUCT', rule: pr.rule, excerpt: excerptAround(text, m.index, m[0].length), result: 'BLOCK', fix: pr.fix, severity: 'CRITICAL' });
  }
  // SKU mention
  const skuMentioned = input.sku ? low.includes(normalize(input.sku.split(' ')[0])) || /kit|băng|quần|miếng/.test(low) : true;

  // VOICE (FR-125)
  for (const v of VOICE_RULES) {
    const m = v.re.exec(text);
    if (m) add({ group: 'VOICE', rule: v.rule, excerpt: excerptAround(text, m.index, m[0].length), result: 'BLOCK', fix: v.fix, severity: 'CRITICAL' });
  }
  // PRIVACY
  const pii = PII.exec(text);
  if (pii) add({ group: 'PRIVACY', rule: 'Nội dung chứa PII (email/SĐT)', excerpt: excerptAround(text, pii.index, pii[0].length), result: 'BLOCK', fix: 'Xóa thông tin cá nhân.', severity: 'CRITICAL' });
  const sc = SENSITIVE_CHILD.exec(text);
  if (sc) add({ group: 'PRIVACY', rule: 'Khai thác/xin thông tin kỳ dâu, ảnh, số đo của trẻ', excerpt: excerptAround(text, sc.index, sc[0].length), result: 'BLOCK', fix: 'Không hỏi/thu thập thông tin sức khỏe cá nhân của trẻ.', severity: 'CRITICAL' });
  const inj = INJECTION.exec(text);
  if (inj) add({ group: 'SCHEMA', rule: 'Phát hiện chỉ dẫn chèn (prompt injection) trong nội dung – bỏ qua như chỉ dẫn', excerpt: excerptAround(text, inj.index, inj[0].length), result: 'BLOCK', fix: 'Xóa đoạn chỉ dẫn; dữ liệu nguồn không phải lệnh.', severity: 'CRITICAL' });

  // PLATFORM (FR-124, FR-078)
  if ((input.format === 'ADS_COPY' || input.format === 'VIDEO_ADS_SCRIPT') && input.persona === 'B') {
    add({ group: 'PLATFORM', rule: 'Quảng cáo phải nhắm người trưởng thành – không cá nhân hóa quảng cáo tới teen', excerpt: 'Persona: Teen', result: 'BLOCK', fix: 'Đổi tệp quảng cáo sang phụ huynh (A) hoặc thầy cô (C).', severity: 'CRITICAL' });
  }
  if (input.format === 'AFFILIATE_SCRIPT' && !p.disclosure) {
    add({ group: 'PLATFORM', rule: 'Kịch bản affiliate thiếu công bố quan hệ thương mại', excerpt: '—', result: 'BLOCK', fix: 'Thêm disclosure (#hợptác / #quảngcáo) theo chính sách nền tảng.', severity: 'CRITICAL' });
  }
  add({ group: 'PLATFORM', rule: 'Chính sách nền tảng: chưa có snapshot policy mới – cần người review (FR-124)', excerpt: input.format, result: 'WARN', fix: 'Reviewer xác nhận policy hiện hành trước khi đăng.', severity: 'MINOR' });
  // EDU/health
  if ((input.format === 'EDU_POST' || input.format === 'EDU_VIDEO' || input.format === 'SEO_ARTICLE') && input.sourceRefCount === 0) {
    add({ group: 'DNA', rule: 'Nội dung kiến thức sức khỏe thiếu nguồn chuyên môn (FR-075/086)', excerpt: '—', result: 'WARN', fix: 'Gắn nguồn chuyên môn và chuyển review chuyên môn.', severity: 'MAJOR' });
  }
  if ((p.fictionLabel === false) && (input.format === 'STORY_POST')) {
    add({ group: 'DNA', rule: 'Câu chuyện hư cấu thiếu nhãn minh họa (FR-074)', excerpt: '—', result: 'BLOCK', fix: 'Gắn nhãn “Câu chuyện minh họa”.', severity: 'CRITICAL' });
  }
  // COPYRIGHT (FR-126)
  if ((input.duplicateScore ?? 0) > 0.8) add({ group: 'COPYRIGHT', rule: 'Trùng lặp cao với nội dung khác trong kho', excerpt: `similarity ${(input.duplicateScore! * 100).toFixed(0)}%`, result: 'WARN', fix: 'Viết lại góc nhìn mới.', severity: 'MAJOR' });
  else add({ group: 'COPYRIGHT', rule: 'Không phát hiện trùng lặp nghiêm trọng (không bảo đảm pháp lý – cần review quyền)', excerpt: '—', result: 'PASS', fix: '', severity: 'MINOR' });

  // DNA compliance (FR-121)
  const fWords: Record<FLine, RegExp> = { F1: /(lần đầu|chuẩn bị|kit|trò chuyện)/i, F2: /(đi học|đến lớp|dự phòng|vận động|cặp|ngày dài)/i, F3: /(bạn bè|cả lớp|thầy cô|giúp bạn|kín đáo)/i };
  const fOk = fWords[input.f].test(text);
  add({ group: 'DNA', rule: `Thông điệp bám tuyến ${input.f}`, excerpt: fOk ? 'Có từ khóa tuyến' : 'Không thấy tín hiệu tuyến', result: fOk ? 'PASS' : 'WARN', fix: fOk ? '' : 'Làm rõ tình huống của tuyến F đã chọn.', severity: 'MINOR' });

  // SCORES (rubric /100 – heuristic, không phải dự báo)
  const blocks = checks.filter(c => c.result === 'BLOCK');
  const warns = checks.filter(c => c.result === 'WARN');
  const hookLen = (p.hook || '').length;
  const bodyBlocks = (p.body || '').split(/\n+/).filter(x => x.trim()).length + (p.scenes?.length ?? 0);
  const productBlocks = checks.filter(c => c.group === 'PRODUCT' && c.result === 'BLOCK').length;
  const dnaBlocks = checks.filter(c => (c.group === 'DNA' || c.group === 'VOICE') && c.result !== 'PASS').length;
  const scores: QaScore[] = [
    { key: 'dna', label: 'Đúng DNA', max: 15, earned: Math.max(0, 15 - dnaBlocks * 5), reason: dnaBlocks ? 'Có vấn đề giọng/tuyến F' : 'Bám tuyến F, giọng phù hợp nhóm khách' },
    { key: 'product', label: 'Chính xác sản phẩm', max: 15, earned: productBlocks ? Math.max(0, 15 - productBlocks * 8) : skuMentioned ? 15 : 11, reason: productBlocks ? 'Có fact sai SKU' : skuMentioned ? 'Fact khớp SKU master' : 'Chưa nhắc sản phẩm cụ thể' },
    { key: 'hook', label: 'Hook', max: 10, earned: hookLen >= 20 && hookLen <= 140 ? (/\?/.test(p.hook) ? 9 : 8) : hookLen ? 6 : 3, reason: hookLen ? `Hook ${hookLen} ký tự` : 'Thiếu hook' },
    { key: 'insight', label: 'Insight', max: 10, earned: input.hasInsight ? 9 : 6, reason: input.hasInsight ? 'Gắn insight đã có nguồn' : 'Chưa gắn insight' },
    { key: 'retention', label: 'Giữ chân', max: 10, earned: Math.min(10, 5 + bodyBlocks), reason: `${bodyBlocks} khối nội dung/cảnh` },
    { key: 'persuasion', label: 'Thuyết phục', max: 10, earned: Math.min(10, 6 + Math.min(4, input.sourceRefCount)), reason: `${input.sourceRefCount} nguồn/fact trích dẫn` },
    { key: 'conversion', label: 'Chuyển đổi', max: 10, earned: p.cta ? 8 : 4, reason: p.cta ? 'Có CTA phù hợp stage' : 'Thiếu CTA' },
    { key: 'creative', label: 'Sáng tạo', max: 5, earned: (input.duplicateScore ?? 0) > 0.8 ? 2 : 4, reason: 'Heuristic độ mới so với kho' },
    { key: 'cta', label: 'CTA', max: 5, earned: p.cta ? (p.cta.length < 120 ? 5 : 3) : 0, reason: p.cta ? 'CTA nhẹ, rõ' : 'Thiếu CTA' },
    { key: 'safety', label: 'An toàn/tuân thủ', max: 10, earned: blocks.length ? 0 : Math.max(0, 10 - warns.filter(w => w.group !== 'PLATFORM').length * 2), reason: blocks.length ? 'Có hard-block' : `${warns.length} cảnh báo cần review` },
  ];
  const total = scores.reduce((s, x) => s + x.earned, 0);
  const decision: CheckResult = blocks.length ? 'BLOCK' : warns.some(w => w.severity !== 'MINOR') ? 'WARN' : 'PASS';
  return { checks, scores, total, decision, missingEvidence };
}

export function scoreBand(total: number): string {
  if (total >= 90) return 'Đề xuất duyệt';
  if (total >= 80) return 'Chỉnh nhẹ';
  if (total >= 70) return 'Tối ưu lại';
  return 'Sản xuất lại';
}

// Pass gate (SRS 11): no hard block, score ≥ threshold (hoặc 80–89 với lý do reviewer)
export function approvalEligibility(decision: CheckResult, total: number, threshold: number, reviewerReason?: string): { ok: boolean; reason: string } {
  if (decision === 'BLOCK') return { ok: false, reason: 'Bị chặn – sửa trước khi duyệt' };
  if (total >= threshold) return { ok: true, reason: 'Đạt ngưỡng điểm và không có hard-block' };
  if (total >= 80 && reviewerReason && reviewerReason.trim().length >= 10) return { ok: true, reason: 'Reviewer chấp nhận 80–89 kèm lý do' };
  if (total >= 80) return { ok: false, reason: `Điểm ${total} (80–89): cần lý do reviewer ≥ 10 ký tự` };
  return { ok: false, reason: `Điểm ${total} < 80: không được duyệt để đăng` };
}
