import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminMobileBottomNav } from "@/components/admin/AdminMobileBottomNav";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { Sidebar } from "@/components/admin/Sidebar";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Operação",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-mist print:bg-white">
      <div className="print:hidden">
        <Sidebar />
      </div>
      <div className="md:pl-[260px] print:pl-0">
        <div className="print:hidden">
          <AdminTopbar />
        </div>
        {/* pb extra no mobile: menu inferior fixo não pode cobrir CTAs/submit */}
        <main className="px-4 py-6 pb-36 md:px-10 md:py-8 md:pb-8 print:p-0 print:pb-0">
          {children}
        </main>
        <div className="print:hidden">
          <AdminMobileBottomNav />
        </div>
      </div>
    </div>
  );
}
