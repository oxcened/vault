"use client";

import { HoldingBrandSelect } from "~/components/holdings/holding-brand-select";
import { Calculator, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { api } from "~/trpc/react";
import { useForm } from "react-hook-form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { APP_CURRENCY } from "~/constants";
import { Switch } from "~/components/ui/switch";
import { Label } from "~/components/ui/label";

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { yupResolver } from "@hookform/resolvers/yup";
import { createNetWorthAssetSchema } from "~/trpc/schemas/netWorthAsset";
import { toast } from "sonner";
import { safeEvaluate } from "~/utils/number";

export type NewAssetDialogProps = {
  isOpen: boolean;
  onOpenChange: (newOpen: boolean) => void;
  onSuccess: () => void;
};

export default function NewAssetDialog({
  isOpen,
  onOpenChange,
  onSuccess,
}: NewAssetDialogProps) {
  const [createMore, setCreateMore] = useState(false);
  const { mutate, isPending } = api.netWorthAsset.create.useMutation({
    onSuccess: () => {
      toast.success("Asset created.");
      if (createMore) {
        form.reset();
      } else {
        onOpenChange(false);
      }
      onSuccess();
    },
  });
  const form = useForm({
    defaultValues: {
      brandId: null,
      categoryId: "",
      currency: APP_CURRENCY,
      name: "",
      tickerId: "",
      initialQuantity: "",
      isLiquid: false,
      includeInFire: false,
    },
    resolver: yupResolver(createNetWorthAssetSchema),
  });

  const watchCategory = form.watch("categoryId");

  useEffect(() => {
    form.resetField("tickerId");
  }, [watchCategory, form]);

  const { data: categories = [], isPending: isFetchingCategories } =
    api.netWorthCategory.getByType.useQuery(
      {
        type: ["ASSET", "BOTH"],
      },
      {
        enabled: isOpen,
      },
    );

  const isStock =
    categories.find((c) => c.id === watchCategory)?.isStock ?? false;

  const { data: stockTickers = [], isPending: isFetchingStockTickers } =
    api.stockTicker.getAll.useQuery(undefined, {
      enabled: isOpen && isStock,
    });

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((data) => mutate(data))}
            className="flex flex-col gap-5"
          >
            <DialogHeader>
              <DialogTitle>Add asset</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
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
                name="brandId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Brand</FormLabel>
                    <HoldingBrandSelect
                      value={field.value}
                      onChange={field.onChange}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>

                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={isFetchingCategories}
                    >
                      <FormControl>
                        <SelectTrigger isLoading={isFetchingCategories}>
                          <SelectValue placeholder="Select a category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <FormMessage />
                  </FormItem>
                )}
              />

              {isStock && (
                <FormField
                  control={form.control}
                  name="tickerId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stock ticker</FormLabel>

                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={isFetchingStockTickers}
                      >
                        <FormControl>
                          <SelectTrigger isLoading={isFetchingStockTickers}>
                            <SelectValue placeholder="Select a stock ticker" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {stockTickers.map((ticker) => (
                            <SelectItem key={ticker.id} value={ticker.id}>
                              {ticker.ticker} – {ticker.name} ({ticker.exchange}
                              )
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="initialQuantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Initial quantity/value</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input
                          placeholder="Initial quantity/value"
                          {...field}
                        />
                        <Calculator className="absolute right-3 top-1/2 size-4 -translate-y-1/2 opacity-50" />
                      </div>
                    </FormControl>
                    <FormDescription>
                      {safeEvaluate(field.value)
                        ? "Result: " + safeEvaluate(field.value)
                        : "You can enter values as a formula, e.g. 1000 + 500."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Currency</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Currency (e.g., USD, EUR, BTC)"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="includeInFire"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-4 rounded-lg border p-3 md:col-span-2">
                    <div>
                      <FormLabel>Include in FIRE portfolio</FormLabel>
                      <FormDescription>
                        Count this asset toward your FIRE starting portfolio.
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="isLiquid"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-4 rounded-lg border p-3 md:col-span-2">
                    <div>
                      <FormLabel>Liquid holding</FormLabel>
                      <FormDescription>
                        Include this asset in the dashboard cash runway and the
                        pool available for reserves.
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>
            <DialogFooter className="gap-2">
              <div className="flex items-center space-x-2">
                <Switch
                  id="airplane-mode"
                  onCheckedChange={(checked) => setCreateMore(checked)}
                />
                <Label htmlFor="airplane-mode">Create more</Label>
              </div>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
