import { Checkbox } from "~/components/ui/checkbox";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
} from "../ui/form";
import { TransactionCategoryFilter } from "./transaction-category-filter";
import { TransactionDatePicker } from "./transaction-date-picker";
import { useForm } from "react-hook-form";
import { type TransactionCategory, TransactionType } from "@prisma/client";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import type { DateRange } from "react-day-picker";
import { endOfDay } from "date-fns";

export type TransactionFilters = {
  types: TransactionType[];
  categories: string[];
  dateRange?: DateRange;
};

export const formValidationSchema = yup.object({
  types: yup
    .array()
    .label("Types")
    .of(yup.mixed<TransactionType>().required())
    .required()
    .min(1, "At least one type must be selected"),
  categories: yup
    .array()
    .label("Categories")
    .of(yup.string().required())
    .required(),
});

export const TransactionFiltersForm = ({
  defaultValues,
  transactionCategories,
  isLoadingCategories,
  showDateRangeFilter = true,
  onSubmit,
}: {
  defaultValues: TransactionFilters;
  transactionCategories: TransactionCategory[];
  isLoadingCategories: boolean;
  showDateRangeFilter: boolean;
  onSubmit: (data: TransactionFilters) => void;
}) => {
  const form = useForm<TransactionFilters>({
    defaultValues,
    resolver: yupResolver(formValidationSchema),
  });

  const watchTypes = form.watch("types");

  return (
    <Form {...form}>
      <form
        id="transaction-filters-dialog-form"
        className="space-y-6"
        onSubmit={form.handleSubmit(onSubmit)}
      >
        <FormField
          control={form.control}
          name="types"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Types</FormLabel>

              {Object.values(TransactionType).map((type) => (
                <FormItem
                  key={type}
                  className="flex flex-row items-start space-x-3 space-y-0"
                >
                  <FormControl>
                    <Checkbox
                      checked={field.value?.includes(type)}
                      onCheckedChange={(checked) => {
                        return checked
                          ? field.onChange([...field.value, type])
                          : field.onChange(
                              field.value?.filter((value) => value !== type),
                            );
                      }}
                    />
                  </FormControl>
                  <FormLabel className="text-sm font-normal capitalize">
                    {type.toLocaleLowerCase()}
                  </FormLabel>
                </FormItem>
              ))}

              <FormMessage />
            </FormItem>
          )}
        ></FormField>

        <FormField
          control={form.control}
          name="categories"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Categories</FormLabel>
              <FormDescription>
                Leave empty to select all categories
              </FormDescription>
              <FormControl>
                <TransactionCategoryFilter
                  categories={transactionCategories}
                  types={watchTypes}
                  isLoading={isLoadingCategories}
                  defaultValue={field.value}
                  onValueChange={field.onChange}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {showDateRangeFilter && (
          <FormField
            control={form.control}
            name="dateRange"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date</FormLabel>
                <FormControl>
                  <TransactionDatePicker
                    calendarLabel="Transaction date range calendar"
                    mode="range"
                    value={field.value}
                    disabledDates={(date) => date > new Date()}
                    onChange={(dateRange) => {
                      field.onChange({
                        from: dateRange?.from,
                        to: dateRange?.to ? endOfDay(dateRange.to) : undefined,
                      });
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </form>
    </Form>
  );
};
