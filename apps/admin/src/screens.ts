import { useAccount } from '@ride/auth';

/** The menu. People see the screens they have the permission for. */
export const SCREENS = [
  { to: '/overview', label: 'Overview', permission: 'dashboard:view' },
  { to: '/live', label: 'Live map', permission: 'ride:view' },
  { to: '/rides', label: 'Rides', permission: 'ride:view' },
  { to: '/safety', label: 'Safety', permission: 'ride:manage' },
  { to: '/riders', label: 'Riders', permission: 'rider:view' },
  { to: '/drivers', label: 'Drivers', permission: 'driver:view' },
  { to: '/pricing', label: 'Pricing', permission: 'pricing:manage' },
  { to: '/zones', label: 'Zones', permission: 'pricing:manage' },
  { to: '/vouchers', label: 'Vouchers', permission: 'pricing:manage' },
  { to: '/businesses', label: 'Businesses', permission: 'rider:view' },
  { to: '/support', label: 'Support', permission: 'support:handle' },
  { to: '/articles', label: 'Help articles', permission: 'support:handle' },
  { to: '/reviews', label: 'Reviews', permission: 'review:moderate' },
  { to: '/payments', label: 'Payments', permission: 'payment:view' },
  { to: '/invoices', label: 'Invoices', permission: 'payment:view' },
  { to: '/refunds', label: 'Refunds', permission: 'refund:approve' },
  { to: '/staff', label: 'Staff and roles', permission: 'staff:manage' },
  { to: '/audit', label: 'Audit log', permission: 'audit:view' },
  { to: '/system', label: 'System', permission: 'system:manage' },
];

export const useMay = () => {
  const { permissions } = useAccount();
  return (permission: string) => permissions.includes(permission);
};
