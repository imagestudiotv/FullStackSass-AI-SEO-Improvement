/** A cost in US dollars as the admin pages show it: "$1.32", "$0.004" below a cent. Pure, so browser code may use it. */
export function usdText(usd: number): string {
  if (usd === 0) return "$0.00";
  if (usd < 0.01) return `$${usd.toFixed(usd < 0.001 ? 4 : 3)}`;
  return `$${usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
