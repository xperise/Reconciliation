import { redirect } from 'next/navigation';

/** Đã gộp vào Việc của tôi (tab Đề xuất quy tắc); giữ đường cũ cho liên kết trong thông báo. */
export default function Page() {
  redirect('/tuan-thu/viec?tab=de-xuat');
}
