"use client";

import * as React from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Flame,
  LayoutDashboard,
  ReceiptText,
  RefreshCw,
  SettingsIcon,
  Wallet,
  WalletCards,
} from "lucide-react";

import { NavMain } from "~/components/nav-main";
import { NavUser } from "~/components/nav-user";
import { SidebarNavLink } from "~/components/sidebar-nav-link";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarRail,
  useSidebar,
} from "~/components/ui/sidebar";

const navigation = {
  overview: [
    {
      title: "Overview",
      url: "/dashboard",
      icon: LayoutDashboard,
      iconClassName: "text-sidebar-foreground",
      activeClassName:
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
    },
  ],
  moneyManagement: [
    {
      title: "Cash flow",
      url: "/dashboard/cash-flow",
      icon: ArrowLeftRight,
      iconClassName: "text-sidebar-foreground",
      activeClassName:
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
    },
    {
      title: "Transactions",
      url: "/dashboard/transactions",
      icon: ReceiptText,
      iconClassName: "text-sidebar-foreground",
      activeClassName:
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
    },
    {
      title: "Reserves",
      url: "/dashboard/reserves",
      icon: WalletCards,
      iconClassName: "text-sidebar-foreground",
      activeClassName:
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
    },
    {
      title: "Monthly update",
      url: "/dashboard/monthly-update",
      icon: RefreshCw,
      iconClassName: "text-sidebar-foreground",
      activeClassName:
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
    },
  ],
  wealth: [
    {
      title: "Net worth",
      url: "/dashboard/net-worth",
      icon: Wallet,
      iconClassName: "text-sidebar-foreground",
      activeClassName:
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
      children: [
        { title: "Assets", url: "/dashboard/assets" },
        { title: "Debts", url: "/dashboard/debts" },
      ],
    },
    {
      title: "Financial independence",
      url: "/dashboard/fire",
      icon: Flame,
      iconClassName: "text-sidebar-foreground",
      activeClassName:
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
    },
  ],
};

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const settingsIsActive = pathname.startsWith("/dashboard/settings");
  const user: React.ComponentProps<typeof NavUser>["user"] = {
    avatar: session?.user.image ?? "",
    email: session?.user.email ?? "john.doe@example.com",
    name: session?.user.name ?? "John Doe",
  };

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border/70" {...props}>
      <SidebarContent className="px-2 pb-3 pt-3">
        <NavMain primaryItems={navigation.overview} label="Vault" isBrand />
        <NavMain primaryItems={navigation.wealth} label="Wealth" />
        <NavMain
          primaryItems={navigation.moneyManagement}
          label="Money management"
        />
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border/70 p-3">
        <SidebarMenu>
          <SidebarNavLink
            title="Settings"
            href="/dashboard/settings"
            icon={SettingsIcon}
            isActive={settingsIsActive}
            iconClassName="text-sidebar-foreground"
            activeClassName="data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground"
            onNavigate={() => isMobile && setOpenMobile(false)}
          />
        </SidebarMenu>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
