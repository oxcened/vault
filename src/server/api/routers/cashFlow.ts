import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { endOfMonth } from "date-fns";
import { getPercentageDiff } from "~/server/utils/financial";
import { z } from "zod";

import { getCashFlowByCategory } from "~/server/services/cash-flow";
import { toMonthTimestamp, toNextMonthTimestamp } from "~/utils/date";

export const cashFlowRouter = createTRPCRouter({
  getMonthlyCashFlow: protectedProcedure
    .input(
      z
        .object({
          categoryDate: z.date().optional(),
          categoryRange: z
            .object({ from: z.date(), to: z.date() })
            .refine(({ from, to }) => from <= to)
            .optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const cashFlowByMonth = await ctx.db.cashFlow.findMany({
        where: {
          createdById: ctx.session.user.id,
          timestamp: {
            lte: endOfMonth(new Date()),
          },
        },
        orderBy: {
          timestamp: "desc",
        },
      });

      const latestCashFlow = cashFlowByMonth[0];
      const previousCashFlow = cashFlowByMonth[1];

      const cashFlowTrend =
        previousCashFlow && !previousCashFlow.netFlow.eq(0)
          ? getPercentageDiff(latestCashFlow?.netFlow, previousCashFlow.netFlow)
          : undefined;
      const cashFlowChange = latestCashFlow?.netFlow.minus(
        previousCashFlow?.netFlow ?? latestCashFlow.netFlow,
      );

      cashFlowByMonth.reverse();

      const categoryMonth = toMonthTimestamp(input?.categoryDate ?? new Date());
      const cashFlowByCategory = await getCashFlowByCategory({
        db: ctx.db,
        userId: ctx.session.user.id,
        from: input?.categoryRange?.from ?? categoryMonth,
        to:
          input?.categoryRange?.to ??
          new Date(toNextMonthTimestamp(categoryMonth).getTime() - 1),
      });

      return {
        cashFlowByCategory,
        cashFlowByMonth,
        latestCashFlow,
        cashFlowTrend,
        cashFlowChange,
        previousCashFlow,
      };
    }),
  getAll: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.cashFlow.findMany({
      where: {
        createdById: ctx.session.user.id,
      },
      orderBy: {
        timestamp: "desc",
      },
    });
  }),
});
