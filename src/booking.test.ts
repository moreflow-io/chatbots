import { describe, expect, it, vi } from 'vitest';
import {
  chatbotBookingPhoneField,
  chatbotBookingSlotEnd,
  chatbotMessageAction,
  createChatbotClient,
  createChatbotSession,
  createMemoryStorage,
  normalizeChatbotPublicBooking,
} from './index';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const booking = {
  meetingTypeId: 'mt-1',
  calendarId: 'cal-1',
  name: 'Erstgespräch',
  description: null,
  durationMinutes: 30,
  timezone: 'Europe/Berlin',
  locationType: 'google_meet',
  bookingPhoneField: 'optional',
  customBookingCheckboxes: [{ id: 'terms', text: { en: 'Terms', de: 'AGB' }, required: true }, { id: 'broken' }],
  previewDays: 14,
  privacyPolicyUrl: 'https://example.test/privacy',
};
const offer = {
  type: 'booking_offer',
  meetingTypeId: 'mt-1',
  prefill: { firstName: 'Ada', email: 'ada@example.test', extra: 'x' },
};
const confirmed = {
  type: 'booking_confirmed',
  meetingId: 'meeting-1',
  meetingName: 'Erstgespräch',
  startsAt: '2026-12-08T09:00:00.000Z',
  endsAt: '2026-12-08T09:30:00.000Z',
  timezone: 'Europe/Berlin',
  locationType: 'google_meet',
};

type Request = { url: string; body: Record<string, unknown>; headers: Headers };

function fixture(
  handler: (request: Request) => Response | undefined = () => undefined,
  options: { thread?: boolean } = {}
) {
  const storage = createMemoryStorage();
  if (options.thread !== false) {
    storage.setItem('moreflow_chat_visitor_bot', 'visitor');
    storage.setItem('moreflow_chat_thread_bot_visitor', 'thread-1');
  }
  const requests: Request[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = {
      url: String(input),
      body: JSON.parse(String(init?.body ?? '{}')),
      headers: new Headers(init?.headers),
    };
    requests.push(request);
    const handled = handler(request);
    if (handled) return handled;
    if (request.url.endsWith('getPublic')) {
      return json({ chatbot: { id: 'bot', name: 'Bot', mode: 'chat', settings: {}, leadConsent: [], booking } });
    }
    if (request.url.endsWith('messages.list'))
      return json({ items: [{ id: 'm1', role: 'assistant', text: 'Pick a time', action: offer }], hasMore: false });
    if (request.url.endsWith('meetings.public.types.get'))
      return json({ success: true, data: { id: 'mt-1', accountId: 'acc-1' } });
    if (request.url.endsWith('meetings.public.slots.list'))
      return json({ items: [{ startsAt: '2026-12-08T09:00:00Z', seatsAvailable: null }], nextCursor: null });
    if (request.url.endsWith('meetings.public.slots.summary.get'))
      return json({
        id: 'summary',
        date: '2026-12-08',
        timezone: 'Europe/Berlin',
        slotCount: 1,
        degraded: true,
        externalCalendarAvailability: 'degraded',
      });
    if (request.url.endsWith('meetings.public.reservations.create'))
      return json({
        id: 'res-1',
        startsAt: request.body.startsAt,
        endsAt: request.body.endsAt,
        timezone: 'Europe/Berlin',
        status: 'held',
        expiresAt: '2026-12-08T08:10:00Z',
      });
    if (request.url.endsWith('/chatbots/bot/bookings')) {
      return json({
        success: true,
        data: {
          threadId: 'thread-1',
          meetingId: 'meeting-1',
          clientId: 'client-1',
          assistantMessageId: 'receipt-1',
          response: 'Booked!',
          action: confirmed,
        },
      });
    }
    return json({});
  });
  const client = createChatbotClient({ chatbotId: 'bot', storage, fetchImpl, baseUrl: '' });
  return { client, requests, fetchImpl };
}

const guest = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.test' };
const confirmInput = {
  reservationId: 'res-1',
  startsAt: confirmed.startsAt,
  endsAt: confirmed.endsAt,
  timezone: 'Europe/Berlin',
  guest,
  privacyConsent: true as const,
};

