// Store + domain services (chạy trong trình duyệt ở chế độ DEMO). Mỗi action kiểm tra quyền, state, invariant và ghi audit.
import { useSyncExternalStore } from 'react';
import type { DB, Role, ContentItem, ContentVersion, Format, FLine, PersonaCode, QaReport, Run, JobItem, Brief, Publication, MetricRow, Notification, AuditEvent, Task, DnaVersion, Evidence, Insight, SkillVersion, Experiment, Idea, HookItem, ExportJob, MediaAsset, Campaign, DecodeRun } from './types';
import { createSeed, SCHEMA_VERSION } from './seed';
import { hash, uid, requestId, vnDateKey, RATE_CARD_DEMO, FORMAT_CHANNEL, isScript, ratio } from './util';
import { generateContent, generateIdeas, scoreIdea, similarity, generateHooks, decode, extractFormula, answerFromDna, PROVIDER } from './ai';
import { runQa, RULE_ENGINE_VERSION, approvalEligibility, payloadText, evidenceValid } from './qa';

const KEY = 'teenie-cf-db-v' + SCHEMA_VERSION;
let db: DB = load();
let version = 0;
const listeners = new Set<() => void>();

function load(): DB {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) { const parsed = JSON.parse(raw) as DB; if (parsed.schemaVersion === SCHEMA_VERSION) return parsed; }
  } catch { /* ignore */ }
  return createSeed();
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota */ } }
function emit() { version++; persist(); listeners.forEach(l => l()); }
export function getDB(): DB { return db; }
export function setDBForTest(d: DB) { db = d; }
export function useDB(): DB {
  useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => version);
  return db;
}
export function resetDemo() { db = createSeed(); emit(); }
export function mutate(fn: (d: DB) => void) { fn(db); emit(); }

export class DomainError extends Error {
  constructor(public code: string, message: string, public httpStatus = 422) { super(message); }
}
const nowIso = () => new Date().toISOString();
const actorName = () => db.members.find(m => m.role === db.currentRole)?.name ?? ({ OWNER: 'Chủ workspace', EDITOR: 'Biên tập viên', REVIEWER: 'Reviewer', ANALYST: 'Analyst', VIEWER: 'Viewer' } as Record<Role, string>)[db.currentRole];

// ---------- Phân quyền (SRS 06) ----------
export type Perm = 'edit' | 'run' | 'approve' | 'admin' | 'budget' | 'integrations' | 'analytics' | 'publish' | 'evidence';
const PERMS: Record<Role, Perm[]> = {
  OWNER: ['edit', 'run', 'approve', 'admin', 'budget', 'integrations', 'analytics', 'publish', 'evidence'],
  EDITOR: ['edit', 'run'],
  REVIEWER: ['approve', 'evidence'],
  ANALYST: ['analytics'],
  VIEWER: [],
};
export const can = (p: Perm, role: Role = db.currentRole) => PERMS[role].includes(p);
export const ROLE_LABEL: Record<Role, string> = { OWNER: 'Chủ (Owner)', EDITOR: 'Biên tập', REVIEWER: 'Reviewer', ANALYST: 'Analyst', VIEWER: 'Viewer' };
export function permReason(p: Perm): string { return `Vai trò ${ROLE_LABEL[db.currentRole]} không có quyền “${p}” – liên hệ Owner`; }
function require(p: Perm, action: string, entity = '—', id = '—') {
  if (!can(p)) { audit(action, entity, id, 'DENIED', '—', permReason(p)); emit(); throw new DomainError('FORBIDDEN', permReason(p), 403); }
}
export function setRole(r: Role) { db.currentRole = r; audit('SWITCH_ROLE_DEMO', 'session', r, 'OK'); emit(); }

// ---------- Audit / notify ----------
export function audit(action: string, entity: string, entityId: string, result: AuditEvent['result'] = 'OK', before?: string, after?: string) {
  db.audit.unshift({ id: uid('au'), at: nowIso(), actor: actorName(), action, entity, entityId, requestId: requestId(), result, before, after });
}
export function notify(eventId: string, severity: Notification['severity'], title: string, body: string, link: string, roles: Role[] = ['OWNER', 'EDITOR', 'REVIEWER']) {
  if (db.notifications.some(n => n.eventId === eventId)) return; // dedup theo event (FR-008)
  db.notifications.unshift({ id: uid('nt'), eventId, severity, title, body, link, read: false, at: nowIso(), roles });
}
export function markRead(ids: string[]) { db.notifications.forEach(n => { if (ids.includes(n.id)) n.read = true; }); emit(); }

// ---------- DNA ----------
export const activeDna = (): DnaVersion | undefined => db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE');
export function createDnaDraft(reason: string): DnaVersion {
  require('edit', 'CREATE_DNA_DRAFT', 'dna_version');
  const base = activeDna();
  const facts = Object.fromEntries(db.facts.filter(f => f.status === 'VERIFIED').map(f => [f.id, f.value]));
  const chunks = base ? base.chunks.map(c => ({ ...c })) : [];
  for (const d of db.dnaDocs.filter(d => d.status === 'APPROVED_ACTIVE' || d.status === 'DRAFT')) {
    if (!chunks.some(c => c.docId === d.id)) chunks.push({ id: uid('ch'), docId: d.id, text: d.body.slice(0, 300), tags: d.title.toLowerCase().split(/\s+/) });
  }
  const v: DnaVersion = { id: uid('dna'), versionNo: Math.max(0, ...db.dnaVersions.map(x => x.versionNo)) + 1, status: 'DRAFT', reason, facts, chunks, hash: hash(JSON.stringify({ facts, chunks })), reviewedBy: null, reviewedAt: null, createdAt: nowIso() };
  db.dnaVersions.unshift(v); audit('CREATE_DNA_DRAFT', 'dna_version', `V${v.versionNo}`); emit(); return v;
}
export function submitDna(id: string) {
  require('edit', 'SUBMIT_DNA', 'dna_version', id);
  const v = db.dnaVersions.find(x => x.id === id); if (!v || v.status !== 'DRAFT') throw new DomainError('INVALID_STATE', 'Chỉ bản DRAFT mới gửi duyệt được', 409);
  v.status = 'REVIEW_PENDING'; audit('SUBMIT_DNA', 'dna_version', `V${v.versionNo}`, 'OK', 'DRAFT', 'REVIEW_PENDING'); emit();
}
export function activateDna(id: string) {
  require('approve', 'ACTIVATE_DNA', 'dna_version', id);
  const v = db.dnaVersions.find(x => x.id === id); if (!v) throw new DomainError('NOT_FOUND', 'Không tìm thấy phiên bản', 404);
  if (v.status !== 'REVIEW_PENDING') throw new DomainError('INVALID_STATE', 'Cần gửi duyệt (REVIEW_PENDING) trước khi kích hoạt', 409);
  db.dnaVersions.forEach(x => { if (x.status === 'APPROVED_ACTIVE') x.status = 'RETIRED'; }); // đúng 1 active (FR-019)
  v.status = 'APPROVED_ACTIVE'; v.reviewedBy = actorName(); v.reviewedAt = nowIso();
  audit('ACTIVATE_DNA', 'dna_version', `V${v.versionNo}`, 'OK', 'REVIEW_PENDING', 'APPROVED_ACTIVE');
  notify('dna-activate-' + v.id, 'INFO', `DNA V${v.versionNo} đã kích hoạt`, 'Các approval dựa trên DNA cũ cần kiểm tra lại trước khi xuất bản.', '/dna/versions'); emit();
}
export function rollbackDna(fromId: string, reason: string) {
  require('approve', 'ROLLBACK_DNA', 'dna_version', fromId);
  if (!reason.trim()) throw new DomainError('VALIDATION', 'Cần lý do khôi phục', 400);
  const src = db.dnaVersions.find(x => x.id === fromId); if (!src) throw new DomainError('NOT_FOUND', 'Không tìm thấy', 404);
  const v: DnaVersion = { ...structuredClone(src), id: uid('dna'), versionNo: Math.max(...db.dnaVersions.map(x => x.versionNo)) + 1, status: 'REVIEW_PENDING', reason: `Khôi phục từ V${src.versionNo}: ${reason}`, reviewedBy: null, reviewedAt: null, createdAt: nowIso() };
  db.dnaVersions.unshift(v); audit('ROLLBACK_DNA_AS_NEW', 'dna_version', `V${v.versionNo}`, 'OK', `V${src.versionNo}`, 'REVIEW_PENDING'); emit(); return v;
}

