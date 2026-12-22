import { addDays, addMonths, addWeeks, addYears } from "date-fns";
import { Prisma, RecurrenceFrequency, TransactionStatus } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { appEmitter } from "~/server/eventBus";
import {
  recurringTransactionSchema,
  updateRecurringTransactionSchema,
} from "~/trpc/schemas/recurring-transaction";
import { getCurrencyFractionDigits } from "~/utils/currency";

function getNextDate(
  date: Date,
  frequency: RecurrenceFrequency,
  interval: number,
) {
  switch (frequency) {
    case RecurrenceFrequency.ONCE:
      return date;
    case RecurrenceFrequency.DAILY:
      return addDays(date, interval);
    case RecurrenceFrequency.WEEKLY:
      return addWeeks(date, interval);
    case RecurrenceFrequency.MONTHLY:
      return addMonths(date, interval);
    case RecurrenceFrequency.YEARLY:
      return addYears(date, interval);
  }
}

const ownedScheduleInput = z.object({ id: z.string() });

export const recurringTransactionRouter = createTRPCRouter({
  getAll: protectedProcedure.query(async ({ ctx }) => {
    const schedules = await ctx.db.recurringTransaction.findMany({
      where: { createdById: ctx.session.user.id },
      orderBy: [{ isPaused: "asc" }, { nextDate: "asc" }],
      include: { category: { select: { name: true } } },
    });
    return schedules.map((schedule) => ({
      ...schedule,
      followingDate:
        schedule.frequency === RecurrenceFrequency.ONCE
          ? null
          : getNextDate(
              schedule.nextDate,
              schedule.frequency,
              schedule.interval,
            ),
    }));
  }),

  create: protectedProcedure
    .input(recurringTransactionSchema)
    .mutation(async ({ ctx, input }) => {
      const category = await ctx.db.transactionCategory.findUnique({
        where: { id: input.categoryId },
        select: { type: true },
      });

      if (!category) {
        throw new Error("Category not found.");
      }

      if (category.type !== input.type) {
        throw new Error(
          `Cannot assign a ${category.type.toLowerCase()} category to a ${input.type.toLowerCase()} transaction.`,
        );
      }

      return ctx.db.recurringTransaction.create({
        data: {
          ...input,
          createdById: ctx.session.user.id,
        },
      });
    }),

  update: protectedProcedure
    .input(updateRecurringTransactionSchema)
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;

      const existing = await ctx.db.recurringTransaction.findUnique({
        where: { id, createdById: ctx.session.user.id },
        select: { type: true, categoryId: true },
      });

      if (!existing) {
        throw new Error("Schedule not found.");
      }

      const newType = data.type ?? existing.type;
      const newCategoryId = data.categoryId ?? existing.categoryId;

      if (newCategoryId !== existing.categoryId || newType !== existing.type) {
        const category = await ctx.db.transactionCategory.findUnique({
          where: { id: newCategoryId },
          select: { type: true },
        });

        if (!category) {
          throw new Error("Category not found.");
        }

        if (category.type !== newType) {
          throw new Error(
            `Cannot assign a ${category.type.toLowerCase()} category to a ${newType.toLowerCase()} transaction.`,
          );
        }
      }

      return ctx.db.recurringTransaction.update({
        where: { id, createdById: ctx.session.user.id },
        data,
      });
    }),

  post: protectedProcedure
    .input(
      ownedScheduleInput.extend({
        recordNow: z.boolean().default(false),
        expectedUpdatedAt: z.date().optional(),
        expectedNextDate: z.date().optional(),
        timestamp: z.date().optional(),
        amount: z
          .string()
          .regex(/^-?(?:\d{1,20}(?:\.\d{0,18})?|\.\d{1,18})$/)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.$transaction(async (tx) => {
        const schedule = await tx.recurringTransaction.findFirst({
          where: { id: input.id, createdById: ctx.session.user.id },
        });
        if (!schedule) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "This schedule is no longer available.",
          });
        }
        const now = new Date();
        const changed = () =>
          new TRPCError({
            code: "CONFLICT",
            message:
              "This schedule has changed. Close this review and open it again.",
          });
        if (
          (input.expectedUpdatedAt &&
            input.expectedUpdatedAt.getTime() !==
              schedule.updatedAt.getTime()) ||
          (input.expectedNextDate &&
            input.expectedNextDate.getTime() !== schedule.nextDate.getTime())
        ) {
          throw changed();
        }
        if (schedule.isPaused) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Resume this schedule before recording it.",
          });
        }
        if (input.timestamp && input.timestamp > now) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Choose today or an earlier date.",
          });
        }
        const amount =
          input.amount === undefined
            ? schedule.amount
            : new Prisma.Decimal(input.amount);
        if (
          input.amount !== undefined &&
          amount.decimalPlaces() > getCurrencyFractionDigits(schedule.currency)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "The amount exceeds the precision supported by this currency.",
          });
        }
        const transaction = await tx.transaction.create({
          data: {
            description: schedule.description,
            amount,
            currency: schedule.currency,
            type: schedule.type,
            categoryId: schedule.categoryId,
            timestamp:
              input.timestamp ??
              (input.recordNow || schedule.nextDate > now
                ? now
                : schedule.nextDate),
            status: TransactionStatus.POSTED,
            createdById: ctx.session.user.id,
          },
        });
        const where = {
          id: schedule.id,
          updatedAt: schedule.updatedAt,
          nextDate: schedule.nextDate,
        };
        const { count } =
          schedule.frequency === RecurrenceFrequency.ONCE
            ? await tx.recurringTransaction.deleteMany({ where })
            : await tx.recurringTransaction.updateMany({
                where,
                data: {
                  nextDate: getNextDate(
                    schedule.nextDate,
                    schedule.frequency,
                    schedule.interval,
                  ),
                },
              });
        if (count !== 1) throw changed();
        return transaction;
      });

      appEmitter.emit("transaction:updated", {
        userId: ctx.session.user.id,
        timestamp: result.timestamp,
      });
      return result;
    }),

  skip: protectedProcedure
    .input(ownedScheduleInput)
    .mutation(async ({ ctx, input }) => {
      const schedule = await ctx.db.recurringTransaction.findFirstOrThrow({
        where: { id: input.id, createdById: ctx.session.user.id },
      });
      if (schedule.frequency === RecurrenceFrequency.ONCE) {
        return ctx.db.recurringTransaction.delete({
          where: { id: schedule.id },
        });
      }

      return ctx.db.recurringTransaction.update({
        where: { id: schedule.id },
        data: {
          nextDate: getNextDate(
            schedule.nextDate,
            schedule.frequency,
            schedule.interval,
          ),
        },
      });
    }),

  setPaused: protectedProcedure
    .input(ownedScheduleInput.extend({ isPaused: z.boolean() }))
    .mutation(({ ctx, input }) =>
      ctx.db.recurringTransaction.update({
        where: { id: input.id, createdById: ctx.session.user.id },
        data: { isPaused: input.isPaused },
      }),
    ),

  delete: protectedProcedure
    .input(ownedScheduleInput)
    .mutation(({ ctx, input }) =>
      ctx.db.recurringTransaction.delete({
        where: { id: input.id, createdById: ctx.session.user.id },
      }),
    ),
});
