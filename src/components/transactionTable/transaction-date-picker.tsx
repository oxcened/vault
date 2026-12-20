import { CalendarIcon } from "lucide-react";
import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import type { DateRange, Matcher } from "react-day-picker";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Calendar } from "../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
});

type Props = Pick<
  ComponentPropsWithoutRef<typeof Button>,
  "id" | "aria-label" | "aria-describedby" | "aria-invalid" | "className"
> & {
  calendarLabel: string;
  disabledDates?: Matcher;
  defaultMonth?: Date;
} & (
    | {
        mode: "single";
        value?: Date;
        applyRange?: never;
        onChange: (date: Date | undefined) => void;
      }
    | {
        mode: "range";
        value?: DateRange;
        applyRange?: boolean;
        onChange: (range: DateRange | undefined) => void;
      }
  );

export const TransactionDatePicker = forwardRef<HTMLButtonElement, Props>(
  function TransactionDatePicker(
    { calendarLabel, disabledDates, defaultMonth, className, ...props },
    ref,
  ) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState<DateRange>();
    const { mode, value, onChange, applyRange, ...triggerProps } = props;
    const from = mode === "single" ? value : value?.from;
    const to = mode === "range" ? value?.to : undefined;
    const text = from
      ? to
        ? dateFormatter.formatRange(from, to)
        : dateFormatter.format(from)
      : undefined;
    const triggerLabel = triggerProps["aria-label"];

    return (
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen && mode === "range" && applyRange) setDraft(value);
          setOpen(nextOpen);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            {...triggerProps}
            aria-label={
              triggerLabel && text ? `${triggerLabel}: ${text}` : triggerLabel
            }
            ref={ref}
            type="button"
            variant="outline"
            className={cn(
              "w-full pl-3 text-left font-normal",
              !text && "text-muted-foreground",
              className,
            )}
          >
            <span className="min-w-0 truncate">{text ?? "Pick a date"}</span>
            <CalendarIcon className="ml-auto size-4 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label={calendarLabel}
          className="w-auto p-0"
          align="start"
        >
          {mode === "single" ? (
            <Calendar
              mode="single"
              selected={value}
              disabled={disabledDates}
              defaultMonth={defaultMonth ?? from}
              onSelect={(date) => {
                onChange(date);
                setOpen(false);
              }}
            />
          ) : (
            <Calendar
              mode="range"
              selected={applyRange ? draft : value}
              disabled={disabledDates}
              defaultMonth={defaultMonth ?? from}
              onSelect={(range, day) => {
                if (!applyRange) {
                  onChange(range);
                  return;
                }

                setDraft((current) => {
                  if (!current?.from || current.to) return { from: day };
                  return day < current.from
                    ? { from: day, to: current.from }
                    : { from: current.from, to: day };
                });
              }}
            />
          )}
          {mode === "range" && applyRange && (
            <div className="flex items-center justify-between gap-2 border-t p-2 pl-3">
              <span
                className="text-xs text-muted-foreground"
                aria-live="polite"
              >
                {draft?.from && !draft.to
                  ? "Select an end date"
                  : "Select a date range"}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={!draft?.from || !draft.to}
                onClick={() => {
                  onChange(draft);
                  setOpen(false);
                }}
              >
                Apply
              </Button>
            </div>
          )}
          {mode === "single" && value && (
            <div className="border-t p-2 text-right">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange(undefined);
                  setOpen(false);
                }}
              >
                Clear date
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    );
  },
);