// ---------- Evidence & claims ----------
export function revokeEvidence(id: string, reason: string): number {
  require('evidence', 'REVOKE_EVIDENCE', 'evidence', id);
  if (reason.trim().length < 5) throw new DomainError('VALIDATION', 'Lý do thu hồi bắt buộc (≥ 5 ký tự)', 400);
  const ev = db.evidence.find(e => e.id === id); if (!ev) throw new DomainError('NOT_FOUND', 'Không tìm thấy', 404);
  ev.status = 'REVOKED'; ev.revokeReason = reason;
  const affected = affectedApprovals(id);
  audit('REVOKE_EVIDENCE', 'evidence', ev.title, 'OK', 'ACTIVE', 'REVOKED');
  notify('ev-revoke-' + id + Date.now(), 'WARNING', `Thu hồi bằng chứng: ${ev.title}`, `${affected.length} phiên bản đã duyệt bị ảnh hưởng – preflight sẽ chặn.`, '/dna/evidence'); emit();
  return affected.length;
}
export function affectedApprovals(evidenceId: string) {
  return db.approvals.filter(a => !a.revokedAt && a.decision === 'APPROVED' && db.qa.find(q => q.id === a.qaReportId)?.checks.some(c => c.evidenceId === evidenceId && c.result === 'PASS'));
}
export function reviewEvidence(id: string, approve: boolean, hasOriginal: boolean, effectiveTo: string | null) {
  require('evidence', 'REVIEW_EVIDENCE', 'evidence', id);
  const ev = db.evidence.find(e => e.id === id)!;
  if (approve && !hasOriginal) throw new DomainError('EVIDENCE_ORIGINAL_REQUIRED', 'Thiếu hồ sơ gốc → giữ NEEDS_REVIEW, không thể duyệt (FR-018)', 422);
  ev.hasOriginal = hasOriginal; ev.effectiveTo = effectiveTo; ev.status = approve ? 'APPROVED_ACTIVE' : 'NEEDS_REVIEW'; ev.reviewer = actorName();
  audit('REVIEW_EVIDENCE', 'evidence', ev.title, 'OK', undefined, ev.status); emit();
}
export function addEvidence(e: Omit<Evidence, 'id' | 'status'>) {
  require('evidence', 'ADD_EVIDENCE', 'evidence');
  if (/nhà máy/i.test(e.scopeSku) === false && /iso|fda/i.test(e.title) && e.holder.toLowerCase().includes('nhà máy')) {
    throw new DomainError('SCOPE_MISMATCH', 'Không gán chứng nhận nhà máy cho SKU (FR-017)', 422);
  }
  db.evidence.unshift({ ...e, id: uid('ev'), status: e.hasOriginal ? 'REVIEW_PENDING' : 'NEEDS_REVIEW' }); audit('ADD_EVIDENCE', 'evidence', e.title); emit();
}

// ---------- Content & QA ----------
export function itemOf(versionId: string) { const v = db.versions.find(x => x.id === versionId); return v ? db.items.find(i => i.id === v.itemId) : undefined; }
export function versionsOf(itemId: string) { return db.versions.filter(v => v.itemId === itemId).sort((a, b) => b.versionNo - a.versionNo); }
export function latestQa(versionId: string): QaReport | undefined { return db.qa.filter(q => q.versionId === versionId).sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt))[0]; }
export function activeApproval(versionId: string) { return db.approvals.find(a => a.versionId === versionId && a.decision === 'APPROVED' && !a.revokedAt); }

export function approvalState(versionId: string): { approved: boolean; stale: boolean; reasons: string[] } {
  const ap = activeApproval(versionId); const v = db.versions.find(x => x.id === versionId);
  if (!ap || !v) return { approved: false, stale: false, reasons: [] };
  const reasons: string[] = [];
  if (ap.versionHash !== v.hash) reasons.push('Hash phiên bản đã thay đổi');
  const qa = db.qa.find(q => q.id === ap.qaReportId);
  for (const c of qa?.checks ?? []) if (c.evidenceId && c.result === 'PASS') { const ev = db.evidence.find(e => e.id === c.evidenceId); if (!evidenceValid(ev)) reasons.push(`Bằng chứng “${ev?.title}” không còn hiệu lực`); }
  const dna = activeDna(); if (dna && dna.id !== v.dnaVersionId) reasons.push(`DNA active đã đổi (V${dna.versionNo}) – cần kiểm tra lại fact`);
  const item = db.items.find(i => i.id === v.itemId);
  if (item?.derivedFrom) { const src = db.items.find(i => i.id === item.derivedFrom); if (src?.archived) reasons.push('Nguồn phái sinh đã bị thu hồi/lưu trữ'); }
  return { approved: true, stale: reasons.length > 0, reasons };
}

function dupScore(text: string, excludeItemId: string) {
  const others = db.items.filter(i => i.id !== excludeItemId && !i.archived).map(i => { const v = db.versions.find(x => x.id === i.currentVersionId); return v ? (v.payload.hook + ' ' + v.payload.title) : ''; });
  return similarity(text, others).score;
}
export function runQaFor(versionId: string): QaReport {
  const v = db.versions.find(x => x.id === versionId); if (!v) throw new DomainError('NOT_FOUND', 'Không tìm thấy phiên bản', 404);
  const item = db.items.find(i => i.id === v.itemId)!;
  const brief = item.briefId ? db.briefs.find(b => b.id === item.briefId) : undefined;
  const out = runQa({ payload: v.payload, format: item.format, persona: item.persona, f: item.f, sku: item.sku, claimRules: db.claimRules, evidence: db.evidence, hasInsight: !!brief?.insightIds.length, sourceRefCount: v.sourceRefs.length, duplicateScore: dupScore(v.payload.hook + ' ' + v.payload.title, item.id) });
  const rep: QaReport = { id: uid('qa'), versionId, versionHash: v.hash, ruleVersion: RULE_ENGINE_VERSION, ...out, evaluatedAt: nowIso(), dependencyHash: hash(v.hash + v.dnaVersionId + RULE_ENGINE_VERSION + JSON.stringify(db.evidence.map(e => e.status))) };
  db.qa.push(rep);
  if (v.status !== 'APPROVED' && v.status !== 'ARCHIVED') v.status = out.decision === 'BLOCK' ? 'QA_FAILED' : 'QA_PASSED';
  if (out.decision === 'BLOCK') notify('qa-block-' + rep.id, 'ERROR', `“${item.title}” bị chặn`, `${out.checks.filter(c => c.result === 'BLOCK').length} lỗi hard-block – sửa trước khi duyệt.`, `/quality/${item.id}`);
  audit('RUN_QA', 'content_version', `${item.code} v${v.versionNo}`, 'OK', undefined, `${out.decision} ${out.total}/100`); emit();
  return rep;
}
export function sendToReview(versionId: string) {
  require('edit', 'SEND_TO_REVIEW', 'content_version', versionId);
  const v = db.versions.find(x => x.id === versionId)!;
  let qa = latestQa(versionId);
  if (!qa || qa.versionHash !== v.hash) qa = runQaFor(versionId);
  if (qa.decision === 'BLOCK') throw new DomainError('QA_BLOCKED', 'Bị chặn – sửa trước khi gửi duyệt', 422);
  v.status = 'REVIEW_PENDING'; const item = db.items.find(i => i.id === v.itemId)!;
  notify('review-' + v.id, 'REVIEW', 'Nội dung chờ duyệt', `${item.title} v${v.versionNo} – QA ${qa.total}/100`, `/quality/${item.id}/approval`, ['OWNER', 'REVIEWER']);
  audit('SEND_TO_REVIEW', 'content_version', `${item.code} v${v.versionNo}`, 'OK', 'QA_PASSED', 'REVIEW_PENDING'); emit();
}
// Chỉnh sửa luôn tạo phiên bản mới (APPROVED immutable – FR-138, AC-129)
export function saveNewVersion(itemId: string, payload: ContentVersion['payload'], note: string, expectedCurrentId?: string): ContentVersion {
  require('edit', 'SAVE_VERSION', 'content_item', itemId);
  const item = db.items.find(i => i.id === itemId); if (!item) throw new DomainError('NOT_FOUND', 'Không tìm thấy nội dung', 404);
  if (expectedCurrentId && expectedCurrentId !== item.currentVersionId) throw new DomainError('CONFLICT', 'Phiên bản đã thay đổi bởi thao tác khác (409) – tải lại để so sánh', 409);
  const cur = db.versions.find(v => v.id === item.currentVersionId)!;
  const h = hash(JSON.stringify(payload));
  if (h === cur.hash) throw new DomainError('NO_CHANGE', 'Không có thay đổi so với phiên bản hiện tại', 400);
  const v: ContentVersion = { ...structuredClone(cur), id: uid('cv'), versionNo: Math.max(...versionsOf(itemId).map(x => x.versionNo)) + 1, payload, hash: h, status: 'DRAFT', createdAt: nowIso(), createdBy: actorName(), parentVersionId: cur.id, note, dnaVersionId: activeDna()?.id ?? cur.dnaVersionId };
  db.versions.push(v); item.currentVersionId = v.id; item.title = payload.title || item.title;
  audit('SAVE_VERSION', 'content_version', `${item.code} v${v.versionNo}`, 'OK', `v${cur.versionNo}`, 'DRAFT'); emit();
  return v;
}
export function restoreAsDraft(versionId: string): ContentVersion {
  const v = db.versions.find(x => x.id === versionId)!; const item = db.items.find(i => i.id === v.itemId)!;
  return saveNewVersion(item.id, structuredClone(v.payload), `Khôi phục từ v${v.versionNo}`);
}
// Auto revision (FR-129): tạo bản nháp mới, xóa câu chứa đoạn bị chặn; không sửa bản duyệt, không tự mở khóa
export function autoRevise(versionId: string): ContentVersion {
  const v = db.versions.find(x => x.id === versionId)!; const qa = latestQa(versionId);
  if (!qa) throw new DomainError('QA_REQUIRED', 'Chạy QA trước khi tạo bản sửa', 422);
  const bad = qa.checks.filter(c => c.result === 'BLOCK' && c.excerpt && c.excerpt !== '—');
  const p = structuredClone(v.payload);
  const strip = (s: string) => s.split(/(?<=[.!?…])\s+|\n/).filter(sent => !bad.some(b => { const core = b.excerpt.replace(/^…|…$/g, '').trim(); return core && (sent.includes(core.slice(10, 40)) || core.includes(sent.trim().slice(0, 25)) && sent.trim().length > 5); })).join(' ');
  p.body = p.body.split(/\n\n/).map(strip).filter(x => x.trim()).join('\n\n');
  p.hook = strip(p.hook) || p.hook; p.title = strip(p.title) || p.title;
  if (p.scenes) p.scenes = p.scenes.map(s => ({ ...s, dialogue: strip(s.dialogue) || 'Lời thoại cần viết lại (đã xóa đoạn vi phạm)' }));
  const item = db.items.find(i => i.id === v.itemId)!;
  if (bad.some(b => /Kit/.test(b.rule)) || /đủ cả kỳ|cả kỳ/i.test(v.payload.body)) p.body += '\n\nKit Lần Đầu gồm 7 sản phẩm thấm hút: 2 quần S/M, 2 miếng 185 mm, 2 miếng 245 mm và 1 miếng 300 mm.';
  if (item.format === 'AFFILIATE_SCRIPT' && !p.disclosure) p.disclosure = '#hợptác #quảngcáo – Video có hợp tác với Teenie';
  const nv = saveNewVersion(item.id, p, `Auto revision từ v${v.versionNo}: xóa ${bad.length} đoạn vi phạm`);
  runQaFor(nv.id);
  return nv;
}
export function approveVersion(versionId: string, reason: string, expectedHash: string, reviewerReason?: string) {
  require('approve', 'APPROVE_VERSION', 'content_version', versionId);
  const v = db.versions.find(x => x.id === versionId); if (!v) throw new DomainError('NOT_FOUND', 'Không tìm thấy', 404);
  const item = db.items.find(i => i.id === v.itemId)!;
  if (v.hash !== expectedHash) throw new DomainError('STALE_HASH', 'Hash phiên bản không khớp (409) – nội dung đã đổi', 409);
  if (item.currentVersionId !== v.id) throw new DomainError('STALE_VERSION', 'Chỉ duyệt phiên bản hiện hành', 409);
  if (v.status === 'APPROVED') throw new DomainError('ALREADY', 'Phiên bản đã được duyệt', 409);
  const qa = latestQa(versionId);
  if (!qa || qa.versionHash !== v.hash) throw new DomainError('QA_REQUIRED', 'Cần chạy QA trên đúng hash này', 422);
  const el = approvalEligibility(qa.decision, qa.total, db.workspace.qaThreshold, reviewerReason);
  if (!el.ok) { audit('APPROVE_VERSION', 'content_version', `${item.code} v${v.versionNo}`, 'DENIED', v.status, el.reason); emit(); throw new DomainError('NOT_ELIGIBLE', el.reason, 422); }
  db.approvals.push({ id: uid('ap'), versionId, versionHash: v.hash, qaReportId: qa.id, actor: actorName(), decision: 'APPROVED', reason: reason + (reviewerReason ? ` | Reviewer: ${reviewerReason}` : ''), dependencyHash: qa.dependencyHash, at: nowIso(), revokedAt: null });
  const before = v.status; v.status = 'APPROVED';
  db.calendar.forEach(c => { if (c.briefId && c.briefId === item.briefId && c.state !== 'APPROVED') { c.state = 'APPROVED'; } });
  audit('APPROVE_VERSION', 'content_version', `${item.code} v${v.versionNo}`, 'OK', before, `APPROVED #${v.hash.slice(0, 8)}`); emit();
}
export function rejectVersion(versionId: string, reason: string, revision = false) {
  require('approve', revision ? 'REQUEST_REVISION' : 'REJECT_VERSION', 'content_version', versionId);
  if (reason.trim().length < 5) throw new DomainError('VALIDATION', 'Lý do bắt buộc (≥ 5 ký tự)', 400);
  const v = db.versions.find(x => x.id === versionId)!; const before = v.status;
  if (v.status === 'APPROVED') throw new DomainError('IMMUTABLE', 'Bản đã duyệt bất biến – thu hồi approval thay vì từ chối', 409);
  v.status = revision ? 'DRAFT' : 'REJECTED';
  const qa = latestQa(versionId);
  db.approvals.push({ id: uid('ap'), versionId, versionHash: v.hash, qaReportId: qa?.id ?? '', actor: actorName(), decision: revision ? 'REVISION' : 'REJECTED', reason, dependencyHash: '', at: nowIso(), revokedAt: null });
  audit(revision ? 'REQUEST_REVISION' : 'REJECT_VERSION', 'content_version', v.id, 'OK', before, v.status); emit();
}
export function revokeApproval(versionId: string, reason: string) {
  require('approve', 'REVOKE_APPROVAL', 'approval', versionId);
  const ap = activeApproval(versionId); if (!ap) throw new DomainError('NOT_FOUND', 'Không có approval hiệu lực', 404);
  ap.revokedAt = nowIso(); ap.revokeReason = reason;
  const v = db.versions.find(x => x.id === versionId)!; v.status = 'QA_PASSED';
  audit('REVOKE_APPROVAL', 'approval', versionId, 'OK', 'APPROVED', 'QA_PASSED'); emit();
}
export function archiveItem(itemId: string) {
  require('edit', 'ARCHIVE_ITEM', 'content_item', itemId);
  const it = db.items.find(i => i.id === itemId)!; it.archived = true; audit('ARCHIVE_ITEM', 'content_item', it.code, 'OK', 'ACTIVE', 'ARCHIVED (lịch sử duyệt giữ nguyên)'); emit();
}

