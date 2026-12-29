import type { components as Admin } from './generated/admin';
import type { components as Auth } from './generated/auth';
import type { components as Booking } from './generated/booking';
import type { components as Entity } from './generated/entity';
import type { components as Location } from './generated/location';
import type { components as Payments } from './generated/payment';
import type { components as Reviews } from './generated/review';
import type { components as Support } from './generated/support';

/** The API description does not say which fields can be empty, so it is written down here. A renamed field fails the type check. */
type Empty<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null };
/** Fields a request may leave out. */
type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

type S = Admin['schemas'];
type A = Auth['schemas'];
type B = Booking['schemas'];
type E = Entity['schemas'];
type L = Location['schemas'];
type P = Payments['schemas'];
type R = Reviews['schemas'];
type H = Support['schemas'];

export type GeoPoint = L['GeoPoint'];
export type Page<T> = { items: T[]; page: number; more: boolean };

export type Signup = A['Signup'];
/** People who were invited as staff have no phone number. */
export type Account = Empty<A['AccountView'], 'phoneNumber'>;
export type SignInStep = Empty<A['SigninView'], 'next' | 'challenge' | 'totpSecret' | 'totpUri' | 'recoveryCodes' | 'account'>;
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
export type ReceivedReview = Empty<R['ReceivedReview'], 'content'>;

export type ChatSender = H['MessageView']['sender'];
/** Without an ID before the first message. */
export type SupportChat = Omit<Empty<H['ChatView'], 'conversationId'>, 'tickets'> & { tickets: Empty<H['TicketView'], 'bookingId'>[] };
export type HelpAnswer = H['Answer'];

/** For staff. */
export type Ticket = Empty<H['Ticket'], 'bookingId' | 'staffId'>;
export type TicketDetails = Omit<Empty<H['TicketDetails'], 'chatWith'>, 'ticket' | 'otherTickets' | 'messages'> & { ticket: Ticket; otherTickets: Ticket[]; messages: Empty<H['ChatMessage'], 'staffId'>[] };
export type Suggestion = H['Suggestion'];
export type HelpArticle = Empty<H['Article'], 'changedBy'>;
export type SaveArticle = H['ArticleRequest'];
export type City = B['City'];
export type RideRow = Empty<B['RideRow'], 'driverId' | 'city' | 'carType' | 'startAddress' | 'endAddress' | 'farePaise' | 'paymentMethod' | 'paymentStatus' | 'endTime'>;
export type OpenRide = Empty<B['OpenRide'], 'driverId' | 'startAddress' | 'endAddress'>;
export type Timeline = Empty<Omit<B['Timeline'], 'history'>, 'cancelReason' | 'startedAt' | 'endedAt'> & { history: Empty<B['TimelineEntry'], 'driverId' | 'note'>[] };
export type Prices = B['Prices'];
export type PriceList = B['PriceList'];
export type PriceVersion = Empty<B['PriceVersion'], 'changedBy' | 'note'>;
export type PricePreview = B['Preview'];
export type LiveDriver = Empty<L['LiveDriver'], 'carType' | 'bookingId'>;
export type RiderRow = Empty<E['RiderRow'], 'rating'>;
export type DriverRow = Empty<E['DriverRow'], 'rating' | 'plateNumber' | 'carType'>;
export type ApprovalStatus = DriverRow['approvalStatus'];
export type PersonalDetails = Empty<E['PersonalDetails'], 'licenseNumber'>;
export type PaymentRow = Empty<P['PaymentRow'], 'driverId' | 'paidAt'>;
export type RefundRow = Empty<P['RefundRow'], 'decidedBy' | 'providerRefundId'>;
export type PaymentDetails = Omit<P['Details'], 'payment' | 'refunds' | 'orders'> & { payment: PaymentRow; refunds: RefundRow[]; orders: Empty<P['OrderRow'], 'providerPaymentId'>[] };
export type LedgerSummary = P['LedgerSummary'];
export type ReviewRow = Empty<R['ReviewRow'], 'content' | 'reportReason' | 'reportedAt' | 'moderatedAt'>;
export type Overview = Omit<Empty<S['Overview'], 'driversOnline' | 'completionRate'>, 'today' | 'days'> & { today: ReportDay; days: ReportDay[] };
export type ReportDay = Empty<S['Day'], 'secondsToMatch'>;
export type AuditEntry = Empty<S['AuditEntry'], 'note'>;
export type FlagView = Empty<S['FlagView'], 'changedBy' | 'changedAt'>;
export type ServiceView = S['ServiceView'];
export type DeadLetter = Empty<S['DeadLetter'], 'consumer' | 'messageKey' | 'payload' | 'error' | 'decidedBy' | 'decidedAt'>;
export type StaffMember = Empty<A['StaffView'], 'lastSeenAt'>;
export type Role = A['RoleView'];
export type Roles = A['RolesView'];

/** Live messages. They are not part of the API description. */
export type RideStatusMessage = { bookingId: number; status: RideStatus; driverId: number | null; revision: number };
export type DriverLocationMessage = { bookingId: number; position: GeoPoint; at: string; arrivesAt: string | null };
export type PaymentStatusMessage = { bookingId: number; status: PaymentStatus; amountPaise: number; refundedPaise: number };
/** Without a {@link messageId} while the assistant is still writing. The body then has everything so far. */
export type SupportChatMessage = { conversationId: number; status: SupportChat['status']; messageId: number | null; sender: ChatSender; body: string; at: string };
export type RideOfferMessage = {
  bookingId: number;
  open: boolean;
  pickup: GeoPoint | null;
  destination: GeoPoint | null;
  farePaise: number | null;
  expiresAt: string | null;
};
