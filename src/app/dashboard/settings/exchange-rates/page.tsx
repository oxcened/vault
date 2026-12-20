"use client";

import { useState } from "react";
import type { ExchangeRate } from "@prisma/client";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import { Button } from "~/components/ui/button";
import { api } from "~/trpc/react";
import { MarketHistory } from "../market-history";
import EditExchangeRateDialog from "./EditExchangeRateDialog";
import NewExchangeRateDialog from "./NewExchangeRateDialog";

const pairKey = ({
  baseCurrency,
  quoteCurrency,
}: Pick<ExchangeRate, "baseCurrency" | "quoteCurrency">) =>
  `${baseCurrency}:${quoteCurrency}`;

export default function ExchangeRatesPage() {
  const [selectedPairKey, setSelectedPairKey] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [editingRate, setEditingRate] = useState<ExchangeRate>();
  const { confirm, modal } = useConfirmDelete();
  const utils = api.useUtils();

  const pairQuery = api.exchangeRate.getPairs.useQuery();
  const pairs = pairQuery.data ?? [];
  const selectedPair =
    pairs.find((pair) => pairKey(pair) === selectedPairKey) ?? pairs[0];
  const rateQuery = api.exchangeRate.getAll.useInfiniteQuery(
    {
      baseCurrency: selectedPair?.baseCurrency ?? "",
      quoteCurrency: selectedPair?.quoteCurrency ?? "",
      limit: 25,
    },
    { enabled: !!selectedPair, getNextPageParam: (page) => page.nextCursor },
  );

  function refreshRates() {
    void utils.exchangeRate.getAll.invalidate();
    void utils.exchangeRate.getPairs.invalidate();
    void utils.monthEnd.get.invalidate();
    void utils.cashFlow.invalidate();
    void utils.envelope.getAll.invalidate();
    void utils.netWorthOverview.get.invalidate();
    void utils.netWorthAsset.getAll.invalidate();
    void utils.netWorthAsset.getDetailById.invalidate();
    void utils.netWorthAsset.getValueHistory.invalidate();
    void utils.netWorthDebt.getAll.invalidate();
    void utils.netWorthDebt.getDetailById.invalidate();
    void utils.netWorthDebt.getValueHistory.invalidate();
    void utils.dashboard.getSummary.invalidate();
  }

  const { mutate: deleteRate } = api.exchangeRate.delete.useMutation({
    onSuccess: () => {
      refreshRates();
      toast.success("Exchange rate deleted.");
    },
    onError: (error) => toast.error(error.message),
  });

  function handleRateSaved(rate: ExchangeRate) {
    setSelectedPairKey(pairKey(rate));
    refreshRates();
  }

  return (
    <>
      <MarketHistory
        title="Exchange rates"
        action={
          <Button onClick={() => setIsAdding(true)}>
            <Plus /> Add rate
          </Button>
        }
        selection={{
          label: "Currency pair",
          value: selectedPair ? pairKey(selectedPair) : "",
          options: pairs.map((pair) => ({
            value: pairKey(pair),
            label: `${pair.baseCurrency} → ${pair.quoteCurrency}`,
          })),
          onChange: setSelectedPairKey,
        }}
        history={{
          label: "Rate",
          rows: rateQuery.data?.pages.flatMap((page) => page.items) ?? [],
          getValue: (entry) => entry.rate,
          isLoading:
            pairQuery.isPending || (!!selectedPair && rateQuery.isPending),
          loadOlder: rateQuery.hasNextPage
            ? () => void rateQuery.fetchNextPage()
            : undefined,
          isLoadingOlder: rateQuery.isFetchingNextPage,
          hasOlderError: rateQuery.isFetchNextPageError,
        }}
        emptyState={<p>No exchange rates yet.</p>}
        onRetry={
          pairQuery.isError && !pairQuery.data
            ? () => void pairQuery.refetch()
            : rateQuery.isError && !rateQuery.data
              ? () => void rateQuery.refetch()
              : undefined
        }
        onEdit={setEditingRate}
        onDelete={(entry, month) =>
          confirm({
            itemType: "exchange rate",
            itemName: `${entry.baseCurrency} → ${entry.quoteCurrency}, ${month}`,
            onConfirm: () => deleteRate({ id: entry.id }),
          })
        }
      />
      {isAdding && (
        <NewExchangeRateDialog
          isOpen
          onOpenChange={setIsAdding}
          onSuccess={handleRateSaved}
          defaultBaseCurrency={selectedPair?.baseCurrency}
          defaultQuoteCurrency={selectedPair?.quoteCurrency}
        />
      )}
      {editingRate && (
        <EditExchangeRateDialog
          isOpen
          exchangeRate={editingRate}
          onOpenChange={(open) => {
            if (!open) setEditingRate(undefined);
          }}
          onSuccess={handleRateSaved}
        />
      )}
      {modal}
    </>
  );
}
