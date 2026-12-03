/**
 * Quy tắc chung cho mọi khách (SQL 88, đặc tả hợp nhất Phần A). Lõi thuần, không gọi DB.
 *  - So nội dung một quy tắc của khách với bản chung cùng mã: trùng / gần giống / khác.
 *  - Hợp đồng mới: quy tắc trùng bản chung thì kế thừa (không cần chốt lại); khác thì giữ riêng và cảnh báo.
 *    Mã chung mà agent không rút ra thì thêm vào dạng kế thừa.
 *  - Bản chung mới (thêm / sửa / bỏ): khách đang kế thừa đi theo bản mới; khách có bản riêng cùng mã thì GIỮ bản riêng,
 *    gắn cảnh báo để phòng sở hữu chọn gộp vào bản chung hay giữ riêng (không tự chuyển).
 *  - Gợi ý nâng quy tắc riêng lên chung khi quy tắc giống nhau xuất hiện ở hơn NGUONG_GOI_Y khách.
 */

/** Gợi ý nâng lên chung khi quy tắc xuất hiện ở hơn số khách này (chốt 03/12/2026: trên 3). */
export const NGUONG_GOI_Y = 3;

export type LoaiThayDoiChung = 'them' | 'sua' | 'sua_nho' | 'bo';
export const TEN_LOAI_CHUNG: Record<LoaiThayDoiChung, string> = {
  them: 'Thêm quy tắc chung',
  sua: 'Sửa nội dung',
  sua_nho: 'Sửa nhỏ (không đổi nghĩa)',
  bo: 'Bỏ quy tắc chung',
};

export type NoiDungQuyTac = { ma: string; phong_ban: string; noi_dung: string; gia_tri?: string | null; can_cu?: string | null; nhom?: string | null; cach_kiem?: string | null; muc_do?: string | null };
export type QuyTacChung = NoiDungQuyTac & { id: string; phien_ban: number };
export type QuyTacKhach = NoiDungQuyTac & { id?: string; hop_dong_id: string; chung_id?: string | null; chung_phien_ban?: number | null };
export type SoSanh = 'trung' | 'gan' | 'khac';

/** Chữ thường, bỏ dấu, chỉ giữ chữ và số, gộp khoảng trắng. */
export function chuanHoa(s: string | null | undefined): string {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd')
    .toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
}

function tu(s: string): Set<string> { return new Set(chuanHoa(s).split(' ').filter(Boolean)); }

/** Độ giống theo từ (Jaccard) của hai đoạn chữ, 0..1. */
export function doGiong(a: string | null | undefined, b: string | null | undefined): number {
  const x = tu(a ?? ''), y = tu(b ?? '');
  if (!x.size && !y.size) return 1;
  let chung = 0;
  x.forEach((w) => { if (y.has(w)) chung++; });
  return chung / (x.size + y.size - chung);
}

/**
 * So một quy tắc với một quy tắc khác (thường là bản chung cùng mã).
 *  - trung: nội dung và giá trị giống hệt sau khi chuẩn hoá.
 *  - gan: giá trị giống và nội dung giống từ 60% trở lên.
 *  - khac: còn lại (giá trị khác là khác, dù chữ gần giống).
 */
export function soSanhQuyTac(a: Pick<NoiDungQuyTac, 'noi_dung' | 'gia_tri'>, b: Pick<NoiDungQuyTac, 'noi_dung' | 'gia_tri'>): SoSanh {
  const giaTriGiong = chuanHoa(a.gia_tri) === chuanHoa(b.gia_tri);
  if (!giaTriGiong) return 'khac';
  if (chuanHoa(a.noi_dung) === chuanHoa(b.noi_dung)) return 'trung';
  return doGiong(a.noi_dung, b.noi_dung) >= 0.6 ? 'gan' : 'khac';
}

/** Cảnh báo trên quy tắc riêng của khách. `da_xu_ly = 'giu_rieng'`: phòng đã chọn giữ riêng ở phiên bản chung này. */
export type CanhBaoChung = { loai: 'trung' | 'gan' | 'khac' | 'bo'; chung_id: string; phien_ban: number; luc: string; da_xu_ly?: 'giu_rieng'; nguoi?: string | null; xu_ly_luc?: string };

/** Cảnh báo còn chờ phòng xử lý. */
export function canhBaoCho(cb: CanhBaoChung | null | undefined): boolean { return !!cb && !cb.da_xu_ly; }

/** Phiên bản chung mà phòng đã chọn giữ riêng (để không cảnh báo lại cùng phiên bản). */
export function giuRiengPhienBan(cb: CanhBaoChung | null | undefined): number | null { return cb?.da_xu_ly === 'giu_rieng' ? cb.phien_ban : null; }

export type DongKeThua = {
  /** Quy tắc đã sửa cho hợp đồng mới: kế thừa thì mang chung_id, nội dung bản chung và đã chốt. */
  rows: (NoiDungQuyTac & { chung_id: string | null; chung_phien_ban: number | null; canh_bao_chung: CanhBaoChung | null; chot?: string })[];
  keThua: number; them: number; canhBao: number;
};

