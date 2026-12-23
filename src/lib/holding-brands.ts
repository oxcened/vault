export const holdingBrands = [
  { id: "alphabet", name: "Alphabet" },
  { id: "amazon", name: "Amazon" },
  { id: "american-express", name: "American Express" },
  { id: "amundi", name: "Amundi" },
  { id: "apple", name: "Apple" },
  { id: "bbva", name: "BBVA" },
  { id: "berkshire-hathaway", name: "Berkshire Hathaway" },
  { id: "broadcom", name: "Broadcom" },
  { id: "credit-agricole-italia", name: "Crédit Agricole Italia" },
  { id: "eli-lilly", name: "Eli Lilly" },
  { id: "fineco", name: "Fineco" },
  { id: "findomestic", name: "Findomestic" },
  { id: "hsbc", name: "HSBC" },
  { id: "ing", name: "ING" },
  { id: "intesa-sanpaolo", name: "Intesa Sanpaolo" },
  { id: "invesco", name: "Invesco" },
  { id: "ishares", name: "iShares" },
  { id: "isybank", name: "Isybank" },
  { id: "meta", name: "Meta" },
  { id: "microsoft", name: "Microsoft" },
  { id: "n26", name: "N26" },
  { id: "nvidia", name: "NVIDIA" },
  { id: "poste-italiane", name: "Poste Italiane" },
  { id: "revolut", name: "Revolut" },
  { id: "santander", name: "Santander" },
  { id: "tesla", name: "Tesla" },
  { id: "trade-republic", name: "Trade Republic" },
  { id: "unicredit", name: "UniCredit" },
  { id: "vanguard", name: "Vanguard" },
] as const;

export function getHoldingBrand(id: string | null | undefined) {
  return holdingBrands.find((brand) => brand.id === id);
}

export function holdingMarkPath(id: (typeof holdingBrands)[number]["id"]) {
  const extension =
    id === "intesa-sanpaolo" || id === "vanguard" ? "svg" : "png";
  return `/holding-logos/marks/${id}.${extension}`;
}
