import type { CancelReason, CarType, CurrencyCode, DocumentType, PaymentMethod, PaymentStatus, RideStatus, ServiceType } from '@ride/api';
import { locale, t } from '@ride/i18n';

const formats = new Map<string, Intl.NumberFormat>();
/** Every amount is in the smallest unit of its currency, of which 100 make one. The fields are called "paise" for all of them. */
export function money(amount: number, currency: CurrencyCode) {
  const digits = amount % 100 === 0 ? 0 : 2;
  const key = currency + digits;
  const format = formats.get(key) ?? new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
  formats.set(key, format);
  return format.format(amount / 100);
}
const names = new Intl.DisplayNames(locale, { type: 'currency' });
export const CURRENCY_NAMES: Record<CurrencyCode, string> = { INR: names.of('INR')!, AED: names.of('AED')!, GBP: names.of('GBP')! };
/** Days of earnings and reports begin at midnight in this place. */
export const CURRENCY_ZONES: Record<CurrencyCode, string> = { INR: 'Asia/Kolkata', AED: 'Asia/Dubai', GBP: 'Europe/London' };

/** With the right form of the word, which in some languages depends on the number. */
const unit = (value: number, name: string, unitDisplay: 'long' | 'short', digits = 0) =>
  new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
export const hours = (value: number) => unit(value, 'hour', 'long');
export const seconds = (value: number) => unit(value, 'second', 'long');

export const distance = (meters: number) => (meters < 950 ? unit(Math.round(meters / 10) * 10, 'meter', 'short') : unit(meters / 1000, 'kilometer', 'short', 1));

export function duration(secondsLong: number) {
  const minutes = Math.max(1, Math.round(secondsLong / 60));
  const rest = unit(minutes % 60, 'minute', 'short');
  return minutes < 60 ? rest : `${unit(Math.floor(minutes / 60), 'hour', 'short')} ${rest}`;
}

const dayAndTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
export const formatDateTime = (iso: string) => dayAndTime.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDay = (iso: string) => day.format(new Date(iso));

// If the backend adds a value, the type check fails here until it has a name.
export const CAR_NAMES: Record<CarType, string> = { HATCHBACK: t('Hatchback'), SEDAN: t('Sedan'), COMPACT_SUV: t('Compact SUV'), SUV: 'SUV', XL: 'XL' };
export const CAR_TYPES = Object.keys(CAR_NAMES) as [CarType, ...CarType[]];

export const SERVICE_NAMES: Record<ServiceType, string> = { RIDE: t('Ride'), POOL: t('Shared ride'), RENTAL: t('Rental'), INTERCITY: t('Intercity'), PARCEL: t('Parcel') };
export const PAYMENT_METHOD: Record<PaymentMethod, string> = { ONLINE: t('online'), CASH: t('cash'), BUSINESS: t('the company pays') };

export const RIDE_STATUS: Record<RideStatus, string> = {
  SCHEDULED: t('Scheduled'),
  REQUESTED: t('Looking for a driver'),
  DRIVER_ASSIGNED: t('Driver on the way'),
  CAB_ARRIVED: t('Driver has arrived'),
  IN_RIDE: t('On the way'),
  COMPLETED: t('Completed'),
  CANCELLED: t('Cancelled'),
  NO_DRIVER_FOUND: t('No driver found'),
};
export const isOpen = (status: RideStatus) => ['SCHEDULED', 'REQUESTED', 'DRIVER_ASSIGNED', 'CAB_ARRIVED', 'IN_RIDE'].includes(status);

export const PAYMENT_STATUS: Record<PaymentStatus, string> = {
  PENDING: t('Not paid yet'),
  PAID: t('Paid'),
  FAILED: t('Payment failed'),
  REFUNDED: t('Refunded'),
  PARTIALLY_REFUNDED: t('Partly refunded'),
};
export const isUnpaid = (status: PaymentStatus | null) => status === 'PENDING' || status === 'FAILED';

export const CANCEL_REASONS: Record<CancelReason, { text: string; by: 'rider' | 'driver' | 'staff' }> = {
  CHANGED_PLANS: { text: t('My plans changed'), by: 'rider' },
  WAIT_TOO_LONG: { text: t('The wait is too long'), by: 'rider' },
  WRONG_ADDRESS: { text: t('The address is wrong'), by: 'rider' },
  RIDER_OTHER: { text: t('Another reason'), by: 'rider' },
  RIDER_NO_SHOW: { text: t('The rider did not come'), by: 'driver' },
  CAR_PROBLEM: { text: t('Problem with my car'), by: 'driver' },
  UNSAFE: { text: t('I do not feel safe'), by: 'driver' },
  DRIVER_OTHER: { text: t('Another reason'), by: 'driver' },
  SAFETY: { text: t('Someone may be in danger'), by: 'staff' },
  TECHNICAL_PROBLEM: { text: t('Technical problem'), by: 'staff' },
  STAFF_OTHER: { text: t('Another reason'), by: 'staff' },
};

export const DOCUMENT_NAMES: Record<DocumentType, string> = {
  LICENCE: t('Driving licence'),
  VEHICLE_REGISTRATION: t('Vehicle registration'),
  INSURANCE: t('Insurance'),
};
