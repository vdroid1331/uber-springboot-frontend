import type { components as Auth } from './generated/auth';
import type { components as Booking } from './generated/booking';
import type { components as Entity } from './generated/entity';
import type { components as Location } from './generated/location';
import type { components as Payments } from './generated/payment';
import type { components as Reviews } from './generated/review';

/** The API description does not say which fields can be empty, so it is written down here. A renamed field fails the type check. */
type Empty<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null };
/** Fields a request may leave out. */
type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

type A = Auth['schemas'];
type B = Booking['schemas'];
type E = Entity['schemas'];
type L = Location['schemas'];
type P = Payments['schemas'];
type R = Reviews['schemas'];

export type GeoPoint = L['GeoPoint'];
export type Page<T> = { items: T[]; page: number; more: boolean };

export type Signup = A['Signup'];
export type Account = A['AccountView'];
export type Session = Empty<A['SessionView'], 'userAgent' | 'ip'>;

export type Ride = Empty<
  B['BookingView'],
  'driverId' | 'carType' | 'farePaise' | 'paymentMethod' | 'paymentStatus' | 'cancellationFeePaise' | 'startCode' | 'startAddress' | 'endAddress'
>;
export type RideStatus = Ride['bookingStatus'];
export type CarType = NonNullable<Ride['carType']>;
export type PaymentMethod = NonNullable<Ride['paymentMethod']>;
export type PaymentStatus = NonNullable<Ride['paymentStatus']>;
export type QuoteRequest = Optional<B['QuoteRequest'], 'startAddress' | 'endAddress'>;
export type Quote = B['QuoteView'];
export type FareDetails = B['FareDetails'];
export type CancelReason = B['CancelRequest']['reason'];
export type Receipt = Empty<B['Receipt'], 'startedAt' | 'endedAt' | 'fare' | 'paymentMethod' | 'paymentStatus' | 'cancelReason'>;
export type Person = Empty<B['Person'], 'rating'>;
export type RidePeople = { rider: Person; driver: Person | null; car: Car | null };

export type Rider = Empty<E['RiderProfile'], 'rating'>;
export type Car = E['CarDetails'];
export type Driver = Empty<E['DriverProfile'], 'licenseNumber' | 'rating' | 'car' | 'approvalNote'>;
export type SaveDriver = Optional<E['SaveDriverRequest'], 'aadhaarNumber'>;
export type SavedPlace = Empty<E['PlaceView'], 'address'>;
export type DriverDocument = E['DocumentView'];
export type DocumentType = DriverDocument['type'];

export type Payment = Empty<P['PaymentView'], 'paidAt'>;
export type Order = P['OrderView'];
export type MockOutcome = P['Choice']['outcome'];
export type Earnings = P['Earnings'];
export type EarningsDay = P['Day'];

export type Place = L['Place'];
export type RoutePath = L['RoutePath'];

export type Review = Empty<R['ReviewView'], 'content'>;

/** Live messages. They are not part of the API description. */
export type RideStatusMessage = { bookingId: number; status: RideStatus; driverId: number | null; revision: number };
export type DriverLocationMessage = { bookingId: number; position: GeoPoint; at: string; arrivesAt: string | null };
export type PaymentStatusMessage = { bookingId: number; status: PaymentStatus; amountPaise: number; refundedPaise: number };
export type RideOfferMessage = {
  bookingId: number;
  open: boolean;
  pickup: GeoPoint | null;
  destination: GeoPoint | null;
  farePaise: number | null;
  expiresAt: string | null;
};
