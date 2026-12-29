import type { CancelReason, CarType, DocumentType, PaymentStatus, RideStatus } from '@ride/api';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const wholeRupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const money = (paise: number) => (paise % 100 === 0 ? wholeRupees : rupees).format(paise / 100);

export const distance = (meters: number) => (meters < 950 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`);

export function duration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

const dayAndTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short' });
const day = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
export const formatDateTime = (iso: string) => dayAndTime.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDay = (iso: string) => day.format(new Date(iso));

// If the backend adds a value, the type check fails here until it has a name.
export const CAR_NAMES: Record<CarType, string> = { HATCHBACK: 'Hatchback', SEDAN: 'Sedan', COMPACT_SUV: 'Compact SUV', SUV: 'SUV', XL: 'XL' };
export const CAR_TYPES = Object.keys(CAR_NAMES) as [CarType, ...CarType[]];

export const RIDE_STATUS: Record<RideStatus, string> = {
  REQUESTED: 'Looking for a driver',
  DRIVER_ASSIGNED: 'Driver on the way',
  CAB_ARRIVED: 'Driver has arrived',
  IN_RIDE: 'On the way',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_DRIVER_FOUND: 'No driver found',
};
export const isOpen = (status: RideStatus) => ['REQUESTED', 'DRIVER_ASSIGNED', 'CAB_ARRIVED', 'IN_RIDE'].includes(status);

export const PAYMENT_STATUS: Record<PaymentStatus, string> = {
  PENDING: 'Not paid yet',
  PAID: 'Paid',
  FAILED: 'Payment failed',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partly refunded',
};
export const isUnpaid = (status: PaymentStatus | null) => status === 'PENDING' || status === 'FAILED';

export const CANCEL_REASONS: Record<CancelReason, { text: string; by: 'rider' | 'driver' | 'staff' }> = {
  CHANGED_PLANS: { text: 'My plans changed', by: 'rider' },
  WAIT_TOO_LONG: { text: 'The wait is too long', by: 'rider' },
  WRONG_ADDRESS: { text: 'The address is wrong', by: 'rider' },
  RIDER_OTHER: { text: 'Another reason', by: 'rider' },
  RIDER_NO_SHOW: { text: 'The rider did not come', by: 'driver' },
  CAR_PROBLEM: { text: 'Problem with my car', by: 'driver' },
  UNSAFE: { text: 'I do not feel safe', by: 'driver' },
  DRIVER_OTHER: { text: 'Another reason', by: 'driver' },
  SAFETY: { text: 'Someone may be in danger', by: 'staff' },
  TECHNICAL_PROBLEM: { text: 'Technical problem', by: 'staff' },
  STAFF_OTHER: { text: 'Another reason', by: 'staff' },
};

export const DOCUMENT_NAMES: Record<DocumentType, string> = {
  LICENCE: 'Driving licence',
  VEHICLE_REGISTRATION: 'Vehicle registration',
  INSURANCE: 'Insurance',
};
