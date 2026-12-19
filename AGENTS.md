# AGENTS.md – hướng dẫn cho agent/lập trình viên

- Mọi thay đổi trạng thái đi qua hàm trong `src/domain/store.ts` (kiểm quyền → kiểm state/invariant → ghi audit → emit). UI không tự sửa `db` trừ các thao tác đơn giản qua `mutate` có `audit`.
- Không hạ ngưỡng QA dưới 90, không cho override hard-block, không sửa phiên bản APPROVED (luôn tạo phiên bản mới).
- Không đưa giá, GMV, review, chứng nhận chưa có nguồn vào seed hoặc nội dung sinh ra. Thiếu dữ liệu → `null` → hiển thị N/A.
- Thêm màn hình: cập nhật `src/screens.ts` + route trong `src/App.tsx`, chạy `npm run verify:registry`.
- Thêm luật claim: `src/domain/seed.ts` (claimRules) + case trong `evalCases` + test trong `tests/`.
- Trước khi commit: `npm run build && npm test && npm run verify:registry`.
