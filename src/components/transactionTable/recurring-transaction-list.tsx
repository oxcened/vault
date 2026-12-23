"use client";

import type { RecurrenceFrequency } from "@prisma/client";
import { differenceInCalendarDays, format, isSameYear } from "date-fns";
import { CalendarClock } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { RecurringTransactionDialog } from "~/app/dashboard/transactions/RecurringTransactionDialog";
import { RecurringTransactionDetailDialog } from "~/app/dashboard/transactions/RecurringTransactionDetailDialog";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Currency } from "~/components/ui/number";
import { Skeleton } from "~/components/ui/skeleton";
import { RecordScheduledTransactionDialog } from "~/app/dashboard/transactions/RecordScheduledTransactionDialog";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";
import type { RecurringTransactionInput } from "~/trpc/schemas/recurring-transaction";
import { formatDate } from "~/utils/date";
import { groupUpcomingSchedules } from "./group-upcoming-schedules";
import { TransactionIcon } from "./transaction-icon";

export type RecurringTransactionRow =
  RouterOutputs["recurringTransaction"]["getAll"][number];

const frequencyLabels: Record<RecurrenceFrequency, string> = {
  ONCE: "One time",
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
};

export function RecurringTransactionList() {
  const utils = api.useUtils();
  const [recording, setRecording] = useState<RecurringTransactionRow>();
  const recordTrigger = useRef<HTMLElement | null>(null);
  const reviewReturn = useRef<HTMLDivElement>(null);
  const { data: schedules = [], isPending } =
    api.recurringTransaction.getAll.useQuery(undefined, {
      refetchOnMount: "always",
    });
  const refresh = () => {
    void utils.recurringTransaction.getAll.invalidate();
  };
  const post = api.recurringTransaction.post.useMutation({
    onError: ({ data }) => {
      if (data?.code === "CONFLICT" || data?.code === "NOT_FOUND") refresh();
    },
    onSuccess: () => {
      setRecording(undefined);
      toast.success("Transaction recorded.");
      refresh();
      void utils.transaction.getAll.invalidate();
      void utils.cashFlow.getMonthlyCashFlow.invalidate();
      void utils.cashFlow.getAll.invalidate();
      void utils.dashboard.getSummary.invalidate();
    },
  });

  const openReview = (
    schedule: RecurringTransactionRow,
    trigger: HTMLElement,
  ) => {
    post.reset();
    recordTrigger.current = trigger;
    setRecording(schedule);
  };

  if (isPending) return <ScheduleSkeleton />;
  if (schedules.length === 0 && !recording) {
    return (
      <div className="flex flex-col items-center rounded-2xl border bg-card px-6 py-10 text-center">
        <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted">
          <CalendarClock className="size-5 text-muted-foreground" />
        </span>
        <p className="font-medium">No scheduled transactions yet</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Add a schedule or turn an existing transaction into one.
        </p>
      </div>
    );
  }

  const today = new Date();
  const endOfToday = new Date(today);
  endOfToday.setHours(23, 59, 59, 999);
  const due = schedules.filter(
    (schedule) => !schedule.isPaused && schedule.nextDate <= endOfToday,
  );
  const comingUp = schedules.filter(
    (schedule) => !schedule.isPaused && schedule.nextDate > endOfToday,
  );
  const paused = schedules.filter((schedule) => schedule.isPaused);

  return (
    <div ref={reviewReturn} tabIndex={-1} className="space-y-4 outline-none">
      <ScheduleSection
        title="Due to record"
        schedules={due}
        onRecord={openReview}
        onChanged={refresh}
        urgent
      />
      <ScheduleSection
        title="Coming up"
        schedules={comingUp}
        onRecord={openReview}
        onChanged={refresh}
        timelineStart={today}
      />
      <ScheduleSection
        title="Paused"
        schedules={paused}
        onRecord={openReview}
        onChanged={refresh}
      />
      {recording && (
        <RecordScheduledTransactionDialog
          schedule={recording}
          isPending={post.isPending}
          error={post.error?.message}
          onCancel={() => setRecording(undefined)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = recordTrigger.current;
            if (trigger?.isConnected) trigger.focus();
            else reviewReturn.current?.focus();
          }}
          onRecord={(values) =>
            post.mutate({
              ...values,
              id: recording.id,
              expectedUpdatedAt: recording.updatedAt,
              expectedNextDate: recording.nextDate,
            })
          }
        />
      )}
    </div>
  );
}

