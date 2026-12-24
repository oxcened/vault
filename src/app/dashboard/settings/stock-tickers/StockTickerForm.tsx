import { yupResolver } from "@hookform/resolvers/yup";
import { useForm } from "react-hook-form";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  stockPriceSources,
  stockPriceSourceLabels,
} from "~/lib/stock-price-source";
import {
  type CreateStockTicker,
  createStockTickerSchema,
} from "~/trpc/schemas/stockTicker";

export type StockTickerFormProps = {
  initialData?: CreateStockTicker;
  formId?: string;
  onSubmit: (data: CreateStockTicker) => void;
};

export function StockTickerForm({
  initialData,
  formId,
  onSubmit,
}: StockTickerFormProps) {
  const form = useForm({
    defaultValues: {
      name: initialData?.name ?? "",
      ticker: initialData?.ticker ?? "",
      exchange: initialData?.exchange ?? "",
      priceSource: initialData?.priceSource ?? "MANUAL",
    },
    resolver: yupResolver(createStockTickerSchema),
  });

  const usesYahooFinance = form.watch("priceSource") === "YAHOO_FINANCE";

  return (
    <Form {...form}>
      <form
        id={formId}
        onSubmit={form.handleSubmit(onSubmit)}
        className="grid grid-cols-1 gap-2 md:grid-cols-2"
      >
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input placeholder="Name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="ticker"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Ticker</FormLabel>
              <FormControl>
                <Input placeholder="Ticker" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="exchange"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Exchange</FormLabel>
              <FormControl>
                <Input placeholder="Exchange" {...field} />
              </FormControl>
              {usesYahooFinance && (
                <FormDescription>
                  Leave blank if the ticker includes its exchange suffix, for
                  example VWCE.MI.
                </FormDescription>
              )}
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="priceSource"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Price source</FormLabel>
              <Select
                value={field.value ?? "MANUAL"}
                onValueChange={field.onChange}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {stockPriceSources.map((source) => (
                    <SelectItem key={source} value={source}>
                      {stockPriceSourceLabels[source]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}
