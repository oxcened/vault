"use client";

import { useState } from "react";
import { lastDayOfMonth } from "date-fns";
import { api } from "~/trpc/react";
import NewAssetDialog from "./NewAssetDialog";
import { toast } from "sonner";
import NetWorthHoldings, {
  type Holding,
} from "~/components/holdings/net-worth-holdings";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import EditAssetDialog from "./EditAssetDialog";

export default function AssetsPage() {
  const [date, setDate] = useState(
    new Date(
      Date.UTC(
        new Date().getUTCFullYear(),
        new Date().getUTCMonth(),
        new Date().getUTCDate(),
      ),
    ),
  );
  const { data = [], isFetching } = api.netWorthAsset.getAll.useQuery(
    { date },
    { refetchOnMount: "always" },
  );

  const { mutate: deleteAsset } = api.netWorthAsset.delete.useMutation({
    onSuccess: () => {
      toast.success("Asset deleted.");
      handleAssetSuccess();
    },
  });

  const { mutate: patchAsset } = api.netWorthAsset.update.useMutation({
    onSuccess: () => {
      handleAssetSuccess();
    },
  });
  const { mutate: archiveAsset } = api.netWorthAsset.archive.useMutation({
    onSuccess: () => {
      toast.success("Asset changed to zero and archived.");
      handleAssetSuccess();
    },
  });

  const utils = api.useUtils();

  const [newDialog, setNewDialog] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Holding>();

  function handleAssetSuccess() {
    void utils.netWorthAsset.getAll.invalidate();
    void utils.netWorthOverview.get.invalidate();
    void utils.monthEnd.getBalanceReviews.invalidate();
    void utils.dashboard.getSummary.invalidate();
    void utils.netWorth.getAll.invalidate();
    void utils.netWorthAsset.getDetailById.invalidate();
    void utils.netWorthAsset.getValueHistory.invalidate();
  }

  const mappedData: Holding[] = data.map((row) => ({
    ...row,
    id: row.assetId,
    name: row.assetName,
    currency: row.assetCurrency,
    archivedAt: row.assetArchivedAt,
  }));

  const { confirm, modal } = useConfirmDelete();
  const handleEdit = (holding: Holding) => setEditingAsset(holding);
  const handleDelete = (holding: Holding) => {
    confirm({
      itemType: "asset",
      itemName: holding.name,
      onConfirm: () => deleteAsset({ id: holding.id }),
    });
  };
  const handleArchive = (holding: Holding) => {
    if (!holding.archivedAt) {
      archiveAsset({ id: holding.id });
      return;
    }
    patchAsset(
      { id: holding.id, archivedAt: null },
      { onSuccess: () => toast.success("Asset restored.") },
    );
  };
  return (
    <>
      <NetWorthHoldings
        holdings={mappedData}
        isFetching={isFetching}
        holdingLabel="Asset"
        holdingLabelPlural="Assets"
        type="asset"
        date={date}
        onDateChange={(month) => setDate(lastDayOfMonth(month))}
        onNewHolding={() => setNewDialog(true)}
        onEditHolding={handleEdit}
        onDeleteHolding={handleDelete}
        onArchiveHolding={handleArchive}
        getHoldingDetailUrl={(holding) => `/dashboard/assets/${holding.id}`}
      />

      <NewAssetDialog
        key={String(newDialog)}
        isOpen={newDialog}
        onOpenChange={setNewDialog}
        onSuccess={handleAssetSuccess}
      />

      <EditAssetDialog
        key={editingAsset?.id}
        asset={editingAsset}
        isOpen={!!editingAsset}
        onOpenChange={(open) => !open && setEditingAsset(undefined)}
        onSuccess={handleAssetSuccess}
      />

      {modal}
    </>
  );
}
