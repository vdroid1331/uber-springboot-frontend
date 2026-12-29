import { expect, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { totp } from './totp';

export const CUSTOMER = 'http://localhost:5173', DRIVER = 'http://localhost:5174', ADMIN = 'http://localhost:5175';
const password = `pw-${Date.now()}`;

type Point = { latitude: number; longitude: number };
export type Staff = { id: number; email: string; password: string };

// Nobody can sign up as staff, so a script of the platform repo makes the account.
const STAFF = process.env.TEST_STAFF ?? 'node ../scripts/test-staff.mjs';
export const addStaff = (role: string): Staff => JSON.parse(execSync(`${STAFF} ${role}`, { encoding: 'utf8' }));
export const removeStaff = (staff: Staff) => void execSync(`${STAFF} --remove ${staff.id}`);

/** The place search uses a public server, so its answers are fixed here. What goes wrong on a page is added to the errors. */
export const openWith = (errors: string[], places: Record<string, [name: string, location: Point]>) => async (page: Page, url: string) => {
  page.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  await page.route('**/api/location/map/places?*', (route) => {
    const found = places[new URL(route.request().url()).searchParams.get('q')!.toLowerCase()];
    return route.fulfill({ json: found ? [{ name: found[0], address: 'Test City', location: found[1] }] : [] });
  });
  await page.goto(url);
};

const FORM = ['Create an account', 'Name', 'Email', 'Phone number', 'Password', 'Create account'] as const;

/** @param say gives a text in the language of the page */
export async function signUp(page: Page, name: string, email: string, phone: string, say: (text: (typeof FORM)[number]) => string = (text) => text) {
  const [link, ...labels] = FORM.map(say), [button] = labels.splice(-1);
  await page.getByRole('link', { name: link }).click();
  for (const [i, value] of [name, email, phone, password].entries()) await page.getByLabel(labels[i]!, { exact: true }).fill(value);
  await page.getByRole('button', { name: button }).click();
}

export async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** The first sign-in of someone on the staff. */
export async function connectAuthenticator(page: Page, staff: Staff) {
  await page.getByLabel('Email').fill(staff.email);
  await page.getByLabel('Password').fill(staff.password);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  await page.getByLabel('Code').fill(totp((await page.locator('code').innerText()).replaceAll(' ', '')));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'I have saved them' }).click();
}

/** What a new driver has to give: an SUV and three documents. */
export async function addCar(page: Page, licence: string, plate: string) {
  await page.getByLabel('Driving licence number').fill(licence);
  await page.getByLabel('Number plate').fill(plate);
  await page.getByLabel('Type of car').selectOption('SUV');
  await page.getByLabel('Brand').fill('Tata');
  await page.getByLabel('Model').fill('Nexon');
  await page.getByLabel('Colour').fill('Blue');
  await page.getByRole('button', { name: 'Save details' }).click();
  for (const name of ['Driving licence', 'Vehicle registration', 'Insurance']) {
    const form = page.getByRole('form', { name });
    await form.getByLabel('File').setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 test') });
    await form.getByLabel('Valid until').fill(`${new Date().getFullYear() + 2}-01-31`);
    await form.getByRole('button', { name: 'Upload' }).click();
    await expect(page.getByRole('button', { name: `Replace ${name}` })).toBeVisible();
  }
}
