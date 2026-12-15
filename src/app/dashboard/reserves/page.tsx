"use client";

import type { Envelope } from "@prisma/client";
import Decimal from "decimal.js";
import Link from "next/link";
import { useState } from "react";
import {
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardBreadcrumb } from "~/components/dashboard-breadcrumb";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Progress } from "~/components/ui/progress";
import { Separator } from "~/components/ui/separator";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { RoundedCurrency } from "~/components/ui/number";
import { Skeleton } from "~/components/ui/skeleton";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import NewEnvelopeDialog from "./NewEnvelopeDialog";
import EditEnvelopeDialog from "./EditEnvelopeDialog";
import { ReserveIcon } from "~/components/reserves/reserve-icon";

function ReserveRow({
  reserve,
  onEdit,
  onDelete,
}: {
  reserve: Envelope;
  onEdit: (reserve: Envelope) => void;
  onDelete: (reserve: Envelope) => void;
}) {
  const allocated = new Decimal(reserve.amount);
  const target = reserve.target ? new Decimal(reserve.target) : null;
  const progress = target?.isPositive()
    ? Math.max(0, Math.min(100, allocated.div(target).mul(100).toNumber()))
    : 0;
  const remaining = target?.minus(allocated);

  return (
    <article className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:px-5">
      <button
        type="button"
        onClick={() => onEdit(reserve)}
        className="col-start-1 row-start-1 flex min-w-0 items-center gap-3 rounded-md text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <ReserveIcon name={reserve.icon} className="size-4" />
        </span>
        <span className="min-w-0 break-words text-sm font-medium">
          {reserve.name}
        </span>
      </button>
      <div className="col-start-2 row-start-1 sm:col-start-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8">
              <MoreHorizontal />
              <span className="sr-only">Actions for {reserve.name}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(reserve)}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => onDelete(reserve)}
            >
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="col-span-2 min-w-0 space-y-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <RoundedCurrency
            value={allocated}
            className="text-sm font-semibold tabular-nums"
          />
          {target && (
            <p className="text-xs text-muted-foreground">
              of <RoundedCurrency value={target} />
            </p>
          )}
        </div>
        {target && (
          <>
            <Progress
              aria-label={`Funding for ${reserve.name}`}
              value={progress}
              className="h-1.5"
              indicatorClassName={
                remaining?.lte(0) ? "bg-financial-positive" : "bg-primary"
              }
            />
            <p className="text-xs text-muted-foreground">
              {remaining?.gt(0) ? (
                <>
                  <RoundedCurrency value={remaining} /> still needed
                </>
              ) : (
                "Target covered"
              )}
            </p>
          </>
        )}
      </div>
    </article>
  );
}

export default function EnvelopesPage() {
  const utils = api.useUtils();
  const { data, isPending, refetch } = api.envelope.getAll.useQuery();
  const [isNewDialogOpen, setNewDialogOpen] = useState(false);
  const [editingReserve, setEditingReserve] = useState<Envelope>();
  const [isEditDialogOpen, setEditDialogOpen] = useState(false);
  const { confirm, modal } = useConfirmDelete();
  const { mutate: deleteReserve } = api.envelope.delete.useMutation({
    onSuccess: () => {
      toast.success("Reserve deleted.");
      void utils.envelope.getAll.invalidate();
    },
  });
  const refresh = () => void utils.envelope.getAll.invalidate();
  const assigned = data?.pool.minus(data.remaining);

  function editReserve(reserve: Envelope) {
    setEditingReserve(reserve);
    setEditDialogOpen(true);
  }
  function confirmDelete(reserve: Envelope) {
    confirm({
      itemType: "reserve",
      itemName: reserve.name,
      onConfirm: () => deleteReserve({ id: reserve.id }),
    });
  }

  return (
    <>
      <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-2 h-4" />
        <DashboardBreadcrumb items={[{ label: "Reserves" }]} />
      </header>
      <main className="mx-auto flex w-full max-w-screen-lg flex-col gap-6 p-5 md:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Reserves</h1>
          </div>
          <Button onClick={() => setNewDialogOpen(true)}>
            <Plus />
            <span className="hidden sm:inline">Add reserve</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </div>
        {isPending ? (
          <div className="space-y-5" aria-label="Loading reserves">
            <Skeleton className="h-44 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        ) : !data ? (
          <div className="rounded-xl border p-6 text-center">
            <p className="text-sm">Couldn’t load your reserves.</p>
            <Button
              className="mt-3"
              variant="outline"
              onClick={() => void refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <>
            <section
              aria-label="Reserve balances"
              className="overflow-hidden rounded-xl border bg-card"
            >
              <div className="p-5 sm:p-6">
                <p className="text-sm font-medium">
                  {data.remaining.isNegative()
                    ? "Over-allocated"
                    : "Available to reserve"}
                </p>
                <RoundedCurrency
                  value={data.remaining.abs()}
                  className={cn(
                    "mt-1 block text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl",
                    data.remaining.isNegative() && "text-destructive",
                  )}
                />
                {data.remaining.isNegative() && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Reduce a reserve or include another liquid account.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 divide-x border-t bg-muted/30">
                <div className="min-w-0 p-4 sm:px-6">
                  <p className="text-xs text-muted-foreground">
                    Total liquid cash
                  </p>
                  <RoundedCurrency
                    value={data.pool}
                    className="mt-1 block text-sm font-medium tabular-nums"
                  />
                  <Link
                    href="/dashboard/assets"
                    className="mt-1 inline-block text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  >
                    {data.accounts.length} liquid{" "}
                    {data.accounts.length === 1 ? "account" : "accounts"}
                  </Link>
                </div>
                <div className="min-w-0 p-4 sm:px-6">
                  <p className="text-xs text-muted-foreground">Reserved</p>
                  <RoundedCurrency
                    value={assigned}
                    className="mt-1 block text-sm font-medium tabular-nums"
                  />
                </div>
              </div>
            </section>
            <section>
              <h2 className="mb-3 font-semibold">Your reserves</h2>
              {data.envelopes.length ? (
                <div className="divide-y overflow-hidden rounded-xl border bg-card">
                  {data.envelopes.map((reserve) => (
                    <ReserveRow
                      key={reserve.id}
                      reserve={reserve}
                      onEdit={editReserve}
                      onDelete={confirmDelete}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed p-10 text-center">
                  <WalletCards className="mx-auto size-8 text-muted-foreground" />
                  <h2 className="mt-4 font-medium">No reserves yet</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Start with something important, like taxes or an emergency
                    fund.
                  </p>
                  <Button
                    className="mt-5"
                    onClick={() => setNewDialogOpen(true)}
                  >
                    <Plus /> Add reserve
                  </Button>
                </div>
              )}
            </section>
          </>
        )}
      </main>
      <NewEnvelopeDialog
        key={`new-reserve-${isNewDialogOpen}`}
        isOpen={isNewDialogOpen}
        onOpenChange={setNewDialogOpen}
        onSuccess={refresh}
      />
      <EditEnvelopeDialog
        key={`edit-reserve-${editingReserve?.id ?? "none"}-${isEditDialogOpen}`}
        envelope={editingReserve}
        isOpen={isEditDialogOpen}
        onOpenChange={setEditDialogOpen}
        onSuccess={refresh}
      />
      {modal}
    </>
  );
}
