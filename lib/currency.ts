import { Currency, ExchangeRateInfo } from './types';

// Default fallback exchange rate in case network or API is temporarily blocked/offline
export const DEFAULT_USD_TO_INR_RATE = 84.50;

const CACHE_KEY = 'frankfurter_usd_inr_rate_v1';
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes cache

export async function fetchUsdToInrRate(): Promise<ExchangeRateInfo> {
  // Check local cache first
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed: ExchangeRateInfo = JSON.parse(cached);
        if (Date.now() - parsed.lastFetched < CACHE_TTL_MS && parsed.rates?.INR > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore local storage error
    }
  }

  // Frankfurter API endpoints (primary + mirror)
  const endpoints = [
    'https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR',
    'https://api.frankfurter.app/latest?base=USD&symbols=INR',
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.rates && typeof data.rates.INR === 'number') {
          const rateInfo: ExchangeRateInfo = {
            base: 'USD',
            rates: {
              INR: data.rates.INR,
            },
            date: data.date || new Date().toISOString().split('T')[0],
            lastFetched: Date.now(),
          };

          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(CACHE_KEY, JSON.stringify(rateInfo));
            } catch {
              // ignore
            }
          }
          return rateInfo;
        }
      }
    } catch (e) {
      console.warn(`Failed fetching from ${url}:`, e);
    }
  }

  // Fallback if both fail
  const fallbackInfo: ExchangeRateInfo = {
    base: 'USD',
    rates: {
      INR: DEFAULT_USD_TO_INR_RATE,
    },
    date: new Date().toISOString().split('T')[0],
    lastFetched: Date.now(),
  };
  return fallbackInfo;
}

/**
 * Convert any amount between USD and INR using the provided rate
 */
export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  usdToInrRate: number
): number {
  if (from === to) return amount;
  const rate = usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR_RATE;

  if (from === 'USD' && to === 'INR') {
    return Number((amount * rate).toFixed(2));
  } else if (from === 'INR' && to === 'USD') {
    return Number((amount / rate).toFixed(2));
  }
  return amount;
}

/**
 * Cleanly format currency with symbol and localized thousand separators
 */
export function formatCurrency(
  amount: number,
  currency: Currency,
  options?: {
    showDecimals?: boolean;
    compact?: boolean;
  }
): string {
  const showDecimals = options?.showDecimals ?? true;
  const decimals = showDecimals ? 2 : 0;

  if (currency === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      notation: options?.compact ? 'compact' : 'standard',
    }).format(amount);
  }

  // For INR, use en-IN locale which formats with Indian numbering system (Lakhs, Crores)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    notation: options?.compact ? 'compact' : 'standard',
  }).format(amount);
}
