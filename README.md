# Teenie AI Content Factory – bản DEMO

Phần mềm sản xuất nội dung có kiểm soát cho thương hiệu Teenie, xây theo hai tài liệu:
**01 – Đặc tả phần mềm (Vibe Coding) V1.0** và **02 – Master Prompt thiết kế UI V1.0**.

- 16 module (M01–M16), **67 màn hình** đúng route trong tài liệu, 160 yêu cầu chức năng (FR-001…FR-160) được theo dõi ở [`docs/feature-registry.json`](docs/feature-registry.json).
- Chạy hoàn toàn trong trình duyệt, **không cần đăng nhập**: dữ liệu DEMO được lưu ở `localStorage` của từng trình duyệt. Nút **“Đặt lại DEMO”** trên thanh trên cùng khôi phục dữ liệu mẫu.
- Đổi vai trò (Owner / Biên tập / Reviewer / Analyst / Viewer) ở thanh trên cùng để thử phân quyền.

## Luồng nên thử (golden story)

1. **Tổng quan** `/dashboard` → xem việc cần làm, bản tin ngày.
2. **Writing Studio** `/write/new` → bật “chèn lỗi claim cố ý” → Sinh bản nháp → QA **chặn** (chống tràn 100%, đủ dùng cả kỳ…).
3. Ở màn biên tập bấm **Auto revision** → bản mới qua QA → **Gửi duyệt**.
4. **Kiểm duyệt** `/quality/:id/approval` → nhập 8 ký tự đầu của hash để duyệt đúng phiên bản.
5. **Trình chuẩn bị đăng** `/publish/new` → preflight fail-closed → kênh chưa kết nối nên tạo **gói đăng thủ công** → nhập URL ở `/publish/history`.
6. **Nhập số liệu** `/analytics/import` → file mẫu có dòng lỗi cố ý → dry-run → commit; chỉ số thiếu hiển thị **N/A**.

## Nguyên tắc nghiệp vụ đã cài đặt

- Claim cấm (chống tràn 100%, an toàn/không kích ứng tuyệt đối, điều trị, cả ngày/cả kỳ, FDA phê duyệt, review giả…) luôn **hard-block**; Owner cũng không override.
- Claim có điều kiện (3 Không, SAP Nhật, ml, siêu mỏng, ISO, FDA, Dermatest…) cần bằng chứng gốc còn hiệu lực.
- Fact SKU: Mini 185 mm 12 miếng/hộp; 245 mm 18/hộp; 300 mm 8/hộp; 350 mm đang cập nhật; quần S/M 70–90 cm có chỉnh eo; L/XL 90–115 cm cạp co giãn; Kit Lần Đầu 7 sản phẩm thấm hút. Không ghi giá khi chưa có offer duyệt.
- Rubric QA /100; ≥ 90 duyệt được, 80–89 cần lý do reviewer, hard-block không duyệt được. Duyệt theo **hash**; bản đã duyệt **bất biến** – sửa tạo phiên bản mới.
- Xuất bản fail-closed; trạng thái UNKNOWN phải đối soát, không retry mù; idempotency key chống đăng trùng.
- Số liệu không bịa: thiếu dữ liệu → N/A; dedup theo (post, ngày) và order ID; file trùng checksum bị từ chối.

## Giới hạn của bản DEMO (trung thực)

| Hạng mục | Trạng thái |
|---|---|
| AI tạo nội dung | Mock provider tất định (`mock-text-ai`), **không gọi API trả phí** |
| Backend / Supabase / RLS / đăng nhập thật | Chưa có – dữ liệu nằm trong trình duyệt, mỗi người dùng một bản riêng |
| Tạo ảnh, video AI, TTS, ASR, vision | `CONFIG_REQUIRED` – có UI, prompt pack, hàng đợi minh họa |
| Đăng Facebook/Instagram/YouTube/Website tự động | Chưa kết nối – luồng **thủ công** đầy đủ (gói đăng + nhập URL + đối soát) |
| TikTok, Kalodata | Thủ công / nhập CSV |
| Logo, brand kit chính thức | Chưa có – dùng wordmark “TEENIE” + token màu DEMO |
| Chứng nhận Dermatest/FDA/ISO/SAP | Chưa có hồ sơ gốc → `NEEDS_REVIEW`, claim liên quan bị chặn |

## Chạy cục bộ

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 13 test nghiệp vụ (QA golden, hash approval, preflight, idempotency, metrics N/A…)
npm run build      # kiểm tra kiểu + build ra dist/
npm run verify:registry
```

## Cấu trúc

```
src/domain/   types, seed (dữ liệu DEMO), qa (rule engine), ai (mock provider), store (dịch vụ nghiệp vụ + audit), export (ZIP/MD/SRT/VTT)
src/ui/       kit (component dùng chung), Layout (sidebar, topbar, vai trò, thông báo)
src/pages/    sys.tsx + m01…m16.tsx – mỗi file một module
src/screens.ts  registry 67 màn hình
tests/        vitest
```

## Triển khai

Build tĩnh (`dist/`) – đang chạy trên Cloudflare Pages (SPA fallback mặc định):
**https://teenie-content-factory.pages.dev**

```bash
npm run build
npx wrangler pages deploy dist --project-name teenie-content-factory --branch main
```
