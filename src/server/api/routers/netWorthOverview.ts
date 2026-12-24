import { refreshPortfolioPrices } from "~/server/services/stockPricing/refresh";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { endOfMonth } from "date-fns";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import {
  getAssetValuesForUserMonth,
  getDebtValuesForUserMonth,
} from "~/server/utils/db";
import { getPercentageDiff } from "~/server/utils/financial";
import { DECIMAL_ZERO } from "~/utils/number";

type CategoryAllocation = {
  category: string;
  value: Prisma.Decimal;
  percentage: Prisma.Decimal;
};

function aggregateCategories(
  values: Array<{ categoryName: string; valueInTarget: Prisma.Decimal }>,
  total: Prisma.Decimal,
) {
  const categories = new Map<string, Prisma.Decimal>();
  for (const item of values) {
    categories.set(
      item.categoryName,
      (categories.get(item.categoryName) ?? DECIMAL_ZERO).plus(
        item.valueInTarget,
      ),
    );
  }

  return [...categories.entries()]
    .map<CategoryAllocation>(([category, value]) => ({
      category,
      value,
      percentage: total.eq(0) ? DECIMAL_ZERO : value.div(total),
    }))
    .filter(({ value }) => !value.eq(0))
    .toSorted((a, b) => b.value.abs().minus(a.value.abs()).toNumber());
}

export const netWorthOverviewRouter = createTRPCRouter({
  getCashRunwaySettings: protectedProcedure.query(({ ctx }) =>
    ctx.db.user.findUniqueOrThrow({
      where: { id: ctx.session.user.id },
      select: { cashRunwayMonthlyExpenses: true },
    }),
  ),

  saveCashRunwaySettings: protectedProcedure
    .input(
      z.object({
        monthlyExpenses: z
          .string()
          .regex(
            /^\d{1,15}(?:\.\d{1,2})?$/,
            "Enter a positive monthly expense amount.",
          )
          .refine(
            (value) => /[1-9]/.test(value),
            "Enter an amount greater than zero.",
          )
          .nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.user.update({
        where: { id: ctx.session.user.id },
        data: {
          cashRunwayMonthlyExpenses:
            input.monthlyExpenses === null
              ? null
              : new Prisma.Decimal(input.monthlyExpenses),
        },
        select: { cashRunwayMonthlyExpenses: true },
      }),
    ),

  getGoal: protectedProcedure.query(({ ctx }) =>
    ctx.db.netWorthGoal.findUnique({
      where: { createdById: ctx.session.user.id },
      select: { name: true, target: true, monthlyGain: true },
    }),
  ),

  saveGoal: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(64),
        target: z
          .string()
          .regex(/^\d{1,15}(?:\.\d{1,2})?$/, "Enter a positive target amount.")
          .refine(
            (value) => /[1-9]/.test(value),
            "Enter a target greater than zero.",
          ),
        monthlyGain: z
          .string()
          .regex(/^\d{1,15}(?:\.\d{1,2})?$/, "Enter a positive monthly gain.")
          .refine(
            (value) => /[1-9]/.test(value),
            "Enter a monthly gain greater than zero.",
          )
          .nullish(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const createdById = ctx.session.user.id;
      const goal = {
        name: input.name,
        target: new Prisma.Decimal(input.target),
        monthlyGain: input.monthlyGain
          ? new Prisma.Decimal(input.monthlyGain)
          : input.monthlyGain,
      };
      return ctx.db.netWorthGoal.upsert({
        where: { createdById },
        create: { createdById, ...goal },
        update: goal,
        select: { name: true, target: true, monthlyGain: true },
      });
    }),

  get: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    await refreshPortfolioPrices(ctx.db, userId);
    const netWorthHistory = await ctx.db.netWorth.findMany({
      where: {
        createdById: userId,
        timestamp: { lte: endOfMonth(new Date()) },
      },
      orderBy: { timestamp: "desc" },
      select: {
        id: true,
        netValue: true,
        totalAssets: true,
        totalDebts: true,
        timestamp: true,
      },
    });

    const latestNetWorth = netWorthHistory[0];
    const previousNetWorth = netWorthHistory[1];
    const netWorthChange = latestNetWorth?.netValue.minus(
      previousNetWorth?.netValue ?? latestNetWorth.netValue,
    );
    const netWorthTrend =
      previousNetWorth && !previousNetWorth.netValue.eq(0)
        ? getPercentageDiff(latestNetWorth?.netValue, previousNetWorth.netValue)
        : undefined;

    if (!latestNetWorth) {
      return {
        netWorthHistory: [],
        latestNetWorth: undefined,
        previousNetWorth: undefined,
        netWorthChange: undefined,
        netWorthTrend: undefined,
        assetByCategory: [],
        debtByCategory: [],
        holdingChanges: [],
      };
    }

    const [assets, debts, previousAssets, previousDebts] = await Promise.all([
      getAssetValuesForUserMonth({
        db: ctx.db,
        startDate: latestNetWorth.timestamp,
        userId,
      }),
      getDebtValuesForUserMonth({
        db: ctx.db,
        startDate: latestNetWorth.timestamp,
        userId,
      }),
      previousNetWorth
        ? getAssetValuesForUserMonth({
            db: ctx.db,
            startDate: previousNetWorth.timestamp,
            userId,
          })
        : Promise.resolve([]),
      previousNetWorth
        ? getDebtValuesForUserMonth({
            db: ctx.db,
            startDate: previousNetWorth.timestamp,
            userId,
          })
        : Promise.resolve([]),
    ]);

    const previousAssetValues = new Map(
      previousAssets.map((item) => [item.assetId, item.valueInTarget]),
    );
    const previousDebtValues = new Map(
      previousDebts.map((item) => [item.debtId, item.valueInTarget]),
    );
    const holdingChanges = previousNetWorth
      ? [
          ...assets.map((item) => ({
            id: item.assetId,
            name: item.assetName,
            category: item.categoryName,
            brandId: item.brandId,
            kind: "asset" as const,
            change: item.valueInTarget.minus(
              previousAssetValues.get(item.assetId) ?? DECIMAL_ZERO,
            ),
          })),
          ...debts.map((item) => ({
            id: item.debtId,
            name: item.debtName,
            category: item.categoryName,
            brandId: item.brandId,
            kind: "debt" as const,
            change: (previousDebtValues.get(item.debtId) ?? DECIMAL_ZERO).minus(
              item.valueInTarget,
            ),
          })),
        ]
          .filter(({ change }) => !change.eq(0))
          .toSorted((a, b) => b.change.abs().minus(a.change.abs()).toNumber())
      : [];

    netWorthHistory.reverse();
    return {
      netWorthHistory,
      latestNetWorth,
      previousNetWorth,
      netWorthChange,
      netWorthTrend,
      assetByCategory: aggregateCategories(assets, latestNetWorth.totalAssets),
      debtByCategory: aggregateCategories(debts, latestNetWorth.totalDebts),
      holdingChanges,
    };
  }),
});
