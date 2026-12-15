"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { usePrivacy } from "~/components/privacy";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";

const ENTRY_GATE_STORAGE_KEY = "vaultEntryGateSeen";

type DashboardEntryGateProps = {
  children: React.ReactNode;
  user: {
    name: string;
    email: string;
    image: string;
  };
};

export function DashboardEntryGate({
  children,
  user,
}: DashboardEntryGateProps) {
  const { mode, setMode } = usePrivacy();
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    try {
      setIsOpen(window.sessionStorage.getItem(ENTRY_GATE_STORAGE_KEY) !== "1");
    } catch {
      // Keep the gate open when session storage is unavailable.
    }
  }, []);

  const initials = user.name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function continueToDashboard() {
    try {
      window.sessionStorage.setItem(ENTRY_GATE_STORAGE_KEY, "1");
    } catch {
      // The gate will remain available on the next load if storage is blocked.
    }
    setIsOpen(false);
  }

  return (
    <>
      {children}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 grid min-h-dvh place-items-center overflow-y-auto bg-background/95 px-4 py-8 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="entry-gate-title"
        >
          <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-xl">
            <h1
              id="entry-gate-title"
              className="text-xl font-semibold tracking-tight"
            >
              Welcome back, {user.name.split(" ")[0]}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose how you’d like to view your dashboard.
            </p>

            <div className="mt-6 flex items-center gap-3">
              <Avatar className="size-10">
                <AvatarImage src={user.image} alt={user.name} />
                <AvatarFallback>{initials || "V"}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {user.email}
                </p>
              </div>
              <Link
                href="/api/auth/signout"
                className="shrink-0 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Sign out
              </Link>
            </div>

            <div className="my-6 flex items-center justify-between gap-4 border-y py-4">
              <div>
                <label
                  htmlFor="entry-hide-amounts"
                  className="text-sm font-medium"
                >
                  Hide amounts
                </label>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Blur balances and values.
                </p>
              </div>
              <Switch
                id="entry-hide-amounts"
                checked={mode !== "off"}
                onCheckedChange={(checked) => setMode(checked ? "blur" : "off")}
              />
            </div>

            <Button className="w-full" onClick={continueToDashboard}>
              Continue
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
