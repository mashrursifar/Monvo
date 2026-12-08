export interface CurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', decimals: 2 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
];

export function getCurrencyMeta(code: string): CurrencyMeta {
  const upper = code.toUpperCase();
  return (
    SUPPORTED_CURRENCIES.find((c) => c.code === upper) ?? {
      code: upper,
      symbol: `${upper} `,
      name: upper,
      decimals: 2,
    }
  );
}

/**
 * Parses a decimal string from the custom keypad (e.g., "19.99", "150", ".5")
 * into integer minor units WITHOUT using floating-point arithmetic.
 */
export function parseDecimalStringToMinor(raw: string, currencyCode: string): number {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned || cleaned === '.') return 0;

  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const parts = unsigned.split('.');
  if (parts.length > 2) {
    throw new Error(`Invalid monetary string: "${raw}"`);
  }

  const { decimals } = getCurrencyMeta(currencyCode);
  const intPartStr = parts[0] === '' ? '0' : parts[0];
  const fracPartRaw = parts[1] ?? '';

  if (!/^\d+$/.test(intPartStr) || (fracPartRaw !== '' && !/^\d+$/.test(fracPartRaw))) {
    throw new Error(`Invalid monetary characters in: "${raw}"`);
  }

  const intValue = Number.parseInt(intPartStr, 10);
  const factor = 10 ** decimals;

  let fracValue = 0;
  if (decimals > 0) {
    const padded = fracPartRaw.slice(0, decimals).padEnd(decimals, '0');
    fracValue = Number.parseInt(padded, 10);
  }

  const minor = intValue * factor + fracValue;
  return isNegative ? -minor : minor;
}

/**
 * Formats integer minor units for presentation only.
 * Uses pure integer division and modulo to prevent IEEE-754 rounding errors.
 */
export function formatMinorCurrency(
  amountMinor: number,
  currencyCode: string,
  options?: { signed?: boolean; compact?: boolean }
): string {
  const meta = getCurrencyMeta(currencyCode);
  const isNegative = amountMinor < 0;
  const abs = Math.abs(Math.trunc(amountMinor));
  const factor = 10 ** meta.decimals;

  const major = Math.floor(abs / factor);
  const minor = abs % factor;

  const majorFormatted = major.toLocaleString('en-US');
  const decimalPart =
    meta.decimals > 0 ? `.${String(minor).padStart(meta.decimals, '0')}` : '';

  let signPrefix = '';
  if (isNegative) {
    signPrefix = '-';
  } else if (options?.signed && abs > 0) {
    signPrefix = '+';
  }

  return `${signPrefix}${meta.symbol}${majorFormatted}${decimalPart}`;
}

/**
 * Formats integer minor units into an editable keypad string (e.g. 1999 -> "19.99").
 */
export function minorToInputString(amountMinor: number, currencyCode: string): string {
  const meta = getCurrencyMeta(currencyCode);
  const abs = Math.abs(Math.trunc(amountMinor));
  if (abs === 0) return '0';
  if (meta.decimals === 0) return String(abs);

  const factor = 10 ** meta.decimals;
  const major = Math.floor(abs / factor);
  const minor = abs % factor;
  if (minor === 0) return String(major);
  const minorTrimmed = String(minor).padStart(meta.decimals, '0').replace(/0+$/, '');
  return `${major}.${minorTrimmed}`;
}
