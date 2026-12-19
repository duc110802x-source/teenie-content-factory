// Kiểm tra: 67 màn hình trong src/screens.ts đều có route trong src/App.tsx; feature-registry có đủ FR-001..160.
import { readFileSync } from 'node:fs';
const screens = readFileSync(new URL('../src/screens.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const reg = JSON.parse(readFileSync(new URL('../docs/feature-registry.json', import.meta.url), 'utf8'));
const routes = [...screens.matchAll(/\['([SM]\d\d-\d\d)', '[^']+', '([^']+)'/g)].map(m => ({ id: m[1], route: m[2] }));
const appRoutes = new Set([...app.matchAll(/\['(\/[^']*)', </g)].map(m => m[1]).concat(['/login']));
let fail = 0;
if (routes.length !== 67) { console.error(`✗ Registry có ${routes.length} màn hình (kỳ vọng 67)`); fail++; }
for (const r of routes) if (!appRoutes.has(r.route)) { console.error(`✗ ${r.id} ${r.route} chưa có route`); fail++; }
const ids = new Set(reg.features.map(f => f.id));
for (let i = 1; i <= 160; i++) { const id = `FR-${String(i).padStart(3, '0')}`; if (!ids.has(id)) { console.error(`✗ Thiếu ${id} trong feature-registry`); fail++; } }
const by = reg.features.reduce((a, f) => (a[f.status] = (a[f.status] ?? 0) + 1, a), {});
console.log(`Màn hình: ${routes.length} · Route: ${appRoutes.size} · FR: ${ids.size} · trạng thái: ${JSON.stringify(by)}`);
if (fail) { console.error(`${fail} lỗi`); process.exit(1); } else console.log('✓ Registry khớp');
