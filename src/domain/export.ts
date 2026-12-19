// Export pack builder (SRS 20: ZIP manifest). Nháp luôn gắn “BẢN NHÁP – CHƯA XUẤT BẢN”.
import JSZip from 'jszip';
import type { ContentVersion, ContentItem, Scene, SubtitleCue, ExportJob } from './types';
import { getDB, exportEligibility, recordExport, approvalState, activeApproval, latestQa } from './store';
import { download, sanitizeFileName, srtTime, toCsv, hash, FORMAT_LABEL, secToTc, vnDateKey } from './util';

export const DRAFT_LABEL = 'BẢN NHÁP – CHƯA XUẤT BẢN';
export function versionToMarkdown(item: ContentItem, v: ContentVersion, draft: boolean): string {
  const p = v.payload; const lines: string[] = [];
  if (draft) lines.push(`> ${DRAFT_LABEL}`, '');
  lines.push(`# ${p.title || item.title}`, '', `- Mã: ${item.code} · v${v.versionNo} · hash ${v.hash}`, `- Định dạng: ${FORMAT_LABEL[item.format]} · Kênh: ${item.channel} · SKU: ${item.sku} · ${item.f} · Persona ${item.persona}`, '');
  if (p.hook) lines.push(`**Hook:** ${p.hook}`, '');
  if (p.disclosure) lines.push(`**Disclosure:** ${p.disclosure}`, '');
  if (p.fictionLabel) lines.push('_Câu chuyện minh họa – nhân vật giả định_', '');
  lines.push(p.body, '');
  if (p.scenes?.length) { lines.push('## Phân cảnh', ''); p.scenes.forEach(s => lines.push(`- [${secToTc(s.startSec)}–${secToTc(s.endSec)}] ${s.dialogue} | Hành động: ${s.action} | Shot: ${s.shot} | Chữ: ${s.onScreen}`)); lines.push(''); }
  if (p.pages?.length) { lines.push('## Trang carousel', ''); p.pages.forEach((pg, i) => lines.push(`${i + 1}. **${pg.title}** – ${pg.body} _(nguồn: ${pg.source})_`)); lines.push(''); }
  if (p.cta) lines.push(`**CTA:** ${p.cta}`, '');
  if (p.hashtags?.length) lines.push(p.hashtags.join(' '), '');
  if (p.meta) lines.push(`SEO meta – slug: ${p.meta.slug} · title: ${p.meta.title} · description: ${p.meta.description}`, '');
  if (v.sourceRefs.length) { lines.push('## Nguồn', ''); v.sourceRefs.forEach(r => lines.push(`- ${r.label}: ${r.excerpt} (${r.sourceId})`)); }
  return lines.join('\n');
}
export function scenesToSrt(scenes: Scene[]): string { return scenes.map((s, i) => `${i + 1}\n${srtTime(s.startSec)} --> ${srtTime(s.endSec)}\n${s.dialogue}\n`).join('\n'); }
export function cuesToSrt(cues: SubtitleCue[]): string { return cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n'); }
export function cuesToVtt(cues: SubtitleCue[]): string { return 'WEBVTT\n\n' + cues.map(c => `${srtTime(c.start).replace(',', '.')} --> ${srtTime(c.end).replace(',', '.')}\n${c.text}\n`).join('\n'); }
export function validateCues(cues: SubtitleCue[], duration?: number): string[] {
  const e: string[] = []; const s = [...cues].sort((a, b) => a.start - b.start);
  s.forEach((c, i) => { if (c.end <= c.start) e.push(`Cue ${i + 1}: kết thúc phải sau bắt đầu`); if (i && c.start < s[i - 1].end) e.push(`Cue ${i + 1}: chồng thời gian với cue trước`); if (!c.text.trim()) e.push(`Cue ${i + 1}: trống`); if (duration && c.end > duration) e.push(`Cue ${i + 1}: vượt thời lượng`); });
  return e;
}

export async function exportPack(versionIds: string[], purpose: ExportJob['purpose'], formats: string[], extra?: { name: string; content: string }[]): Promise<{ ok: number; excluded: { id: string; reason: string }[] }> {
  const db = getDB();
  const { ok, excluded } = exportEligibility(versionIds, purpose);
  if (!ok.length && !extra?.length) return { ok: 0, excluded };
  const zip = new JSZip();
  const files: { path: string; sha: string }[] = [];
  const add = (path: string, content: string) => { zip.file(path, content); files.push({ path, sha: hash(content) }); };
  const draft = purpose === 'DRAFT';
  const rows: (string | number | null)[][] = [['code', 'version', 'hash', 'format', 'channel', 'sku', 'f', 'persona', 'status', 'title', 'hook', 'cta']];
  const entries = ok.map(id => {
    const v = db.versions.find(x => x.id === id)!; const item = db.items.find(i => i.id === v.itemId)!;
    const base = `${item.code}_v${v.versionNo}_${sanitizeFileName(item.title)}`;
    if (formats.includes('MD')) add(`${base}.md`, versionToMarkdown(item, v, draft));
    if (formats.includes('TXT')) add(`${base}_caption.txt`, (draft ? DRAFT_LABEL + '\n\n' : '') + [v.payload.hook, v.payload.body, v.payload.cta, v.payload.hashtags.join(' ')].filter(Boolean).join('\n\n'));
    if (formats.includes('SRT') && v.payload.scenes?.length) add(`${base}.srt`, scenesToSrt(v.payload.scenes));
    if (formats.includes('JSON')) add(`${base}.json`, JSON.stringify({ draft, item: { code: item.code, format: item.format }, version: { no: v.versionNo, hash: v.hash, payload: v.payload, source_refs: v.sourceRefs } }, null, 2));
    rows.push([item.code, v.versionNo, v.hash, item.format, item.channel, item.sku, item.f, item.persona, v.status, v.payload.title, v.payload.hook, v.payload.cta]);
    const ap = activeApproval(id); const qa = latestQa(id);
    return { content_version_id: v.id, hash: v.hash, item: item.code, campaign: item.campaignId, sku: item.sku, platform: item.channel, status: v.status, approved_at: ap?.at ?? null, approved_by: ap?.actor ?? null, qa_report_id: qa?.id ?? null, qa_total: qa?.total ?? null, dependencies: { dna_version_id: v.dnaVersionId, approval_stale: approvalState(v.id).stale } };
  });
  if (formats.includes('CSV')) add('summary.csv', toCsv(rows));
  extra?.forEach(x => add(x.name, x.content));
  const exportId = 'export_' + Date.now().toString(36);
  const manifest = {
    export_id: exportId, purpose, label: draft ? DRAFT_LABEL : purpose === 'READY' ? 'READY – chỉ phiên bản đã duyệt' : purpose, created_at: new Date().toISOString(), timezone: 'Asia/Ho_Chi_Minh',
    workspace: db.workspace.slug, mode: db.workspace.mode, entries, excluded, files,
    license: 'Nội dung nội bộ Teenie; tài sản media phải là chính chủ/được cấp phép.',
    instructions: purpose === 'TIKTOK' ? 'Đăng thủ công trên TikTok, sau đó nhập URL tại /publish/history để xác nhận. Không dùng Direct Post.' : purpose === 'AFFILIATE' ? 'Gửi KOC thủ công; chỉ dùng claim được phép; giữ disclosure.' : purpose === 'PROMPT_PACK' ? 'Prompt pack – CHƯA render video. Dùng với công cụ được cấp quyền.' : 'Xem summary.csv và từng file.',
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  const blob = await zip.generateAsync({ type: 'blob' });
  const fileName = `teenie_${purpose.toLowerCase()}_${vnDateKey()}_${exportId.slice(-5)}.zip`;
  download(fileName, blob, 'application/zip');
  recordExport({ purpose, versionIds: ok, formats, manifest, fileName, excluded });
  return { ok: ok.length, excluded };
}
