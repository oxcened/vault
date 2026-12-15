import * as yup from "yup";
import { holdingBrands } from "~/lib/holding-brands";

export const holdingBrandSchema = yup
  .string()
  .oneOf(holdingBrands.map(({ id }) => id))
  .nullable()
  .optional()
  .label("Brand");
