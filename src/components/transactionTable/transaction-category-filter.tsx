import type { TransactionCategory } from "@prisma/client";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import {
  MultiSelect,
  type MultiSelectGroup,
  type MultiSelectOption,
  type MultiSelectRef,
} from "../ui/multi-select";

type Props = Pick<
  ComponentPropsWithoutRef<typeof MultiSelect>,
  | "id"
  | "aria-labelledby"
  | "aria-describedby"
  | "aria-invalid"
  | "defaultValue"
  | "onValueChange"
> & {
  categories: TransactionCategory[];
  types?: readonly string[];
  isLoading: boolean;
};

export const TransactionCategoryFilter = forwardRef<MultiSelectRef, Props>(
  function TransactionCategoryFilter(
    { categories, types, isLoading, ...props },
    ref,
  ) {
    const optionsByType = new Map<string, MultiSelectOption[]>();
    for (const category of categories) {
      if (types && !types.includes(category.type)) continue;

      const heading =
        category.type.charAt(0) + category.type.slice(1).toLowerCase();
      const options = optionsByType.get(heading) ?? [];
      options.push({ value: category.id, label: category.name });
      optionsByType.set(heading, options);
    }

    const groups: MultiSelectGroup[] = Array.from(
      optionsByType,
      ([heading, options]) => ({ heading, options }),
    );

    return (
      <MultiSelect
        {...props}
        ref={ref}
        type="button"
        options={groups}
        placeholder={
          isLoading ? "Loading, please wait..." : "Choose categories..."
        }
        modalPopover
        disabled={isLoading}
      />
    );
  },
);