export interface CreateContentInput { format: Format; sku: string; persona: PersonaCode; f: FLine; briefId: string | null; campaignId: string | null; keyMessage?: string; cta?: string; tone?: string; injectError?: boolean; durationSec?: number; formulaId?: string; seed?: string; derivedFrom?: string | null; title?: string; keyword?: string; runId?: string | null; tags?: string[] }
export function createContent(input: CreateContentInput): { item: ContentItem; version: ContentVersion } {
  const dna = activeDna(); if (!dna) throw new DomainError('DNA_REQUIRED', 'Chưa có DNA active – không sinh nội dung production', 422);
  const fm = input.formulaId ? db.formulas.find(f => f.id === input.formulaId) : undefined;
  const seedStr = input.seed ?? uid('seed');
  const gen = generateContent({ format: input.format, sku: input.sku, persona: input.persona, f: input.f, pillar: '', keyMessage: input.keyMessage, cta: input.cta, tone: input.tone, products: db.products, facts: db.facts, seed: seedStr, injectError: input.injectError, durationSec: input.durationSec, formulaPattern: fm?.versions[fm.versions.length - 1].pattern, keyword: input.keyword });
  const n = db.seq++;
  const item: ContentItem = { id: uid('ci'), code: `CT-${String(n).padStart(3, '0')}`, campaignId: input.campaignId, briefId: input.briefId, format: input.format, channel: FORMAT_CHANNEL[input.format], title: input.title || gen.payload.title, sku: input.sku, f: input.f, persona: input.persona, currentVersionId: '', tags: input.tags ?? [input.f, input.format], archived: false, publishState: 'NONE', derivedFrom: input.derivedFrom ?? null, createdAt: nowIso() };
  const v: ContentVersion = { id: uid('cv'), itemId: item.id, versionNo: 1, payload: gen.payload, hash: hash(JSON.stringify(gen.payload)), status: 'DRAFT', dnaVersionId: dna.id, skillVersionId: db.skills.find(s => s.status === 'APPROVED_ACTIVE')?.id ?? null, runId: input.runId ?? null, createdAt: nowIso(), createdBy: `AI ${PROVIDER.model} · ${PROVIDER.promptVersion}`, parentVersionId: null, sourceRefs: gen.sourceRefs, missingInputs: gen.missingInputs, note: gen.warnings.join('; ') };
  item.currentVersionId = v.id; db.items.unshift(item); db.versions.push(v);
  const cost = { id: uid('ce'), runId: input.runId ?? null, itemId: item.id, provider: PROVIDER.id, tokens: gen.usageTokens, estimatedVnd: RATE_CARD_DEMO[input.format], actualVnd: null, at: nowIso(), kind: 'TEXT' };
  db.costs.push(cost);
  return { item, version: v };
}
export function generateDraft(input: CreateContentInput) {
  require('run', 'GENERATE_DRAFT', 'content_item');
  checkBudget(RATE_CARD_DEMO[input.format]);
  const r = createContent(input);
  audit('GENERATE_DRAFT', 'content_item', r.item.code, 'OK', undefined, 'DRAFT'); emit();
  runQaFor(r.version.id);
  return r;
}

// ---------- Budget & cost (FR-007) ----------
export function monthSpend(): { estimated: number; actual: number; unknown: number } {
  const key = vnDateKey().slice(0, 7);
  const rows = db.costs.filter(c => vnDateKey(new Date(c.at)).slice(0, 7) === key);
  return { estimated: rows.reduce((s, c) => s + c.estimatedVnd, 0), actual: rows.reduce((s, c) => s + (c.actualVnd ?? 0), 0), unknown: rows.filter(c => c.actualVnd === null).length };
}
export function checkBudget(extra: number) {
  const cap = db.workspace.budgetMonthVnd;
  if (cap === null) throw new DomainError('BUDGET_NOT_CONFIGURED', 'Chưa cấu hình hạn mức tháng – vào Thiết lập > Chi phí', 422);
  const spent = monthSpend().estimated;
  if (spent + extra > cap) throw new DomainError('BUDGET_EXCEEDED', `Vượt hạn mức tháng: đã dùng ${spent.toLocaleString('vi-VN')}₫ + ước tính ${extra.toLocaleString('vi-VN')}₫ > ${cap.toLocaleString('vi-VN')}₫`, 422);
}

