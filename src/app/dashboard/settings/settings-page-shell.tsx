import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { SidebarTrigger } from "~/components/ui/sidebar";

export function SettingsPageShell({
  children,
  showBackLink = false,
}: {
  children: ReactNode;
  showBackLink?: boolean;
}) {
  return (
    <main className="flex-1 bg-muted/35">
      <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
        <header className="flex min-h-16 items-center gap-2 pr-12 md:gap-3 md:pr-0">
          <SidebarTrigger />
        </header>
        <div className="space-y-4 sm:pt-3">
          {showBackLink && (
            <Link
              href="/dashboard/settings"
              className="inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back to settings
            </Link>
          )}
          {children}
        </div>
      </div>
    </main>
  );
}
