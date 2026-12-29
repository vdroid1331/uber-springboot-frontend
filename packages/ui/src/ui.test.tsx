import { ApiError } from '@ride/api';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { Button, distance, duration, Field, money, useZodForm } from './index';

afterEach(cleanup);

test('amounts and distances are readable', () => {
  expect(money(36600, 'INR')).toBe('₹366');
  expect(money(12345678, 'INR')).toBe('₹1,23,456.78');
  expect(money(1250, 'GBP')).toBe('£12.50');
  expect(distance(444)).toBe('440 m');
  expect(distance(27761)).toBe('27.8 km');
  expect(duration(20)).toBe('1 min');
  expect(duration(3706)).toBe('1 hr 2 mins');
});

function NameForm({ send }: { send: () => Promise<void> }) {
  const { field, submit, formError } = useZodForm(z.object({ name: z.string().min(1, 'Enter a name') }), { name: '' });
  return (
    <form onSubmit={submit(send)}>
      <Field label="Name" {...field('name')} />
      {formError && <p role="alert">{formError}</p>}
      <Button type="submit">Save</Button>
    </form>
  );
}

test('a form shows its own errors and those of the server', async () => {
  const send = vi.fn(async () => {
    throw new ApiError(400, 'Invalid', { name: 'already used' });
  });
  render(<NameForm send={send} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText('Enter a name');
  expect(send).not.toHaveBeenCalled();
  const input = screen.getByLabelText('Name');
  fireEvent.input(input, { target: { value: 'Asha' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText('already used');
  expect(input.getAttribute('aria-invalid')).toBe('true');
  send.mockImplementation(async () => {
    throw new ApiError(503, 'Please try again in a moment.');
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Please try again in a moment.'));
});