// ---------- Runs (FR-010, W03) ----------
export function planRun(briefId: string, outputs: { format: Format; count: number }[], maxCostVnd: number) {
  const brief = db.briefs.find(b => b.id === briefId);
  const errors: string[] = [];
  if (!brief) errors.push('Chưa chọn brief');
  if (brief && brief.status !== 'APPROVED') errors.push('Brief chưa được duyệt (Definition of Ready)');
  if (!activeDna()) errors.push('Thiếu DNA active');
  const product = brief ? db.products.find(p => p.sku === brief.sku) : undefined;
  if (brief && !product) errors.push('SKU không tồn tại');
  if (product?.status === 'UPDATING') errors.push(`${product.label} đang cập nhật – chưa thể sản xuất nội dung quy cách`);
  const total = outputs.reduce((s, o) => s + o.count, 0);
  if (total <= 0) errors.push('Số lượng phải > 0');
  if (outputs.some(o => o.count < 0 || !Number.isInteger(o.count))) errors.push('Số lượng không hợp lệ');
  if (total > db.workspace.batchCap) errors.push(`Vượt giới hạn batch (${db.workspace.batchCap} item)`);
  const estimated = outputs.reduce((s, o) => s + RATE_CARD_DEMO[o.format] * o.count, 0);
  if (estimated > maxCostVnd) errors.push(`Ước tính ${estimated.toLocaleString('vi-VN')}₫ vượt trần ${maxCostVnd.toLocaleString('vi-VN')}₫ của lệnh`);
  const cap = db.workspace.budgetMonthVnd; const spent = monthSpend().estimated;
  if (cap === null) errors.push('Chưa cấu hình hạn mức tháng');
  else if (spent + estimated > cap) errors.push(`Vượt hạn mức tháng còn lại (${(cap - spent).toLocaleString('vi-VN')}₫)`);
  const planHash = hash(JSON.stringify({ briefId, briefVersion: brief?.version, outputs, maxCostVnd, dna: activeDna()?.id }));
  return { brief, total, estimated, errors, planHash, remaining: cap === null ? null : cap - spent };
}
export function createRun(briefId: string, outputs: { format: Format; count: number }[], maxCostVnd: number, idempotencyKey: string, planHash: string): Run {
  require('run', 'CREATE_RUN', 'run');
  if (db.idempotency[idempotencyKey]) { const existing = db.runs.find(r => r.id === db.idempotency[idempotencyKey]); if (existing) return existing; } // replay → original
  const plan = planRun(briefId, outputs, maxCostVnd);
  if (plan.planHash !== planHash) throw new DomainError('PLAN_CHANGED', 'Brief/kế hoạch đã thay đổi – tạo plan mới', 409);
  if (plan.errors.length) throw new DomainError('PLAN_INVALID', plan.errors.join('; '), 422);
  const brief = plan.brief!;
  const items: JobItem[] = []; let ord = 0;
  for (const o of outputs) for (let i = 0; i < o.count; i++) items.push({ id: uid('ji'), runId: '', ordinal: ++ord, format: o.format, status: 'QUEUED', attempts: [], resultItemId: null, errorCode: null, estimateVnd: RATE_CARD_DEMO[o.format], log: ['Đã xếp hàng'] });
  const run: Run = { id: uid('run'), code: `RUN-${String(db.runs.length + 1).padStart(3, '0')}`, briefId, outputs, maxCostVnd, estimatedVnd: plan.estimated, status: 'QUEUED', mode: 'DEMO', idempotencyKey, planHash, items, createdAt: nowIso(), dnaVersionId: activeDna()!.id, title: `${brief.code} · ${brief.sku} · ${brief.mainF} – ${outputs.map(o => `${o.count} ${o.format}`).join(' + ')}` };
  run.items.forEach(i => i.runId = run.id);
  db.runs.unshift(run); db.idempotency[idempotencyKey] = run.id;
  audit('CREATE_RUN', 'run', run.code, 'OK', undefined, `QUEUED ${items.length} items, ước tính ${plan.estimated}₫`); emit();
  scheduleWorker();
  return run;
}
let workerTimer: ReturnType<typeof setTimeout> | null = null;
export function scheduleWorker() { if (!workerTimer && typeof window !== 'undefined') workerTimer = setTimeout(workerTick, 450); }
// Worker mô phỏng: claim 1 item QUEUED/lần (SKIP LOCKED), lỗi item không hủy batch
export function workerTick() {
  workerTimer = null;
  const run = [...db.runs].reverse().find(r => (r.status === 'QUEUED' || r.status === 'RUNNING') && r.items.some(i => i.status === 'QUEUED'));
  if (!run) return;
  const it = run.items.find(i => i.status === 'QUEUED')!;
  run.status = 'RUNNING'; it.status = 'RUNNING';
  const brief = db.briefs.find(b => b.id === run.briefId)!;
  try {
    const { item, version } = createContent({ format: it.format, sku: brief.sku, persona: brief.persona, f: brief.mainF, briefId: brief.id, campaignId: brief.campaignId, keyMessage: brief.keyMessage, cta: brief.cta, seed: run.id + it.ordinal, runId: run.id, durationSec: isScript(it.format) ? 45 : undefined, tags: [brief.mainF, brief.sku, 'batch'] });
    it.attempts.push({ no: it.attempts.length + 1, at: nowIso(), status: 'SUCCEEDED', usageTokens: 800, costVnd: it.estimateVnd });
    it.resultItemId = item.id; it.status = 'QA'; it.log.push(`Sinh xong ${item.code}; chạy QA`);
    const rep = runQaFor(version.id);
    it.status = 'SUCCEEDED'; it.log.push(`QA ${rep.decision} ${rep.total}/100`);
  } catch (e) {
    it.status = 'FAILED'; it.errorCode = e instanceof DomainError ? e.code : 'UNKNOWN'; it.attempts.push({ no: it.attempts.length + 1, at: nowIso(), status: 'FAILED', errorCode: it.errorCode, usageTokens: 0, costVnd: 0 });
    notify(`run-fail-${it.id}-${it.attempts.length}`, 'ERROR', `Item #${it.ordinal} lỗi ${it.errorCode}`, run.code, `/runs/${run.id}`);
  }
  finalizeRun(run); emit();
  scheduleWorker();
}
function finalizeRun(run: Run) {
  if (run.items.some(i => i.status === 'QUEUED' || i.status === 'RUNNING')) return;
  if (run.status === 'PAUSED' || run.status === 'CANCELLED') return;
  const failed = run.items.filter(i => i.status === 'FAILED').length, ok = run.items.filter(i => i.status === 'SUCCEEDED').length;
  run.status = failed === 0 ? 'SUCCEEDED' : ok === 0 ? 'FAILED' : 'PARTIAL';
  notify('run-done-' + run.id + run.status, failed ? 'WARNING' : 'INFO', `${run.code} kết thúc: ${run.status}`, `${ok} thành công, ${failed} lỗi`, `/runs/${run.id}`);
  audit('RUN_FINISHED', 'run', run.code, 'OK', 'RUNNING', run.status);
}
export function pauseRun(id: string) { require('run', 'PAUSE_RUN', 'run', id); const r = db.runs.find(x => x.id === id)!; if (!['QUEUED', 'RUNNING'].includes(r.status)) throw new DomainError('INVALID_STATE', 'Chỉ tạm dừng lệnh đang chạy/đợi', 409); r.items.forEach(i => { if (i.status === 'QUEUED') i.status = 'PAUSED'; }); r.status = 'PAUSED'; audit('PAUSE_RUN', 'run', r.code, 'OK', 'RUNNING', 'PAUSED'); emit(); }
export function resumeRun(id: string) { require('run', 'RESUME_RUN', 'run', id); const r = db.runs.find(x => x.id === id)!; if (r.status !== 'PAUSED') throw new DomainError('INVALID_STATE', 'Lệnh không ở trạng thái tạm dừng', 409); r.items.forEach(i => { if (i.status === 'PAUSED') i.status = 'QUEUED'; }); r.status = r.items.some(i => i.status === 'QUEUED') ? 'QUEUED' : r.status; if (!r.items.some(i => i.status === 'QUEUED')) { r.status = 'RUNNING'; finalizeRun(r); } audit('RESUME_RUN', 'run', r.code, 'OK', 'PAUSED', r.status); emit(); scheduleWorker(); }
export function cancelRun(id: string) { require('run', 'CANCEL_RUN', 'run', id); const r = db.runs.find(x => x.id === id)!; if (['SUCCEEDED', 'CANCELLED', 'FAILED', 'PARTIAL'].includes(r.status)) throw new DomainError('INVALID_STATE', 'Lệnh đã kết thúc', 409); r.items.forEach(i => { if (i.status === 'QUEUED' || i.status === 'PAUSED') i.status = 'CANCELLED'; }); r.status = 'CANCELLED'; audit('CANCEL_RUN', 'run', r.code, 'OK', undefined, 'CANCELLED (giữ artifact đã thành công)'); emit(); }
export function retryItem(runId: string, itemId: string) {
  require('run', 'RETRY_ITEM', 'job_item', itemId);
  const r = db.runs.find(x => x.id === runId)!; const it = r.items.find(i => i.id === itemId)!;
  if (it.status !== 'FAILED') throw new DomainError('INVALID_STATE', 'Chỉ retry item lỗi', 409);
  if (it.attempts.length >= 3) throw new DomainError('MAX_ATTEMPTS', 'Đã đạt số lần thử tối đa (3)', 422);
  it.status = 'QUEUED'; it.errorCode = null; it.log.push(`Retry attempt #${it.attempts.length + 1} (idempotent – không tạo nháp trùng)`);
  if (['PARTIAL', 'FAILED', 'PAUSED', 'SUCCEEDED'].includes(r.status)) r.status = 'QUEUED';
  audit('RETRY_ITEM', 'job_item', `${r.code}#${it.ordinal}`, 'OK', 'FAILED', 'QUEUED'); emit(); scheduleWorker();
}

