"use client";

import { useParams, useRouter } from "next/navigation";
import { api } from "~/trpc/react";
import { toast } from "sonner";
import {
  HoldingDetail,
  type HistoryRange,
} from "~/components/holdingDetail/holding-detail";
import NewQuantityDialog from "./NewQuantityDialog";
import { useMemo, useState } from "react";
import EditQuantityDialog from "./EditQuantityDialog";
import EditAssetDialog from "../EditAssetDialog";

export default function AssetDetailPage() {
  const { assetId } = useParams();
  const parsedAssetId = Array.isArray(assetId) ? assetId[0] : assetId;
  const router = useRouter();

  const { data, isPending, refetch } = api.netWorthAsset.getDetailById.useQuery(
    {
      id: parsedAssetId!,
    },
    {
      enabled: !!parsedAssetId,
    },
  );

  const {
    data: historyPages,
    isPending: isPendingHistory,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch: refetchHistory,
  } = api.netWorthAsset.getValueHistory.useInfiniteQuery(
    { assetId: parsedAssetId!, limit: 25 },
    {
      enabled: !!parsedAssetId,
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    },
  );
  const valueHistory = useMemo(
    () =>
      historyPages?.pages.flatMap((page) =>
        page.items.map((item) => ({
          ...item,
          timestamp: item.assetTimestamp,
        })),
      ) ?? [],
    [historyPages],
  );
  const nextValueHistoryRow = historyPages?.pages.at(-1)?.nextItem;

  const [historyRange, setHistoryRange] = useState<HistoryRange>("1Y");
  const [recordedOnly, setRecordedOnly] = useState(false);
  const allHistoryInput = { assetId: parsedAssetId!, limit: null };
  const allHistory = api.netWorthAsset.getValueHistory.useQuery(
    allHistoryInput,
    {
      enabled:
        !!parsedAssetId &&
        !!hasNextPage &&
        (historyRange === "ALL" || recordedOnly),
    },
  );

  const {
    data: quantitiesData = [],
    isPending: isPendingQuantities,
    refetch: refetchQuantities,
  } = api.netWorthAsset.getQuantitiesByAssetId.useQuery(
    {
      assetId: parsedAssetId!,
    },
    {
      enabled: !!parsedAssetId,
    },
  );

  const { mutate: deleteQuantity } =
    api.netWorthAsset.deleteQuantityByTimestamp.useMutation({
      onSuccess: handleQuantitySuccess,
    });
  const { mutate: archiveAsset } = api.netWorthAsset.archive.useMutation({
    onSuccess: () => {
      toast.success("Asset changed to zero and archived.");
      handleQuantitySuccess();
    },
  });
  const { mutate: restoreAsset } = api.netWorthAsset.update.useMutation({
    onSuccess: () => {
      toast.success("Asset restored.");
      handleQuantitySuccess();
    },
  });
  const { mutate: deleteAsset } = api.netWorthAsset.delete.useMutation({
    onSuccess: () => {
      toast.success("Asset deleted.");
      handleQuantitySuccess();
      router.push("/dashboard/assets");
    },
  });

  const utils = api.useUtils();

  const [isNewDialogOpen, setNewDialogOpen] = useState(false);
  const [editingQuantity, setEditingQuantity] =
    useState<(typeof quantitiesData)[number]>();
  const [isEditDialogOpen, setEditDialogOpen] = useState(false);
  const [isEditAssetOpen, setEditAssetOpen] = useState(false);

  function handleQuantityEdit({ id }: { id: string }) {
    const quantity = quantitiesData.find((quantity) => quantity.id === id);
    if (!quantity) {
      toast.error("Failed to find quantity.");
      return;
    }
    setEditingQuantity(quantity);
    setEditDialogOpen(true);
  }

  function handleQuantitySuccess() {
    void refetchQuantities();
    void refetch();
    void refetchHistory();
    void utils.netWorthAsset.getValueHistory.invalidate(allHistoryInput);
    void utils.netWorthOverview.get.invalidate();
    void utils.monthEnd.getBalanceReviews.invalidate();
    void utils.dashboard.getSummary.invalidate();
    void utils.netWorthAsset.getAll.invalidate();
    void utils.netWorth.getAll.invalidate();
  }

  return (
    <>
      <HoldingDetail
        ticker={data?.ticker?.ticker}
        isCategoryStock={(data?.category?.isStock ?? false) || !!data?.tickerId}
        valueHistory={valueHistory}
        historyRange={historyRange}
        onHistoryRangeChange={setHistoryRange}
        recordedOnly={recordedOnly}
        onRecordedOnlyChange={setRecordedOnly}
        allValueHistory={allHistory.data?.items.map((item) => ({
          ...item,
          timestamp: item.assetTimestamp,
        }))}
        allValueHistoryError={allHistory.isError}
        onRetryAllValueHistory={() => void allHistory.refetch()}
        nextValueHistoryRow={
          nextValueHistoryRow
            ? {
                ...nextValueHistoryRow,
                timestamp: nextValueHistoryRow.assetTimestamp,
              }
            : undefined
        }
        hasMoreValueHistory={hasNextPage}
        isFetchingMoreValueHistory={isFetchingNextPage}
        onLoadMoreValueHistory={() => void fetchNextPage()}
        holdingCurrency={data?.currency}
        latestStockPrice={data?.latestStockPrice?.price}
        latestPriceUpdatedAt={data?.latestStockPrice?.updatedAt}
        tickerName={data?.ticker?.name}
        tickerExchange={data?.ticker?.exchange}
        isPending={isPending || isPendingQuantities || isPendingHistory}
        holdingComputedValue={data?.computedValue}
        quantity={data?.latestQuantity?.quantity}
        holdingName={data?.name}
        holdingBrandId={data?.brandId}
        holdingCategory={data?.category?.name}
        isLiquid={data?.isLiquid}
        type="asset"
        archivedAt={data?.archivedAt}
        onQuantityEdit={handleQuantityEdit}
        onQuantityDelete={({ timestamp }) =>
          deleteQuantity({
            timestamp,
            assetId: parsedAssetId!,
          })
        }
        onNewHolding={() => setNewDialogOpen(true)}
        onEditHolding={() => setEditAssetOpen(true)}
        onArchiveHolding={() =>
          data?.archivedAt
            ? restoreAsset({ id: parsedAssetId!, archivedAt: null })
            : archiveAsset({ id: parsedAssetId! })
        }
        onDeleteHolding={() => deleteAsset({ id: parsedAssetId! })}
      />

      <EditAssetDialog
        key={`edit-asset-${isEditAssetOpen}`}
        asset={
          data?.id && data.name && data.categoryId && data.currency
            ? {
                id: data.id,
                name: data.name,
                categoryId: data.categoryId,
                brandId: data.brandId,
                currency: data.currency,
                tickerId: data.tickerId,
                isLiquid: data.isLiquid,
                includeInFire: data.includeInFire,
              }
            : undefined
        }
        isOpen={isEditAssetOpen}
        onOpenChange={setEditAssetOpen}
        onSuccess={handleQuantitySuccess}
      />

      <NewQuantityDialog
        key={`new-quantity-dialog-${isNewDialogOpen}`}
        isOpen={isNewDialogOpen}
        onOpenChange={setNewDialogOpen}
        onSuccess={handleQuantitySuccess}
      />

      <EditQuantityDialog
        key={`edit-quantity-dialog-${isNewDialogOpen}`}
        isOpen={isEditDialogOpen}
        onOpenChange={setEditDialogOpen}
        quantity={editingQuantity}
        onSuccess={handleQuantitySuccess}
      />
    </>
  );
}
