import { TransactionType } from "@prisma/client";
import { endOfDay, startOfDay } from "date-fns";
import { Download, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api } from "~/trpc/react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { MultiSelect } from "../ui/multi-select";
import { TransactionCategoryFilter } from "./transaction-category-filter";
import { TransactionDatePicker } from "./transaction-date-picker";

const typeOptions = Object.values(TransactionType).map((type) => ({
  value: type,
  label: type.charAt(0) + type.slice(1).toLowerCase(),
}));

export function TransactionExportDialog() {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<Date>();
  const [to, setTo] = useState<Date>();
  const [types, setTypes] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [downloadId, setDownloadId] = useState<string>();
  const downloadFrame = useRef<HTMLIFrameElement>(null);
  const isPreparing = downloadId !== undefined;
  const { data: categories = [], isPending: isLoadingCategories } =
    api.transactionCategory.getAll.useQuery(undefined, { enabled: open });

  useEffect(() => {
    if (!downloadId) return;

    const cookieName = `transaction-export-${downloadId}`;
    const checkDownload = window.setInterval(() => {
      if (!document.cookie.split("; ").includes(`${cookieName}=ready`)) return;
      document.cookie = `${cookieName}=; Path=/; Max-Age=0`;
      setDownloadId(undefined);
      setOpen(false);
    }, 250);
    const timeout = window.setTimeout(() => {
      setDownloadId(undefined);
      toast.error(
        "Check your browser downloads before trying the export again.",
      );
    }, 120_000);

    return () => {
      window.clearInterval(checkDownload);
      window.clearTimeout(timeout);
    };
  }, [downloadId]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setFrom(undefined);
      setTo(undefined);
      setTypes([]);
      setCategoryIds([]);
    }
    setOpen(nextOpen);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPreparing || !downloadFrame.current) return;

    const form = new FormData(event.currentTarget);
    const nextDownloadId = Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    const params = new URLSearchParams({ downloadId: nextDownloadId });
    // The calendar returns timezone-aware dates. Serialize the local day bounds in UTC.
    if (from) params.set("from", startOfDay(new Date(from)).toISOString());
    if (to) params.set("to", endOfDay(new Date(to)).toISOString());
    for (const type of types) params.append("type", type);
    for (const categoryId of categoryIds)
      params.append("categoryId", categoryId);
    const query = form.get("query");
    if (typeof query === "string" && query.trim()) {
      params.set("query", query.trim());
    }

    setDownloadId(nextDownloadId);
    downloadFrame.current.src = `/api/transactions/export?${params}`;
  };

  const handleDownloadFrameLoad = () => {
    const url = downloadFrame.current?.contentDocument?.URL;
    if (!downloadId || !url) return;

    // An attachment goes to the browser's downloads. Errors load in the frame.
    if (new URL(url).searchParams.get("downloadId") === downloadId) {
      setDownloadId(undefined);
      toast.error("Could not export transactions. Try again.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={isPreparing ? "Preparing CSV…" : "Export CSV"}
          disabled={isPreparing}
        >
          {isPreparing ? <Loader2 className="animate-spin" /> : <Download />}
          <span className="hidden sm:inline">
            {isPreparing ? "Preparing CSV…" : "Export CSV"}
          </span>
        </Button>
      </DialogTrigger>
      <iframe
        ref={downloadFrame}
        title="Transaction CSV download"
        onLoad={handleDownloadFrameLoad}
        hidden
      />
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Export transactions</DialogTitle>
          <DialogDescription>
            Choose filters for this download, or leave them blank to export all
            transactions.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="export-from">From</Label>
              <TransactionDatePicker
                id="export-from"
                calendarLabel="Start date calendar"
                mode="single"
                value={from}
                defaultMonth={from ?? to}
                disabledDates={to && { after: to }}
                onChange={setFrom}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="export-to">To</Label>
              <TransactionDatePicker
                id="export-to"
                calendarLabel="End date calendar"
                mode="single"
                value={to}
                defaultMonth={to ?? from}
                disabledDates={from && { before: from }}
                onChange={setTo}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label id="export-types-label" htmlFor="export-types">
              Types
            </Label>
            <MultiSelect
              id="export-types"
              type="button"
              aria-labelledby="export-types-label"
              options={typeOptions}
              onValueChange={setTypes}
              placeholder="All types"
              searchable={false}
              hideSelectAll
              modalPopover
            />
          </div>
          <div className="space-y-2">
            <Label id="export-categories-label" htmlFor="export-categories">
              Categories
            </Label>
            <TransactionCategoryFilter
              id="export-categories"
              aria-labelledby="export-categories-label"
              categories={categories}
              types={types.length ? types : undefined}
              isLoading={isLoadingCategories}
              onValueChange={setCategoryIds}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="export-query">Description contains</Label>
            <Input id="export-query" name="query" type="search" />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              disabled={isPreparing}
              aria-busy={isPreparing}
            >
              {isPreparing && <Loader2 className="animate-spin" />}
              {isPreparing ? "Preparing CSV…" : "Download CSV"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
