# Bản tin Rối loạn nhịp & Tim mạch

Trang tĩnh (GitHub Pages, không cần build) đăng bản tin tuần về rối loạn nhịp, điện sinh lý tim và tim mạch. Trang chủ hiện số mới nhất; mục "Các số trước" lưu mọi số cũ; ô tìm kiếm và các nút chủ đề tìm trên tất cả các số.

## Thêm một số mới

1. Tạo file `issues/YYYY-MM-DD.md` (ngày ra số) theo đúng định dạng bên dưới.
2. Thêm một mục vào đầu mảng `issues` trong `issues/index.json`:

```json
{
  "id": "2027-01-02",
  "file": "2027-01-02.md",
  "week": "29/12/2026–02/01/2027",
  "published": "2027-01-02",
  "headline": "Một câu tóm tắt điều đáng chú ý nhất tuần."
}
```

`id` trùng tên file, không trùng số đã có. Trang tự sắp xếp, số có `id` lớn nhất là số mới nhất.

## Định dạng file số

```markdown
Một đoạn mở đầu ngắn: nguồn đã quét, ghi chú về tuần đó.

## Đáng chú ý nhất tuần

Hai đến ba câu.

## Rối loạn nhịp & Điện sinh lý

### Đề mục tiếng Việt: bài về cái gì và ý chính
*Tên bài gốc tiếng Anh*
**Tên tạp chí**, online DD/MM/YYYY.
Chủ đề: Rung nhĩ, PFA, Triệt đốt

- **Thiết kế:** ...
- **Kết quả chính:** ...
- **Ý nghĩa thực hành:** ...
- **Link:** https://doi.org/... · PMID 12345678

## Tim mạch chung

### ...

## Guideline, phê duyệt, hội nghị

- **Tên mục:** nội dung, có link.
```

Quy ước:
- Mỗi bài bắt đầu bằng `### ` + đề mục tiếng Việt (không cần đánh số, trang tự đánh số). Dòng ngay dưới là tên bài gốc tiếng Anh giữa hai dấu `*`.
- Dòng `Chủ đề:` liệt kê chủ đề, cách nhau bằng dấu phẩy. Dùng lại tên chủ đề đã có khi có thể (Rung nhĩ, Triệt đốt, PFA, Chống đông, Bít tiểu nhĩ trái, Tạo nhịp hệ dẫn truyền, CRT, ICD, Máy tạo nhịp, Theo dõi từ xa, Đột tử, Suy tim, Bệnh mạch vành, Tăng huyết áp, Tim cấu trúc, Điện tâm đồ, Trí tuệ nhân tạo...) để bộ lọc gọn.
- Dòng `**Link:**` được hiện thành nút DOI và PubMed.
- Mục không có `###` (như Guideline) viết dạng gạch đầu dòng.
- Không đưa thông tin bệnh nhân hay thông tin cá nhân lên trang. Tóm tắt bằng lời của mình, không chép nguyên văn bài báo.

## Xem thử trên máy

```
npx http-server -p 8080 .
```
rồi mở http://localhost:8080 (mở thẳng file `index.html` sẽ không tải được số vì trình duyệt chặn đọc file cục bộ).