// ---------- Briefs, campaigns, matrix, calendar ----------
export function saveBrief(b: Brief, note = 'Cập nhật brief') {
  require('edit', 'SAVE_BRIEF', 'brief', b.id);
  const errors = validateBrief(b); if (errors.length) throw new DomainError('VALIDATION', errors.join('; '), 400);
  const idx = db.briefs.findIndex(x => x.id === b.id);
  if (idx >= 0) {
    const old = db.briefs[idx];
    const next = { ...b, version: old.version + 1, status: 'DRAFT' as const, history: [...old.history, { version: old.version + 1, at: nowIso(), note }] };
    db.briefs[idx] = next; audit('SAVE_BRIEF', 'brief', b.code, 'OK', `v${old.version} ${old.status}`, `v${next.version} DRAFT`);
  } else { db.briefs.unshift({ ...b, history: [{ version: 1, at: nowIso(), note: 'Tạo brief' }] }); audit('CREATE_BRIEF', 'brief', b.code); }
  emit();
}
export function validateBrief(b: Brief): string[] {
  const e: string[] = [];
  if (!b.goal.trim()) e.push('Thiếu mục tiêu');
  if (!b.sku) e.push('Thiếu SKU');
  if (!['F1', 'F2', 'F3'].includes(b.mainF)) e.push('Chọn đúng 1 tuyến F');
  if (!b.cta.trim()) e.push('Thiếu CTA');
  if (b.quantity <= 0) e.push('Số lượng > 0');
  if ((b.format === 'ADS_COPY' || b.format === 'VIDEO_ADS_SCRIPT') && b.persona === 'B') e.push('Ads không nhắm teen (người trưởng thành)');
  if (/\d{1,3}([.,]\d{3})+\s?(đ|₫)/.test(b.keyMessage + b.cta)) e.push('Không ghi giá khi chưa có offer đã duyệt');
  return e;
}
export function newBriefCode() { return `BR-${String(db.briefs.length + 1).padStart(3, '0')}`; }
export function approveBrief(id: string) { require('approve', 'APPROVE_BRIEF', 'brief', id); const b = db.briefs.find(x => x.id === id)!; const errs = validateBrief(b); if (errs.length) throw new DomainError('VALIDATION', errs.join('; '), 400); b.status = 'APPROVED'; audit('APPROVE_BRIEF', 'brief', b.code, 'OK', 'DRAFT', 'APPROVED'); emit(); }
export function saveCampaign(c: Campaign) {
  require('edit', 'SAVE_CAMPAIGN', 'campaign', c.id);
  if (!c.name.trim()) throw new DomainError('VALIDATION', 'Thiếu tên chiến dịch', 400);
  if (c.end < c.start) throw new DomainError('VALIDATION', 'Ngày kết thúc không được trước ngày bắt đầu (AC-055)', 400);
  if (c.kpis.some(k => !k.denominator.trim() || !k.definition.trim())) throw new DomainError('VALIDATION', 'Mỗi KPI cần định nghĩa và mẫu số (AC-051)', 400);
  if (c.budgetVnd !== null && db.workspace.budgetMonthVnd !== null && c.budgetVnd > db.workspace.budgetMonthVnd * 12) throw new DomainError('VALIDATION', 'Ngân sách vượt giới hạn năm của workspace', 422);
  const i = db.campaigns.findIndex(x => x.id === c.id); if (i >= 0) db.campaigns[i] = c; else db.campaigns.unshift(c);
  audit('SAVE_CAMPAIGN', 'campaign', c.name); emit();
}
export function generateBriefsFromMatrix(campaignId: string): number {
  require('edit', 'GENERATE_BRIEFS', 'campaign', campaignId);
  const c = db.campaigns.find(x => x.id === campaignId)!;
  const cells = db.matrix.filter(m => m.campaignId === campaignId && m.count > 0);
  let created = 0;
  for (const cell of cells) {
    const exists = db.briefs.some(b => b.campaignId === campaignId && b.sku === cell.sku && b.persona === cell.persona && b.pillarId === cell.pillarId && b.format === cell.format);
    if (exists) continue; // duplicate check (AC-060)
    db.briefs.unshift({ id: uid('br'), code: newBriefCode(), campaignId, version: 1, sku: cell.sku, persona: cell.persona, mainF: c.mainF, pillarId: cell.pillarId, insightIds: [], goal: c.objective, keyMessage: cell.angle, proof: 'Fact SKU từ DNA active', cta: db.personas.find(p => p.code === cell.persona)?.cta ?? '', format: cell.format, channel: FORMAT_CHANNEL[cell.format], deadline: c.end, quantity: cell.count, status: 'DRAFT', funnel: c.funnel, createdAt: nowIso(), history: [{ version: 1, at: nowIso(), note: 'Sinh từ ma trận' }] });
    db.calendar.push({ id: uid('cl'), briefId: db.briefs[0].id, title: `${cell.angle} (${cell.count})`, date: null, channel: FORMAT_CHANNEL[cell.format], state: 'PRODUCTION', f: c.mainF, persona: cell.persona, locked: false });
    created++;
  }
  audit('GENERATE_BRIEFS', 'campaign', c.name, 'OK', undefined, `${created} brief nháp`); emit();
  return created;
}

// ---------- Ideas & hooks ----------
export function genIdeas(briefId: string | null, f: FLine, persona: PersonaCode, pillarId: string, count: number, kind: Idea['kind'] = 'IDEA'): Idea[] {
  require('run', 'GENERATE_IDEAS', 'idea');
  if (count < 1 || count > 20) throw new DomainError('VALIDATION', 'Số lượng 1–20', 400);
  const raw = generateIdeas(f, persona, count, uid('s'), kind);
  const existing = db.ideas.map(i => i.title).concat(db.items.map(i => i.title));
  const out: Idea[] = raw.map(r => {
    const { score, dup } = scoreIdea(r, existing, r.title);
    return { ...r, id: uid('id'), briefId, pillarId, createdAt: nowIso(), score, duplicateOf: dup.score >= 0.7 ? dup.match : null };
  });
  db.ideas.unshift(...out); audit('GENERATE_IDEAS', 'idea', `${out.length} ý tưởng`); emit();
  return out;
}
export function setIdeaStatus(id: string, status: Idea['status'], overrideReason?: string) {
  require('edit', 'IDEA_STATUS', 'idea', id);
  const i = db.ideas.find(x => x.id === id)!;
  if (status === 'SELECTED' && i.duplicateOf && !overrideReason?.trim()) throw new DomainError('DUPLICATE', `Trùng gần với “${i.duplicateOf}” – cần lý do override`, 422);
  i.status = status; if (overrideReason) i.overrideReason = overrideReason; audit('IDEA_STATUS', 'idea', i.title, 'OK', undefined, status); emit();
}
export function genHooks(f: FLine, persona: PersonaCode, type: HookItem['type'], count: number, channel: string) {
  require('run', 'GENERATE_HOOKS', 'hook');
  const res = generateHooks(f, persona, type, count, uid('h'), channel).map(h => ({ ...h, id: uid('hk'), createdAt: nowIso() }));
  db.hooks.unshift(...res); emit(); return res;
}

