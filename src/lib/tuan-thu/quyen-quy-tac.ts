/** Quyền sửa/xoá quy tắc sau kích hoạt, theo phòng sở hữu quy tắc (SQL 68). Không có dòng = mặc định. */
export type SauKichHoat = 'tu_do' | 'qua_duyet' | 'khong';
export type QuyenQuyTac = {
  phong_ban: string;
  cho_sua: boolean;
  cho_xoa: boolean;
  truong_sua: string[];
  sau_kich_hoat: SauKichHoat;
  phong_khac_sua: string[];
  admin_tat_ca: boolean;
};

export const TRUONG_QUY_TAC = [
  { key: 'noi_dung', ten: 'Nội dung' },
  { key: 'gia_tri', ten: 'Giá trị' },
  { key: 'can_cu', ten: 'Căn cứ' },
] as const;

export const SAU_NHAN: Record<SauKichHoat, string> = {
  tu_do: 'Tự sửa, không duyệt',
  qua_duyet: 'Qua đề xuất sửa đổi và quorum',
  khong: 'Không cho sửa',
};

export function quyenMacDinh(pb: string): QuyenQuyTac {
  return { phong_ban: pb, cho_sua: true, cho_xoa: true, truong_sua: ['noi_dung', 'gia_tri', 'can_cu'], sau_kich_hoat: 'tu_do', phong_khac_sua: [], admin_tat_ca: true };
}

/** Quyền thực tế của một phòng: dòng cấu hình nếu có, không thì mặc định. */
export function quyenCua(pb: string, dong: Partial<QuyenQuyTac> | null | undefined): QuyenQuyTac {
  return dong ? { ...quyenMacDinh(pb), ...dong, phong_ban: pb } as QuyenQuyTac : quyenMacDinh(pb);
}
