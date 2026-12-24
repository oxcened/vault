"use client";

import { useState } from "react";
import type { StockPriceHistory } from "@prisma/client";
import Link from "next/link";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import { Button } from "~/components/ui/button";
import { api } from "~/trpc/react";
import { stockPriceSources } from "~/lib/stock-price-source";
import { MarketHistory } from "../market-history";
import EditStockPriceDialog from "./EditStockPriceDialog";
import NewStockPriceDialog from "./NewStockPriceDialog";

export default function StockPricesPage() {
  const [selectedTickerId, setSelectedTickerId] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [editingPrice, setEditingPrice] = useState<StockPriceHistory>();
  const { confirm, modal } = useConfirmDelete();
  const utils = api.useUtils();

  const tickerQuery = api.stockTicker.getAll.useQuery(undefined, {
    refetchOnMount: "always",
  });
  const tickers = tickerQuery.data ?? [];
  const selectedTicker =
    tickers.find((ticker) => ticker.id === selectedTickerId) ?? tickers[0];
  const canRefresh =
    tickerQuery.isFetchedAfterMount &&
    tickerQuery.isSuccess &&
    stockPriceSources.some(
      (source) => source !== "MANUAL" && source === selectedTicker?.priceSource,
    );
  const priceQuery = api.stockPrice.getAll.useInfiniteQuery(
    { tickerId: selectedTicker?.id ?? "", limit: 25 },
    { enabled: !!selectedTicker, getNextPageParam: (page) => page.nextCursor },
  );

  function refreshPrices() {
    void utils.stockPrice.getAll.invalidate();
    void utils.stockTicker.getAll.invalidate();
    void utils.monthEnd.get.invalidate();
    void utils.netWorthOverview.get.invalidate();
    void utils.netWorthAsset.getAll.invalidate();
    void utils.netWorthAsset.getDetailById.invalidate();
    void utils.netWorthAsset.getValueHistory.invalidate();
    void utils.dashboard.getSummary.invalidate();
  }

  const refresh = api.stockTicker.refreshPrice.useMutation({
    onSuccess: (result) => {
      if (result.failed) {
        toast.error(result.error ?? "Couldn’t refresh the price.");
        return;
      }
      if (result.cached)
        toast.info("This price was checked in the last five minutes.");
      else if (result.updated) toast.success("Price updated.");
      else toast.info("Price checked. The value is unchanged.");
      refreshPrices();
    },
  });

  const { mutate: deletePrice } = api.stockPrice.delete.useMutation({
    onSuccess: () => {
      refreshPrices();
      toast.success("Stock price deleted.");
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <MarketHistory
        title="Stock prices"
        action={
          selectedTicker && (
            <div className="flex flex-wrap gap-2">
              {canRefresh && (
                <Button
                  variant="outline"
                  disabled={refresh.isPending}
                  onClick={() => refresh.mutate({ id: selectedTicker.id })}
                >
                  <RefreshCw
                    className={refresh.isPending ? "animate-spin" : undefined}
                  />{" "}
                  Refresh price
                </Button>
              )}
              <Button onClick={() => setIsAdding(true)}>
                <Plus /> Add price
              </Button>
            </div>
          )
        }
        selection={{
          label: "Stock ticker",
          value: selectedTicker?.id ?? "",
          options: tickers.map((ticker) => ({
            value: ticker.id,
            label: `${ticker.ticker} · ${ticker.name} (${ticker.exchange})`,
          })),
          onChange: setSelectedTickerId,
        }}
        history={{
          label: "Price",
          rows: priceQuery.data?.pages.flatMap((page) => page.items) ?? [],
          getValue: (entry) => entry.price,
          isLoading:
            tickerQuery.isPending || (!!selectedTicker && priceQuery.isPending),
          loadOlder: priceQuery.hasNextPage
            ? () => void priceQuery.fetchNextPage()
            : undefined,
          isLoadingOlder: priceQuery.isFetchingNextPage,
          hasOlderError: priceQuery.isFetchNextPageError,
        }}
        emptyState={
          selectedTicker ? (
            <p>No prices for this ticker yet.</p>
          ) : (
            <>
              <p>Add a stock ticker to start recording prices.</p>
              <Button variant="outline" size="sm" asChild>
                <Link href="/dashboard/settings/stock-tickers">
                  Manage stock tickers
                </Link>
              </Button>
            </>
          )
        }
        onRetry={
          tickerQuery.isError && !tickerQuery.data
            ? () => void tickerQuery.refetch()
            : priceQuery.isError && !priceQuery.data
              ? () => void priceQuery.refetch()
              : undefined
        }
        onEdit={setEditingPrice}
        onDelete={(entry, month) =>
          confirm({
            itemType: "stock price",
            itemName: `${entry.ticker.ticker}, ${month}`,
            onConfirm: () => deletePrice({ id: entry.id }),
          })
        }
      />
      {isAdding && (
        <NewStockPriceDialog
          isOpen
          onOpenChange={setIsAdding}
          onSuccess={(price) => {
            setSelectedTickerId(price.tickerId);
            refreshPrices();
          }}
          defaultTickerId={selectedTicker?.id}
        />
      )}
      {editingPrice && (
        <EditStockPriceDialog
          isOpen
          stockPrice={editingPrice}
          onOpenChange={(open) => {
            if (!open) setEditingPrice(undefined);
          }}
          onSuccess={refreshPrices}
        />
      )}
      {modal}
    </>
  );
}
