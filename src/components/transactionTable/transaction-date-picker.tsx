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
  "id" | "aria-describedby" | "aria-invalid" | "className"
> & {
  calendarLabel: string;
  disabledDates?: Matcher;
  defaultMonth?: Date;
} & (
    | {
        mode: "single";
        value?: Date;
        onChange: (date: Date | undefined) => void;
      }
    | {
        mode: "range";
        value?: DateRange;
        onChange: (range: DateRange | undefined) => void;
      }
  );

export const TransactionDatePicker = forwardRef<HTMLButtonElement, Props>(
  function TransactionDatePicker(
    { calendarLabel, disabledDates, defaultMonth, className, ...props },
    ref,
  ) {
    const [open, setOpen] = useState(false);
    const { mode, value, onChange, ...triggerProps } = props;
    const from = mode === "single" ? value : value?.from;
    const to = mode === "range" ? value?.to : undefined;
    const text = from
      ? to
        ? dateFormatter.formatRange(from, to)
        : dateFormatter.format(from)
      : undefined;

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            {...triggerProps}
            ref={ref}
            type="button"
            variant="outline"
            className={cn(
              "w-full pl-3 text-left font-normal",
              !text && "text-muted-foreground",
              className,
            )}
          >
            {text ?? "Pick a date"}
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
              selected={value}
              disabled={disabledDates}
              defaultMonth={defaultMonth ?? from}
              onSelect={onChange}
            />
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
