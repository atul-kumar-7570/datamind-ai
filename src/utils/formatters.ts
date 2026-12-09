import type { CurrencyCode } from '../types/data';

let activeCurrency: CurrencyCode = 'INR';

export function setActiveCurrency(code: CurrencyCode): void {
  activeCurrency = code;
}

export function getActiveCurrency(): CurrencyCode {
  return activeCurrency;
}

function getLocaleForCurrency(code: CurrencyCode): string {
  return code === 'INR' ? 'en-IN' : 'en-US';
}

export function formatCurrency(
  value: number | null | undefined,
  compact = false,
  currencyOverride?: CurrencyCode
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const code = currencyOverride ?? activeCurrency;
  const symbol = code === 'INR' ? '₹' : code === 'EUR' ? '€' : '$';
  if (compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (code === 'INR') {
      if (abs >= 10_000_000) return `${sign}${symbol}${(abs / 10_000_000).toFixed(1)}Cr`;
      if (abs >= 100_000) return `${sign}${symbol}${(abs / 100_000).toFixed(1)}L`;
    } else {
      if (abs >= 1_000_000_000) return `${sign}${symbol}${(abs / 1_000_000_000).toFixed(1)}B`;
      if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
      if (abs >= 1_000) return `${sign}${symbol}${(abs / 1_000).toFixed(1)}K`;
    }
  }
  return new Intl.NumberFormat(getLocaleForCurrency(code), {
    style: 'currency',
    currency: code,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCurrencyExact(
  value: number | null | undefined,
  currencyOverride?: CurrencyCode
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const code = currencyOverride ?? activeCurrency;
  return new Intl.NumberFormat(getLocaleForCurrency(code), {
    style: 'currency',
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(getLocaleForCurrency(activeCurrency), {
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
