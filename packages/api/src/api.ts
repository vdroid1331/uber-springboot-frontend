import { request, appPath, download } from './client';
import type {
  Acceptance, Account, AirportQueue, BusyCell, BusinessAccount, BusinessInvite, BusinessMember, CancelReason, ChangeTrip, Contact, DocumentType, Driver, DriverDocument, Earnings, EarningsDay, GeoPoint, InvoiceDetails, MockOutcome, MyBusiness, Order, Page, Payment, PaymentMethod,
  HelpAnswer, Place, Pool, Quote, QuoteRequest, Receipt, ReceivedReview, Referral, Review, Ride, RideMessage, RidePeople, RideStatus, Rider, RoutePath, SaveBusiness, SaveDriver,
  SendParcel, ServiceType, SharedRide, Voucher, SavedPlace, Session, SignInStep, Signup, SupportChat,
} from './types';

const AUTH = '/api/v1/auth';
const RIDES = '/api/v1/booking';
const PAYMENTS = '/api/v1/payments';
const SUPPORT = '/api/v1/support';
const BUSINESSES = '/api/v1/businesses';
const CONTACTS = '/api/v1/riders/me/contacts';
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
    setLanguage: (language: string) => put(`${AUTH}/language`, { language }),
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
    book: (quoteId: number, paymentMethod: PaymentMethod, parcel?: SendParcel) => post<Ride>(RIDES, { quoteId, paymentMethod, parcel }),
    current: () => get<Ride | null>(`${RIDES}/current`),
    list: (page: number) => get<Page<Ride>>(`${RIDES}?page=${page}&size=15`),
    get: (id: number) => get<Ride>(`${RIDES}/${id}`),
    people: (id: number) => get<RidePeople>(`${RIDES}/${id}/people`),
    receipt: (id: number) => get<Receipt>(`${RIDES}/${id}/receipt`),
    cancellationFee: (id: number) => get<{ feePaise: number }>(`${RIDES}/${id}/cancellation-fee`),
    cancel: (id: number, reason: CancelReason) => post<Ride>(`${RIDES}/${id}/cancel`, { reason }),
    setStatus: (id: number, status: RideStatus, startCode?: string) => put<Ride>(`${RIDES}/${id}/status`, { status, startCode }),
    quoteChange: (id: number, body: ChangeTrip) => post<Quote>(`${RIDES}/${id}/trip/quote`, body),
    confirmChange: (id: number, quoteId: number) => put<Ride>(`${RIDES}/${id}/trip`, { quoteId }),
    stopReached: (id: number) => post<Ride>(`${RIDES}/${id}/stops/reached`),
    pool: (id: number) => get<Pool>(`${RIDES}/${id}/pool`),
    messages: (id: number) => get<RideMessage[]>(`${RIDES}/${id}/messages`),
    send: (id: number, body: string) => post<RideMessage>(`${RIDES}/${id}/messages`, { body }),
    /** A number that connects both without showing either phone number. */
    call: (id: number) => post<{ number: string; test: boolean }>(`${RIDES}/${id}/call`),
    share: (id: number) => post<{ token: string }>(`${RIDES}/${id}/share`),
    /** Works without signing in. */
    shared: (token: string) => get<SharedRide>(`${RIDES}/shared/${encodeURIComponent(token)}`),
    sos: (id: number, position: GeoPoint | null) => post(`${RIDES}/${id}/sos`, { position }),
    vouchers: () => get<Voucher[]>(`${RIDES}/promos`),
    referral: () => get<Referral>(`${RIDES}/referral`),
    enterReferralCode: (code: string) => post<Referral>(`${RIDES}/referral`, { code }),
  },
  payments: {
    get: (rideId: number) => get<Payment>(`${PAYMENTS}/bookings/${rideId}`),
    list: () => get<Page<Payment>>(PAYMENTS),
    order: (rideId: number, key: string) => post<Order>(`${PAYMENTS}/bookings/${rideId}/orders`, {}, { 'Idempotency-Key': key }),
    mockCheckout: (orderId: string, outcome: MockOutcome) => post(`${PAYMENTS}/mock-checkout/${encodeURIComponent(orderId)}`, { outcome }),
    cashReceived: (rideId: number) => post<Payment>(`${PAYMENTS}/bookings/${rideId}/cash`),
    earnings: () => get<Earnings[]>(`${PAYMENTS}/earnings`),
    earningsPerDay: (days: number) => get<EarningsDay[]>(`${PAYMENTS}/earnings/days?days=${days}`),
  },
  /** A company that pays for the rides of its people. */
  business: {
    mine: () => get<MyBusiness | null>(`${BUSINESSES}/me`),
    create: (body: SaveBusiness) => post<MyBusiness>(BUSINESSES, body),
    change: (body: SaveBusiness) => put<MyBusiness>(`${BUSINESSES}/me`, body),
    join: (token: string) => post<MyBusiness>(`${BUSINESSES}/join`, { token }),
    invite: () => post<BusinessInvite>(`${BUSINESSES}/me/invite`),
    members: () => get<BusinessMember[]>(`${BUSINESSES}/me/members`),
    setMember: (riderId: number, role: BusinessMember['role'], monthlyLimitPaise: number | null) => put(`${BUSINESSES}/me/members/${riderId}`, { role, monthlyLimitPaise }),
    /** The own ID leaves the company. */
    removeMember: (riderId: number) => remove(`${BUSINESSES}/me/members/${riderId}`),
    account: () => get<BusinessAccount>(`${PAYMENTS}/invoices/mine`),
    invoice: (id: number) => get<InvoiceDetails>(`${PAYMENTS}/invoices/${id}`),
    downloadInvoice: (id: number) => download(`${PAYMENTS}/invoices/${id}/export`),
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
    contacts: () => get<Contact[]>(CONTACTS),
    addContact: (name: string, phoneNumber: string) => post<Contact[]>(CONTACTS, { name, phoneNumber }),
    deleteContact: (id: number) => remove(`${CONTACTS}/${id}`),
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
    setServices: (services: ServiceType[]) => put<Driver>('/api/v1/drivers/me/services', { services }),
    /** Empty unless the driver waits at an airport. */
    demand: () => get<BusyCell[]>('/api/location/drivers/me/demand'),
    airportQueue: () => get<AirportQueue>('/api/location/drivers/me/queue'),
    /** How many of the last offers they took. */
    acceptance: () => get<Acceptance>(`${RIDES}/acceptance`),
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
    route: (from: GeoPoint, to: GeoPoint, via: GeoPoint[] = []) => post<RoutePath>(`${MAP}/route`, { from, to, via }),
  },
};
