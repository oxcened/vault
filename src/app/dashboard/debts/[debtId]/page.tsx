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
import EditDebtDialog from "../EditDebtDialog";

export default function DebtDetailPage() {
  const { debtId } = useParams();
  const parsedDebtId = Array.isArray(debtId) ? debtId[0] : debtId;
  const router = useRouter();

  const { data, isPending, refetch } = api.netWorthDebt.getDetailById.useQuery(
    {
      id: parsedDebtId!,
    },
    {
      enabled: !!parsedDebtId,
    },
  );

  const {
    data: historyPages,
    isPending: isPendingHistory,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch: refetchHistory,
  } = api.netWorthDebt.getValueHistory.useInfiniteQuery(
    { debtId: parsedDebtId!, limit: 25 },
    {
      enabled: !!parsedDebtId,
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    },
  );
  const valueHistory = useMemo(
    () =>
      historyPages?.pages.flatMap((page) =>
        page.items.map((item) => ({
          ...item,
          timestamp: item.debtTimestamp,
        })),
      ) ?? [],
    [historyPages],
  );
  const nextValueHistoryRow = historyPages?.pages.at(-1)?.nextItem;

  const [historyRange, setHistoryRange] = useState<HistoryRange>("1Y");
  const [recordedOnly, setRecordedOnly] = useState(false);
  const allHistoryInput = { debtId: parsedDebtId!, limit: null };
  const allHistory = api.netWorthDebt.getValueHistory.useQuery(
    allHistoryInput,
    {
      enabled:
        !!parsedDebtId &&
        !!hasNextPage &&
        (historyRange === "ALL" || recordedOnly),
    },
  );

  const {
    data: quantitiesData = [],
    isPending: isPendingQuantities,
    refetch: refetchQuantities,
  } = api.netWorthDebt.getQuantitiesByDebtId.useQuery(
    {
      debtId: parsedDebtId!,
    },
    {
      enabled: !!parsedDebtId,
    },
  );

  const { mutate: deleteQuantity } =
    api.netWorthDebt.deleteQuantityByTimestamp.useMutation({
      onSuccess: handleQuantitySuccess,
    });
  const { mutate: archiveDebt } = api.netWorthDebt.archive.useMutation({
    onSuccess: () => {
      toast.success("Debt changed to zero and archived.");
      handleQuantitySuccess();
    },
  });
  const { mutate: restoreDebt } = api.netWorthDebt.update.useMutation({
    onSuccess: () => {
      toast.success("Debt restored.");
      handleQuantitySuccess();
    },
  });
  const { mutate: deleteDebt } = api.netWorthDebt.delete.useMutation({
    onSuccess: () => {
      toast.success("Debt deleted.");
      handleQuantitySuccess();
      router.push("/dashboard/debts");
    },
  });

  const utils = api.useUtils();

  const [isNewDialogOpen, setNewDialogOpen] = useState(false);
  const [editingQuantity, setEditingQuantity] =
    useState<(typeof quantitiesData)[number]>();
  const [isEditDialogOpen, setEditDialogOpen] = useState(false);
  const [isEditDebtOpen, setEditDebtOpen] = useState(false);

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
    void utils.netWorthDebt.getValueHistory.invalidate(allHistoryInput);
    void utils.netWorthOverview.get.invalidate();
    void utils.monthEnd.getBalanceReviews.invalidate();
    void utils.dashboard.getSummary.invalidate();
    void utils.netWorthDebt.getAll.invalidate();
    void utils.netWorth.getAll.invalidate();
  }

  return (
    <>
      <HoldingDetail
        isCategoryStock={data?.category?.isStock}
        valueHistory={valueHistory}
        historyRange={historyRange}
        onHistoryRangeChange={setHistoryRange}
        recordedOnly={recordedOnly}
        onRecordedOnlyChange={setRecordedOnly}
        allValueHistory={allHistory.data?.items.map((item) => ({
          ...item,
          timestamp: item.debtTimestamp,
        }))}
        allValueHistoryError={allHistory.isError}
        onRetryAllValueHistory={() => void allHistory.refetch()}
        nextValueHistoryRow={
          nextValueHistoryRow
            ? {
                ...nextValueHistoryRow,
                timestamp: nextValueHistoryRow.debtTimestamp,
              }
            : undefined
        }
        hasMoreValueHistory={hasNextPage}
        isFetchingMoreValueHistory={isFetchingNextPage}
        onLoadMoreValueHistory={() => void fetchNextPage()}
        holdingCurrency={data?.currency}
        isPending={isPending || isPendingQuantities || isPendingHistory}
        holdingComputedValue={data?.computedValue}
        valueAsOf={data?.valueAsOf}
        quantity={data?.latestQuantity?.quantity}
        holdingName={data?.name}
        holdingBrandId={data?.brandId}
        holdingCategory={data?.category?.name}
        type="debt"
        archivedAt={data?.archivedAt}
        onQuantityEdit={handleQuantityEdit}
        onQuantityDelete={({ timestamp }) =>
          deleteQuantity({
            timestamp,
            debtId: parsedDebtId!,
          })
        }
        onNewHolding={() => setNewDialogOpen(true)}
        onEditHolding={() => setEditDebtOpen(true)}
        onArchiveHolding={() =>
          data?.archivedAt
            ? restoreDebt({ id: parsedDebtId!, archivedAt: null })
            : archiveDebt({ id: parsedDebtId! })
        }
        onDeleteHolding={() => deleteDebt({ id: parsedDebtId! })}
      />

      <EditDebtDialog
        key={`edit-debt-${isEditDebtOpen}`}
        debt={
          data?.id && data.name && data.categoryId && data.currency
            ? {
                id: data.id,
                name: data.name,
                categoryId: data.categoryId,
                brandId: data.brandId,
                currency: data.currency,
              }
            : undefined
        }
        isOpen={isEditDebtOpen}
        onOpenChange={setEditDebtOpen}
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
