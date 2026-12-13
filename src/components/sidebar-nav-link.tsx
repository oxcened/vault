import Link from "next/link";
import { type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";

import { SidebarMenuButton, SidebarMenuItem } from "~/components/ui/sidebar";
import { cn } from "~/lib/utils";

export type SidebarNavLinkProps = {
  title: string;
  href: string;
  icon: LucideIcon;
  isActive: boolean;
  iconClassName: string;
  activeClassName: string;
  onNavigate?: () => void;
  children?: ReactNode;
};

export function SidebarNavLink({
  title,
  href,
  icon: Icon,
  isActive,
  iconClassName,
  activeClassName,
  onNavigate,
  children,
}: SidebarNavLinkProps) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={title}
        isActive={isActive}
        asChild
        className={cn(
          "h-9 rounded-md px-2.5 text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground data-[active=true]:font-medium group-data-[collapsible=icon]:!p-0 md:h-8 md:text-[13px]",
          activeClassName,
        )}
      >
        <Link href={href} onClick={onNavigate}>
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-md bg-transparent text-sidebar-foreground/50 transition-colors group-data-[collapsible=icon]:size-8 md:size-6 [&>svg]:size-4 md:[&>svg]:size-3.5",
              isActive && iconClassName,
            )}
          >
            <Icon />
          </span>
          <span>{title}</span>
        </Link>
      </SidebarMenuButton>
      {children}
    </SidebarMenuItem>
  );
}
