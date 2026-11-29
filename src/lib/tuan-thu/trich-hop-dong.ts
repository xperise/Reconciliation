import { goiMoHinh } from './ai-provider';

/**
 * Điền sẵn thông tin khi upload hợp đồng: agent đọc PDF và trả về các trường của form.
 * Chỉ điền những gì có trong văn bản; không tìm thấy thì để trống (null). Người dùng luôn sửa được.
 */
export type TrichHopDong = {
  ten_khach: string | null;
  ten_cong_ty_raw: string | null;
  so_hop_dong: string | null;
  ngay_ky: string | null;        // YYYY-MM-DD
  hieu_luc_tu: string | null;    // YYYY-MM (tháng bắt đầu áp dụng cho bảng kê)
  phong_ban: { ten: string; ma: string }[];
  khong_tim_thay: string[];      // các trường agent không tìm thấy trong văn bản
  trich_dan: Record<string, string>; // trích đoạn ngắn làm căn cứ cho từng trường
};

const SYS = `Bạn trích thông tin từ hợp đồng khách hàng (tiếng Việt) để điền sẵn một biểu mẫu.
Chỉ dùng nội dung văn bản. Không suy đoán. Không tìm thấy thì ghi null.
Trả về DUY NHẤT một đối tượng JSON, không có chữ nào khác, không có markdown.`;

const YEU_CAU = `Trích các trường sau và trả về JSON đúng cấu trúc:
{
  "ten_khach": tên pháp nhân bên khách hàng (bên mua dịch vụ), nguyên văn,
  "ten_cong_ty_raw": cùng tên pháp nhân nhưng đúng như thường xuất trong file raw (nếu hợp đồng có tên viết tắt hoặc tên giao dịch thì ghi tên đó), nếu không rõ thì null,
  "so_hop_dong": số hợp đồng chính, nguyên văn,
  "ngay_ky": ngày ký hợp đồng dạng YYYY-MM-DD,
  "hieu_luc_tu": tháng bắt đầu có hiệu lực áp dụng cho bảng kê dạng YYYY-MM (lấy từ điều khoản hiệu lực; nếu không có thì null),
  "phong_ban": danh sách phòng ban / cost center trong phụ lục nếu có, dạng [{"ten": "...", "ma": "..."}],
  "khong_tim_thay": danh sách tên các trường ở trên mà văn bản không có,
  "trich_dan": {tên trường: đoạn trích ngắn (tối đa 25 từ) làm căn cứ}
}`;

function layJson(text: string): any {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Agent không trả về dữ liệu đúng định dạng.');
  return JSON.parse(text.slice(a, b + 1));
}
const chuoi = (v: unknown) => (typeof v === 'string' && v.trim() && v.trim().toLowerCase() !== 'null' ? v.trim() : null);
const ngay = (v: unknown) => { const c = chuoi(v); return c && /^\d{4}-\d{2}-\d{2}$/.test(c) ? c : null; };
const thang = (v: unknown) => { const c = chuoi(v); return c && /^\d{4}-\d{2}$/.test(c) ? c : null; };

export async function trichThongTinHopDong(files: { ten: string; base64: string }[]): Promise<TrichHopDong> {
  const docs = files.map((f) => ({ type: 'document', title: f.ten, source: { type: 'base64', media_type: 'application/pdf', data: f.base64 } }));
  const d = await goiMoHinh({ max_tokens: 1500, system: SYS, messages: [{ role: 'user', content: [...docs, { type: 'text', text: YEU_CAU }] }] });
  const text = (d.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n');
  const j = layJson(text);
  const pb = Array.isArray(j.phong_ban) ? j.phong_ban
    .map((x: any) => ({ ten: chuoi(x?.ten) ?? '', ma: chuoi(x?.ma) ?? '' })).filter((x: any) => x.ten) : [];
  const trich: Record<string, string> = {};
  if (j.trich_dan && typeof j.trich_dan === 'object') for (const [k, v] of Object.entries(j.trich_dan)) { const c = chuoi(v); if (c) trich[k] = c.slice(0, 200); }
  return {
    ten_khach: chuoi(j.ten_khach), ten_cong_ty_raw: chuoi(j.ten_cong_ty_raw), so_hop_dong: chuoi(j.so_hop_dong),
    ngay_ky: ngay(j.ngay_ky), hieu_luc_tu: thang(j.hieu_luc_tu), phong_ban: pb,
    khong_tim_thay: Array.isArray(j.khong_tim_thay) ? j.khong_tim_thay.map(String) : [], trich_dan: trich,
  };
}
