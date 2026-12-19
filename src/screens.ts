// Screen registry – 67 màn hình chính (SRS phần E, Master Prompt UI). Route trùng tài liệu.
export interface ScreenDef { id: string; name: string; route: string; module: string; moduleName: string; fr: string; match: (p: string) => boolean }
const MOD: Record<string, string> = {
  S00: 'Hệ thống', M01: 'Content Command Center', M02: 'DNA & Brand Brain', M03: 'Market Research', M04: 'Business Decode Studio',
  M05: 'Customer Insight', M06: 'Content Strategy', M07: 'Idea & Hook Factory', M08: 'AI Writing Studio', M09: 'Video Script Factory',
  M10: 'Image & Design Studio', M11: 'AI Video Production', M12: 'Content Repurpose', M13: 'Quality Control', M14: 'Content Library',
  M15: 'Content Distribution', M16: 'Analytics & Self-Learning',
};
const RAW: [string, string, string, string][] = [
  ['S00-01', 'Đăng nhập', '/login', 'SYS'], ['S00-02', 'Thiết lập ban đầu', '/onboarding', 'SYS'], ['S00-03', 'Tìm kiếm toàn hệ thống', '/search', 'SYS,133'],
  ['S00-04', 'Thiết lập workspace', '/settings', 'SYS,007,019,141'], ['S00-05', 'Trung tâm tích hợp', '/settings/integrations', 'SYS,141'], ['S00-06', 'Nhật ký hệ thống', '/settings/audit', 'SYS'],
  ['S00-07', 'Thông báo và hàng đợi', '/inbox', '008,SYS'],
  ['M01-01', 'Tổng quan Content Factory', '/dashboard', '001,003,006,007,008'], ['M01-02', 'Tạo lệnh và bàn điều phối AI', '/runs/new', '002,004,009,010'], ['M01-03', 'Tiến độ sản xuất và job', '/runs/:id', '004,005,007,010'],
  ['M02-01', 'Bộ não DNA', '/dna', '011,012,014,015,016,019,020'], ['M02-02', 'Danh mục sản phẩm & fact', '/dna/products', '013,020'], ['M02-03', 'Kho bằng chứng và Claim', '/dna/evidence', '017,018'], ['M02-04', 'Phiên bản DNA & kiểm tra truy xuất', '/dna/versions', '019,020'],
  ['M03-01', 'Radar thị trường', '/research', '021–025'], ['M03-02', 'Nhập nguồn và khai thác phản hồi', '/research/import', '026,027,028'], ['M03-03', 'Báo cáo cơ hội nội dung', '/research/report', '029,030'],
  ['M04-01', 'Tiếp nhận nguồn Decode', '/decode/new', '031–036'], ['M04-02', 'Phân tích video 16 lớp', '/decode/:id', '033,034,037,038'], ['M04-03', 'Giải mã bài viết/quảng cáo/chiến dịch', '/decode/:id/text', '031,032,035–038'], ['M04-04', 'Công thức & Skill Lab', '/decode/formulas/:id', '039,040'],
  ['M05-01', 'Persona & Customer Journey', '/insights/personas', '041,046'], ['M05-02', 'Kho insight & phản hồi', '/insights', '042–045,047,048'], ['M05-03', 'Kiểm chứng insight và tạo brief', '/insights/:id', '049,050'],
  ['M06-01', 'Chiến lược & campaign', '/strategy', '051–053,055,056,059'], ['M06-02', 'Ma trận sản xuất', '/strategy/:id/matrix', '054,058,060'], ['M06-03', 'Lịch nội dung', '/calendar', '057,060'], ['M06-04', 'Brief chi tiết', '/briefs/:id', '051,053,055,060'],
  ['M07-01', 'Idea Factory', '/ideas', '061,064–067,069,070'], ['M07-02', 'Hook, tiêu đề & CTA', '/ideas/hooks', '062,063,068'], ['M07-03', 'Chấm và so sánh ý tưởng', '/ideas/review', '069,070'],
  ['M08-01', 'Writing Studio', '/write/new', '071–079'], ['M08-02', 'Sản xuất bài hàng loạt', '/write/batch', '080,071–079'], ['M08-03', 'Biên tập và so phiên bản', '/write/:id', '071–079,138'], ['M08-04', 'Xem trước từng kênh', '/write/:id/preview', '071,076–079'],
  ['M09-01', 'Video Script Studio', '/scripts/new', '081–086'], ['M09-02', 'Storyboard & shot list', '/scripts/:id/storyboard', '087,088'], ['M09-03', 'AI video prompt pack', '/scripts/:id/prompts', '089'], ['M09-04', 'Biến thể kịch bản A/B', '/scripts/:id/variants', '090'],
  ['M10-01', 'Image & Design Studio', '/design/new', '091–094'], ['M10-02', 'Carousel & infographic', '/design/carousel', '095,096'], ['M10-03', 'Thumbnail & background', '/design/variants', '097,098'], ['M10-04', 'Brand template & xuất đa kích thước', '/design/templates', '099,100'],
  ['M11-01', 'Video AI Production', '/video/new', '101–104'], ['M11-02', 'Giọng đọc và phụ đề', '/video/:id/audio', '105,106'], ['M11-03', 'Dựng, resize và QA video', '/video/:id/edit', '107,108,109'], ['M11-04', 'Hàng đợi video & chi phí', '/video/jobs', '110,104,107'],
  ['M12-01', 'Repurpose Factory', '/repurpose/new', '111,112,114,115,117–120'], ['M12-02', 'Cắt clip video dài/live', '/repurpose/clips', '113,116'], ['M12-03', 'Kết quả phái sinh & lineage', '/repurpose/:id', '111–120'],
  ['M13-01', 'Hàng đợi kiểm duyệt', '/quality', '121–130'], ['M13-02', 'Review nội dung và nguồn', '/quality/:id', '121–126,129'], ['M13-03', 'Rubric & chấm điểm', '/quality/:id/score', '127,128'], ['M13-04', 'Phê duyệt phiên bản', '/quality/:id/approval', '130,129'],
  ['M14-01', 'Kho nội dung và tìm kiếm', '/library', '131,132,133'], ['M14-02', 'Kho tài sản Media', '/library/media', '134,139'], ['M14-03', 'Hook, kịch bản và công thức thắng', '/library/winners', '135,136,137'], ['M14-04', 'Lịch sử & xuất hàng loạt', '/library/export', '138,139,140'],
  ['M15-01', 'Lịch xuất bản & kênh', '/publish/calendar', '141,142,149'], ['M15-02', 'Trình chuẩn bị đăng đa kênh', '/publish/new', '143–147'], ['M15-03', 'Affiliate Content Pack', '/publish/affiliate', '148'], ['M15-04', 'Trạng thái đăng & đối soát', '/publish/history', '150'],
  ['M16-01', 'Analytics Dashboard', '/analytics', '151–155'], ['M16-02', 'Nhập số liệu & doanh thu', '/analytics/import', '151,154,155'], ['M16-03', 'Thử nghiệm A/B & winner', '/analytics/experiments', '156,157,158'], ['M16-04', 'Skill Improvement Lab', '/analytics/skills', '159'], ['M16-05', 'Đề xuất hành động tiếp theo', '/analytics/actions', '160,158,157'],
];
const STATIC = new Set(RAW.filter(r => !r[2].includes(':')).map(r => r[2]));
function matcher(route: string) {
  const re = new RegExp('^' + route.replace(/:[a-z]+/g, '[^/]+') + '$');
  return (p: string) => re.test(p) && (route.includes(':') ? !STATIC.has(p) : true);
}
export const SCREENS: ScreenDef[] = RAW.map(([id, name, route, fr]) => ({ id, name, route, fr, module: id.slice(0, 3), moduleName: MOD[id.slice(0, 3)], match: matcher(route) }));
