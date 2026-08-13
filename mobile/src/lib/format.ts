const normaliseNumber = (value: string | number | null | undefined) => {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? amount : 0;
};

/** Compact labels keep phone-sized dashboards legible: 1000 → 1k, 2500000 → 2.5m. */
export const formatCompactNumber = (value: string | number | null | undefined, maximumFractionDigits = 1) => {
  const amount = normaliseNumber(value);
  return new Intl.NumberFormat('en', { notation: 'compact', compactDisplay: 'short', maximumFractionDigits })
    .format(amount)
    .replace(/K/g, 'k')
    .replace(/M/g, 'm')
    .replace(/B/g, 'b')
    .replace(/T/g, 't');
};

export const formatCurrencyExact = (value: string | number | null | undefined) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(normaliseNumber(value));

/** Use compact naira values in the mobile UI; printed records use formatCurrencyExact. */
export const formatCurrency = (value: string | number | null | undefined) => {
  const amount = normaliseNumber(value);
  if (Math.abs(amount) < 1000) return formatCurrencyExact(amount);
  return `${amount < 0 ? '-' : ''}₦${formatCompactNumber(Math.abs(amount))}`;
};
