import {cleanup, render, screen} from '@testing-library/react';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {afterEach, describe, expect, it} from 'vitest';
import AddressesRoute from '../../app/routes/account/addresses';
import {accountCopy, addressFields} from '../../app/content/account';

const id = 'gid://shopify/CustomerAddress/7?model_name=CustomerAddress';
const values = {...Object.fromEntries(addressFields.map(([name]) => [name, ''])), city: 'Austin', firstName: 'Ada'};
const saved = {id, isDefault: false, formatted: ['Ada Test', 'Austin'], values};
const loaded = {addresses: {state: 'ok', addresses: [saved], truncated: false}, editing: id, notice: null};

function show(loaderData: unknown, actionData?: unknown) {
  const router = createMemoryRouter([{id: 'page', path: '/account/addresses', element: <AddressesRoute />,
    loader: () => loaderData, action: () => actionData}], {
    initialEntries: ['/account/addresses'],
    hydrationData: {loaderData: {page: loaderData}, actionData: actionData ? {page: actionData} : null},
  });
  return render(<RouterProvider router={router} />);
}

describe('address page', () => {
  afterEach(cleanup);

  it('keeps editing the same address after a refused change, also without JavaScript', async () => {
    show(loaded, {ok: false, intent: 'update', errors: {city: 'City is required.'}, message: null,
      values: {...values, city: ''}});
    const field = await screen.findByLabelText(/^City/);
    const form = field.closest('form');
    expect(form?.querySelector<HTMLInputElement>('[name=intent]')?.value).toBe('update');
    expect(form?.querySelector<HTMLInputElement>('[name=addressId]')?.value).toBe(id);
    expect(new URL(form!.action, 'https://store.example.test').searchParams.get('edit')).toBe(id);
    expect(screen.getByRole('heading', {name: accountCopy.addresses.checkHeading})).toBeTruthy();
    const link = screen.getByRole('link', {name: 'City is required.'});
    expect(link.getAttribute('href')).toBe(`#${field.id}`);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert')).toBe(document.activeElement);
  });

  it('names the address in every action and never claims a result it does not know', async () => {
    show({...loaded, editing: null});
    expect(await screen.findByRole('button', {name: `${accountCopy.addresses.makeDefault}: Ada Test`})).toBeTruthy();
    cleanup();
    show({addresses: {state: 'unavailable'}, editing: null, notice: 'created'});
    const text = (await screen.findAllByRole('status')).map((item) => item.textContent).join(' ');
    expect(text).toContain(accountCopy.addresses.unavailable);
    expect(text).not.toMatch(/nothing was changed/i);
  });
});
