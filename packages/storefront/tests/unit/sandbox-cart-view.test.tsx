import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {useState} from 'react';
import {createRoutesStub, useLoaderData} from 'react-router';
import {afterEach, describe, expect, it} from 'vitest';
import {ShopifySandboxCartView} from '../../app/features/recovery/ShopifySandboxCartView';
import {accountCopy} from '../../app/content/account';
import {editorial} from '../../app/content/recovery-editorial';

const cartLine = (id: string, title: string) => ({
  id, quantity: 1,
  cost: {totalAmount: {amount: '10.00', currencyCode: 'USD'}},
  merchandise: {id: `variant-${id}`, title: 'Standard', product: {title, handle: 'p'}},
});
const cart = {
  id: 'gid://shopify/Cart/c1',
  lines: {nodes: [cartLine('l1', 'Pulse'), cartLine('l2', 'Elsewhere')]},
  cost: {subtotalAmount: {amount: '20.00', currencyCode: 'USD'}},
};

function show(props: Partial<Parameters<typeof ShopifySandboxCartView>[0]>) {
  const Stub = createRoutesStub([{path: '/cart', Component: () => <ShopifySandboxCartView
    cart={cart as never} checkoutUrl={null} maxLineQuantity={4} maxTotalQuantity={12} maxNoteLength={250} {...props} />}]);
  return render(<Stub initialEntries={['/cart']} />);
}

describe('sandbox cart view', () => {
  afterEach(cleanup);

  it('offers checkout and no notice for a normal cart', async () => {
    show({checkoutUrl: 'https://checkout.example.test/c'});
    expect(await screen.findByRole('link', {name: /open test checkout/i})).toBeTruthy();
    expect(screen.getAllByRole('status').every((region) => region.textContent === '')).toBe(true);
    expect(screen.getAllByRole('group')).toHaveLength(2);
  });

  it('explains a foreign line, keeps only its remove control and hides checkout', async () => {
    show({notice: 'foreign', foreignLineIds: ['l2']});
    expect((await screen.findByRole('status')).textContent).toBe(editorial.ui.shopifyCartForeignNotice);
    // Only removal is accepted while a foreign line is present, so no line offers quantity controls.
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(screen.getByRole('button', {name: `${editorial.ui.shopifyCartRemove} Elsewhere`})).toBeTruthy();
    expect(screen.getByRole('button', {name: `${editorial.ui.shopifyCartRemove} Pulse`})).toBeTruthy();
    expect(screen.queryByRole('button', {name: `${editorial.ui.shopifyCartIncrease} Elsewhere`})).toBeNull();
    expect(screen.queryByRole('link', {name: /open test checkout/i})).toBeNull();
  });

  it('explains an over-limit cart and a cleared cart', async () => {
    show({notice: 'over-limit'});
    expect((await screen.findAllByRole('status'))[0].textContent).toBe(editorial.ui.shopifyCartOverLimitNotice);
    // The way out of an over-limit cart is the decrease control, so it must be offered.
    expect(screen.getAllByRole('group')).toHaveLength(2);
    cleanup();
    show({cart: null, notice: 'reset'});
    expect((await screen.findByRole('status')).textContent).toBe(editorial.ui.shopifyCartResetNotice);
    expect(screen.getByText(editorial.ui.shopifyCartEmpty)).toBeTruthy();
  });

  it('explains a refused change without hiding the cart or its checkout', async () => {
    show({message: 'changed', checkoutUrl: 'https://checkout.example.test/c'});
    expect((await screen.findAllByRole('status'))[0].textContent).toBe(editorial.ui.shopifyCartMessageChanged);
    expect(screen.getByRole('link', {name: /open test checkout/i})).toBeTruthy();
  });

  it('says a gift note is saved only while the box shows the saved text', async () => {
    show({cart: {...cart, note: 'Hello'} as never});
    const box = await screen.findByLabelText(accountCopy.giftNote.label);
    expect(screen.getByText(accountCopy.giftNote.saved)).toBeTruthy();
    fireEvent.change(box, {target: {value: 'Hello again'}});
    expect(screen.queryByText(accountCopy.giftNote.saved)).toBeNull();
  });

  it('keeps focus and announces the note after saving, also when Shopify trims it', async () => {
    let stored = '';
    const Stub = createRoutesStub([{path: '/cart', loader: () => ({note: stored}),
      action: async ({request}) => {
        const sent = JSON.parse(String((await request.formData()).get('cartFormInput'))) as {inputs?: {note?: string}};
        stored = String(sent.inputs?.note ?? 'Hello').trim();
        return null;
      },
      Component: () => <ShopifySandboxCartView cart={{...cart, note: useLoaderData<{note: string}>().note} as never}
        checkoutUrl={null} maxLineQuantity={4} maxTotalQuantity={12} maxNoteLength={250} />}]);
    render(<Stub initialEntries={['/cart']} />);
    const box = await screen.findByLabelText<HTMLTextAreaElement>(accountCopy.giftNote.label);
    fireEvent.change(box, {target: {value: 'Hello  '}});
    const save = screen.getByRole('button', {name: accountCopy.giftNote.save});
    save.focus();
    fireEvent.click(save);
    expect(await screen.findByText(accountCopy.giftNote.saved)).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>(accountCopy.giftNote.label).value).toBe('Hello');
    expect(document.activeElement).toBe(save);
  });

  it('follows a note changed in another tab unless the visitor is editing', async () => {
    let change = (_: string) => undefined as void;
    function Page() {
      const [note, setNote] = useState('First');
      change = setNote;
      return <ShopifySandboxCartView cart={{...cart, note} as never} checkoutUrl={null}
        maxLineQuantity={4} maxTotalQuantity={12} maxNoteLength={250} />;
    }
    const Stub = createRoutesStub([{path: '/cart', Component: Page}]);
    render(<Stub initialEntries={['/cart']} />);
    const box = await screen.findByLabelText<HTMLTextAreaElement>(accountCopy.giftNote.label);
    act(() => change('From another tab'));
    expect(box.value).toBe('From another tab');
    fireEvent.change(box, {target: {value: 'Mine'}});
    act(() => change('Third'));
    expect(box.value).toBe('Mine');
  });

  it('moves focus to the heading when a line disappears', async () => {
    const view = (nodes: unknown[]) => <ShopifySandboxCartView cart={{...cart, lines: {nodes}} as never}
      checkoutUrl={null} maxLineQuantity={4} maxTotalQuantity={12} maxNoteLength={250} />;
    let shrink = () => undefined as void;
    function Page() {
      const [nodes, setNodes] = useState<unknown[]>(cart.lines.nodes);
      shrink = () => setNodes(cart.lines.nodes.slice(1));
      return view(nodes);
    }
    const Stub = createRoutesStub([{path: '/cart', Component: Page}]);
    render(<Stub initialEntries={['/cart']} />);
    const heading = await screen.findByRole('heading', {level: 1});
    expect(document.activeElement).not.toBe(heading);
    act(() => shrink());
    expect(document.activeElement).toBe(heading);
  });
});
