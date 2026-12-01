import { tokenAdmin, xoaTokenAdmin } from './admin-session';

/**
 * Gọi Corporate API (GraphQL) của admin bằng phiên dịch vụ.
 * Nguồn: tài liệu "API trang Corporate Sum & Corporate Detail", trang 1–5 (tên query, tham số, token không có Bearer).
 *
 * LƯU Ý: tài liệu chỉ nêu tên query và tham số, không nêu đầy đủ tên trường trả về. Các trường trong
 * câu truy vấn dưới đây là giả định theo tên thường gặp; cần đối chiếu với docs/api/corporate-sum-and-detail.md
 * trong repo prod-admin ở lần gọi đầu tiên. Nếu lỗi "Cannot query field", sửa đúng tên trường tại đây.
 */

export const CORPORATE_API_URL_ENV = 'UTS_CORPORATE_API_URL';

const Q_CHI_TIET = `query CorporateDetail($corporate_id: String!) {
  corporate(corporate_id: $corporate_id) {
    corporate_id name display_name tax_code address email phone_number
    contract { contract_id contract_date effective_date monthly_limit file_url reconciliation_cycle }
  }
}`;

// Schema thực tế (xác nhận từ lỗi máy chủ): corporates trả về danh sách Corporate trực tiếp, không có items/last_id.
const Q_DANH_SACH = `query Corporates($last_id: String, $limit: Int!, $search_value: String) {
  corporates(last_id: $last_id, limit: $limit, search_value: $search_value) {
    corporate_id name display_name tax_code address email phone_number status
  }
}`;

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const url = process.env[CORPORATE_API_URL_ENV];
  if (!url) throw new Error(`Thiếu ${CORPORATE_API_URL_ENV}.`);
  for (let lan = 0; lan < 2; lan++) {
    const token = await tokenAdmin();
    let r: Response;
    try {
      r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: token },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e: any) {
      const ly = e?.cause?.code ?? e?.cause?.message ?? e?.name ?? 'không rõ';
      const may = (() => { try { return new URL(url).host; } catch { return 'địa chỉ không hợp lệ'; } })();
      throw new Error(`Không kết nối được tới Corporate API (${may}): ${ly}. Kiểm tra UTS_CORPORATE_API_URL (phải kết thúc bằng /graphql/v1).`);
    }
    if (r.status === 401 && lan === 0) { xoaTokenAdmin(); continue; }
    const j: any = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Corporate API HTTP ${r.status}`);
    if (j?.errors?.length) throw new Error(`Corporate API: ${j.errors.map((e: any) => e.message).join('; ')}`);
    return j.data as T;
  }
  throw new Error('Corporate API: không xác thực được.');
}

export type HopDongAdmin = {
  corporate_id: string;
  ten: string;             // tên pháp nhân
  ten_hien_thi: string | null;
  mst: string | null;
  dia_chi: string | null;
  email: string | null;
  so_dien_thoai: string | null;
  so_hop_dong: string | null;
  ngay_ky: string | null;  // YYYY-MM-DD
  hieu_luc_tu: string | null; // YYYY-MM
  file_url: string | null;
  trang_thai?: string | null;
};

const chuoi = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);
const ngayYMD = (x: unknown) => { const s = chuoi(x); return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null; };
const thangYM = (x: unknown) => { const s = ngayYMD(x); return s ? s.slice(0, 7) : null; };

/** Chi tiết công ty và hợp đồng trên admin, đã chuẩn hoá. */
export async function layHopDongAdmin(corporateId: string): Promise<HopDongAdmin> {
  const d = await gql<any>(Q_CHI_TIET, { corporate_id: corporateId });
  const c = d?.corporate;
  if (!c) throw new Error('Không tìm thấy công ty trên admin.');
  return {
    corporate_id: corporateId,
    ten: chuoi(c.name) ?? '',
    ten_hien_thi: chuoi(c.display_name),
    mst: chuoi(c.tax_code),
    dia_chi: chuoi(c.address),
    email: chuoi(c.email),
    so_dien_thoai: chuoi(c.phone_number),
    so_hop_dong: chuoi(c.contract?.contract_id),
    ngay_ky: ngayYMD(c.contract?.contract_date),
    hieu_luc_tu: thangYM(c.contract?.effective_date),
    file_url: chuoi(c.contract?.file_url),
  };
}

/** Toàn bộ công ty trên admin (phân trang theo last_id), dùng để đồng bộ master data. */
/** Công ty đã duyệt trên admin (status APPROVED — theo tài liệu, bước Verify). */
export async function danhSachCongTyDaDuyet(): Promise<HopDongAdmin[]> {
  const tat = await danhSachCongTyAdmin('');
  return tat.filter((c) => c.trang_thai === 'APPROVED');
}

export async function danhSachCongTyAdmin(tim = ''): Promise<HopDongAdmin[]> {
  const ds: HopDongAdmin[] = [];
  let last: string | null = null;
  for (let trang = 0; trang < 1000; trang++) {
    const d: any = await gql<any>(Q_DANH_SACH, { last_id: last, limit: 100, search_value: tim });
    const items: any[] = Array.isArray(d?.corporates) ? d.corporates : [];
    for (const c of items) ds.push({
      corporate_id: String(c.corporate_id), ten: chuoi(c.name) ?? '', ten_hien_thi: chuoi(c.display_name), mst: chuoi(c.tax_code),
      dia_chi: chuoi(c.address), email: chuoi(c.email), so_dien_thoai: chuoi(c.phone_number), so_hop_dong: null, ngay_ky: null, hieu_luc_tu: null, file_url: null, trang_thai: chuoi(c.status),
    });
    // Phân trang: lấy corporate_id của dòng cuối làm con trỏ cho trang kế; hết dòng thì dừng
    if (items.length < 100) break;
    const next = String(items[items.length - 1].corporate_id ?? '');
    if (!next || next === last) break;
    last = next;
  }
  return ds;
}
