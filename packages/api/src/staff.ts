import { appPath, download, request } from './client';
import type {
  AuditEntry, BusinessDetails, BusinessRow, CancelReason, CarType, City, DeadLetter, DemandCell, DocumentType, Driver, DriverDocument, DriverRow, FlagView, HelpArticle, Invoice, LedgerSummary, LiveDriver, OpenRide, Overview, Page,
  PaymentDetails, PaymentRow, PersonalDetails, PriceList, PricePreview, Prices, PriceVersion, PromoRow, RefundRow, ReviewRow, Ride, Rider, RideRow, RiderRow, Role, Roles, ServiceView,
  SaveArticle, SavePromo, SaveZone, ServiceType, SosAlert, StaffMember, Suggestion, Ticket, TicketDetails, Timeline, Zone,
} from './types';

const AUTH = '/api/v1/auth';
const RIDES = '/api/v1/booking';
const PAYMENTS = '/api/v1/payments';
const SUPPORT = '/api/v1/support/staff';
const ADMIN = '/api/v1/admin';
const get = <T>(path: string) => request<T>('GET', path);
const post = <T = void>(path: string, body?: unknown, headers?: Record<string, string>) => request<T>('POST', path, body, headers);
const put = <T = void>(path: string, body?: unknown) => request<T>('PUT', path, body);
/** A list with search, sorting and pages. The query is what comes after the question mark. */
const table = <T>(path: string, exportPath?: string) => ({
  page: (query: string) => get<Page<T>>(`${path}?${query}`),
  ...(exportPath ? { download: (query: string) => download(`${exportPath}?${query}`) } : {}),
});
const price = (city: string, service: ServiceType, carType: CarType) => `${RIDES}/pricing/${encodeURIComponent(city)}/${service}/${carType}`;

