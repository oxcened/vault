import { endOfDay, startOfDay } from "date-fns";
import { Download, Loader2 } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Label } from "./ui/label";
import { TransactionDatePicker } from "./transactionTable/transaction-date-picker";

export function CsvExportDialog({
  title,
  description,
  endpoint,
  errorMessage,
  compactTrigger = false,
  triggerClassName,
  children,
}: {
  title: string;
  description: string;
  endpoint: string;
  errorMessage: string;
  compactTrigger?: boolean;
  triggerClassName?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<Date>();
  const [to, setTo] = useState<Date>();
  const fromId = useId();
  const toId = useId();
  const [downloadId, setDownloadId] = useState<string>();
  const downloadFrame = useRef<HTMLIFrameElement>(null);
  const isPreparing = downloadId !== undefined;

  useEffect(() => {
    if (!downloadId) return;

    const cookieName = `csv-export-${downloadId}`;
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
    for (const [name, value] of form) {
      if (typeof value === "string" && value.trim())
        params.append(name, value.trim());
    }

    setDownloadId(nextDownloadId);
    downloadFrame.current.src = `${endpoint}?${params}`;
  };

  const handleDownloadFrameLoad = () => {
    const url = downloadFrame.current?.contentDocument?.URL;
    if (!downloadId || !url) return;

    // An attachment goes to the browser's downloads. Errors load in the frame.
    if (new URL(url).searchParams.get("downloadId") === downloadId) {
      setDownloadId(undefined);
      toast.error(errorMessage);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={triggerClassName}
          aria-label={isPreparing ? "Preparing CSV…" : "Export CSV"}
          disabled={isPreparing}
        >
          {isPreparing ? <Loader2 className="animate-spin" /> : <Download />}
          <span className={compactTrigger ? "hidden sm:inline" : undefined}>
            {isPreparing ? "Preparing CSV…" : "Export CSV"}
          </span>
        </Button>
      </DialogTrigger>
      <iframe
        ref={downloadFrame}
        title={title}
        onLoad={handleDownloadFrameLoad}
        hidden
      />
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={fromId}>From</Label>
              <TransactionDatePicker
                id={fromId}
                calendarLabel="Start date calendar"
                mode="single"
                value={from}
                defaultMonth={from ?? to}
                disabledDates={to && { after: to }}
                onChange={setFrom}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={toId}>To</Label>
              <TransactionDatePicker
                id={toId}
                calendarLabel="End date calendar"
                mode="single"
                value={to}
                defaultMonth={to ?? from}
                disabledDates={from && { before: from }}
                onChange={setTo}
              />
            </div>
          </div>
          {children}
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
