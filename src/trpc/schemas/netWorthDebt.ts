import { holdingBrandSchema } from "~/trpc/schemas/holdingBrand";
import * as yup from "yup";
import { safeEvaluate } from "~/utils/number";

export const createNetWorthDebtSchema = yup.object({
  name: yup.string().label("Name").required(),
  categoryId: yup.string().label("Category").required(),
  brandId: holdingBrandSchema,
  currency: yup.string().label("Currency").required(),
  initialQuantity: yup
    .string()
    .label("Initial quantity/value")
    .required()
    .test((value) => safeEvaluate(value) != null),
});

export const createQuantitySchema = yup.object({
  debtId: yup.string().required().label("Debt ID"),
  timestamp: yup.date().label("Month").required(),
  quantity: yup
    .string()
    .label("Initial quantity/value")
    .required()
    .test((value) => safeEvaluate(value) != null),
});

export type CreateQuantity = yup.InferType<typeof createQuantitySchema>;

export const updateQuantitySchema = yup.object({
  debtId: yup.string().required().label("Debt ID"),
  timestamp: yup.date().label("Month").required(),
  quantity: yup
    .string()
    .label("Initial quantity/value")
    .required()
    .test((value) => safeEvaluate(value) != null),
  id: yup.string().required().label("ID"),
});

export type UpdateQuantity = yup.InferType<typeof updateQuantitySchema>;
