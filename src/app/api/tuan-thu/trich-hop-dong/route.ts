import { NextRequest, NextResponse } from 'next/server';
import { nguoiTT } from '@/lib/tuan-thu/db';
import { trichThongTinHopDong } from '@/lib/tuan-thu/trich-hop-dong';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Giới hạn an toàn cho máy chủ (Vercel giới hạn body khoảng 4,5 MB)
const TOI_DA_BYTE = 4 * 1024 * 1024;

/** Đọc hợp đồng PDF để điền sẵn form. Chỉ admin hoặc người quản trị Tuân thủ. */
export async function POST(req: NextRequest) {
  const n = await nguoiTT();
  if (!n || !(n.laAdmin || n.phong_ban)) return NextResponse.json({ ok: false, error: 'Không có quyền.' }, { status: 403 });
  try {
    const fd = await req.formData();
    const files = (fd.getAll('tep') as File[]).filter((f) => f && f.size);
    if (!files.length) return NextResponse.json({ ok: false, error: 'Chưa chọn file PDF.' }, { status: 400 });
    if (files.some((f) => !/\.pdf$/i.test(f.name))) return NextResponse.json({ ok: false, error: 'Chỉ nhận file PDF.' }, { status: 400 });
    const tong = files.reduce((s, f) => s + f.size, 0);
    if (tong > TOI_DA_BYTE) return NextResponse.json({ ok: false, error: 'Các file quá lớn để đọc tự động (trên 4 MB). Nhập tay phần còn lại.' }, { status: 413 });
    const dl = await Promise.all(files.map(async (f) => ({ ten: f.name, base64: Buffer.from(await f.arrayBuffer()).toString('base64') })));
    const ketQua = await trichThongTinHopDong(dl);
    return NextResponse.json({ ok: true, ketQua });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
