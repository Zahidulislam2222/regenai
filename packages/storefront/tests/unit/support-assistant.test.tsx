import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {SupportAssistant} from '../../app/features/recovery/SupportAssistant';
import {ui} from '../../app/content/recovery-ui';

afterEach(() => {cleanup(); vi.unstubAllGlobals();});

describe('storefront support assistant', () => {
  it('makes no requests until the visitor opens the accessible dialog', async () => {
    const fetch = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetch);
    render(<SupportAssistant />);
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ui.assistant_unavailable));
    expect(screen.getByRole('dialog')).toHaveAccessibleName(ui.assistant_title);
    expect(screen.getByRole('link', {name: ui.assistant_studio})).toHaveAttribute('href', '/assistant');
  });

  it('offers a route to a person at first use and again when the assistant fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<SupportAssistant />);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    const alert = await screen.findByRole('alert');
    const links = screen.getAllByRole('link', {name: ui.assistant_contact});
    expect(links).toHaveLength(2);
    links.forEach((link) => expect(link).toHaveAttribute('href', '/contact'));
    expect(alert).toContainElement(links[0]);
    expect(ui.assistant_unavailable).toMatch(/person/);
  });

  it('keeps the route to a person visible while the assistant works normally', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({role: 'demo'})})
      .mockResolvedValueOnce({ok: true, json: async () => ({message_max_chars: 4000})})
      .mockResolvedValueOnce({ok: true, json: async () => ({messages: []})});
    vi.stubGlobal('fetch', fetch);
    render(<SupportAssistant />);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    await screen.findByText(ui.assistant_welcome);
    expect(screen.getByRole('link', {name: ui.assistant_contact})).toHaveAttribute('href', '/contact');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['https://help.example.test/contact', 'https://help.example.test/contact'],
    ['/help/people', '/help/people'],
    ['javascript:alert(1)', '/contact'],
    ['//attacker.example', '/contact'],
    ['/\\attacker.example', '/contact'],
    ['/\t/attacker.example', '/contact'],
    ['https://user@attacker.example', '/contact'],
    ['https://help.example.test/contact?next=x', '/contact'],
    [42, '/contact'],
  ])('uses the route the service reports (%s) so link and answers agree', async (reported, shown) => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({role: 'demo'})})
      .mockResolvedValueOnce({ok: true, json: async () => ({human_contact_url: reported})})
      .mockResolvedValueOnce({ok: true, json: async () => ({messages: []})}));
    render(<SupportAssistant />);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    await screen.findByText(ui.assistant_welcome);
    await waitFor(() => expect(screen.getByRole('link', {name: ui.assistant_contact})).toHaveAttribute('href', shown));
  });

  it('shows no contact link when the service reports that no route is configured', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({role: 'demo'})})
      .mockResolvedValueOnce({ok: true, json: async () => ({human_contact_url: ''})})
      .mockResolvedValueOnce({ok: true, json: async () => ({messages: []})}));
    render(<SupportAssistant />);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    await screen.findByText(ui.assistant_welcome);
    await waitFor(() => expect(screen.queryByRole('link', {name: ui.assistant_contact})).toBeNull());
  });

  it('does not mention a contact link in the failure message when none is shown', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({role: 'demo'})})
      .mockResolvedValueOnce({ok: true, json: async () => ({human_contact_url: ''})})
      .mockResolvedValueOnce({ok: true, json: async () => ({messages: []})})
      .mockRejectedValueOnce(new Error('offline')));
    render(<SupportAssistant />);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    await screen.findByText(ui.assistant_welcome);
    fireEvent.change(screen.getByLabelText(ui.assistant_message), {target: {value: 'Hello'}});
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_send}));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ui.assistant_unavailable_plain);
    expect(alert).not.toHaveTextContent(/contact link/);
    expect(screen.queryByRole('link', {name: ui.assistant_contact})).toBeNull();
  });

  it('restores the server session and submits questions using same-origin credentials', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({role: 'demo'})})
      .mockResolvedValueOnce({ok: true, json: async () => ({message_max_chars: 4000})})
      .mockResolvedValueOnce({ok: true, json: async () => ({messages: [{id: 'test-history', role: 'assistant', text: 'Restored context.'}]})})
      .mockResolvedValueOnce({ok: true, json: async () => ({answer: 'Ordering is not open yet.'})});
    vi.stubGlobal('fetch', fetch);
    render(<SupportAssistant />);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    await screen.findByText('Restored context.');
    fireEvent.change(screen.getByLabelText(ui.assistant_message), {target: {value: 'Can I order?'}});
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_send}));
    await screen.findByText('Ordering is not open yet.');
    expect(fetch).toHaveBeenLastCalledWith('/assistant/api/chat', expect.objectContaining({
      method: 'POST', credentials: 'same-origin', body: JSON.stringify({message: 'Can I order?'}),
    }));
  });

  it('keeps the reading position in the question field while an answer is on its way', async () => {
    let answer: (value: unknown) => void = () => undefined;
    const fetch = vi.fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({role: 'demo'})})
      .mockResolvedValueOnce({ok: true, json: async () => ({message_max_chars: 4000})})
      .mockResolvedValueOnce({ok: true, json: async () => ({messages: []})})
      .mockReturnValueOnce(new Promise((resolve) => {answer = resolve;}));
    vi.stubGlobal('fetch', fetch);
    render(<SupportAssistant />);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_label}));
    const field = screen.getByLabelText(ui.assistant_message);
    await waitFor(() => expect(field).toBeEnabled());
    field.focus();
    fireEvent.change(field, {target: {value: 'Can I order?'}});
    const form = field.closest('form')!;
    fireEvent.submit(form);
    await screen.findByText(ui.assistant_thinking);
    // A disabled element loses focus, and a screen reader then starts again at the top.
    expect(field).toBeEnabled();
    expect(field).toHaveAttribute('readonly');
    expect(field).toHaveFocus();
    expect(screen.getByRole('button', {name: ui.assistant_send})).toHaveAttribute('aria-disabled', 'true');
    fireEvent.submit(form);
    fireEvent.click(screen.getByRole('button', {name: ui.assistant_send}));
    expect(fetch).toHaveBeenCalledTimes(4);
    answer({ok: true, json: async () => ({answer: 'Ordering is not open yet.'})});
    await screen.findByText('Ordering is not open yet.');
    expect(field).toHaveFocus();
    expect(field).toHaveValue('');
    expect(field).not.toHaveAttribute('readonly');
    // A failed request keeps the text, so nobody has to type it again.
    fetch.mockResolvedValueOnce({ok: false});
    fireEvent.change(field, {target: {value: 'And when?'}});
    fireEvent.submit(form);
    await screen.findByRole('alert');
    expect(field).toHaveValue('And when?');
    expect(field).not.toHaveAttribute('readonly');
  });
});