describe('booking contract parsing', () => {
  it('types the public booking config and drops malformed checkboxes', async () => {
    const { client } = fixture();
    const config = await client.loadConfig();
    expect(config.booking).toEqual({ ...booking, customBookingCheckboxes: [booking.customBookingCheckboxes[0]] });
    expect(normalizeChatbotPublicBooking(null)).toBeNull();
    expect(normalizeChatbotPublicBooking({ meetingTypeId: 'mt' })).toBeNull();
  });

  it('reads message actions and ignores unknown or incomplete ones', () => {
    expect(chatbotMessageAction(offer)).toEqual({
      type: 'booking_offer',
      meetingTypeId: 'mt-1',
      prefill: { firstName: 'Ada', email: 'ada@example.test' },
    });
    expect(chatbotMessageAction(confirmed)).toEqual(confirmed);
    expect(chatbotMessageAction({ type: 'booking_confirmed', meetingId: 'm' })).toBeNull();
    expect(chatbotMessageAction({ type: 'other' })).toBeNull();
    expect(chatbotMessageAction('booking_offer')).toBeNull();
  });

  it('parses the action from history, JSON sends and the SSE complete event', async () => {
    const { client } = fixture((request) => {
      if (request.url.endsWith('messages.send')) return json({ threadId: 'thread-1', response: 'Hi', action: offer });
      if (request.url.endsWith('/messages/stream')) {
        return new Response(
          `event: message.complete\ndata: ${JSON.stringify({ threadId: 'thread-1', response: 'Done', action: confirmed })}\n\n`,
          { headers: { 'content-type': 'text/event-stream' } }
        );
      }
      return undefined;
    });
    const page = await client.listMessages();
    expect(page?.items[0]?.action).toMatchObject({ type: 'booking_offer', meetingTypeId: 'mt-1' });
    expect((await client.send({ message: 'Hi' })).action).toMatchObject({ type: 'booking_offer' });
    const events = [];
    for await (const event of client.sendStream({ message: 'Book' })) events.push(event);
    expect(events.at(-1)).toMatchObject({ type: 'message.complete', result: { action: confirmed } });
  });

  it('derives the effective phone field and slot end', () => {
    expect(chatbotBookingPhoneField({ bookingPhoneField: 'hidden', locationType: 'phone' })).toBe('required');
    expect(chatbotBookingPhoneField({ bookingPhoneField: null, locationType: 'google_meet' })).toBe('required');
    expect(chatbotBookingPhoneField({ bookingPhoneField: 'hidden', locationType: null })).toBe('hidden');
    expect(chatbotBookingSlotEnd('2026-12-08T09:00:00Z', 45)).toBe('2026-12-08T09:45:00.000Z');
  });
});

