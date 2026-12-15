import Link from "next/link";
import {
  BadgeEuro,
  ChartNoAxesCombined,
  ChevronRight,
  ListTree,
  KeyRound,
  Tags,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import { SettingsPageShell } from "./settings-page-shell";

type SettingsItem = {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
};

const sections: {
  title: string;
  items: SettingsItem[];
}[] = [
  {
    title: "Financial data",
    items: [
      {
        title: "Exchange rates",
        description: "Manage currency conversion rates.",
        href: "/dashboard/settings/exchange-rates",
        icon: BadgeEuro,
      },
      {
        title: "Stock prices",
        description: "Review and update historical market prices.",
        href: "/dashboard/settings/stock-prices",
        icon: ChartNoAxesCombined,
      },
      {
        title: "Stock tickers",
        description: "Configure the securities tracked by Vault.",
        href: "/dashboard/settings/stock-tickers",
        icon: TrendingUp,
      },
    ],
  },
  {
    title: "Organization",
    items: [
      {
        title: "Transaction categories",
        description: "Organize income and expenses.",
        href: "/dashboard/settings/transaction-categories",
        icon: Tags,
      },
      {
        title: "Net worth categories",
        description: "Group assets and debts consistently.",
        href: "/dashboard/settings/net-worth-categories",
        icon: ListTree,
      },
    ],
  },
  {
    title: "Integrations",
    items: [
      {
        title: "Expense API",
        description:
          "Create API keys to log expenses from scripts and automations.",
        href: "/dashboard/settings/expense-api",
        icon: KeyRound,
      },
    ],
  },
];

export default function SettingsPage() {
  return (
    <SettingsPageShell>
      <h1 className="sr-only">Settings</h1>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {sections.map((section) => (
          <section key={section.title} className="rounded-2xl border bg-card">
            <h2 className="border-b px-4 py-3.5 text-sm font-semibold sm:px-5">
              {section.title}
            </h2>
            <ul className="divide-y">
              {section.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      <item.icon aria-hidden="true" className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {item.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {item.description}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </SettingsPageShell>
  );
}
