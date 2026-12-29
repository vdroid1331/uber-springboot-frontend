import { request, appPath } from './client';
import type {
  Account, CancelReason, DocumentType, Driver, DriverDocument, Earnings, EarningsDay, GeoPoint, MockOutcome, Order, Page, Payment, PaymentMethod,
  HelpAnswer, Place, Quote, QuoteRequest, Receipt, ReceivedReview, Review, Ride, RidePeople, RideStatus, Rider, RoutePath, SaveDriver, SavedPlace, Session, SignInStep, Signup, SupportChat,
} from './types';

const AUTH = '/api/v1/auth';
const RIDES = '/api/v1/booking';
const PAYMENTS = '/api/v1/payments';
const SUPPORT = '/api/v1/support';
const MAP = '/api/location/map';
const get = <T>(path: string) => request<T>('GET', path);
const post = <T = void>(path: string, body?: unknown, headers?: Record<string, string>) => request<T>('POST', path, body, headers);
const put = <T = void>(path: string, body?: unknown) => request<T>('PUT', path, body);
const remove = (path: string) => request<void>('DELETE', path);
const at = (p: GeoPoint) => `latitude=${p.latitude}&longitude=${p.longitude}`;

/** Every call the rider and driver apps make. */
export const api = {
  auth: {
    me: () => get<Account>(`${AUTH}/me`),
    signUp: (role: 'rider' | 'driver', body: Signup) => post<Account>(`${AUTH}/signup/${role}`, body),
    signIn: (email: string, password: string) => post<SignInStep>(`${AUTH}/signin`, { email, password }),
    /** The second step for staff. */
    signInCode: (challenge: string, code: string) => post<SignInStep>(`${AUTH}/signin/totp`, { challenge, code }),
    confirmCode: (code: string) => post(`${AUTH}/confirm`, { code }),
    signOut: () => post(`${AUTH}/signout`),
    sessions: () => get<Session[]>(`${AUTH}/sessions`),
    endSession: (id: string) => remove(`${AUTH}/sessions/${encodeURIComponent(id)}`),
    endAllSessions: () => remove(`${AUTH}/sessions`),
    sendEmailLink: () => post(`${AUTH}/email/link`),
    verifyEmail: (token: string) => post(`${AUTH}/email/verify`, { token }),
    sendPhoneCode: () => post(`${AUTH}/phone/code`),
    verifyPhone: (code: string) => post(`${AUTH}/phone/verify`, { code }),
    forgotPassword: (email: string) => post(`${AUTH}/password/forgot`, { email }),
    resetPassword: (token: string, password: string) => post(`${AUTH}/password/reset`, { token, password }),
    changePassword: (currentPassword: string, newPassword: string) => put(`${AUTH}/password`, { currentPassword, newPassword }),
  },
  rides: {
    quotes: (body: QuoteRequest) => post<Quote[]>(`${RIDES}/quotes`, body),
    book: (quoteId: number, paymentMethod: PaymentMethod) => post<Ride>(RIDES, { quoteId, paymentMethod }),
    current: () => get<Ride | null>(`${RIDES}/current`),
    list: (page: number) => get<Page<Ride>>(`${RIDES}?page=${page}&size=15`),
    get: (id: number) => get<Ride>(`${RIDES}/${id}`),
    people: (id: number) => get<RidePeople>(`${RIDES}/${id}/people`),
    receipt: (id: number) => get<Receipt>(`${RIDES}/${id}/receipt`),
    cancellationFee: (id: number) => get<{ feePaise: number }>(`${RIDES}/${id}/cancellation-fee`),
    cancel: (id: number, reason: CancelReason) => post<Ride>(`${RIDES}/${id}/cancel`, { reason }),
    setStatus: (id: number, status: RideStatus, startCode?: string) => put<Ride>(`${RIDES}/${id}/status`, { status, startCode }),
  },
  payments: {
    get: (rideId: number) => get<Payment>(`${PAYMENTS}/bookings/${rideId}`),
    list: () => get<Page<Payment>>(PAYMENTS),
    order: (rideId: number, key: string) => post<Order>(`${PAYMENTS}/bookings/${rideId}/orders`, {}, { 'Idempotency-Key': key }),
    mockCheckout: (orderId: string, outcome: MockOutcome) => post(`${PAYMENTS}/mock-checkout/${encodeURIComponent(orderId)}`, { outcome }),
    cashReceived: (rideId: number) => post<Payment>(`${PAYMENTS}/bookings/${rideId}/cash`),
    earnings: () => get<Earnings>(`${PAYMENTS}/earnings`),
    earningsPerDay: (days: number) => get<EarningsDay[]>(`${PAYMENTS}/earnings/days?days=${days}`),
  },
  reviews: {
    mine: (rideId: number) => get<Review[]>(`/api/v1/reviews?bookingId=${rideId}`),
    create: (bookingId: number, rating: number, content: string | null) => post<Review>('/api/v1/reviews', { bookingId, rating, content }),
  },
  /** What others wrote about the person who is signed in. */
  received: {
    list: () => get<ReceivedReview[]>('/api/v1/reviews/received'),
    report: (id: number, reason: string) => post(`/api/v1/reviews/${id}/report`, { reason }),
  },
  rider: {
    get: () => get<Rider>('/api/v1/riders/me'),
    save: (name: string) => put<Rider>('/api/v1/riders/me', { name }),
    places: () => get<SavedPlace[]>('/api/v1/riders/me/places'),
    savePlace: (label: string, address: string | null, location: GeoPoint) =>
      put<SavedPlace>(`/api/v1/riders/me/places/${encodeURIComponent(label)}`, { address, location }),
    deletePlace: (label: string) => remove(`/api/v1/riders/me/places/${encodeURIComponent(label)}`),
  },
  driver: {
    get: () => get<Driver>('/api/v1/drivers/me'),
    save: (body: SaveDriver) => put<Driver>('/api/v1/drivers/me', body),
    documents: () => get<DriverDocument[]>('/api/v1/drivers/me/documents'),
    documentUrl: (type: DocumentType) => `${appPath()}/api/v1/drivers/me/documents/${type}/file`,
    uploadDocument: (type: DocumentType, expiresOn: string, file: File) => {
      const form = new FormData();
      form.set('expiresOn', expiresOn);
      form.set('file', file);
      return put<DriverDocument>(`/api/v1/drivers/me/documents/${type}`, form);
    },
    isOnline: () => get<{ online: boolean }>('/api/location/drivers/me/online'),
    goOnline: (position: GeoPoint) => put('/api/location/drivers/me/online', position),
    goOffline: () => remove('/api/location/drivers/me/online'),
  },
  support: {
    articles: () => get<HelpAnswer[]>(`${SUPPORT}/articles`),
    chat: () => get<SupportChat>(`${SUPPORT}/chat`),
    /** The answer arrives as a live message. */
    send: (text: string) => post(`${SUPPORT}/chat/messages`, { text }),
    talkToAPerson: () => post(`${SUPPORT}/chat/staff`),
  },
  map: {
    search: (text: string, near: GeoPoint | null) => get<Place[]>(`${MAP}/places?q=${encodeURIComponent(text)}${near ? `&${at(near)}` : ''}`),
    address: (point: GeoPoint) => get<Place[]>(`${MAP}/address?${at(point)}`),
    route: (from: GeoPoint, to: GeoPoint) => post<RoutePath>(`${MAP}/route`, { from, to }),
  },
};
