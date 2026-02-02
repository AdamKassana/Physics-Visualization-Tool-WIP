export function formatNumber(value, digits = 3) {
  if (value === null || value === undefined) return "";
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  const factor = Math.pow(10, digits);
  const rounded = Math.round(num * factor) / factor;
  return rounded
    .toFixed(digits)
    .replace(/\.0+$/, "")
    .replace(/\.$/, "");
}
