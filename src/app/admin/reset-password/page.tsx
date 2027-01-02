import type { Metadata } from "next";
import { AdminResetPassword } from "@/components/admin/AdminResetPassword";

export const metadata: Metadata = {
  title: "إعادة تعيين كلمة السر",
  robots: { index: false, follow: false },
};

export default function AdminResetPasswordPage() {
  return <AdminResetPassword />;
}