/** Every call only the admin app makes. */
export const staffApi = {
  overview: (days: number) => get<Overview>(`${ADMIN}/overview?days=${days}`),
  rides: {
    ...table<RideRow>(`${RIDES}/search`, `${RIDES}/export`),
    timeline: (id: number) => get<Timeline>(`${RIDES}/${id}/timeline`),
    reassign: (id: number, note: string) => post<Ride>(`${RIDES}/${id}/reassign`, { note }),
    cancel: (id: number, reason: CancelReason, note: string) => post<Ride>(`${RIDES}/${id}/force-cancel`, { reason, note }),
    open: () => get<OpenRide[]>(`${RIDES}/open`),
    cities: () => get<City[]>(`${RIDES}/cities`),
  },
  liveDrivers: () => get<LiveDriver[]>('/api/location/live'),
  riders: {
    ...table<RiderRow>('/api/v1/riders', '/api/v1/riders/export'),
    get: (id: number) => get<Rider>(`/api/v1/riders/${id}`),
    reveal: (id: number, reason: string) => post<PersonalDetails>(`/api/v1/riders/${id}/reveal`, { reason }),
  },
  drivers: {
    ...table<DriverRow>('/api/v1/drivers', '/api/v1/drivers/export'),
    get: (id: number) => get<Driver>(`/api/v1/drivers/${id}`),
    reveal: (id: number, reason: string) => post<PersonalDetails>(`/api/v1/drivers/${id}/reveal`, { reason }),
    documents: (id: number) => get<DriverDocument[]>(`/api/v1/drivers/${id}/documents`),
    documentUrl: (id: number, type: DocumentType) => `${appPath()}/api/v1/drivers/${id}/documents/${type}/file`,
    decide: (id: number, status: 'APPROVED' | 'DENIED', note: string | null) => put<Driver>(`/api/v1/drivers/${id}/approval`, { status, note }),
  },
  setSuspended: (userId: number, suspended: boolean, reason: string) => put(`${AUTH}/users/${userId}/status`, { suspended, reason }),
  prices: {
    list: () => get<PriceList[]>(`${RIDES}/pricing`),
    history: (city: string, service: ServiceType, carType: CarType) => get<PriceVersion[]>(`${price(city, service, carType)}/history`),
    preview: ({ city, service, carType }: PriceList, prices: Prices, meters: number, seconds: number) =>
      post<PricePreview>(`${price(city, service, carType)}/preview`, { prices, meters, seconds }),
    publish: (list: PriceList, prices: Prices, note: string) => put<PriceList>(price(list.city, list.service, list.carType), { version: list.version, prices, note }),
    setMaxSurge: (city: string, percent: number) => put(`${RIDES}/cities/${encodeURIComponent(city)}/max-surge`, { percent }),
  },
  demand: () => get<DemandCell[]>('/api/location/live/demand'),
  zones: {
    list: () => get<Zone[]>(`${RIDES}/zones`),
    save: (id: number | null, zone: SaveZone) => (id === null ? post<Zone>(`${RIDES}/zones`, zone) : put<Zone>(`${RIDES}/zones/${id}`, zone)),
    delete: (id: number) => request<void>('DELETE', `${RIDES}/zones/${id}`),
  },
  promos: {
    list: () => get<PromoRow[]>(`${RIDES}/promos/all`),
    create: (promo: SavePromo) => post(`${RIDES}/promos`, promo),
    setActive: (id: number, active: boolean) => put(`${RIDES}/promos/${id}/active`, { active }),
  },
  sos: {
    list: () => get<SosAlert[]>(`${RIDES}/sos`),
    handle: (id: number, note: string) => post(`${RIDES}/sos/${id}/handle`, { note }),
  },
  businesses: {
    ...table<BusinessRow>('/api/v1/businesses'),
    get: (id: number) => get<BusinessDetails>(`/api/v1/businesses/${id}`),
    setStatus: (id: number, status: 'ACTIVE' | 'SUSPENDED', note: string) => put(`/api/v1/businesses/${id}/status`, { status, note }),
  },
  invoices: {
    ...table<Invoice>(`${PAYMENTS}/invoices`),
    create: (businessId: number) => post<Invoice>(`${PAYMENTS}/invoices`, { businessId }),
    markPaid: (id: number, note: string) => post<Invoice>(`${PAYMENTS}/invoices/${id}/paid`, { note }),
  },
  reviews: {
    ...table<ReviewRow>('/api/v1/reviews/search'),
    decide: (id: number, hidden: boolean, note: string) => put(`/api/v1/reviews/${id}/moderation`, { hidden, note }),
  },
  payments: {
    ...table<PaymentRow>(`${PAYMENTS}/search`, `${PAYMENTS}/export`),
    details: (rideId: number) => get<PaymentDetails>(`${PAYMENTS}/bookings/${rideId}/details`),
    ledger: () => get<LedgerSummary>(`${PAYMENTS}/ledger`),
    askForRefund: (rideId: number, amountPaise: number, reason: string, key: string) =>
      post(`${PAYMENTS}/bookings/${rideId}/refunds`, { amountPaise, reason }, { 'Idempotency-Key': key }),
  },
  refunds: {
    ...table<RefundRow>(`${PAYMENTS}/refunds`),
    decide: (id: number, approve: boolean) => post(`${PAYMENTS}/refunds/${id}/${approve ? 'approve' : 'reject'}`),
  },
  staff: {
    list: () => get<StaffMember[]>(`${AUTH}/staff`),
    invite: (email: string, roles: string[]) => post<StaffMember>(`${AUTH}/staff`, { email, roles }),
    setRoles: (id: number, roles: string[]) => put<StaffMember>(`${AUTH}/staff/${id}/roles`, { roles }),
    setSuspended: (id: number, suspended: boolean, reason: string) => put<StaffMember>(`${AUTH}/staff/${id}/status`, { suspended, reason }),
    roles: () => get<Roles>(`${AUTH}/roles`),
    setPermissions: (role: string, permissions: string[]) => put<Role>(`${AUTH}/roles/${role}`, { permissions }),
  },
  support: {
    tickets: table<Ticket>(`${SUPPORT}/tickets`),
    ticket: (id: number) => get<TicketDetails>(`${SUPPORT}/tickets/${id}`),
    take: (id: number, fromSomeoneElse: boolean) => post<Ticket>(`${SUPPORT}/tickets/${id}/take?fromSomeoneElse=${fromSomeoneElse}`),
    reply: (id: number, text: string) => post(`${SUPPORT}/tickets/${id}/messages`, { text }),
    resolve: (id: number, note: string) => post<Ticket>(`${SUPPORT}/tickets/${id}/resolve`, { note }),
    suggestion: (id: number) => post<Suggestion>(`${SUPPORT}/tickets/${id}/suggestion`),
    articles: table<HelpArticle>(`${SUPPORT}/articles`),
    saveArticle: (id: number | null, article: SaveArticle) => (id === null ? post<HelpArticle>(`${SUPPORT}/articles`, article) : put<HelpArticle>(`${SUPPORT}/articles/${id}`, article)),
  },
  audit: table<AuditEntry>(`${ADMIN}/audit`, `${ADMIN}/audit/export`),
  system: {
    services: () => get<ServiceView[]>(`${ADMIN}/system/services`),
    flags: () => get<FlagView[]>(`${ADMIN}/flags`),
    setFlag: (name: FlagView['name'], on: boolean, note: string) => put<FlagView>(`${ADMIN}/flags/${name}`, { on, note }),
    failed: table<DeadLetter>(`${ADMIN}/system/dead-letters`),
    decideFailed: (id: number, what: 'replay' | 'dismiss') => post(`${ADMIN}/system/dead-letters/${id}/${what}`),
  },
};