describe('booking client helpers', () => {
  it('lists live slots and the day summary in the visitor time zone', async () => {
    const { client, requests } = fixture();
    const page = await client.listBookingSlots({
      meetingTypeId: 'mt-1',
      date: '2026-12-08',
      timeZone: 'America/New_York',
    });
    expect(page).toEqual({ items: [{ startsAt: '2026-12-08T09:00:00Z', seatsAvailable: null }], nextCursor: null });
    const summary = await client.getBookingSlotSummary({
      meetingTypeId: 'mt-1',
      date: '2026-12-08',
      timeZone: 'America/New_York',
    });
    expect(summary).toMatchObject({ slotCount: 1, degraded: true, externalCalendarAvailability: 'degraded' });
    expect(requests.map((request) => request.url)).toEqual([
      '/operations/meetings.public.slots.list',
      '/operations/meetings.public.slots.summary.get',
    ]);
    expect(requests[0]?.body).toEqual({ meetingTypeId: 'mt-1', date: '2026-12-08', timeZone: 'America/New_York' });
  });

  it('holds a slot with the meeting type account, read once, and an idempotency key', async () => {
    const { client, requests } = fixture();
    const slot = {
      meetingTypeId: 'mt-1',
      calendarId: 'cal-1',
      startsAt: confirmed.startsAt,
      endsAt: confirmed.endsAt,
      timezone: 'Europe/Berlin',
    };
    const reservation = await client.reserveBookingSlot(
      { ...slot, guest: { firstName: 'Ada' } },
      { idempotencyKey: 'hold-1' }
    );
    await client.reserveBookingSlot({ ...slot, guest: { email: 'ada@example.test' } });
    expect(reservation).toMatchObject({ id: 'res-1', status: 'held', expiresAt: '2026-12-08T08:10:00Z' });
    const holds = requests.filter((request) => request.url.endsWith('reservations.create'));
    expect(requests.filter((request) => request.url.endsWith('types.get'))).toHaveLength(1);
    expect(holds[0]?.body).toEqual({ accountId: 'acc-1', ...slot });
    expect(holds[0]?.headers.get('idempotency-key')).toBe('hold-1');
    expect(holds[1]?.body.guest).toEqual({ email: 'ada@example.test' });
    expect(holds[1]?.headers.get('idempotency-key')).toBeTruthy();
  });

  it('confirms through the chatbot booking route with the thread, visitor and idempotency key', async () => {
    const { client, requests } = fixture();
    const result = await client.confirmBooking({ ...confirmInput, locale: 'de' }, { idempotencyKey: 'book-1' });
    expect(result).toMatchObject({ meetingId: 'meeting-1', assistantMessageId: 'receipt-1', action: confirmed });
    const request = requests.at(-1);
    expect(request?.url).toBe('/chatbots/bot/bookings');
    expect(request?.headers.get('idempotency-key')).toBe('book-1');
    expect(request?.body).toEqual({ ...confirmInput, locale: 'de', threadId: 'thread-1', visitorId: 'visitor' });
  });

  it('answers a bot challenge once and retries the booking with the same key', async () => {
    let calls = 0;
    const getChallengeToken = vi.fn(async () => 'token-1');
    const storage = createMemoryStorage();
    storage.setItem('moreflow_chat_visitor_bot', 'visitor');
    storage.setItem('moreflow_chat_thread_bot_visitor', 'thread-1');
    const headers: Headers[] = [];
    const client = createChatbotClient({
      chatbotId: 'bot',
      storage,
      baseUrl: 'https://challenge.test',
      getChallengeToken,
      fetchImpl: vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        headers.push(new Headers(init?.headers));
        calls += 1;
        return calls === 1
          ? json({ success: false, error: { code: 'TURNSTILE_TOKEN_REQUIRED', message: 'Verify' } }, 403)
          : json({
              threadId: 'thread-1',
              meetingId: 'meeting-1',
              assistantMessageId: 'receipt-1',
              response: 'Booked',
              action: confirmed,
            });
      }),
    });
    await expect(client.confirmBooking(confirmInput)).resolves.toMatchObject({ meetingId: 'meeting-1' });
    expect(getChallengeToken).toHaveBeenCalledTimes(1);
    expect(headers[1]?.get('x-captcha-response')).toBe('token-1');
    expect(headers[0]?.get('idempotency-key')).toBe(headers[1]?.get('idempotency-key'));
  });

  it('requires a thread to confirm and rejects a response without a receipt', async () => {
    await expect(fixture(undefined, { thread: false }).client.confirmBooking(confirmInput)).rejects.toMatchObject({
      code: 'THREAD_REQUIRED',
    });
    const { client } = fixture((request) =>
      request.url.endsWith('/bookings') ? json({ threadId: 'thread-1' }) : undefined
    );
    await expect(client.confirmBooking(confirmInput)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('surfaces slot conflicts with their code', async () => {
    const { client } = fixture((request) =>
      request.url.endsWith('/bookings')
        ? json({ success: false, error: { code: 'CONFLICT', message: 'Slot taken' } }, 409)
        : undefined
    );
    await expect(client.confirmBooking(confirmInput)).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});

describe('session booking', () => {
  it('keeps the offer on reload and appends the receipt once when a booking confirms', async () => {
    const { client } = fixture();
    const session = createChatbotSession(client, { locale: 'en' });
    await session.ready;
    expect(session.getSnapshot().messages[0]?.action).toMatchObject({ type: 'booking_offer' });
    expect(await session.confirmBooking(confirmInput)).toMatchObject({ status: 'booked' });
    expect(await session.confirmBooking(confirmInput)).toMatchObject({ status: 'booked' });
    const receipts = session.getSnapshot().messages.filter((message) => message.action?.type === 'booking_confirmed');
    expect(receipts).toEqual([expect.objectContaining({ id: 'receipt-1', text: 'Booked!', pending: false })]);
  });

  it('returns booking errors described in the visitor language', async () => {
    const { client } = fixture((request) =>
      request.url.endsWith('/bookings')
        ? json({ success: false, error: { code: 'RESERVATION_EXPIRED', message: 'Expired' } }, 409)
        : undefined
    );
    const session = createChatbotSession(client, { locale: 'de', formality: 'formal' });
    await session.ready;
    const outcome = await session.confirmBooking(confirmInput);
    expect(outcome).toMatchObject({
      status: 'error',
      error: { code: 'RESERVATION_EXPIRED', message: expect.stringContaining('wählen Sie') },
    });
  });

  it('ignores a booking without a thread or booking config', async () => {
    const { client } = fixture(undefined, { thread: false });
    const session = createChatbotSession(client);
    await session.ready;
    expect(await session.confirmBooking(confirmInput)).toEqual({ status: 'ignored' });
  });

  it('keeps the action of a streamed reply on the session message', async () => {
    const { client } = fixture((request) =>
      request.url.endsWith('/messages/stream')
        ? new Response(
            `event: message.complete\ndata: ${JSON.stringify({ threadId: 'thread-1', assistantMessageId: 'a2', response: 'Pick one', action: offer })}\n\n`,
            { headers: { 'content-type': 'text/event-stream' } }
          )
        : undefined
    );
    const session = createChatbotSession(client, { locale: 'en' });
    await session.ready;
    await session.send('I want a meeting');
    expect(session.getSnapshot().messages.at(-1)).toMatchObject({
      id: 'a2',
      action: { type: 'booking_offer', meetingTypeId: 'mt-1' },
    });
  });
});
