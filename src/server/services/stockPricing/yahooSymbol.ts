const exchangeSuffixes = new Map([
  ["NASDAQ", ""],
  ["XNAS", ""],
  ["NYSE", ""],
  ["XNYS", ""],
  ["AMEX", ""],
  ["ARCA", ""],
  ["OTC", ""],
  ["CRYPTO", ""],
  ["MI", "MI"],
  ["MIL", "MI"],
  ["XMIL", "MI"],
  ["MILAN", "MI"],
  ["MILANO", "MI"],
  ["BIT", "MI"],
  ["MTA", "MI"],
  ["BORSA ITALIANA", "MI"],
  ["ETFPLUS", "MI"],
  ["DE", "DE"],
  ["XETRA", "DE"],
  ["XETR", "DE"],
  ["F", "F"],
  ["FRANKFURT", "F"],
  ["L", "L"],
  ["LSE", "L"],
  ["XLON", "L"],
  ["PA", "PA"],
  ["PARIS", "PA"],
  ["XPAR", "PA"],
  ["AS", "AS"],
  ["AMSTERDAM", "AS"],
  ["XAMS", "AS"],
  ["SW", "SW"],
  ["SIX", "SW"],
  ["XSWX", "SW"],
  ["MC", "MC"],
  ["MADRID", "MC"],
  ["XMAD", "MC"],
  ["TO", "TO"],
  ["TSX", "TO"],
  ["XTSE", "TO"],
  ["AX", "AX"],
  ["ASX", "AX"],
  ["XASX", "AX"],
  ["HK", "HK"],
  ["HKEX", "HK"],
  ["XHKG", "HK"],
  ["T", "T"],
  ["TSE", "T"],
  ["XTKS", "T"],
]);

export function getYahooExchangeSuffix(symbol: string) {
  return /\.([A-Z0-9]+)$/i.exec(symbol.trim())?.[1]?.toUpperCase();
}

export function resolveYahooSymbol({
  ticker,
  exchange,
}: {
  ticker: string;
  exchange: string;
}) {
  const symbol = ticker.trim().toUpperCase();
  if (!/^[A-Z0-9^][A-Z0-9.^=-]{0,39}$/.test(symbol)) return;
  const suffix = exchangeSuffixes.get(exchange.trim().toUpperCase());
  if (suffix === "" && /\.[AB]$/.test(symbol))
    return symbol.replace(/\./g, "-");

  const explicitSuffix = getYahooExchangeSuffix(symbol);
  if (explicitSuffix) {
    if (suffix !== undefined && explicitSuffix !== suffix) return;
    return symbol;
  }
  if (suffix === undefined) return;
  return suffix ? `${symbol}.${suffix}` : symbol;
}