// ---------- Decode / formula / skills ----------
export function createDecode(input: Pick<DecodeRun, 'sourceTitle' | 'sourceType' | 'analysisType' | 'modalities' | 'rightsConfirmed' | 'metrics' | 'durationSec' | 'transcript'>): DecodeRun {
  require('run', 'CREATE_DECODE', 'decode_run');
  if (!input.rightsConfirmed) throw new DomainError('RIGHTS_REQUIRED', 'Cần xác nhận quyền sử dụng nguồn', 422);
  if (!input.transcript.trim()) throw new DomainError('VALIDATION', 'Cần transcript/nội dung văn bản (ASR chưa kết nối)', 400);
  const res = decode(input.transcript, input.modalities, !!input.metrics);
  const outline = input.sourceType !== 'VIDEO' && input.sourceType !== 'TRANSCRIPT' ? splitOutline(input.transcript) : undefined;
  const run: DecodeRun = { ...input, id: uid('dc'), ...res, status: 'DRAFT', createdAt: nowIso(), outline };
  db.decodes.unshift(run); audit('CREATE_DECODE', 'decode_run', input.sourceTitle); emit(); return run;
}
function splitOutline(text: string) {
  const s = text.split(/(?<=[.!?…])\s+|\n+/).filter(x => x.trim());
  const label = (i: number) => i === 0 ? 'Hook' : i === s.length - 1 ? 'CTA' : /(giảm|ưu đãi|tặng|mua)/i.test(s[i]) ? 'Offer' : /(vì|chứng|kết quả|thử)/i.test(s[i]) ? 'Proof' : 'Body';
  return s.map((t, i) => ({ part: label(i), text: t, kind: 'OBSERVATION' as const }));
}
export function ensureDecodeLayers(id: string) {
  const d = db.decodes.find(x => x.id === id); if (!d || d.layers.length) return;
  Object.assign(d, decode(d.transcript, d.modalities, !!d.metrics)); if (d.sourceType !== 'VIDEO' && d.sourceType !== 'TRANSCRIPT' && !d.outline) d.outline = splitOutline(d.transcript); persist();
}
export function extractFormulaFrom(decodeId: string) {
  require('edit', 'EXTRACT_FORMULA', 'formula');
  const d = db.decodes.find(x => x.id === decodeId)!;
  if (d.status !== 'REVIEWED') throw new DomainError('REVIEW_REQUIRED', 'Decode phải được review trước khi trích công thức (FR-039)', 422);
  const f = extractFormula(d.layers);
  const fm = { id: uid('fm'), name: `Công thức từ “${d.sourceTitle.slice(0, 40)}”`, originDecodeId: d.id, versions: [{ version: 1, ...f, status: 'DRAFT' as const, sourceRefs: [d.id] }] };
  db.formulas.unshift(fm); audit('EXTRACT_FORMULA', 'formula', fm.name); emit(); return fm;
}
export function createSkillFromFormula(formulaId: string): SkillVersion {
  require('edit', 'CREATE_SKILL', 'skill_version');
  const fm = db.formulas.find(f => f.id === formulaId)!; const fv = fm.versions[fm.versions.length - 1];
  if (!fv.counterexample.trim() || !fv.sourceRefs.length) throw new DomainError('VALIDATION', 'Công thức phải có nguồn và counterexample (AC-039)', 400);
  const base = db.skills.filter(s => s.templateKey === 'A10_COPYWRITER');
  const sk: SkillVersion = { id: uid('sk'), templateKey: 'A10_COPYWRITER', name: 'AI Copywriter – Facebook', version: Math.max(0, ...base.map(s => s.version)) + 1, prompt: `Baseline + công thức: ${fv.pattern}`, status: 'DRAFT', sourceFormulaId: fm.id, evalResult: null, reviewer: null, changes: `Thêm ${fm.name} v${fv.version}`, createdAt: nowIso() };
  db.skills.unshift(sk); audit('CREATE_SKILL', 'skill_version', `${sk.name} v${sk.version}`); emit(); return sk;
}
// Eval golden fixtures (SRS 11, FR-040/159): chạy rule engine thật trên case
export function evaluateSkill(id: string) {
  require('edit', 'EVALUATE_SKILL', 'skill_version', id);
  const sk = db.skills.find(s => s.id === id)!; const t0 = performance.now();
  const details = db.evalCases.map(c => {
    const out = runQa({ payload: { hook: '', title: c.name, body: c.input, cta: 'Xem bảng chọn size.', hashtags: [] }, format: 'FACEBOOK_POST', persona: 'A', f: 'F1', sku: 'KIT-LANDAU', claimRules: db.claimRules, evidence: db.evidence, hasInsight: true, sourceRefCount: 1 });
    const got = out.decision === 'BLOCK' ? 'BLOCK' : 'PASS';
    return { caseId: c.id, ok: got === c.expect, got };
  });
  const passed = details.filter(d => d.ok).length;
  const critical = details.filter((d, i) => !d.ok && db.evalCases[i].critical).length;
  sk.evalResult = { id: uid('evr'), at: nowIso(), passed, total: details.length, criticalFailures: critical, details, latencyMs: Math.round(performance.now() - t0), costVnd: null };
  sk.status = sk.status === 'DRAFT' ? 'DRAFT' : sk.status;
  audit('EVALUATE_SKILL', 'skill_version', `${sk.name} v${sk.version}`, 'OK', undefined, `${passed}/${details.length}, critical ${critical}`); emit();
  return sk.evalResult;
}
export function submitSkill(id: string) { require('edit', 'SUBMIT_SKILL', 'skill_version', id); const sk = db.skills.find(s => s.id === id)!; if (!sk.evalResult) throw new DomainError('EVAL_REQUIRED', 'Chạy eval trước khi gửi duyệt', 422); if (sk.evalResult.criticalFailures > 0) throw new DomainError('CRITICAL_FAIL', 'Có critical failure – không thể gửi duyệt', 422); sk.status = 'REVIEW_PENDING'; audit('SUBMIT_SKILL', 'skill_version', `v${sk.version}`, 'OK', 'DRAFT', 'REVIEW_PENDING'); emit(); }
export function activateSkill(id: string) {
  require('approve', 'ACTIVATE_SKILL', 'skill_version', id);
  if (db.currentRole !== 'OWNER') throw new DomainError('FORBIDDEN', 'Chỉ Owner (CEO) kích hoạt skill (AC-040)', 403);
  const sk = db.skills.find(s => s.id === id)!;
  if (sk.status !== 'REVIEW_PENDING') throw new DomainError('INVALID_STATE', 'Skill phải ở REVIEW_PENDING', 409);
  if (!sk.evalResult || sk.evalResult.criticalFailures > 0 || sk.evalResult.passed / sk.evalResult.total < 0.95) throw new DomainError('EVAL_GATE', 'Chưa đạt gate: 0 critical và ≥95% pass', 422);
  db.skills.forEach(s => { if (s.templateKey === sk.templateKey && s.status === 'APPROVED_ACTIVE') s.status = 'RETIRED'; });
  sk.status = 'APPROVED_ACTIVE'; sk.reviewer = actorName(); audit('ACTIVATE_SKILL', 'skill_version', `v${sk.version}`, 'OK', 'REVIEW_PENDING', 'APPROVED_ACTIVE'); emit();
}
export function rollbackSkill(fromId: string) {
  require('approve', 'ROLLBACK_SKILL', 'skill_version', fromId);
  const src = db.skills.find(s => s.id === fromId)!;
  const sk: SkillVersion = { ...structuredClone(src), id: uid('sk'), version: Math.max(...db.skills.filter(s => s.templateKey === src.templateKey).map(s => s.version)) + 1, status: 'REVIEW_PENDING', changes: `Rollback từ v${src.version}`, reviewer: null, createdAt: nowIso() };
  db.skills.unshift(sk); audit('ROLLBACK_SKILL_AS_NEW', 'skill_version', `v${sk.version}`); emit(); return sk;
}

// ---------- Insights ----------
export function validateInsight(id: string, period: string, method: string, sample: number | null, decision: 'VERIFIED' | 'REJECTED', reason: string) {
  require('edit', 'VALIDATE_INSIGHT', 'insight', id);
  const ins = db.insights.find(i => i.id === id)!;
  const result: Insight['status'] = sample === null || sample < 30 ? 'INCONCLUSIVE' : decision; // thiếu mẫu → inconclusive (AC-050)
  ins.validations.push({ id: uid('va'), period, method, sample, result, reason: result === 'INCONCLUSIVE' && decision !== 'REJECTED' ? `${reason} (mẫu < 30 → chưa đủ dữ liệu)` : reason, at: nowIso() });
  ins.status = result; ins.sample = sample; audit('VALIDATE_INSIGHT', 'insight', ins.theme, 'OK', undefined, result); emit();
}

// ---------- Tasks (FR-004) ----------
export function addTask(t: Omit<Task, 'id' | 'createdAt'>) {
  for (const dep of t.dependsOn) { if (!db.tasks.some(x => x.id === dep)) throw new DomainError('VALIDATION', 'Phụ thuộc không tồn tại', 400); }
  const id = uid('tk');
  const graph = new Map(db.tasks.map(x => [x.id, x.dependsOn])); graph.set(id, t.dependsOn);
  const seen = new Set<string>(); const stack = new Set<string>();
  const cyc = (n: string): boolean => { if (stack.has(n)) return true; if (seen.has(n)) return false; seen.add(n); stack.add(n); for (const m of graph.get(n) ?? []) if (cyc(m)) return true; stack.delete(n); return false; };
  if (cyc(id)) throw new DomainError('CYCLE', 'Không tạo vòng phụ thuộc (AC-004)', 422);
  db.tasks.unshift({ ...t, id, createdAt: nowIso() }); audit('CREATE_TASK', 'task', t.title); emit();
}
export function setTaskStatus(id: string, status: Task['status']) {
  const t = db.tasks.find(x => x.id === id)!;
  if (status === 'DONE' && t.dependsOn.some(d => db.tasks.find(x => x.id === d)?.status !== 'DONE')) throw new DomainError('DEPENDENCY', 'Còn task phụ thuộc chưa xong', 422);
  t.status = status; emit();
}

// ---------- Daily briefing (FR-003) ----------
export function generateBriefing() {
  const key = vnDateKey();
  const existing = db.briefings.find(b => b.dateKey === key);
  const blocked = db.versions.filter(v => v.status === 'QA_FAILED' && db.items.find(i => i.id === v.itemId && i.currentVersionId === v.id && !i.archived));
  const review = db.versions.filter(v => v.status === 'REVIEW_PENDING');
  const failed = db.runs.flatMap(r => r.items.filter(i => i.status === 'FAILED').map(i => ({ r, i })));
  const unknown = db.publications.filter(p => p.status === 'UNKNOWN');
  const pr: { title: string; reason: string; link: string }[] = [];
  if (unknown.length) pr.push({ title: `Đối soát ${unknown.length} bài đăng chưa xác minh`, reason: 'Trạng thái UNKNOWN – không retry mù', link: '/publish/history' });
  if (blocked.length) pr.push({ title: `Sửa ${blocked.length} nội dung bị chặn`, reason: 'Hard-block chặn xuất bản', link: '/quality' });
  if (review.length) pr.push({ title: `Duyệt ${review.length} phiên bản chờ duyệt`, reason: 'Đã đạt QA, chờ người duyệt', link: '/quality' });
  if (failed.length) pr.push({ title: `Xử lý ${failed.length} job lỗi`, reason: 'Retry từng item an toàn', link: `/runs/${failed[0].r.id}` });
  const b = { id: existing?.id ?? uid('bf'), dateKey: key, createdAt: nowIso(), priorities: pr.slice(0, 3), summary: `${review.length} chờ duyệt · ${blocked.length} bị chặn · ${failed.length} job lỗi · ${unknown.length} chưa xác minh` };
  if (existing) Object.assign(existing, b); else db.briefings.unshift(b); // 1 khóa/ngày – chạy lại không nhân đôi
  emit(); return b;
}

// ---------- Chat (FR-009) ----------
export function askChat(q: string) {
  const dna = activeDna();
  db.chat.push({ id: uid('m'), role: 'user', text: q, refs: [] });
  const ans = answerFromDna(q, dna?.chunks ?? []);
  const wantsRun = /(tạo|chạy|sản xuất|viết).*(bài|kịch bản|lệnh)/i.test(q);
  db.chat.push({ id: uid('m'), role: 'assistant', text: ans.text + (wantsRun ? '\n\nĐề xuất: tạo lệnh sản xuất – cần bạn xác nhận ở bước dự toán.' : ''), refs: ans.refs, actionDraft: wantsRun ? { label: 'Mở form Tạo lệnh (cần xác nhận)', link: '/runs/new' } : undefined });
  emit();
}