type ScheduleListProps = {
  schedules: RecurringTransactionRow[];
  onRecord: (schedule: RecurringTransactionRow, trigger: HTMLElement) => void;
  onChanged: () => void;
};

function ScheduleSection({
  title,
  schedules,
  onRecord,
  onChanged,
  timelineStart,
  urgent = false,
}: ScheduleListProps & {
  title: string;
  timelineStart?: Date;
  urgent?: boolean;
}) {
  if (schedules.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-center gap-2 border-b px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Badge
          variant={urgent ? "destructive" : "secondary"}
          className="h-5 min-w-5 justify-center rounded-md px-1.5 py-0 text-[10px] font-medium leading-none shadow-none"
        >
          {schedules.length}
        </Badge>
      </div>
      {timelineStart ? (
        <UpcomingTimeline
          schedules={schedules}
          today={timelineStart}
          onRecord={onRecord}
          onChanged={onChanged}
        />
      ) : (
        <div>
          {schedules.map((schedule) => (
            <ScheduleRow
              key={schedule.id}
              schedule={schedule}
              due={urgent}
              onRecord={onRecord}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function UpcomingTimeline({
  schedules,
  today,
  onRecord,
  onChanged,
}: ScheduleListProps & { today: Date }) {
  const groups = groupUpcomingSchedules(schedules, today);

  return (
    <ol className="px-4 pb-4 pt-4 sm:px-5 sm:pb-5" aria-label="Upcoming periods">
      {groups.map(({ label, schedules }, index) => (
        <li
          key={label}
          className="relative pb-4 pl-5 before:absolute before:-bottom-2 before:left-1 before:top-2 before:w-px before:bg-border last:pb-0 last:before:hidden sm:pl-6"
        >
          <span
            aria-hidden="true"
            className={cn(
              "absolute left-0 top-1.5 size-[9px] rounded-full border",
              index === 0
                ? "border-primary bg-primary"
                : "border-muted-foreground/60 bg-card",
            )}
          />
          <h3 className="text-sm font-medium">{label}</h3>
          <div className="mt-2 overflow-hidden rounded-xl border bg-muted/20">
            {schedules.map((schedule) => (
              <ScheduleRow
                key={schedule.id}
                schedule={schedule}
                due={false}
                timelineStart={today}
                onRecord={onRecord}
                onChanged={onChanged}
              />
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

function ScheduleRow({
  schedule,
  due,
  timelineStart,
  onRecord,
  onChanged,
}: {
  schedule: RecurringTransactionRow;
  due: boolean;
  timelineStart?: Date;
  onRecord: (schedule: RecurringTransactionRow, trigger: HTMLElement) => void;
  onChanged: () => void;
}) {
  const detailTrigger = useRef<HTMLButtonElement>(null);
  const [isEditing, setEditing] = useState(false);
  const [isDetailOpen, setDetailOpen] = useState(false);
  const utils = api.useUtils();
  const { confirm, modal } = useConfirmDelete();
  const skip = api.recurringTransaction.skip.useMutation({
    onSuccess: () => {
      setDetailOpen(false);
      toast.success(
        schedule.frequency === "ONCE"
          ? "Scheduled transaction dismissed."
          : "Occurrence skipped.",
      );
      onChanged();
    },
  });
  const setPaused = api.recurringTransaction.setPaused.useMutation({
    onSuccess: () => {
      setDetailOpen(false);
      onChanged();
    },
  });
  const remove = api.recurringTransaction.delete.useMutation({
    onSuccess: () => {
      toast.success("Schedule deleted.");
      onChanged();
    },
  });
  const input: RecurringTransactionInput = {
    amount: schedule.amount.toNumber(),
    categoryId: schedule.categoryId,
    currency: schedule.currency,
    description: schedule.description,
    frequency: schedule.frequency,
    interval: schedule.interval,
    nextDate: schedule.nextDate,
    type: schedule.type,
  };
  const displayAmount = schedule.amount.mul(
    schedule.type === "EXPENSE" ? -1 : 1,
  );
  const dateLabel = formatScheduleDateLabel(schedule, timelineStart);
  const recurrenceLabel = formatRecurrence(schedule);

  return (
    <>
      <div
        className={cn(
          "flex items-center border-b pr-4 last:border-b-0 sm:pr-5",
          schedule.isPaused && "opacity-60",
          timelineStart && "pr-3 sm:pr-4",
        )}
      >
        <button
          ref={detailTrigger}
          type="button"
          aria-label={`View ${schedule.description} schedule`}
          onClick={() => setDetailOpen(true)}
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 py-3 pl-4 text-left outline-none hover:bg-muted/40 focus-visible:bg-muted/50 sm:gap-3 sm:pl-5",
            timelineStart && "py-2.5 pl-3 sm:pl-4",
          )}
        >
          <TransactionIcon
            category={schedule.category.name}
            type={schedule.type}
            size="sm"
            neutral
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {schedule.description}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {timelineStart ? (
                <time dateTime={format(schedule.nextDate, "yyyy-MM-dd")}>
                  {dateLabel}
                </time>
              ) : (
                dateLabel
              )}
              {" · "}
              {recurrenceLabel}
            </p>
          </div>
          <Currency
            value={displayAmount}
            options={{ currency: schedule.currency, signDisplay: "always" }}
            className={cn(
              "shrink-0 text-sm",
              displayAmount.isPos() && "text-financial-positive",
              displayAmount.isNeg() && "text-financial-negative",
            )}
          />
        </button>
        {due && (
          <Button
            size="sm"
            className="ml-2 min-h-9 shrink-0 sm:ml-4"
            aria-label={`Record ${schedule.description}`}
            onClick={(event) => onRecord(schedule, event.currentTarget)}
          >
            Record
          </Button>
        )}
      </div>
      {modal}
      <RecurringTransactionDialog
        key={`edit-schedule-${schedule.id}-${isEditing}`}
        isOpen={isEditing}
        onOpenChange={setEditing}
        onSuccess={() => {
          void utils.recurringTransaction.getAll.invalidate();
        }}
        scheduleId={schedule.id}
        initialData={input}
      />
      <RecurringTransactionDetailDialog
        schedule={schedule}
        isOpen={isDetailOpen}
        onOpenChange={setDetailOpen}
        onEdit={() => {
          setDetailOpen(false);
          setEditing(true);
        }}
        due={due}
        recurrenceLabel={recurrenceLabel}
        onRecord={() => {
          setDetailOpen(false);
          if (detailTrigger.current) onRecord(schedule, detailTrigger.current);
        }}
        onSkip={() => skip.mutate({ id: schedule.id })}
        onTogglePaused={() => {
          setPaused.mutate({
            id: schedule.id,
            isPaused: !schedule.isPaused,
          });
        }}
        isUpdatingSchedule={skip.isPending || setPaused.isPending}
        onDelete={() =>
          confirm({
            itemType: "schedule",
            itemName: schedule.description,
            onConfirm: () => remove.mutate({ id: schedule.id }),
          })
        }
      />
    </>
  );
}

function formatScheduleDateLabel(
  schedule: RecurringTransactionRow,
  timelineStart?: Date,
) {
  const daysUntil = differenceInCalendarDays(
    schedule.nextDate,
    timelineStart ?? new Date(),
  );

  if (timelineStart) {
    const date = formatDate({
      date: schedule.nextDate,
      options: {
        weekday: daysUntil === 1 ? undefined : "short",
        day: "numeric",
        month: "short",
        year: isSameYear(schedule.nextDate, timelineStart)
          ? undefined
          : "numeric",
      },
    });

    if (daysUntil === 1) return `Tomorrow, ${date}`;
    return date;
  }

  if (schedule.isPaused) return `Next ${format(schedule.nextDate, "d MMM")}`;

  if (daysUntil < 0) {
    const overdueDays = Math.abs(daysUntil);
    const unit = overdueDays === 1 ? "day" : "days";
    return `${overdueDays} ${unit} overdue`;
  }

  if (daysUntil === 0) return "Due today";

  return `Next ${format(schedule.nextDate, "d MMM")}`;
}

function formatRecurrence(schedule: RecurringTransactionRow) {
  if (schedule.frequency === "ONCE") {
    return frequencyLabels[schedule.frequency];
  }
  if (schedule.interval === 1) return frequencyLabels[schedule.frequency];

  const unit = {
    DAILY: "days",
    WEEKLY: "weeks",
    MONTHLY: "months",
    YEARLY: "years",
  }[schedule.frequency];
  return `Every ${schedule.interval} ${unit}`;
}

function ScheduleSkeleton() {
  return (
    <div className="space-y-2 rounded-2xl border bg-card p-4">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 py-2">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}
