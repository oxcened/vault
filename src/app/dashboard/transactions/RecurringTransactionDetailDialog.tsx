"use client";

import { CalendarCheck, MoreHorizontal, Pencil } from "lucide-react";
import type { RecurringTransactionRow } from "~/components/transactionTable/recurring-transaction-list";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { formatDate } from "~/utils/date";
import {
  TransactionDetailField,
  TransactionDetailLayout,
} from "./TransactionDetailLayout";

type RecurringTransactionDetailDialogProps = {
  schedule: RecurringTransactionRow;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onRecord: () => void;
  due: boolean;
  recurrenceLabel: string;
  onSkip: () => void;
  onTogglePaused: () => void;
  onDelete: () => void;
  isUpdatingSchedule: boolean;
};

export function RecurringTransactionDetailDialog({
  schedule,
  isOpen,
  onOpenChange,
  onEdit,
  onRecord,
  due,
  recurrenceLabel,
  onSkip,
  onTogglePaused,
  onDelete,
  isUpdatingSchedule,
}: RecurringTransactionDetailDialogProps) {
  return (
    <TransactionDetailLayout
      transaction={schedule}
      status={schedule.isPaused ? "Paused" : undefined}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      actions={
        <>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={isUpdatingSchedule}>
                <MoreHorizontal />
                More
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              {due && (
                <DropdownMenuItem onSelect={onEdit}>
                  Edit schedule
                </DropdownMenuItem>
              )}
              {!schedule.isPaused && (
                <>
                  {!due && (
                    <DropdownMenuItem onSelect={onRecord}>
                      Record early
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={onSkip}>
                    {schedule.frequency === "ONCE"
                      ? "Dismiss schedule"
                      : "Skip occurrence"}
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem onSelect={onTogglePaused}>
                {schedule.isPaused ? "Resume" : "Pause"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-red-500" onSelect={onDelete}>
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {due ? (
            <Button
              type="button"
              onClick={onRecord}
              disabled={isUpdatingSchedule}
            >
              <CalendarCheck />
              Record
            </Button>
          ) : (
            <Button
              type="button"
              onClick={onEdit}
              disabled={isUpdatingSchedule}
            >
              <Pencil />
              Edit
            </Button>
          )}
        </>
      }
    >
      <TransactionDetailField label="Category">
        {schedule.category.name}
      </TransactionDetailField>
      <TransactionDetailField
        label={due || schedule.isPaused ? "Scheduled for" : "Next due"}
      >
        <time dateTime={schedule.nextDate.toISOString()}>
          {formatDate({ date: schedule.nextDate })}
        </time>
      </TransactionDetailField>
      <TransactionDetailField label="Repeats">
        {recurrenceLabel}
      </TransactionDetailField>
    </TransactionDetailLayout>
  );
}