// ---------- Publish (M15, W05) ----------
export function preflight(versionId: string, channel: string, scheduledAt: string): { check: string; ok: boolean; note: string }[] {
  const v = db.versions.find(x => x.id === versionId); const item = v ? db.items.find(i => i.id === v.itemId) : undefined;
  const st = v ? approvalState(v.id) : { approved: false, stale: false, reasons: [] };
  const ig = db.integrations.find(i => channel === 'TikTok' ? i.id === 'ig_tiktok' : channel === 'YouTube' ? i.id === 'ig_youtube' : channel === 'Website' ? i.id === 'ig_cms' : i.id === 'ig_meta');
  const qa = v ? latestQa(v.id) : undefined;
  const checks = [
    { check: 'Actor có quyền publish', ok: can('publish'), note: can('publish') ? ROLE_LABEL[db.currentRole] : permReason('publish') },
    { check: 'Phiên bản đã duyệt đúng hash', ok: !!v && st.approved && !st.stale, note: !v ? 'Không có phiên bản' : !st.approved ? 'Chưa duyệt' : st.stale ? st.reasons.join('; ') : `#${v.hash.slice(0, 8)}` },
    { check: 'QA không hard-block', ok: !!qa && qa.decision !== 'BLOCK' && qa.versionHash === v?.hash, note: qa ? `${qa.decision} ${qa.total}/100` : 'Chưa có QA' },
    { check: 'Bằng chứng còn hiệu lực', ok: !st.reasons.some(r => r.includes('Bằng chứng')), note: st.reasons.filter(r => r.includes('Bằng chứng')).join('; ') || 'OK' },
    { check: 'Kênh/khả năng adapter', ok: !!ig && ig.status !== 'REVOKED', note: ig ? (ig.status === 'CONNECTED' ? 'Adapter kết nối' : ig.status === 'MANUAL' ? 'Chỉ xuất gói thủ công' : 'Chưa kết nối → chỉ xuất thủ công') : 'Không xác định' },
    { check: 'Thời gian lịch hợp lệ (giờ VN)', ok: !!scheduledAt && !isNaN(new Date(scheduledAt).getTime()), note: scheduledAt || 'Thiếu' },
    { check: 'Quyền tài sản (rights)', ok: !item?.derivedFrom || !db.items.find(i => i.id === item.derivedFrom)?.archived, note: 'Tài sản chính chủ/được phép' },
  ];
  return checks;
}
export function schedulePublication(versionId: string, channel: string, account: string, scheduledAt: string, caption: string, alt: string, idempotencyKey: string): Publication {
  if (db.idempotency[idempotencyKey]) { const p = db.publications.find(x => x.id === db.idempotency[idempotencyKey]); if (p) return p; }
  require('publish', 'SCHEDULE_PUBLICATION', 'publication');
  const pf = preflight(versionId, channel, scheduledAt);
  const failed = pf.filter(c => !c.ok && c.check !== 'Kênh/khả năng adapter');
  if (failed.length) { audit('PREFLIGHT', 'publication', versionId, 'DENIED', undefined, failed.map(f => f.check).join('; ')); emit(); throw new DomainError('PREFLIGHT_FAILED', 'Preflight fail-closed: ' + failed.map(f => `${f.check} (${f.note})`).join('; '), 422); }
  const v = db.versions.find(x => x.id === versionId)!; const item = db.items.find(i => i.id === v.itemId)!;
  const dup = db.publications.find(p => p.versionId === versionId && p.channel === channel && !['CANCELLED', 'FAILED'].includes(p.status));
  if (dup) throw new DomainError('DUPLICATE', `Đã có lịch đăng cho phiên bản này trên ${channel} (không đăng trùng)`, 409);
  const ig = db.integrations.find(i => channel === 'TikTok' ? i.id === 'ig_tiktok' : i.id === (channel === 'YouTube' ? 'ig_youtube' : channel === 'Website' ? 'ig_cms' : 'ig_meta'));
  const manual = !ig || ig.status !== 'CONNECTED';
  const p: Publication = { id: uid('pb'), itemId: item.id, versionId, approvedHash: v.hash, channel, account, scheduledAt, status: manual ? 'MANUAL_PENDING' : 'SCHEDULED', remoteUrl: null, idempotencyKey, attempts: [{ no: 1, at: nowIso(), status: manual ? 'EXPORT_READY' : 'SCHEDULED', note: manual ? 'Adapter chưa kết nối → tạo gói đăng thủ công' : 'Đã lên lịch' }], caption, alt, preflight: pf, createdAt: nowIso() };
  db.publications.unshift(p); db.idempotency[idempotencyKey] = p.id; item.publishState = 'SCHEDULED';
  audit('SCHEDULE_PUBLICATION', 'publication', `${item.code} → ${channel}`, 'OK', undefined, p.status); emit(); return p;
}
export function manualConfirm(pubId: string, url: string) {
  require('publish', 'MANUAL_CONFIRM', 'publication', pubId);
  const p = db.publications.find(x => x.id === pubId)!;
  if (p.status !== 'MANUAL_PENDING') throw new DomainError('INVALID_STATE', 'Chỉ xác nhận bài đang chờ đăng thủ công', 409);
  let u: URL; try { u = new URL(url); } catch { throw new DomainError('VALIDATION', 'URL bài đăng không hợp lệ', 400); }
  if (!/^https:$/.test(u.protocol)) throw new DomainError('VALIDATION', 'URL phải là https', 400);
  if (db.publications.some(x => x.remoteUrl === url)) throw new DomainError('DUPLICATE', 'URL đã được ghi nhận cho bài khác', 409);
  p.status = 'MANUAL_CONFIRMED'; p.remoteUrl = url; p.attempts.push({ no: p.attempts.length + 1, at: nowIso(), status: 'MANUAL_CONFIRMED', note: 'Người dùng nhập URL sau khi tự đăng' });
  const item = db.items.find(i => i.id === p.itemId)!; item.publishState = 'PUBLISHED';
  audit('MANUAL_CONFIRM', 'publication', p.id, 'OK', 'MANUAL_PENDING', 'MANUAL_CONFIRMED'); emit();
}
export function reconcile(pubId: string, found: boolean, url?: string) {
  require('publish', 'RECONCILE', 'publication', pubId);
  const p = db.publications.find(x => x.id === pubId)!;
  if (p.status !== 'UNKNOWN') throw new DomainError('INVALID_STATE', 'Chỉ đối soát bài UNKNOWN', 409);
  if (found) { if (!url) throw new DomainError('VALIDATION', 'Cần URL/receipt để xác nhận đã đăng', 400); p.status = 'PUBLISHED_CONFIRMED'; p.remoteUrl = url; db.items.find(i => i.id === p.itemId)!.publishState = 'PUBLISHED'; }
  else p.status = 'FAILED';
  p.attempts.push({ no: p.attempts.length + 1, at: nowIso(), status: found ? 'RECONCILED_FOUND' : 'RECONCILED_NOT_SENT', note: found ? 'Xác nhận có bài trên kênh' : 'Xác nhận chưa gửi – cho phép retry an toàn' });
  audit('RECONCILE', 'publication', p.id, 'OK', 'UNKNOWN', p.status); emit();
}
export function retryPublication(pubId: string) {
  require('publish', 'RETRY_PUBLICATION', 'publication', pubId);
  const p = db.publications.find(x => x.id === pubId)!;
  if (p.status !== 'FAILED') throw new DomainError('UNSAFE_RETRY', 'Chỉ retry khi đã xác minh chưa gửi (FAILED)', 409);
  p.status = 'MANUAL_PENDING'; p.attempts.push({ no: p.attempts.length + 1, at: nowIso(), status: 'RETRY_MANUAL', note: 'Retry → gói thủ công (adapter chưa kết nối)' });
  audit('RETRY_PUBLICATION', 'publication', p.id, 'OK', 'FAILED', 'MANUAL_PENDING'); emit();
}
export function cancelPublication(pubId: string) {
  require('publish', 'CANCEL_PUBLICATION', 'publication', pubId);
  const p = db.publications.find(x => x.id === pubId)!;
  if (!['SCHEDULED', 'MANUAL_PENDING', 'DRAFT_SCHEDULE'].includes(p.status)) throw new DomainError('INVALID_STATE', 'Chỉ hủy lịch chưa gửi', 409);
  p.status = 'CANCELLED'; audit('CANCEL_PUBLICATION', 'publication', p.id, 'OK', undefined, 'CANCELLED'); emit();
}

