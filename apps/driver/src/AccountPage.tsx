import { AccountSettings } from '@ride/auth';
import { ReceivedReviews } from '@ride/rides';
import { Load, Rating, Title } from '@ride/ui';
import { Documents, DriverForm } from './Onboarding';
import { useDriver } from './profile';

export function AccountPage() {
  const driver = useDriver();
  return (
    <>
      <Title>Account</Title>
      <Load query={driver}>{(d) => <><p>Your rating: <Rating value={d.rating} /></p><DriverForm driver={d} /></>}</Load>
      <Documents />
      <ReceivedReviews />
      <AccountSettings />
    </>
  );
}