/**
 * Hợp đồng mới: đối chiếu quy tắc agent rút ra với bộ chung.
 * Trùng → kế thừa (chốt sẵn; giữ căn cứ của hợp đồng này). Gần giống / khác → giữ riêng, gắn cảnh báo (không chặn kích hoạt).
 * Mã chung không có trong danh sách → thêm dạng kế thừa.
 */
export function keThuaChung<T extends NoiDungQuyTac>(rows: T[], chung: QuyTacChung[], luc: string): DongKeThua {
  const theoMa = new Map(chung.map((c) => [c.ma.toUpperCase(), c]));
  const daCo = new Set<string>();
  let keThua = 0, canhBao = 0, them = 0;
  const out: DongKeThua['rows'] = rows.map((r) => {
    const c = theoMa.get(r.ma.toUpperCase());
    daCo.add(r.ma.toUpperCase());
    if (!c) return { ...r, chung_id: null, chung_phien_ban: null, canh_bao_chung: null };
    const ss = soSanhQuyTac(r, c);
    if (ss === 'trung') {
      keThua++;
      return { ...r, ...noiDungCua(c), can_cu: r.can_cu || c.can_cu || null, chung_id: c.id, chung_phien_ban: c.phien_ban, canh_bao_chung: null, chot: 'dong_y' };
    }
    canhBao++;
    return { ...r, chung_id: null, chung_phien_ban: null, canh_bao_chung: { loai: ss, chung_id: c.id, phien_ban: c.phien_ban, luc } };
  });
  for (const c of chung) {
    if (daCo.has(c.ma.toUpperCase())) continue;
    them++;
    out.push({ ...noiDungCua(c), chung_id: c.id, chung_phien_ban: c.phien_ban, canh_bao_chung: null, chot: 'dong_y' });
  }
  return { rows: out, keThua, them, canhBao };
}

export function noiDungCua(c: NoiDungQuyTac): NoiDungQuyTac {
  return { ma: c.ma, phong_ban: c.phong_ban, noi_dung: c.noi_dung, gia_tri: c.gia_tri ?? null, can_cu: c.can_cu ?? null, nhom: c.nhom ?? null,
    cach_kiem: c.cach_kiem ?? 'head_xem', muc_do: c.muc_do ?? 'giai_trinh' };
}

export type ViecApChung =
  | { kieu: 'cap_nhat_ke_thua'; id: string; hop_dong_id: string }
  | { kieu: 'them_ke_thua'; hop_dong_id: string }
  | { kieu: 'canh_bao'; id: string; hop_dong_id: string; phong_ban: string; canh_bao: CanhBaoChung }
  | { kieu: 'tach_rieng'; id: string; hop_dong_id: string; phong_ban: string; canh_bao: CanhBaoChung };

/**
 * Bản chung `c` vừa có hiệu lực (thêm / sửa / sửa nhỏ / bỏ). Với mỗi hợp đồng, việc cần làm:
 *  - Đang kế thừa mã này → thêm / sửa: cập nhật theo bản mới; bỏ: tách thành quy tắc riêng và cảnh báo.
 *  - Có bản riêng cùng mã → giữ bản riêng, cảnh báo (trùng / gần / khác) để phòng chọn gộp hay giữ.
 *    Bản riêng đã chọn giữ riêng ở đúng phiên bản này thì không cảnh báo lại.
 *  - Không có mã này → thêm dạng kế thừa (chỉ khi thêm mới).
 */
export function viecKhiApChung(c: QuyTacChung, loai: LoaiThayDoiChung, hopDong: string[], quyTac: (QuyTacKhach & { id: string; canh_bao_chung?: CanhBaoChung | null })[], luc: string): ViecApChung[] {
  const out: ViecApChung[] = [];
  const ma = c.ma.toUpperCase();
  for (const hd of hopDong) {
    const q = quyTac.find((x) => x.hop_dong_id === hd && x.ma.toUpperCase() === ma);
    if (!q) { if (loai === 'them') out.push({ kieu: 'them_ke_thua', hop_dong_id: hd }); continue; }
    if (q.chung_id === c.id) {
      if (loai === 'bo') out.push({ kieu: 'tach_rieng', id: q.id, hop_dong_id: hd, phong_ban: q.phong_ban, canh_bao: { loai: 'bo', chung_id: c.id, phien_ban: c.phien_ban, luc } });
      else out.push({ kieu: 'cap_nhat_ke_thua', id: q.id, hop_dong_id: hd });
      continue;
    }
    if (loai === 'bo') continue;
    const giu = giuRiengPhienBan(q.canh_bao_chung);
    if (giu != null && giu >= c.phien_ban) continue;
    out.push({ kieu: 'canh_bao', id: q.id, hop_dong_id: hd, phong_ban: q.phong_ban, canh_bao: { loai: soSanhQuyTac(q, c), chung_id: c.id, phien_ban: c.phien_ban, luc } });
  }
  return out;
}

