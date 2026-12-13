"use client";

import { type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";

import { SidebarNavLink } from "~/components/sidebar-nav-link";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "~/components/ui/sidebar";

type NavItem = {
  title: string;
  url: string;
  icon: LucideIcon;
  iconClassName: string;
  activeClassName: string;
  children?: { title: string; url: string }[];
};

export type NavMainProps = {
  primaryItems: NavItem[];
};

function isCurrentPath(pathname: string, url: string) {
  if (url === "/dashboard") return pathname === url;
  return pathname === url || pathname.startsWith(`${url}/`);
}

export function NavMain({ primaryItems }: NavMainProps) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile, state } = useSidebar();
  const handleNavigate = () => {
    if (isMobile) setOpenMobile(false);
  };
  const activePrimaryUrl = primaryItems
    .filter((item) => isCurrentPath(pathname, item.url))
    .sort((a, b) => b.url.length - a.url.length)[0]?.url;

  return (
    <SidebarGroup className="p-0 pb-4">
      <SidebarGroupLabel className="mb-2 h-8 px-3 text-base font-semibold tracking-tight text-sidebar-foreground">
        Vault
      </SidebarGroupLabel>
      <SidebarMenu className="gap-1">
        {primaryItems.map((item) => {
          const activeChild = item.children?.find(({ url }) =>
            isCurrentPath(pathname, url),
          );
          return (
            <SidebarNavLink
              key={item.url}
              title={item.title}
              href={item.url}
              icon={item.icon}
              isActive={
                activeChild
                  ? !isMobile && state === "collapsed"
                  : item.url === activePrimaryUrl
              }
              iconClassName={item.iconClassName}
              activeClassName={item.activeClassName}
              onNavigate={handleNavigate}
            >
              {item.children && (
                <SidebarMenuSub className="ml-6">
                  {item.children.map(({ title, url }) => (
                    <SidebarMenuSubItem key={url}>
                      <SidebarMenuSubButton
                        asChild
                        size="sm"
                        isActive={activeChild?.url === url}
                        className="text-sidebar-foreground/65"
                      >
                        <Link
                          href={url}
                          aria-current={
                            activeChild?.url === url
                              ? pathname === url
                                ? "page"
                                : "location"
                              : undefined
                          }
                          onClick={handleNavigate}
                        >
                          <span>{title}</span>
                        </Link>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  ))}
                </SidebarMenuSub>
              )}
            </SidebarNavLink>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
