"use client";

import { useState } from "react";
import { api } from "~/trpc/react";
import { toMonthTimestamp, toPreviousMonthTimestamp } from "~/utils/date";
import { DECIMAL_ZERO } from "~/utils/number";
import NewDebtDialog from "./NewDebtDialog";
import { toast } from "sonner";
import NetWorthHoldings, {
  type Holding,
} from "~/components/holdings/net-worth-holdings";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import EditDebtDialog from "./EditDebtDialog";

export default function DebtsPage() {
  const [date, setDate] = useState(() => toMonthTimestamp(new Date()));
  const isHistorical = date < toMonthTimestamp(new Date());
  const previousMonth = toPreviousMonthTimestamp(date);
  const { data = [], isPending } = api.netWorthDebt.getAll.useQuery({
    date,
    snapshot: isHistorical,
  });

  const { data: previousHoldings } = api.netWorthDebt.getAll.useQuery({
    date: previousMonth,
    snapshot: true,
  });
  const previousTotal = previousHoldings?.reduce(
    (total, row) => total.plus(row.valueInTarget),
    DECIMAL_ZERO,
  );

  const { mutate: deleteDebt } = api.netWorthDebt.delete.useMutation({
    onSuccess: () => {
      toast.success("Debt deleted.");
      handleDebtSuccess();
    },
  });

  const { mutate: patchDebt } = api.netWorthDebt.update.useMutation({
    onSuccess: () => {
      handleDebtSuccess();
    },
  });
  const { mutate: archiveDebt } = api.netWorthDebt.archive.useMutation({
    onSuccess: () => {
      toast.success("Debt changed to zero and archived.");
      handleDebtSuccess();
    },
  });

  const utils = api.useUtils();

  const [newDialog, setNewDialog] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Holding>();

  function handleDebtSuccess() {
    void utils.netWorthDebt.getAll.invalidate();
    void utils.netWorthOverview.get.invalidate();
    void utils.monthEnd.getBalanceReviews.invalidate();
    void utils.dashboard.getSummary.invalidate();
    void utils.netWorth.getAll.invalidate();
    void utils.netWorthDebt.getDetailById.invalidate();
    void utils.netWorthDebt.getValueHistory.invalidate();
  }

  const mappedData: Holding[] = data.map((row) => ({
    ...row,
    id: row.debtId,
    name: row.debtName,
    currency: row.debtCurrency,
    archivedAt: row.debtArchivedAt,
  }));

  const { confirm, modal } = useConfirmDelete();

  const handleDelete = (holding: Holding) => {
    confirm({
      itemType: "debt",
      itemName: holding.name,
      onConfirm: () => deleteDebt({ id: holding.id }),
    });
  };
  const handleArchive = (holding: Holding) => {
    if (!holding.archivedAt) {
      archiveDebt({ id: holding.id });
      return;
    }
    patchDebt(
      { id: holding.id, archivedAt: null },
      { onSuccess: () => toast.success("Debt restored.") },
    );
  };

  return (
    <>
      <NetWorthHoldings
        holdings={mappedData}
        isPending={isPending}
        holdingLabel="Debt"
        holdingLabelPlural="Debts"
        type="debt"
        date={date}
        isHistorical={isHistorical}
        onDateChange={setDate}
        previousMonth={previousMonth}
        previousTotal={previousTotal}
        onNewHolding={() => setNewDialog(true)}
        onEditHolding={setEditingDebt}
        onDeleteHolding={handleDelete}
        onArchiveHolding={handleArchive}
        getHoldingDetailUrl={(holding) => `/dashboard/debts/${holding.id}`}
      />

      <NewDebtDialog
        key={String(newDialog)}
        isOpen={newDialog}
        onOpenChange={setNewDialog}
        onSuccess={handleDebtSuccess}
      />

      <EditDebtDialog
        key={editingDebt?.id}
        debt={editingDebt}
        isOpen={!!editingDebt}
        onOpenChange={(open) => !open && setEditingDebt(undefined)}
        onSuccess={handleDebtSuccess}
      />

      {modal}
    </>
  );
}
