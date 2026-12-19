import { useId, type ReactNode } from "react";
import type Decimal from "decimal.js";
import { Loader2, MoreHorizontal } from "lucide-react";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Number } from "~/components/ui/number";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { cn } from "~/lib/utils";
import { formatDate } from "~/utils/date";
import { SettingsPageShell } from "./settings-page-shell";

type MarketEntry = {
  id: string;
  isClosing: boolean;
  timestamp: Date;
};

export function MarketHistory<Entry extends MarketEntry>({
  title,
  action,
  selection,
  history,
  emptyState,
  onRetry,
  onEdit,
  onDelete,
}: {
  title: string;
  action?: ReactNode;
  selection: {
    label: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
  };
  history: {
    label: string;
    rows: Entry[];
    getValue: (entry: Entry) => Decimal;
    isLoading: boolean;
    loadOlder?: () => void;
    isLoadingOlder: boolean;
    hasOlderError: boolean;
  };
  emptyState: ReactNode;
  onRetry?: () => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry, month: string) => void;
}) {
  const selectorId = useId();
  return (
    <SettingsPageShell showBackLink>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        {action}
      </div>

      <section
        aria-label={`${title} history`}
        className="overflow-hidden rounded-2xl border bg-card"
      >
        {selection.options.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 sm:px-5">
            <label htmlFor={selectorId} className="text-sm font-medium">
              {selection.label}
            </label>
            <Select value={selection.value} onValueChange={selection.onChange}>
              <SelectTrigger
                id={selectorId}
                className="w-full min-w-0 bg-background sm:max-w-sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {selection.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {history.isLoading ? (
          <p
            role="status"
            className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-muted-foreground"
          >
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            Loading history…
          </p>
        ) : onRetry ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-3 px-4 py-10 text-sm text-muted-foreground"
          >
            Couldn’t load history.
            <Button variant="outline" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : history.rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-muted-foreground">
            {emptyState}
          </div>
        ) : (
          <Table aria-label={`Monthly ${history.label.toLowerCase()} history`}>
            <TableHeader>
              <TableRow>
                <TableHead
                  scope="col"
                  className="h-9 text-xs normal-case tracking-normal sm:px-5"
                >
                  Month
                </TableHead>
                <TableHead
                  scope="col"
                  className="h-9 text-right text-xs normal-case tracking-normal"
                >
                  {history.label}
                </TableHead>
                <TableHead scope="col" className="w-12 p-0">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.rows.map((entry) => {
                const month = formatDate({
                  date: entry.timestamp,
                  options: { month: "short", year: "numeric", timeZone: "UTC" },
                });
                return (
                  <TableRow key={entry.id}>
                    <TableCell className="py-2.5 sm:px-5">
                      <div className="font-medium">{month}</div>
                      <div
                        className={cn(
                          "text-xs",
                          entry.isClosing
                            ? "text-muted-foreground"
                            : "text-amber-700 dark:text-amber-400",
                        )}
                      >
                        {entry.isClosing ? "Closing" : "Provisional"}
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-medium">
                      <Number
                        value={history.getValue(entry)}
                        options={{ maximumFractionDigits: 8 }}
                      />
                    </TableCell>
                    <TableCell className="p-0 pr-2 text-right sm:pr-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={`Actions for ${month}`}
                          >
                            <MoreHorizontal aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => onEdit(entry)}>
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            onSelect={() => onDelete(entry, month)}
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {history.loadOlder && history.rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-3 border-t px-4 py-2.5">
            {history.hasOlderError && (
              <p role="status" className="text-sm text-muted-foreground">
                Couldn’t load older entries.
              </p>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={history.loadOlder}
              disabled={history.isLoadingOlder}
            >
              {history.isLoadingOlder && (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              )}
              {history.isLoadingOlder ? "Loading…" : "Load older entries"}
            </Button>
          </div>
        )}
      </section>
    </SettingsPageShell>
  );
}
