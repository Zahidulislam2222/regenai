import {CartForm, type CartReturn} from '@shopify/hydrogen';
import {ArrowUpRight, Minus, Plus} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {Link} from 'react-router';
import {accountCopy} from '~/content/account';
import {editorial} from '~/content/recovery-editorial';
import {formatMoney} from '~/lib/format-money';
import type {CartMessage} from '~/lib/sandbox-cart.server';

const amount = (value: {amount: string; currencyCode: string} | null | undefined) =>
  formatMoney(value) ?? editorial.ui.shopifyCartPriceUnavailable;

type CartNotice = 'reset' | 'foreign' | 'over-limit' | null;

const noticeCopy: Record<Exclude<CartNotice, null>, string> = {
  reset: editorial.ui.shopifyCartResetNotice,
  foreign: editorial.ui.shopifyCartForeignNotice,
  'over-limit': editorial.ui.shopifyCartOverLimitNotice,
};

const messageCopy: Record<CartMessage, string> = {
  reset: editorial.ui.shopifyCartMessageReset,
  expired: editorial.ui.shopifyCartMessageExpired,
  changed: editorial.ui.shopifyCartMessageChanged,
  failed: editorial.ui.shopifyCartMessageFailed,
  unconfirmed: editorial.ui.shopifyCartMessageUnconfirmed,
  private: editorial.ui.shopifyCartMessagePrivate,
};

function GiftNote({note, maxLength}: {note: string; maxLength: number}) {
  return (
    <CartForm route="/cart" action={CartForm.ACTIONS.NoteUpdate}>
      {(fetcher) => <GiftNoteFields note={note} maxLength={maxLength} busy={fetcher.state !== 'idle'} />}
    </CartForm>
  );
}