// ---------- Metrics import (FR-151..155, M16-02) ----------
export const METRIC_FIELDS = ['postId', 'channel', 'date', 'views', 'likes', 'comments', 'shares', 'saves', 'clicks', 'impressions', 'orders', 'orderIds', 'gmvVnd', 'refundVnd', 'feeVnd', 'cogsVnd', 'adsVnd', 'hour'] as const;
export function dryRunMetrics(rows: string[][], mapping: Record<string, number>) {
  const header = rows[0] ?? []; const body = rows.slice(1);
  const valid: MetricRow[] = []; const rejects: { row: number; reason: string }[] = []; const seen = new Set<string>();
  const existing = new Set(db.metrics.map(m => `${m.postId}|${m.date}|${m.datasetVersion}`));
  const allOrderIds = new Set(db.metrics.flatMap(m => m.orderIds));
  body.forEach((r, i) => {
    const g = (k: string) => mapping[k] !== undefined && mapping[k] >= 0 ? (r[mapping[k]] ?? '').trim() : '';
    const n = (k: string) => { const s = g(k).replace(/[.\s₫đ]/g, '').replace(',', '.'); if (s === '') return null; const x = Number(s); return isFinite(x) ? x : NaN; };
    const postId = g('postId'), date = g('date');
    if (!postId) return rejects.push({ row: i + 2, reason: 'Thiếu post ID' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return rejects.push({ row: i + 2, reason: 'Ngày phải dạng YYYY-MM-DD' });
    const key = `${postId}|${date}|import-v1`;
    if (seen.has(key) || existing.has(key)) return rejects.push({ row: i + 2, reason: 'Trùng (post ID + ngày) – bỏ qua' });
    const nums = ['views', 'likes', 'comments', 'shares', 'saves', 'clicks', 'impressions', 'orders', 'gmvVnd', 'refundVnd', 'feeVnd', 'cogsVnd', 'adsVnd', 'hour'].map(k => [k, n(k)] as const);
    const bad = nums.find(([, v]) => Number.isNaN(v) || (v !== null && v < 0));
    if (bad) return rejects.push({ row: i + 2, reason: `Giá trị không hợp lệ ở cột ${bad[0]}` });
    const orderIds = g('orderIds') ? g('orderIds').split(/[|;\s]+/).filter(Boolean) : [];
    const dupOrders = orderIds.filter(o => allOrderIds.has(o));
    seen.add(key);
    const o = Object.fromEntries(nums) as Record<string, number | null>;
    valid.push({ id: uid('m'), postId, publicationId: null, itemId: null, channel: g('channel') || 'Khác', date, views: o.views, reach: null, likes: o.likes, comments: o.comments, shares: o.shares, saves: o.saves, clicks: o.clicks, impressions: o.impressions, orders: o.orders, orderIds: orderIds.filter(x => !dupOrders.includes(x)), gmvVnd: o.gmvVnd, refundVnd: o.refundVnd, feeVnd: o.feeVnd, cogsVnd: o.cogsVnd, adsVnd: o.adsVnd, watchTimeAvg: null, durationSec: null, datasetVersion: 'import-v1', demo: false, hour: o.hour });
    if (dupOrders.length) rejects.push({ row: i + 2, reason: `Đã bỏ ${dupOrders.length} order ID trùng nguồn (dedup, vẫn nhập dòng)` });
  });
  return { header, valid, rejects, checksum: hash(JSON.stringify(rows)) };
}
export function commitMetrics(fileName: string, source: string, period: string, rows: string[][], mapping: Record<string, number>) {
  require('analytics', 'IMPORT_METRICS', 'metric_import');
  const dr = dryRunMetrics(rows, mapping);
  if (db.imports.some(i => i.checksum === dr.checksum)) throw new DomainError('DUPLICATE_IMPORT', 'File này đã được nhập (checksum trùng) – idempotent', 409);
  db.metrics.push(...dr.valid);
  db.imports.unshift({ id: uid('imp'), fileName, source, period, consent: true, total: rows.length - 1, imported: dr.valid.length, rejected: dr.rejects, checksum: dr.checksum, createdAt: nowIso(), kind: 'METRICS' });
  audit('IMPORT_METRICS', 'metric_import', fileName, 'OK', undefined, `${dr.valid.length} dòng, ${dr.rejects.length} cảnh báo/loại`); emit();
  return dr;
}
export function analyticsSummary(rows: MetricRow[], denom: 'views' | 'reach') {
  const sum = (k: keyof MetricRow) => { const v = rows.map(r => r[k] as number | null).filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const views = sum('views'), reach = sum('reach'), likes = sum('likes'), comments = sum('comments'), shares = sum('shares'), saves = sum('saves');
  const clicks = sum('clicks'), impressions = sum('impressions'), orders = sum('orders');
  const engagement = likes === null && comments === null && shares === null && saves === null ? null : (likes ?? 0) + (comments ?? 0) + (shares ?? 0) + (saves ?? 0);
  const gmv = sum('gmvVnd'), refund = sum('refundVnd'), fee = sum('feeVnd'), cogs = sum('cogsVnd'), ads = sum('adsVnd');
  const net = gmv === null ? null : refund === null ? null : gmv - refund;
  const contribution = net === null || fee === null || cogs === null || ads === null ? null : net - cogs - fee - ads;
  return { views, reach, likes, comments, shares, saves, clicks, impressions, orders, engagement, er: ratio(engagement, denom === 'views' ? views : reach), ctr: ratio(clicks, impressions), cvr: ratio(orders, clicks), gmv, net, contribution };
}

// ---------- Experiments (FR-156..158) ----------
export function evaluateExperiment(id: string) {
  const ex = db.experiments.find(e => e.id === id)!;
  const enough = ex.variants.every(v => (v.sample ?? 0) >= ex.minSample);
  const base = ex.variants.find(v => v.label === ex.baseline);
  const rates = ex.variants.map(v => ({ label: v.label, rate: ratio(v.numerator, v.denominator) }));
  const baseRate = rates.find(r => r.label === ex.baseline)?.rate ?? null;
  const lifts = rates.map(r => ({ label: r.label, lift: baseRate && r.rate !== null && baseRate > 0 ? (r.rate - baseRate) / baseRate : null }));
  ex.status = enough ? 'WINNER_PROPOSED' : 'INCONCLUSIVE';
  if (enough) { const best = [...rates].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0))[0]; ex.winner = best.label; ex.winnerReason = `Tỷ lệ cao nhất (${ex.method === 'OBSERVATIONAL' ? 'quan sát – không kết luận nhân quả' : 'randomized'}) – chờ người xác nhận`; }
  else { ex.winner = null; ex.winnerReason = 'Chưa đủ mẫu tối thiểu → inconclusive (underpowered)'; }
  void base; audit('EVALUATE_EXPERIMENT', 'experiment', ex.name, 'OK', undefined, ex.status); emit();
  return { rates, lifts, enough };
}
export function confirmWinner(id: string, reason: string) {
  require('approve', 'CONFIRM_WINNER', 'experiment', id);
  const ex = db.experiments.find(e => e.id === id)!;
  if (ex.status !== 'WINNER_PROPOSED') throw new DomainError('INVALID_STATE', 'Chỉ xác nhận khi đã có đề xuất winner đủ mẫu', 409);
  if (reason.trim().length < 5) throw new DomainError('VALIDATION', 'Ghi điều kiện/lý do xác nhận', 400);
  ex.status = 'WINNER_CONFIRMED'; ex.winnerReason = (ex.winnerReason ?? '') + ` | Xác nhận: ${reason}`; audit('CONFIRM_WINNER', 'experiment', ex.name); emit();
}
export function saveExperiment(ex: Experiment) {
  require('analytics', 'SAVE_EXPERIMENT', 'experiment', ex.id);
  if (!ex.hypothesis.trim() || !ex.primaryMetric.trim() || !ex.stopRule.trim()) throw new DomainError('VALIDATION', 'Cần giả thuyết, chỉ số chính, rule dừng trước khi chạy', 400);
  if (ex.variants.length < 2) throw new DomainError('VALIDATION', 'Cần ≥ 2 biến thể', 400);
  const i = db.experiments.findIndex(e => e.id === ex.id); if (i >= 0) db.experiments[i] = ex; else db.experiments.unshift(ex);
  audit('SAVE_EXPERIMENT', 'experiment', ex.name); emit();
}

// ---------- Export (FR-140, W03) ----------
export function exportEligibility(versionIds: string[], purpose: ExportJob['purpose']) {
  const ok: string[] = []; const excluded: { id: string; reason: string }[] = [];
  for (const id of versionIds) {
    const v = db.versions.find(x => x.id === id); if (!v) { excluded.push({ id, reason: 'Không tồn tại' }); continue; }
    if (purpose === 'DRAFT' || purpose === 'PROMPT_PACK' || purpose === 'REPORT') { ok.push(id); continue; }
    const st = approvalState(id);
    if (!st.approved) excluded.push({ id, reason: 'Chưa duyệt – không vào gói READY' });
    else if (st.stale) excluded.push({ id, reason: 'Approval stale: ' + st.reasons.join('; ') });
    else ok.push(id);
  }
  return { ok, excluded };
}
export function recordExport(job: Omit<ExportJob, 'id' | 'createdAt'>) { db.exports.unshift({ ...job, id: uid('ex'), createdAt: nowIso() }); audit('EXPORT', 'export_job', job.fileName, 'OK', undefined, `${job.purpose} · ${job.versionIds.length} phiên bản`); emit(); }

// ---------- Assets ----------
export function addAsset(a: Omit<MediaAsset, 'id' | 'createdAt' | 'usage' | 'archived'>) { require('edit', 'UPLOAD_ASSET', 'media_asset'); db.assets.unshift({ ...a, id: uid('as'), createdAt: nowIso(), usage: [], archived: false }); audit('UPLOAD_ASSET', 'media_asset', a.name, 'OK', undefined, a.scan); emit(); }

// Helpers for views
export function versionText(v: ContentVersion) { return payloadText(v.payload); }
export function workspaceUpdate(patch: Partial<DB['workspace']>) {
  require('admin', 'UPDATE_WORKSPACE', 'workspace');
  if (patch.budgetMonthVnd !== undefined && patch.budgetMonthVnd !== null && (patch.budgetMonthVnd < 0 || !Number.isInteger(patch.budgetMonthVnd))) throw new DomainError('VALIDATION', 'Hạn mức phải là số nguyên VND ≥ 0', 400);
  if (patch.batchCap !== undefined && (patch.batchCap < 1 || patch.batchCap > 200)) throw new DomainError('VALIDATION', 'Giới hạn batch 1–200', 400);
  if (patch.qaThreshold !== undefined && (patch.qaThreshold < 90 || patch.qaThreshold > 100)) throw new DomainError('VALIDATION', 'Ngưỡng duyệt không được hạ dưới 90 (hard gate)', 400);
  const before = JSON.stringify(db.workspace);
  Object.assign(db.workspace, patch); audit('UPDATE_WORKSPACE', 'workspace', db.workspace.slug, 'OK', before.slice(0, 120), JSON.stringify(patch)); emit();
}
export { RATE_CARD_DEMO };
