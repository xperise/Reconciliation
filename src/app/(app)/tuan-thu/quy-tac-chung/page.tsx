import { redirect } from 'next/navigation';

/** Quy tắc chung đã chuyển vào Cấu hình (tab Quy tắc chung); giữ đường cũ cho liên kết trong thông báo / email cũ. */
export default function Page() {
  redirect('/tuan-thu/cau-hinh?tab=quy-tac-chung');
}
