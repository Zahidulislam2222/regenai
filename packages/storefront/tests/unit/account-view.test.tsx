import {cleanup, render, screen} from '@testing-library/react';
import {createRoutesStub} from 'react-router';
import {afterEach, describe, expect, it} from 'vitest';
import AccountRoute from '../../app/routes/account/index';
import {editorial} from '../../app/content/recovery-editorial';

const ui = editorial.ui;

function show(data: unknown) {
  const Stub = createRoutesStub([{path: '/account', Component: AccountRoute, loader: () => data}]);
  return render(<Stub initialEntries={['/account']} />);
}

describe('account page', () => {
  afterEach(cleanup);

  it('offers sign-in and no order section to a signed-out visitor', async () => {
    show({isLoggedIn: false, orders: null});
    expect(await screen.findByRole('link', {name: 'Sign in'})).toBeTruthy();
    expect(screen.queryByText(ui.accountOrdersHeading)).toBeNull();
  });

  it('lists orders in a labelled table with a sign-out form', async () => {
    show({isLoggedIn: true, orders: {state: 'ok', orders: [
      {id: 'gid://shopify/Order/1', name: '#1001', isoDate: '2026-12-11T10:15:00.000Z',
        date: 'Dec 11, 2026', status: 'Paid', total: '$129.50'},
      {id: 'gid://shopify/Order/2', name: '#1002', isoDate: '2026-12-10T10:15:00.000Z',
        date: 'Dec 10, 2026', status: null, total: '$10.00'},
    ]}});
    expect(await screen.findByRole('heading', {name: ui.accountOrdersHeading})).toBeTruthy();
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      ui.accountOrderColumnOrder, ui.accountOrderColumnDate, ui.accountOrderColumnStatus, ui.accountOrderColumnTotal]);
    expect(screen.getByRole('table', {name: ui.accountOrdersHeading})).toBeTruthy();
    expect(screen.getByRole('rowheader', {name: '#1001'})).toBeTruthy();
    expect(screen.getByText('$129.50')).toBeTruthy();
    expect(screen.getByText('Dec 11, 2026').getAttribute('datetime')).toBe('2026-12-11T10:15:00.000Z');
    expect(screen.getByText(ui.accountOrderStatusUnknown)).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Sign out'}).closest('form')?.getAttribute('method')).toBe('post');
  });

  it('says so when there are no orders or the history cannot be loaded', async () => {
    show({isLoggedIn: true, orders: {state: 'ok', orders: []}});
    expect(await screen.findByText(ui.accountOrdersEmpty)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    cleanup();
    show({isLoggedIn: true, orders: {state: 'unavailable'}});
    expect((await screen.findByRole('status')).textContent).toBe(ui.accountOrdersUnavailable);
    expect(screen.queryByRole('table')).toBeNull();
  });
});
