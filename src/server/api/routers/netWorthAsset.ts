import { holdingBrandSchema } from "~/trpc/schemas/holdingBrand";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  createTRPCContext,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { APP_CURRENCY } from "~/constants";
import { type ExchangeRate, type StockPriceHistory } from "@prisma/client";
import {
  createNetWorthAssetSchema,
  createQuantitySchema,
  updateQuantitySchema,
} from "~/trpc/schemas/netWorthAsset";
import { sanitizeOptionalString } from "~/server/utils/sanitize";
import { evaluate } from "mathjs";
import { appEmitter } from "~/server/eventBus";
import {
  getAssetValueHistory,
  getAssetValuesForUserMonth,
} from "~/server/utils/db";
import * as yup from "yup";
import { toMonthTimestamp, toNextMonthTimestamp } from "~/utils/date";

export const netWorthAssetRouter = createTRPCRouter({
  create: protectedProcedure
    .input(createNetWorthAssetSchema)
    .mutation(async ({ input, ctx }) => {
      const result = await ctx.db.$transaction(async (tx) => {
        const date = toMonthTimestamp(new Date());

        const tickerId = sanitizeOptionalString(input.tickerId);

        // Create the asset record; assign tickerId if a tickerRecord exists.
        const assetRecord = await tx.netWorthAsset.create({
          data: {
            name: input.name,
            brandId: input.brandId,
            currency: input.currency,
            isLiquid: input.isLiquid,
            includeInFire: input.includeInFire,
            category: { connect: { id: input.categoryId } },
            ticker: tickerId ? { connect: { id: tickerId } } : undefined,
            createdBy: { connect: { id: ctx.session.user.id } },
          },
        });

        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        const quantity: number = evaluate(input.initialQuantity);

        // Create the initial quantity record.
        const quantityRecord = await tx.netWorthAssetQuantity.create({
          data: {
            netWorthAssetId: assetRecord.id,
            quantity,
            timestamp: date,
            quantityFormula: input.initialQuantity,
          },
        });

        // For stock assets, create a stock price history record.
        let priceRecord: StockPriceHistory | null = null;
        if (tickerId) {
          const stockPrice = 0;
          priceRecord = await tx.stockPriceHistory.upsert({
            where: {
              ticker_timestamp: {
                tickerId,
                timestamp: date,
              },
            },
            update: {},
            create: {
              tickerId,
              price: stockPrice,
              timestamp: date,
            },
          });
        }

        // If the asset's currency isn't BASE_CURRENCY, update or create an exchange rate record.
        let exchangeRateRecord: ExchangeRate | null = null;
        if (input.currency.toUpperCase() !== APP_CURRENCY) {
          const newRate = 1;

          exchangeRateRecord = await tx.exchangeRate.upsert({
            where: {
              base_quote_timestamp: {
                baseCurrency: input.currency.toUpperCase(),
                quoteCurrency: APP_CURRENCY,
                timestamp: date,
              },
            },
            update: {},
            create: {
              baseCurrency: input.currency.toUpperCase(),
              quoteCurrency: APP_CURRENCY,
              rate: newRate,
              timestamp: date,
            },
          });
        }

        return {
          asset: assetRecord,
          quantity: quantityRecord,
          price: priceRecord,
          exchangeRate: exchangeRateRecord,
        };
      });

      appEmitter.emit("netWorthAssetQuantity:updated", {
        userId: ctx.session.user.id,
        timestamp: result.quantity.timestamp,
      });

      return result;
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const deletedAsset = await ctx.db.netWorthAsset.delete({
        where: { id: input.id, createdById: ctx.session.user.id },
        select: {
          quantities: {
            orderBy: { timestamp: "asc" },
            take: 1,
          },
        },
      });

      const firstQuantity = deletedAsset.quantities[0];

      if (firstQuantity) {
        appEmitter.emit("netWorthAssetQuantity:updated", {
          userId: ctx.session.user.id,
          timestamp: firstQuantity.timestamp,
        });
      }

      return deletedAsset;
    }),
  getAll: protectedProcedure
    .input(
      yup.object({
        date: yup.date().required(),
      }),
    )
    .query(async ({ input, ctx }) => {
      const [values, assets] = await Promise.all([
        getAssetValuesForUserMonth({
          db: ctx.db,
          startDate: input.date,
          userId: ctx.session.user.id,
        }),
        ctx.db.netWorthAsset.findMany({
          where: { createdById: ctx.session.user.id },
          select: { id: true, includeInFire: true },
        }),
      ]);
      const flags = new Map(
        assets.map((asset) => [asset.id, asset.includeInFire]),
      );
      return values.map((value) => ({
        ...value,
        includeInFire: flags.get(value.assetId) ?? false,
      }));
    }),
  getValueHistory: protectedProcedure
    .input(
      z.object({
        assetId: z.string(),
        cursor: z.date().nullish(),
        limit: z.number().min(1).max(100).nullable().default(25),
      }),
    )
    .query(async ({ input, ctx }) => {
      const holding = await ctx.db.netWorthAsset.findFirst({
        where: { id: input.assetId, createdById: ctx.session.user.id },
        select: { id: true },
      });
      if (!holding)
        throw new TRPCError({ code: "NOT_FOUND", message: "Asset not found." });
      const { limit } = input;
      const rows = await getAssetValueHistory({
        db: ctx.db,
        userId: ctx.session.user.id,
        assetId: input.assetId,
        cursor: limit === null ? undefined : input.cursor,
        limit: limit === null ? undefined : limit + 1,
      });
      const hasMore = limit !== null && rows.length > limit;
      const nextItem = hasMore ? rows[limit] : undefined;
      const items = hasMore ? rows.slice(0, limit) : rows;

      return {
        items,
        nextItem,
        nextCursor: hasMore ? items.at(-1)?.assetTimestamp : undefined,
      };
    }),
  getDetailById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
        const asset = await tx.netWorthAsset.findFirst({
          where: { id: input.id, createdById: ctx.session.user.id },
          include: {
            ticker: {
              include: {
                prices: {
                  orderBy: {
                    timestamp: "desc",
                  },
                  take: 1,
                },
              },
            },
            quantities: {
              orderBy: {
                timestamp: "desc",
              },
            },
            category: true,
          },
        });

        const latestQuantity = asset?.quantities[0];
        const latestStockPrice = asset?.ticker?.prices[0];
        const nativeComputedValue = latestQuantity?.quantity?.times(
          latestStockPrice?.price ?? 1,
        );
        const exchangeRate = await tx.exchangeRate.findFirst({
          where: {
            baseCurrency: asset?.currency,
            quoteCurrency: APP_CURRENCY,
          },
          orderBy: {
            timestamp: "desc",
          },
        });
        const computedValue = exchangeRate?.rate
          ? nativeComputedValue?.times(exchangeRate.rate)
          : nativeComputedValue;

        const valueAsOf = latestQuantity
          ? new Date(
              Math.max(
                latestQuantity.timestamp.getTime(),
                latestStockPrice?.timestamp.getTime() ??
                  latestQuantity.timestamp.getTime(),
                exchangeRate?.timestamp.getTime() ??
                  latestQuantity.timestamp.getTime(),
              ),
            )
          : undefined;

        return {
          ...asset,
          latestQuantity,
          latestStockPrice,
          nativeComputedValue,
          computedValue,
          valueAsOf,
        };
      });
    }),
  update: protectedProcedure
    .input(
      yup.object({
        id: yup.string().required(),
        name: yup.string(),
        categoryId: yup.string(),
        brandId: holdingBrandSchema,
        archivedAt: yup.date().nullable(),
        tickerId: yup.string(),
        currency: yup.string(),
        isLiquid: yup.boolean().optional(),
        includeInFire: yup.boolean().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const { id, categoryId, tickerId, ...data } = input;
      const sanitizedTickerId = sanitizeOptionalString(tickerId);
      const { updatedAsset, firstQuantity } = await ctx.db.$transaction(
        async (tx) => {
          const updatedAsset = await tx.netWorthAsset.update({
            where: { id, createdById: ctx.session.user.id },
            data: {
              ...data,
              ticker:
                tickerId === undefined
                  ? undefined
                  : sanitizedTickerId
                    ? { connect: { id: sanitizedTickerId } }
                    : { disconnect: true },
              category: categoryId
                ? { connect: { id: categoryId } }
                : undefined,
            },
          });

          const firstQuantity = await tx.netWorthAssetQuantity.findFirst({
            where: { netWorthAssetId: id },
            orderBy: { timestamp: "asc" },
          });

          return { updatedAsset, firstQuantity };
        },
      );

      if (firstQuantity) {
        appEmitter.emit("netWorthAssetQuantity:updated", {
          userId: ctx.session.user.id,
          timestamp: firstQuantity.timestamp,
        });
      }

      return updatedAsset;
    }),
  archive: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const timestamp = toMonthTimestamp(new Date());
      const archivedAsset = await ctx.db.$transaction(async (tx) => {
        const { count } = await tx.netWorthAssetQuantity.updateMany({
          where: {
            netWorthAssetId: input.id,
            timestamp: { gte: timestamp, lt: toNextMonthTimestamp(timestamp) },
          },
          data: { quantity: 0, quantityFormula: "0" },
        });
        if (count === 0) {
          await tx.netWorthAssetQuantity.create({
            data: {
              netWorthAssetId: input.id,
              timestamp,
              quantity: 0,
              quantityFormula: "0",
            },
          });
        }

        return tx.netWorthAsset.update({
          where: { id: input.id, createdById: ctx.session.user.id },
          data: { archivedAt: new Date() },
        });
      });

      appEmitter.emit("netWorthAssetQuantity:updated", {
        userId: ctx.session.user.id,
        timestamp,
      });
      return archivedAsset;
    }),
  deleteQuantityByTimestamp: protectedProcedure
    .input(
      yup.object({
        assetId: yup.string().required().label("Asset ID"),
        timestamp: yup.date().label("Date").required(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await assertActiveAsset(ctx, input.assetId);
      const deletedQuantity = await ctx.db.netWorthAssetQuantity.delete({
        where: {
          netWorthAssetId_timestamp: {
            netWorthAssetId: input.assetId,
            timestamp: input.timestamp,
          },
        },
      });

      appEmitter.emit("netWorthAssetQuantity:updated", {
        userId: ctx.session.user.id,
        timestamp: input.timestamp,
      });

      return deletedQuantity;
    }),
  getQuantitiesByAssetId: protectedProcedure
    .input(
      yup.object({
        assetId: yup.string().required(),
      }),
    )
    .query(async ({ input, ctx }) => {
      return ctx.db.netWorthAssetQuantity.findMany({
        where: {
          netWorthAssetId: input.assetId,
          netWorthAsset: { createdById: ctx.session.user.id },
        },
        orderBy: {
          timestamp: "desc",
        },
      });
    }),
  createQuantity: protectedProcedure
    .input(createQuantitySchema)
    .mutation(async ({ input, ctx }) => {
      await assertActiveAsset(ctx, input.assetId);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const parsedQuantity: number = evaluate(input.quantity);

      const timestamp = toMonthTimestamp(input.timestamp);
      const existingQuantity = await ctx.db.netWorthAssetQuantity.findFirst({
        where: {
          netWorthAssetId: input.assetId,
          timestamp: {
            gte: timestamp,
            lt: toNextMonthTimestamp(timestamp),
          },
        },
      });
      if (existingQuantity) {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "A valuation already exists for this month. Edit the existing valuation instead.",
        });
      }

      const createdQuantity = await ctx.db.netWorthAssetQuantity.create({
        data: {
          quantity: parsedQuantity,
          quantityFormula: input.quantity,
          timestamp,
          netWorthAsset: { connect: { id: input.assetId } },
        },
      });

      appEmitter.emit("netWorthAssetQuantity:updated", {
        userId: ctx.session.user.id,
        timestamp,
      });

      return createdQuantity;
    }),
  updateQuantity: protectedProcedure
    .input(updateQuantitySchema)
    .mutation(async ({ input, ctx }) => {
      await assertActiveAsset(ctx, input.assetId);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const parsedQuantity: number = evaluate(input.quantity);

      const timestamp = toMonthTimestamp(input.timestamp);
      const conflictingQuantity = await ctx.db.netWorthAssetQuantity.findFirst({
        where: {
          netWorthAssetId: input.assetId,
          id: { not: input.id },
          timestamp: { gte: timestamp, lt: toNextMonthTimestamp(timestamp) },
        },
      });
      if (conflictingQuantity) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "This asset already has a valuation for that month.",
        });
      }
      const updatedQuantity = await ctx.db.netWorthAssetQuantity.update({
        where: {
          id: input.id,
          netWorthAssetId: input.assetId,
        },
        data: {
          quantity: parsedQuantity,
          quantityFormula: input.quantity,
          timestamp,
          netWorthAsset: { connect: { id: input.assetId } },
        },
      });

      appEmitter.emit("netWorthAssetQuantity:updated", {
        userId: ctx.session.user.id,
        timestamp,
      });

      return updatedQuantity;
    }),
});

async function assertActiveAsset(
  ctx: Awaited<ReturnType<typeof createTRPCContext>> & {
    session: NonNullable<
      Awaited<ReturnType<typeof createTRPCContext>>["session"]
    >;
  },
  assetId: string,
) {
  const asset = await ctx.db.netWorthAsset.findFirst({
    where: { id: assetId, createdById: ctx.session.user.id },
    select: { archivedAt: true },
  });
  if (!asset) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Asset not found." });
  }
  if (asset.archivedAt) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Restore this asset before changing its valuations.",
    });
  }
}
