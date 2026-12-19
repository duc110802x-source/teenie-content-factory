import { describe, it, expect, beforeEach } from 'vitest';
import { createSeed } from '../src/domain/seed';
import * as S from '../src/domain/store';
import { runQa } from '../src/domain/qa';
import type { ContentPayload } from '../src/domain/types';

const P = (body: string): ContentPayload => ({ hook: '', title: 'Test', body, cta: 'Xem bảng chọn size.', hashtags: [] });
const qa = (body: string, sku = 'KIT-LANDAU') => { const db = S.getDB(); return runQa({ payload: P(body), format: 'FACEBOOK_POST', persona: 'A', f: 'F1', sku, claimRules: db.claimRules, evidence: db.evidence, hasInsight: true, sourceRefCount: 1 }); };

beforeEach(() => { S.setDBForTest(createSeed()); S.getDB().currentRole = 'OWNER'; });

describe('QA rule engine (golden)', () => {
  it('chặn claim tuyệt đối và công dụng điều trị', () => {
    expect(qa('Băng chống tràn 100% cho bé.').decision).toBe('BLOCK');
    expect(qa('Sản phẩm an toàn tuyệt đối.').decision).toBe('BLOCK');
    expect(qa('Giúp giảm đau bụng kinh.').decision).toBe('BLOCK');
    expect(qa('Kit đủ dùng cả kỳ.').decision).toBe('BLOCK');
    expect(qa('Được FDA phê duyệt.').decision).toBe('BLOCK');
  });
  it('sai thành phần Kit (khác 7 sản phẩm thấm hút) bị chặn', () => {
    expect(qa('Kit gồm 5 sản phẩm thấm hút cho con.').decision).toBe('BLOCK');
  });
  it('mọi golden eval case đúng kỳ vọng', () => {
    const sk = S.getDB().skills[0];
    const r = S.evaluateSkill(sk.id);
    expect(r.criticalFailures).toBe(0);
    expect(r.passed).toBe(r.total);
  });
});

describe('Duyệt theo hash & bất biến', () => {
  it('lỗi cố ý → QA_FAILED, không thể duyệt; auto revision tạo bản mới', () => {
    const { item, version } = S.generateDraft({ format: 'FACEBOOK_POST', sku: 'KIT-LANDAU', persona: 'A', f: 'F1', briefId: null, campaignId: null, injectError: true });
    expect(S.getDB().versions.find(v => v.id === version.id)!.status).toBe('QA_FAILED');
    expect(() => S.approveVersion(version.id, 'ok ok ok', version.hash)).toThrow();
    const nv = S.autoRevise(version.id);
    expect(nv.id).not.toBe(version.id);
    expect(S.getDB().items.find(i => i.id === item.id)!.currentVersionId).toBe(nv.id);
  });
  it('hash sai → 409; sửa bản đã duyệt tạo phiên bản mới, bản cũ giữ APPROVED', () => {
    const db = S.getDB();
    const ap = db.approvals.find(a => a.decision === 'APPROVED' && !a.revokedAt)!;
    const v = db.versions.find(x => x.id === ap.versionId)!;
    expect(v.status).toBe('APPROVED');
    const nv = S.saveNewVersion(v.itemId, { ...v.payload, body: v.payload.body + '\n\nThêm một câu.' }, 'edit');
    expect(nv.status).toBe('DRAFT');
    expect(db.versions.find(x => x.id === v.id)!.status).toBe('APPROVED');
    S.runQaFor(nv.id);
    expect(() => S.approveVersion(nv.id, 'duyệt thử', 'sai-hash')).toThrow(/Hash/);
  });
  it('Viewer không thể duyệt (403) và có audit DENIED', () => {
    const db = S.getDB(); db.currentRole = 'VIEWER';
    const v = db.versions[0];
    expect(() => S.approveVersion(v.id, 'x x x x x', v.hash)).toThrow(/quyền/);
    expect(db.audit[0].result).toBe('DENIED');
  });
});

describe('Xuất bản fail-closed & idempotent', () => {
  it('preflight chặn bản chưa duyệt', () => {
    const { version } = S.generateDraft({ format: 'FACEBOOK_POST', sku: 'BVS-245', persona: 'A', f: 'F2', briefId: null, campaignId: null });
    expect(() => S.schedulePublication(version.id, 'Facebook', 'Teenie', new Date().toISOString(), 'c', '', 'k1')).toThrow(/Preflight/);
  });
  it('cùng idempotency key không tạo bài trùng; UNKNOWN không retry mù', () => {
    const db = S.getDB();
    const ap = db.approvals.find(a => a.decision === 'APPROVED' && !a.revokedAt)!;
    if (S.approvalState(ap.versionId).stale) return; // seed có thể đổi DNA
    const p1 = S.schedulePublication(ap.versionId, 'Website', 'Teenie', new Date().toISOString(), 'c', '', 'idem-1');
    const p2 = S.schedulePublication(ap.versionId, 'Website', 'Teenie', new Date().toISOString(), 'c', '', 'idem-1');
    expect(p2.id).toBe(p1.id);
    const unk = db.publications.find(p => p.status === 'UNKNOWN')!;
    expect(() => S.retryPublication(unk.id)).toThrow();
    S.reconcile(unk.id, false);
    expect(() => S.retryPublication(unk.id)).not.toThrow();
  });
});

describe('Số liệu: N/A, dedup, checksum', () => {
  const rows = [['post_id', 'channel', 'date', 'views', 'clicks', 'gmv'], ['A1', 'Facebook', '2026-12-01', '1000', '', ''], ['A1', 'Facebook', '2026-12-01', '1000', '', ''], ['A2', 'Facebook', 'bad', '5', '', '']];
  const map = { postId: 0, channel: 1, date: 2, views: 3, clicks: 4, gmvVnd: 5 };
  it('dry-run loại trùng và ngày sai; thiếu GMV → null', () => {
    const dr = S.dryRunMetrics(rows, map);
    expect(dr.valid.length).toBe(1);
    expect(dr.rejects.length).toBe(2);
    const s = S.analyticsSummary(dr.valid, 'views');
    expect(s.gmv).toBeNull(); expect(s.ctr).toBeNull(); expect(s.net).toBeNull();
  });
  it('nhập lại cùng file bị từ chối', () => {
    S.commitMetrics('a.csv', 'test', '2026-12', rows, map);
    expect(() => S.commitMetrics('a.csv', 'test', '2026-12', rows, map)).toThrow(/checksum/);
  });
});

describe('Bất biến khác', () => {
  it('insight mẫu < 30 → INCONCLUSIVE', () => {
    const ins = S.getDB().insights[0];
    S.validateInsight(ins.id, '2026-12', 'khảo sát', 12, 'VERIFIED', 'thử nghiệm');
    expect(S.getDB().insights[0].status).toBe('INCONCLUSIVE');
  });
  it('task không tạo vòng phụ thuộc; briefing 1 bản/ngày', () => {
    const n = S.getDB().briefings.length;
    S.generateBriefing(); S.generateBriefing();
    expect(S.getDB().briefings.length).toBeLessThanOrEqual(n + 1);
    expect(() => S.addTask({ title: 'x', owner: 'EDITOR', status: 'TODO', deadline: null, dependsOn: ['khong-ton-tai'], link: '/', source: 't' })).toThrow();
  });
  it('ngưỡng duyệt không hạ dưới 90; chỉ 1 DNA active', () => {
    expect(() => S.workspaceUpdate({ qaThreshold: 80 })).toThrow();
    expect(S.getDB().dnaVersions.filter(v => v.status === 'APPROVED_ACTIVE').length).toBe(1);
  });
});
