import { cookies } from "next/headers";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  const signedInHint = cookies().has("ts_session");
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader signedInHint={signedInHint} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
