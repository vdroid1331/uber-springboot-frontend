import { expect, test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { addCar, ADMIN, addStaff, connectAuthenticator, CUSTOMER, DRIVER, openWith, removeStaff, signUp, type Staff } from './helpers';

const APPROVE = process.env.APPROVE_DRIVER ?? 'node ../scripts/approve-driver.mjs';
const run = Date.now();
// South of the equator, so the other test never comes near
const pickup = { latitude: -10 - (run % 60_000) / 1000, longitude: 20 + (run % 90_000) / 1000 };
const north = (by: number) => ({ latitude: pickup.latitude + by, longitude: pickup.longitude });
const digits = String(run).slice(-8);
const errors: string[] = [];
const open = openWith(errors, { 'old fort': ['Old Fort', pickup], bakery: ['Bakery', north(0.01)], 'city museum': ['City Museum', north(0.02)], stadium: ['Stadium', north(0.04)] });
let staff: Staff;

test.beforeAll(() => {
  staff = addStaff('SUPER_ADMIN');
});
test.afterAll(() => {
  removeStaff(staff);
});

const choose = async (page: Page, label: string, text: string, found: string) => {
  await page.getByRole('combobox', { name: label }).fill(text);
  await page.getByRole('option', { name: found }).click();
  await expect(page.getByRole('combobox', { name: label })).toHaveValue(`${found}, Test City`);
};

test('a ride with a stop, a voucher, a chat, a shared link, an emergency and a new destination, paid by a company', async ({ browser }) => {
  const driverContext = await browser.newContext({ permissions: ['geolocation'], geolocation: pickup });
  const rider = await browser.newPage(), driver = await driverContext.newPage();
  const admin = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const menu = (name: string) => admin.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true }).click();
  const code = `E2E${digits}`, company = `Acme ${run}`;

  await test.step('staff make a voucher and close a place for pickups', async () => {
    await open(admin, ADMIN);
    await connectAuthenticator(admin, staff);
    await menu('Vouchers');
    await admin.getByRole('button', { name: 'New voucher' }).click();
    await admin.getByLabel('Code').fill(code.toLowerCase());
    await admin.getByLabel('What riders read').fill('Browser test');
    await admin.getByRole('button', { name: 'Create voucher' }).click();
    await expect(admin.getByRole('rowheader', { name: code })).toBeVisible();
    await menu('Zones');
    await admin.getByRole('button', { name: 'New zone' }).click();
    await admin.getByLabel('Name').fill(`Closed ${run}`);
    await admin.getByLabel('Corners').fill([[0.0395, -0.001], [0.0395, 0.001], [0.0405, 0.001], [0.0405, -0.001]].map(([a, b]) => `${north(a!).latitude}, ${pickup.longitude + b!}`).join('\n'));
    await admin.getByRole('button', { name: 'Save zone' }).click();
    await expect(admin.getByRole('row').filter({ hasText: `Closed ${run}` })).toContainText('No pickup');
  });

  await test.step('the driver goes online and chooses the kinds of rides', async () => {
    const email = `e2e-driver2-${run}@example.com`;
    await open(driver, DRIVER);
    await signUp(driver, 'Kabir Singh', email, `+91${digits}11`);
    await expect(driver.getByRole('heading', { name: 'Before you can drive' })).toBeVisible();
    await addCar(driver, `E2E2-${run}`, `KA ${digits}`);
    execSync(`${APPROVE} ${email}`);
    await expect(driver.getByRole('heading', { name: 'You are offline' })).toBeVisible();
    await driver.getByRole('link', { name: 'Choose which rides you take' }).click();
    for (const name of ['Shared ride', 'Rental', 'Intercity', 'Parcel']) await driver.getByRole('checkbox', { name }).check();
    await driver.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(driver.getByText('It counts from your next offer on')).toBeVisible();
    await driver.getByRole('link', { name: 'Drive', exact: true }).click();
    await driver.getByRole('switch').click();
    await expect(driver.getByRole('heading', { name: 'You are online' })).toBeVisible();
  });

  await test.step('the rider adds someone to trust and opens a company account, which staff approve', async () => {
    await open(rider, CUSTOMER);
    await signUp(rider, 'Meera Iyer', `e2e-rider2-${run}@example.com`, `+91${digits}12`);
    await rider.getByRole('link', { name: 'Account', exact: true }).click();
    await rider.getByLabel('Name of the person').fill('Uma');
    await rider.getByLabel('Phone number of the person').fill('+91 98123 45678');
    await rider.getByRole('button', { name: 'Add person' }).click();
    await expect(rider.getByText('+919812345678')).toBeVisible();
    await expect(rider.getByTestId('referral-code')).toHaveText(/^[A-Z0-9]+$/);
    await rider.getByRole('link', { name: 'Join or open a company account' }).click();
    await rider.getByLabel('Name of the company').fill(company);
    await rider.getByLabel('Billing address').fill('1 Test Road');
    await rider.getByRole('button', { name: 'Open account' }).click();
    await expect(rider.getByText(`We are checking ${company}`)).toBeVisible();
    await menu('Businesses');
    await admin.getByLabel('Search').fill(company);
    await admin.getByRole('link', { name: company }).click();
    await admin.getByRole('button', { name: 'Approve' }).click();
    await admin.getByLabel('Reason').fill('Checked');
    await admin.getByRole('button', { name: 'Activate', exact: true }).click();
    await expect(admin.getByRole('heading', { name: 'Active' })).toBeVisible();
  });

  await test.step('nobody is picked up in the closed place', async () => {
    await rider.getByRole('link', { name: 'Book', exact: true }).click();
    await rider.reload(); // the company may pay from now on
    await choose(rider, 'Pickup', 'stadium', 'Stadium');
    await choose(rider, 'Destination', 'city museum', 'City Museum');
    await expect(rider.getByRole('alert')).toBeVisible();
  });

  await test.step('the rider books with a stop and a voucher, and the driver sees both', async () => {
    await choose(rider, 'Pickup', 'old fort', 'Old Fort');
    await rider.getByRole('button', { name: 'Add a stop' }).click();
    await choose(rider, 'Stop 1', 'bakery', 'Bakery');
    await rider.getByText(/^Use a voucher/).click();
    await rider.getByRole('button', { name: `Use ${code}` }).click();
    await expect(rider.getByText('Before the discount').first()).toBeAttached();
    await rider.getByRole('radio', { name: 'SUV' }).last().check();
    await rider.getByRole('radio', { name: `${company} pays` }).check();
    await rider.getByRole('button', { name: /^Book SUV for ₹/ }).click();
    await expect(driver.getByText('Stops on the way')).toBeVisible();
    await driver.getByRole('button', { name: 'Accept' }).click();
    await expect(rider.getByRole('heading', { name: 'Driver on the way' })).toBeVisible();
    await expect(driver.getByRole('heading', { name: 'Drive to the pickup' })).toBeVisible();
  });

  await test.step('they write to each other and could call', async () => {
    await rider.getByRole('button', { name: /^Message/ }).click();
    await rider.getByLabel('Your message').fill('I am at the blue door');
    await rider.getByRole('button', { name: 'Send' }).click();
    await expect(driver.getByText('Meera: I am at the blue door')).toBeVisible();
    await driver.getByRole('button', { name: 'Message (1 new)' }).click();
    await driver.getByRole('button', { name: 'I am stuck in traffic' }).click();
    await expect(rider.getByRole('log').getByText('I am stuck in traffic')).toBeVisible();
    for (const page of [rider, driver]) await page.getByRole('button', { name: 'Close' }).click();
    await rider.getByRole('button', { name: 'Call', exact: true }).click();
    await expect(rider.getByText('This is a test number')).toBeVisible();
    await rider.getByRole('button', { name: 'Close' }).click();
  });

  await test.step('a friend follows the ride without an account', async () => {
    await rider.getByRole('button', { name: 'Share my ride' }).click();
    const link = await rider.getByRole('link', { name: /\/share\// }).innerText();
    const friend = await browser.newPage();
    await open(friend, link);
    await expect(friend.getByRole('heading', { name: 'Meera’s ride: driver on the way' })).toBeVisible();
    await expect(friend.getByRole('img', { name: 'Car' })).toBeVisible();
    await expect(friend.getByText('₹')).toHaveCount(0);
    await friend.close();
  });

  await test.step('the emergency button reaches staff on every page', async () => {
    await rider.getByRole('button', { name: 'Emergency' }).click();
    await expect(rider.getByRole('link', { name: 'Call 112' })).toHaveAttribute('href', 'tel:112');
    await expect(rider.getByRole('link', { name: 'Uma' })).toHaveAttribute('href', /^sms:\+919812345678.*share/);
    await rider.getByRole('button', { name: 'Alert our safety team' }).click();
    await expect(rider.getByText('Our safety team knows')).toBeVisible();
    await rider.getByRole('button', { name: 'Close' }).click();
    await admin.getByRole('link', { name: /pressed the emergency button/ }).click();
    await admin.getByRole('listitem').filter({ hasText: 'Meera' }).or(admin.getByRole('listitem').filter({ hasText: 'Open' })).last().getByRole('button', { name: 'Mark as handled' }).click();
    await admin.getByLabel('What did you do?').fill('Called the rider');
    await admin.getByRole('dialog').getByRole('button', { name: 'Mark as handled' }).click();
    await expect(admin.getByText('“Called the rider”').first()).toBeVisible();
  });

  await test.step('the ride stops on the way and goes further than planned', async () => {
    await driver.getByRole('button', { name: 'I have arrived' }).click();
    await driver.getByLabel('Start code').fill(await rider.getByTestId('start-code').innerText());
    await driver.getByRole('button', { name: 'Start ride' }).click();
    await expect(driver.getByRole('heading', { name: 'Drive to the next stop' })).toBeVisible();
    await driverContext.setGeolocation(north(0.01));
    await driver.getByRole('button', { name: 'I am at the stop' }).click();
    await expect(driver.getByRole('heading', { name: 'Drive to the destination' })).toBeVisible();
    await rider.getByRole('button', { name: 'Change destination or stops' }).click();
    await choose(rider, 'Destination', 'stadium', 'Stadium');
    await rider.getByRole('button', { name: 'See the new price' }).click();
    await rider.getByRole('button', { name: 'Change the trip' }).click();
    await expect(driver.getByText('Stadium, Test City')).toBeVisible();
    await driverContext.setGeolocation(north(0.04));
    await driver.getByRole('button', { name: 'Complete ride' }).click();
    await expect(rider.getByRole('heading', { name: 'Completed' })).toBeVisible();
    await expect(rider.getByText(/^Your company pays ₹/)).toBeVisible();
    await expect(rider.getByText(`Voucher ${code}`)).toBeVisible();
    await expect(driver.getByText(/^The company of your rider pays ₹/)).toBeVisible();
  });

  await test.step('the company gets an invoice and pays it', async () => {
    await menu('Businesses');
    await admin.getByLabel('Search').fill(company);
    await admin.getByRole('link', { name: company }).click();
    await admin.getByRole('button', { name: 'Write an invoice now' }).click();
    await expect(admin.getByText(/^Invoice \d+ over ₹/)).toBeVisible();
    await admin.getByRole('main').getByRole('link', { name: 'Invoices' }).click();
    await admin.getByRole('button', { name: /^Mark invoice/ }).click();
    await admin.getByLabel('Reference of the bank transfer').fill('UTR 1');
    await admin.getByRole('dialog').getByRole('button', { name: 'Mark as paid' }).click();
    await expect(admin.getByText('UTR 1')).toBeVisible();
    await rider.goto(`${CUSTOMER}/business`);
    await expect(rider.getByText(/^Invoice \d+, ₹/)).toBeVisible();
  });

  await test.step('a parcel needs the code of the recipient', async () => {
    await rider.getByRole('link', { name: 'Book', exact: true }).click();
    await rider.getByRole('radio', { name: /^Parcel/ }).check({ force: true });
    await choose(rider, 'Pickup', 'city museum', 'City Museum');
    await choose(rider, 'Destination', 'old fort', 'Old Fort');
    await rider.getByRole('radio', { name: 'SUV' }).check();
    await rider.getByRole('button', { name: /^Book SUV for ₹/ }).click();
    await expect(rider.getByText('Enter who gets it')).toBeVisible();
    await rider.getByLabel('Who gets it?').fill('Uma');
    await rider.getByLabel('Their phone number').fill('+919812345678');
    await rider.getByLabel('What is it?').fill('A book');
    await rider.getByRole('button', { name: /^Book SUV for ₹/ }).click();
    await expect(driver.getByRole('heading', { name: 'New ride: parcel' })).toBeVisible();
    await driver.getByRole('button', { name: 'Accept' }).click();
    await driver.getByRole('button', { name: 'I have arrived' }).click();
    await driver.getByLabel('Start code').fill(await rider.getByTestId('start-code').innerText());
    await driver.getByRole('button', { name: 'I have the parcel' }).click();
    await driver.getByLabel('Delivery code').fill(await rider.getByTestId('delivery-code').innerText());
    await driver.getByRole('button', { name: 'Parcel delivered' }).click();
    await rider.getByRole('button', { name: /^Pay ₹/ }).click();
    await rider.getByRole('button', { name: 'Pay successfully' }).click();
    await expect(rider.getByText(/is paid\. Thank you/)).toBeVisible();
  });

  await test.step('a rental is booked for later and cancelled for free', async () => {
    await rider.getByRole('link', { name: 'Book', exact: true }).click();
    await rider.getByRole('radio', { name: /^Rental/ }).check({ force: true });
    await choose(rider, 'Pickup', 'old fort', 'Old Fort');
    await rider.getByLabel('When?').selectOption('Later');
    await rider.getByRole('button', { name: /^Schedule/ }).click();
    await expect(rider.getByRole('heading', { name: 'Scheduled' })).toBeVisible();
    await rider.getByRole('button', { name: 'Cancel ride' }).click();
    await expect(rider.getByText('This is free.')).toBeVisible();
    await rider.getByRole('radio', { name: 'My plans changed' }).check();
    await rider.getByRole('dialog').getByRole('button', { name: 'Cancel ride' }).click();
    await expect(rider.getByRole('heading', { name: 'Cancelled' })).toBeVisible();
  });

  await test.step('staff clean up', async () => {
    await menu('Zones');
    await admin.getByRole('button', { name: `Delete Closed ${run}` }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Delete zone' }).click();
    await expect(admin.getByRole('row').filter({ hasText: `Closed ${run}` })).toHaveCount(0);
    await menu('Vouchers');
    await admin.getByRole('button', { name: `Turn off ${code}` }).click();
    await expect(admin.getByRole('button', { name: `Turn on ${code}` })).toBeVisible();
  });
  expect(errors).toEqual([]);
});
