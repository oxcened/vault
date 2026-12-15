"use client";

import Image from "next/image";
import { FormControl } from "~/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  getHoldingBrand,
  holdingBrands,
  holdingMarkPath,
} from "~/lib/holding-brands";

export function HoldingBrandSelect({
  value,
  onChange,
}: {
  value?: string | null;
  onChange: (value: (typeof holdingBrands)[number]["id"] | null) => void;
}) {
  return (
    <Select
      value={getHoldingBrand(value)?.id ?? "none"}
      onValueChange={(id) => onChange(getHoldingBrand(id)?.id ?? null)}
    >
      <FormControl>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
      </FormControl>
      <SelectContent>
        <SelectItem value="none">No brand</SelectItem>
        {holdingBrands.map(({ id, name }) => (
          <SelectItem key={id} value={id}>
            <span className="flex items-center gap-2">
              <Image
                src={holdingMarkPath(id)}
                alt=""
                width={20}
                height={20}
                unoptimized
                className="size-5 shrink-0 rounded-full bg-white object-contain ring-1 ring-border"
              />
              {name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