function GiftNoteFields({note, maxLength, busy}: {note: string; maxLength: number; busy: boolean}) {
  const copy = accountCopy.giftNote;
  const [text, setText] = useState(note);
  // The text last sent. Shopify may hold it trimmed, and the box then follows.
  const sent = useRef<string | null>(null);
  const stored = useRef(note);
  useEffect(() => {
    if (busy) { sent.current = text; return; }
    const saved = sent.current !== null && sent.current.trim() === note.trim() && text === sent.current;
    // Untouched text follows a note changed in another tab, so saving cannot undo that change.
    if (saved || text === stored.current) setText(note);
    sent.current = null;
    stored.current = note;
    // Only a save or a newer stored note may change the text, never typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, note]);
  return (
    <div className="shopify-gift-note">
      <h2>{copy.heading}</h2>
      <label htmlFor="gift-note">{copy.label}</label>
      <textarea id="gift-note" name="note" rows={3} maxLength={maxLength} value={text}
        onChange={(event) => setText(event.target.value)} aria-describedby="gift-note-hint" />
      <p id="gift-note-hint">{copy.hint.replace('{limit}', String(maxLength))}</p>
      {/* Not disabled while saving: a disabled button would drop keyboard focus. */}
      <button type="submit" className="button button-outline" aria-busy={busy}>{copy.save}</button>
      {/* Only while the box still shows what Shopify holds. */}
      <p role="status">{note && text === note && !busy ? copy.saved : ''}</p>
    </div>
  );
}

export function ShopifySandboxCartView({cart, checkoutUrl, maxLineQuantity, maxTotalQuantity, maxNoteLength, notice = null, message = null, foreignLineIds = []}: {
  cart: CartReturn | null;
  checkoutUrl: string | null;
  maxLineQuantity: number;
  maxTotalQuantity: number;
  maxNoteLength: number;
  notice?: CartNotice;
  /** What happened to the visitor's last change, when it did not go through. */
  message?: CartMessage | null;
  foreignLineIds?: string[];
}) {
  const lines = cart?.lines?.nodes ?? [];
  const heading = useRef<HTMLHeadingElement>(null);
  const previousCount = useRef(lines.length);
  useEffect(() => {
    // The Remove button disappears with its line, so keyboard focus needs a new home.
    if (lines.length < previousCount.current) heading.current?.focus();
    previousCount.current = lines.length;
  }, [lines.length]);
  const status = [message && messageCopy[message], notice && noticeCopy[notice]].filter(Boolean).join(' ');
  const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <section className="page narrow">
      <p className="eyebrow">{editorial.ui.shopifyCartEyebrow}</p>
      <h1 ref={heading} tabIndex={-1}>{editorial.ui.shopifyCartHeading}</h1>
      <p>{editorial.ui.shopifyCartDescription}</p>
      {/* Always mounted: a live region only announces text that changes inside it. */}
      <p role="status">{status}</p>
      {lines.length === 0 ? (
        <div className="empty-state"><p>{editorial.ui.shopifyCartEmpty}</p>
          <Link className="button" to="/collections/all">{editorial.ui.shopifyCartExplore} <ArrowUpRight size={18} /></Link>
        </div>
      ) : (
        <>
          <div className="cart-lines">{lines.map((line) => {
            const variant = line.merchandise;
            const product = variant?.product;
            const foreign = foreignLineIds.includes(line.id);
            return <article className="cart-line" key={line.id}>
              {variant?.image?.url && <img src={variant.image.url}
                alt={variant.image.altText || product?.title || editorial.ui.shopifyCartImageAlt} width={96} height={96} />}
              <div><h2>{product?.title || editorial.ui.shopifyCartProductFallback}</h2><p>{variant?.title}</p>
                {/* While a foreign line is present only removal is accepted, so no line offers quantity controls. */}
                {!foreign && notice !== 'foreign' && <div className="shopify-cart-quantity" role="group"
                  aria-label={`${editorial.ui.shopifyCartQuantity}: ${product?.title || editorial.ui.shopifyCartProductFallback}`}>
                  <CartForm route="/cart" action={CartForm.ACTIONS.LinesUpdate}
                    inputs={{lines: [{id: line.id, quantity: line.quantity - 1}]}}>
                    {(fetcher) => <button type="submit" aria-label={`${editorial.ui.shopifyCartDecrease} ${product?.title || editorial.ui.shopifyCartProductFallback}`}
                      disabled={line.quantity <= 1 || fetcher.state !== 'idle'}><Minus size={15} /></button>}
                  </CartForm>
                  <span><span className="sr-only">{editorial.ui.shopifyCartQuantity} </span>{line.quantity}</span>
                  <CartForm route="/cart" action={CartForm.ACTIONS.LinesUpdate}
                    inputs={{lines: [{id: line.id, quantity: line.quantity + 1}]}}>
                    {(fetcher) => <button type="submit" aria-label={`${editorial.ui.shopifyCartIncrease} ${product?.title || editorial.ui.shopifyCartProductFallback}`}
                      disabled={line.quantity >= maxLineQuantity || totalQuantity >= maxTotalQuantity || fetcher.state !== 'idle'}>
                      <Plus size={15} />
                    </button>}
                  </CartForm>
                </div>}
                <p>{amount(line.cost?.totalAmount)}</p></div>
              <CartForm route="/cart" action={CartForm.ACTIONS.LinesRemove} inputs={{lineIds: [line.id]}}>
                {(fetcher) => <button type="submit" disabled={fetcher.state !== 'idle'}
                  aria-label={`${editorial.ui.shopifyCartRemove} ${product?.title || editorial.ui.shopifyCartProductFallback}`}>
                  {editorial.ui.shopifyCartRemove}
                </button>}
              </CartForm>
            </article>;
          })}</div>
          {/* The server refuses every change except removal while a foreign line is present. */}
          {notice !== 'foreign' && <GiftNote note={cart?.note ?? ''} maxLength={maxNoteLength} />}
          <p className="cart-total">{editorial.ui.shopifyCartSubtotal}: {amount(cart?.cost?.subtotalAmount)}</p>
          {checkoutUrl ? <a className="button" href={checkoutUrl} rel="noreferrer">{editorial.ui.shopifyCartCheckout} <ArrowUpRight size={18} /></a>
            : <p>{editorial.ui.shopifyCartCheckoutClosed}</p>}
        </>
      )}
    </section>
  );
}
