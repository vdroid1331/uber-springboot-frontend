import { expect, test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import ar from '../packages/i18n/src/ar';
import hi from '../packages/i18n/src/hi';
import { addCar, CUSTOMER, DRIVER, openWith, signIn, signUp } from './helpers';

const APPROVE = process.env.APPROVE_DRIVER ?? 'node ../scripts/approve-driver.mjs';
const run = Date.now();
const pickup = { latitude: 25.1 + (run % 100) / 1000, longitude: 55.2 + (run % 1000) / 10_000 }; // Dubai
const destination = { ...pickup, latitude: pickup.latitude + 0.03 };
const errors: string[] = [];
const open = openWith(errors, { marina: ['Marina', pickup], museum: ['Museum', destination] });

/** Text with values in it, up to the first one. */
const start = (text: string) => new RegExp(`^${text.split('{')[0]!.trim()}`);
const look = (page: Page, name: string) => (process.env.SCREENSHOTS ? page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png`, fullPage: true }) : null);
const shows = (page: Page, heading: string) => expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();

test('a ride in Dubai with a rider who reads Arabic and a driver who reads Hindi', async ({ browser }) => {
  const digits = String(run).slice(-8);
  const driverContext = await browser.newContext({ permissions: ['geolocation'], geolocation: pickup });
  const rider = await (await browser.newContext({ locale: 'ar-AE' })).newPage(), driver = await driverContext.newPage();

  await test.step('the driver changes the language in the account, and everything follows', async () => {
    const email = `e2e-driver3-${run}@example.com`;
    await open(driver, DRIVER);
    await signUp(driver, 'Kabir Singh', email, `+91${digits}21`);
    await addCar(driver, `E2E3-${run}`, `DX ${digits}`);
    execSync(`${APPROVE} ${email}`);
    await shows(driver, 'You are offline');
    await driver.getByRole('link', { name: 'Account', exact: true }).click();
    await driver.getByLabel('Language').selectOption('hi');
    await expect(driver.locator('html')).toHaveAttribute('lang', 'hi');
    await look(driver, 'driver-account-hi');
    // The smoke test of the platform repo checks the real numbers. They need many riders, so they are fixed here
    const cells = [[0.02, 0.03, 3], [0.02, 0.01, 2], [0, 0.01, 2], [0.04, 0.03, 2], [-0.03, -0.02, 1]].map(([north, east, level]) => ({ latitude: pickup.latitude + north!, longitude: pickup.longitude + east!, size: 0.02, level }));
    await driver.route('**/api/location/drivers/me/demand', (route) => route.fulfill({ json: cells }));
    await driver.goto(DRIVER);
    await shows(driver, hi['You are offline']);
    await driver.getByRole('switch').click();
    await shows(driver, hi['You are online']);
    await expect(driver.getByText(hi['{distance} to the north-east'].split('{')[0]!)).toBeVisible();
    if (process.env.SCREENSHOTS) await driver.waitForTimeout(4000); // the map draws itself
    await look(driver, 'driver-online-hi');
  });

  await test.step('the browser of the rider asks for Arabic', async () => {
    await open(rider, CUSTOMER);
    await expect(rider.locator('html')).toHaveAttribute('dir', 'rtl');
    await look(rider, 'rider-signin-ar');
    await signUp(rider, 'Meera Iyer', `e2e-rider3-${run}@example.com`, `+91${digits}22`, (text) => ar[text]);
    for (const [label, text, found] of [[ar['Pickup'], 'marina', 'Marina'], [ar['Destination'], 'museum', 'Museum']] as const) {
      await rider.getByRole('combobox', { name: label }).fill(text);
      await rider.getByRole('option', { name: found }).click();
    }
    await rider.getByRole('radio', { name: 'SUV' }).last().check();
    await rider.getByRole('radio', { name: ar['Cash'] }).check();
    await look(rider, 'rider-prices-ar');
    const book = rider.getByRole('button', { name: /SUV.*د\.إ|SUV.*AED/ });
    await book.click();
    await shows(rider, ar['Looking for a driver']);
  });

  await test.step('both follow the ride in their language, with prices in dirhams', async () => {
    await expect(driver.getByText(/AED|د\.إ/).first()).toBeVisible();
    await look(driver, 'driver-offer-hi');
    await driver.getByRole('button', { name: hi['Accept'] }).click();
    await shows(rider, ar['Driver on the way']);
    await look(rider, 'rider-ride-ar');
    await driver.getByRole('button', { name: hi['I have arrived'] }).click();
    await driver.getByLabel(hi['Start code']).fill(await rider.getByTestId('start-code').innerText());
    await driver.getByRole('button', { name: hi['Start ride'] }).click();
    await shows(rider, ar['On the way']);
    await driverContext.setGeolocation(destination);
    await driver.getByRole('button', { name: hi['Complete ride'] }).click();
    await expect(driver.getByText(/AED|د\.إ/).first()).toBeVisible();
    await look(driver, 'driver-cash-hi');
    await driver.getByRole('button', { name: start(hi['I received {amount}']) }).click();
    await shows(rider, ar['Completed']);
    await look(rider, 'rider-done-ar');
  });

  await test.step('the driver earns dirhams', async () => {
    await driver.getByRole('link', { name: hi['Earnings'] }).click();
    await expect(driver.getByText(/AED|د\.إ/).first()).toBeVisible();
    await look(driver, 'driver-earnings-hi');
  });

  await test.step('the language stays when the rider signs in on another device', async () => {
    for (const path of ['/rides', '/account', '/help']) {
      await rider.goto(CUSTOMER + path);
      await expect(rider.getByRole('main')).toContainText(/[\u0600-\u06ff]/);
      await look(rider, `rider${path.replace('/', '-')}-ar`);
    }
    const other = await (await browser.newContext({ locale: 'en-GB' })).newPage();
    await open(other, CUSTOMER);
    await signIn(other, `e2e-rider3-${run}@example.com`);
    await expect(other.locator('html')).toHaveAttribute('lang', 'ar');
  });
  expect(errors).toEqual([]);
});