/**
 * Gợi ý nâng một quy tắc riêng lên chung: đếm các khách (kể cả khách này) có quy tắc cùng mã, cùng phòng,
 * nội dung trùng hoặc gần giống và chưa kế thừa bản chung. Gợi ý khi số khách > NGUONG_GOI_Y.
 * Mã đã có bản chung thì không gợi ý (dùng luồng sửa quy tắc chung).
 */
export function goiYNangChung(q: QuyTacKhach, tatCa: QuyTacKhach[], maDaChung: Set<string>, nguong = NGUONG_GOI_Y): { goiY: boolean; khach: string[] } {
  if (q.chung_id || maDaChung.has(q.ma.toUpperCase())) return { goiY: false, khach: [] };
  const khach = new Set<string>([q.hop_dong_id]);
  for (const x of tatCa) {
    if (x.hop_dong_id === q.hop_dong_id || x.chung_id) continue;
    if (x.ma.toUpperCase() !== q.ma.toUpperCase() || x.phong_ban !== q.phong_ban) continue;
    if (soSanhQuyTac(x, q) !== 'khac') khach.add(x.hop_dong_id);
  }
  return { goiY: khach.size > nguong, khach: Array.from(khach) };
}

/** Ai được đề xuất thay đổi quy tắc chung của một phòng: mọi người trong phòng đó (scope của mình), admin cho mọi phòng. */
export function duocDeXuatChung(n: { laAdmin?: boolean; phong_ban?: string | null }, phongQuyTac: string): boolean {
  return !!n.laAdmin || (!!n.phong_ban && n.phong_ban === phongQuyTac);
}

export type NguoiSuaTrucTiep = { loai: 'phong' | 'nguoi'; gia_tri: string };

/**
 * Người được sửa trực tiếp một loại thay đổi (SQL 89): khớp người cụ thể hoặc phòng trong danh sách của chính sách loại đó.
 * Vẫn phải được đề xuất trong phòng của quy tắc (`duocDeXuatChung`) — hàm này chỉ quyết định có bỏ qua chuỗi duyệt không.
 */
export function duocSuaTrucTiep(n: { id: string; phong_ban?: string | null }, ds: NguoiSuaTrucTiep[] | null | undefined): boolean {
  return (ds ?? []).some((x) => !!x?.gia_tri && ((x.loai === 'nguoi' && x.gia_tri === n.id) || (x.loai === 'phong' && !!n.phong_ban && x.gia_tri === n.phong_ban)));
}

/** Cấp cần duyệt liền trước cấp `so` (bỏ cấp chỉ nhận thông tin); không có → null (đang ở cấp đầu). */
export function capCanDuyetTruoc<T extends { so: number; can?: boolean }>(chuoi: T[], so: number): T | null {
  const truoc = [...chuoi].filter((c) => c.so < so && c.can !== false).sort((a, b) => b.so - a.so);
  return truoc[0] ?? null;
}

/** Quyết định thuộc vòng hiện tại (SQL 93; dòng cũ chưa có vòng = vòng 1). */
export const quyetCuaVong = <T extends { vong?: number | null }>(ds: T[], vong: number | null | undefined): T[] => ds.filter((x) => (x.vong ?? 1) === (vong ?? 1));

/**
 * Không ai duyệt hai cấp liên tiếp: người đã đồng ý ở cấp cần duyệt liền trước không được duyệt cấp này.
 * `duoc` = người được tính ở cấp này (đã bỏ người đề xuất và người duyệt cấp trước). Cấp này không còn ai khác
 * thì giữ danh sách gốc, và chỉ admin được duyệt thay (ghi rõ ngoại lệ).
 */
export function xetCapLienTiep(duocGoc: string[], nguoiDeXuat: string | null | undefined, daDuyetCapTruoc: string[], nguoiId: string, laAdmin: boolean): { duoc: string[]; choPhep: boolean; ngoaiLe: boolean; lyDo?: string } {
  const truoc = new Set(daDuyetCapTruoc);
  const khongDeXuat = duocGoc.filter((u) => u !== nguoiDeXuat);
  const conLai = khongDeXuat.filter((u) => !truoc.has(u));
  const duoc = conLai.length ? conLai : khongDeXuat;
  if (truoc.has(nguoiId)) {
    if (conLai.length) return { duoc, choPhep: false, ngoaiLe: false, lyDo: 'Bạn đã đồng ý ở cấp trước; không duyệt hai cấp liên tiếp. Người khác ở cấp này sẽ duyệt.' };
    if (!laAdmin) return { duoc, choPhep: false, ngoaiLe: false, lyDo: 'Bạn đã đồng ý ở cấp trước; cấp này không còn ai khác — admin duyệt thay.' };
    return { duoc, choPhep: true, ngoaiLe: true };
  }
  const choPhep = duoc.includes(nguoiId) || laAdmin;
  return { duoc, choPhep, ngoaiLe: false, lyDo: choPhep ? undefined : 'Bạn không thuộc người duyệt ở cấp này.' };
}
