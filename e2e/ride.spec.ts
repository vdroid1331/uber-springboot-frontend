import { expect, test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';

// Staff approve drivers. Until the admin app can do it, a script of the platform repo stands in for them.
const APPROVE = process.env.APPROVE_DRIVER ?? 'node ../scripts/approve-driver.mjs';
const CUSTOMER = 'http://localhost:5173', DRIVER = 'http://localhost:5174';
const run = Date.now();
const password = `pw-${run}`;
// Away from the drivers of earlier runs
const pickup = { latitude: 10 + (run % 60_000) / 1000, longitude: 20 + (run % 90_000) / 1000 };
const destination = { latitude: pickup.latitude + 0.02, longitude: pickup.longitude };
const plate = `DL ${String(run).slice(-8)}`;
const errors: string[] = [];

/** The place search uses a public server, so its answers are fixed here. */
async function open(page: Page, url: string) {
  page.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  await page.route('**/api/location/map/places?*', (route) => {
    const text = new URL(route.request().url()).searchParams.get('q')!;
    return route.fulfill({ json: [{ name: text === 'old fort' ? 'Old Fort' : 'City Museum', address: 'Test City', location: text === 'old fort' ? pickup : destination }] });
  });
  await page.goto(url);
}

async function signUp(page: Page, name: string, email: string, phone: string) {
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Phone number').fill(phone);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
}

test('a rider books, a driver accepts, and both follow the ride to the end without a page refresh', async ({ browser }) => {
  const riderContext = await browser.newContext();
  const driverContext = await browser.newContext({ permissions: ['geolocation'], geolocation: { ...pickup, latitude: pickup.latitude + 0.01 } });
  const rider = await riderContext.newPage(), driver = await driverContext.newPage();
  const digits = String(run).slice(-8);

  await test.step('the driver signs up, adds a car and documents, and is approved', async () => {
    const email = `e2e-driver-${run}@example.com`;
    await open(driver, DRIVER);
    await signUp(driver, 'Ravi Kumar', email, `+91${digits}01`);
    await expect(driver.getByRole('heading', { name: 'Before you can drive' })).toBeVisible();
    await driver.getByLabel('Driving licence number').fill(`E2E-${run}`);
    await driver.getByLabel('Number plate').fill(plate);
    await driver.getByLabel('Type of car').selectOption('SUV');
    await driver.getByLabel('Brand').fill('Tata');
    await driver.getByLabel('Model').fill('Nexon');
    await driver.getByLabel('Colour').fill('Blue');
    await driver.getByRole('button', { name: 'Save details' }).click();
    for (const name of ['Driving licence', 'Vehicle registration', 'Insurance']) {
      const form = driver.getByRole('form', { name });
      await form.getByLabel('File').setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 test') });
      await form.getByLabel('Valid until').fill(`${new Date().getFullYear() + 2}-01-31`);
      await form.getByRole('button', { name: 'Upload' }).click();
      await expect(driver.getByRole('button', { name: `Replace ${name}` })).toBeVisible();
    }
    await expect(driver.getByText('We have everything and are checking it')).toBeVisible();
    execSync(`${APPROVE} ${email}`);
    await expect(driver.getByRole('heading', { name: 'You are offline' })).toBeVisible();
    await driver.getByRole('switch').click();
    await expect(driver.getByRole('heading', { name: 'You are online' })).toBeVisible();
  });

  await test.step('the rider signs up and books with the keyboard', async () => {
    await open(rider, CUSTOMER);
    await signUp(rider, 'Asha Rao', `e2e-rider-${run}@example.com`, `+91${digits}02`);
    for (const [label, text, found] of [['Pickup', 'old fort', 'Old Fort'], ['Destination', 'city museum', 'City Museum']] as const) {
      await rider.getByRole('combobox', { name: label }).fill(text);
      await expect(rider.getByRole('option', { name: found })).toBeVisible();
      await rider.keyboard.press('Enter');
      await expect(rider.getByRole('combobox', { name: label })).toHaveValue(`${found}, Test City`);
    }
    await rider.getByRole('radio', { name: 'SUV', exact: false }).last().check();
    await rider.getByRole('button', { name: /^Book SUV for ₹/ }).click();
    await expect(rider.getByRole('heading', { name: 'Looking for a driver' })).toBeVisible();
  });
  for (const page of [rider, driver]) await page.evaluate(() => Object.assign(window, { stillTheSamePage: true }));

  await test.step('the driver accepts and the rider sees who comes', async () => {
    await driver.getByRole('button', { name: 'Accept' }).click();
    await expect(driver.getByRole('heading', { name: 'Drive to the pickup' })).toBeVisible();
    await expect(rider.getByRole('heading', { name: 'Driver on the way' })).toBeVisible();
    await expect(rider.getByText('Ravi')).toBeVisible();
    await expect(rider.getByText('Blue Tata Nexon (SUV)')).toBeVisible();
    await expect(rider.getByText(plate)).toBeVisible();
    await expect(rider.getByText(/Your driver arrives at/)).toBeVisible();
    const car = rider.getByRole('img', { name: 'Car' });
    await expect(car).toBeInViewport();
    const before = await car.boundingBox();
    await driverContext.setGeolocation({ ...pickup, latitude: pickup.latitude + 0.005 });
    await expect(async () => expect(await car.boundingBox()).not.toEqual(before)).toPass({ timeout: 15_000 });
  });

  await test.step('a second tab opens the same ride, and a lost connection comes back', async () => {
    const again = await riderContext.newPage();
    await again.goto(CUSTOMER);
    await expect(again.getByRole('heading', { name: 'Driver on the way' })).toBeVisible();
    await again.close();
    await riderContext.setOffline(true);
    await expect(rider.getByText(/You are offline/)).toBeVisible();
    await driver.getByRole('button', { name: 'I have arrived' }).click(); // the rider misses this
    await expect(driver.getByLabel('Start code')).toBeVisible();
    await riderContext.setOffline(false);
    await expect(rider.getByRole('heading', { name: 'Driver has arrived' })).toBeVisible();
  });

  await test.step('the ride starts with the code of the rider and ends', async () => {
    const code = await rider.getByTestId('start-code').innerText();
    await driver.getByLabel('Start code').fill(code === '0000' ? '1111' : '0000');
    await driver.getByRole('button', { name: 'Start ride' }).click();
    await expect(driver.getByText("This is not the rider's code.")).toBeVisible();
    await driver.getByLabel('Start code').fill(code);
    await driver.getByRole('button', { name: 'Start ride' }).click();
    await expect(rider.getByRole('heading', { name: 'On the way' })).toBeVisible();
    await driverContext.setGeolocation(destination);
    await driver.getByRole('button', { name: 'Complete ride' }).click();
    await expect(rider.getByRole('heading', { name: 'Completed' })).toBeVisible();
  });

  await test.step('a refused payment is tried again, and both rate each other', async () => {
    await rider.getByRole('button', { name: /^Pay ₹/ }).click();
    await rider.getByRole('button', { name: 'Let the bank refuse it' }).click();
    await expect(rider.getByText('The payment did not work')).toBeVisible();
    await rider.getByRole('button', { name: /^Pay ₹/ }).click();
    await rider.getByRole('button', { name: 'Pay successfully' }).click();
    await expect(rider.getByText(/is paid\. Thank you/)).toBeVisible();
    await expect(driver.getByText(/₹.* is paid\./)).toBeVisible();
    await rider.getByRole('radio', { name: '5 of 5 stars' }).check({ force: true });
    await rider.getByRole('button', { name: 'Send rating' }).click();
    await expect(rider.getByText('You gave 5 of 5 stars')).toBeVisible();
    await driver.getByRole('radio', { name: '4 of 5 stars' }).check({ force: true });
    await driver.getByRole('button', { name: 'Send rating' }).click();
    await expect(driver.getByText('You gave 4 of 5 stars')).toBeVisible();
  });

  await test.step('it appears in the earnings and in the history', async () => {
    await driver.getByRole('link', { name: 'Earnings' }).click();
    await expect(driver.getByRole('row')).toHaveCount(2);
    await rider.getByRole('link', { name: 'Rides', exact: true }).click();
    await expect(rider.getByRole('link', { name: /City Museum/ })).toBeVisible();
  });

  for (const page of [rider, driver]) expect(await page.evaluate(() => 'stillTheSamePage' in window)).toBe(true);
  expect(errors).toEqual([]);
});
