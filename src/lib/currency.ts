/**
 * Currency conversion utilities
 *
 * Exchange rates are approximate and should be updated regularly.
 * In production, these should come from an API or database with historical rates.
 */

export const EXCHANGE_RATES: Record<string, number> = {
  PLN: 1.0,
  CZK: 0.17,  // Czech Koruna to PLN (1 CZK ≈ 0.17 PLN)
  HUF: 0.011, // Hungarian Forint to PLN (1 HUF ≈ 0.011 PLN)
  EUR: 4.30,  // Euro to PLN (1 EUR ≈ 4.30 PLN)
};

/**
 * Convert amount from source currency to PLN
 */
export function convertToPLN(amount: number, currency: string): number {
  const rate = EXCHANGE_RATES[currency.toUpperCase()];

  if (!rate) {
    console.warn(`Unknown currency: ${currency}, assuming PLN`);
    return amount;
  }

  return amount * rate;
}

/**
 * Get exchange rate for a currency to PLN
 */
export function getExchangeRate(currency: string): number {
  return EXCHANGE_RATES[currency.toUpperCase()] ?? 1.0;
}

/**
 * Format amount with currency symbol
 */
export function formatCurrency(amount: number, currency: string = 'PLN'): string {
  const symbols: Record<string, string> = {
    PLN: 'zł',
    CZK: 'Kč',
    HUF: 'Ft',
    EUR: '€',
  };

  const symbol = symbols[currency.toUpperCase()] ?? currency;
  return `${amount.toFixed(2)} ${symbol}`;
}

/**
 * Format amount in PLN with conversion note if original was different currency
 */
export function formatWithConversion(amount: number, currency: string): string {
  if (currency.toUpperCase() === 'PLN') {
    return formatCurrency(amount, 'PLN');
  }

  const pln = convertToPLN(amount, currency);
  return `${formatCurrency(pln, 'PLN')} (${formatCurrency(amount, currency)})`;
}
