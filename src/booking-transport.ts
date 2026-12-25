import { fetchUnavailableInit, networkErrorInit } from '@moreflow/sdk-internal/errors';
import { readResponseBody, resolveBaseUrl, resolveFetch } from '@moreflow/sdk-internal/http';
import { createOperationChallengeSession } from '@moreflow/sdk-internal/operation-challenge';
import { createRandomId, isRecord, stringValue } from '@moreflow/sdk-internal/values';
import {
  asBookingReservation,
  asBookingSlotPage,
  asBookingSlotSummary,
  type ChatbotBookingCheckboxAnswer,
  type ChatbotBookingGuest,
  type ChatbotBookingReservation,
  type ChatbotBookingResult,
  type ChatbotBookingSlotPage,
  type ChatbotBookingSlotSummary,
  chatbotMessageAction,
} from './booking-types';
import { createChatbotChallengeSession, isChatbotChallengeError } from './challenge';
import { abortedError, MoreflowChatbotError, operationError } from './errors';
import type { ChatbotClientId, ChatbotRequestOptions, CreateChatbotOperationTransportOptions } from './index';
import { normalizeChatbotOperationPayload } from './operation-transport';

export const chatbotBookingOperationIds = {
  meetingTypeGet: 'meetings.public.types.get',
  slotsList: 'meetings.public.slots.list',
  slotSummaryGet: 'meetings.public.slots.summary.get',
  reservationCreate: 'meetings.public.reservations.create',
} as const;

export interface ChatbotBookingSlotQuery {
  meetingTypeId: string;
  /** The day, YYYY-MM-DD, in `timeZone`. */
  date: string;
  /** The visitor's IANA time zone; defaults to the meeting type's. */
  timeZone?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
}

export interface ChatbotReserveBookingSlotInput {
  meetingTypeId: string;
  calendarId?: string | null | undefined;
  startsAt: string;
  endsAt: string;
  /** The IANA time zone the visitor picked the slot in. */
  timezone: string;
  guest?: Partial<ChatbotBookingGuest> | undefined;
}

export interface ChatbotConfirmBookingInput {
  reservationId: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  guest: ChatbotBookingGuest;
  customCheckboxes?: ChatbotBookingCheckboxAnswer[] | undefined;
  privacyConsent: true;
  marketingConsent?: boolean | undefined;
  locale?: 'de' | 'en' | undefined;
  /** Click ids and UTM attribution of the page; the conversation's captured attribution fills the rest. */
  attribution?: Record<string, unknown> | undefined;
}

export interface ChatbotBookingRequestOptions extends ChatbotRequestOptions {
  /** Reuse the same key when retrying the same logical request; one is generated otherwise. */
  idempotencyKey?: string | undefined;
}

export interface ChatbotBookingTransport {
  listSlots(input: ChatbotBookingSlotQuery, options?: ChatbotRequestOptions): Promise<ChatbotBookingSlotPage>;
  getSlotSummary(
    input: Omit<ChatbotBookingSlotQuery, 'cursor' | 'limit'>,
    options?: ChatbotRequestOptions
  ): Promise<ChatbotBookingSlotSummary>;
  reserveSlot(
    input: ChatbotReserveBookingSlotInput,
    options?: ChatbotBookingRequestOptions
  ): Promise<ChatbotBookingReservation>;
  confirm(
    input: ChatbotConfirmBookingInput & { chatbotId: string; threadId: string; visitorId: string },
    options?: ChatbotBookingRequestOptions
  ): Promise<ChatbotBookingResult>;
}

function compact(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
}

function asBookingResult(value: unknown): ChatbotBookingResult {
  const record = isRecord(value) ? value : {};
  const action = chatbotMessageAction(record.action);
  if (action?.type !== 'booking_confirmed') {
    throw new MoreflowChatbotError({
      message: 'The booking response has no confirmed booking.',
      code: 'INVALID_RESPONSE',
      responseBody: value,
    });
  }
  return {
    threadId: stringValue(record.threadId) ?? '',
    meetingId: stringValue(record.meetingId) ?? action.meetingId,
    clientId: (stringValue(record.clientId) as ChatbotClientId | undefined) ?? null,
    assistantMessageId: stringValue(record.assistantMessageId) ?? '',
    response: typeof record.response === 'string' ? record.response : '',
    action,
    ...(isRecord(record.trace) ? { trace: record.trace } : {}),
  };
}

/**
 * The inline booking calls of a chatbot: live slots and the slot hold through the public scheduling
 * operations, the confirmation through the chatbot's own booking route. Mutations carry an
 * Idempotency-Key and answer a bot challenge the same way messages do.
 */
export function createChatbotBookingTransport(
  options: CreateChatbotOperationTransportOptions = {}
): ChatbotBookingTransport {
  const baseUrl = resolveBaseUrl(options);
  const fetchImpl = resolveFetch(options.fetchImpl);
  if (!fetchImpl) throw new MoreflowChatbotError(fetchUnavailableInit('@moreflow/chatbots'));
  const resolvedFetch: typeof fetch = fetchImpl;
  const chatbotChallenge = createChatbotChallengeSession(options);
  // The hold is challenged as a scheduling operation (its own Turnstile action), not as a chat message.
  const operationChallenge = createOperationChallengeSession(
    {
      baseUrl: options.baseUrl,
      challengeBaseUrl: options.challengeBaseUrl,
      challengeTitle: options.challengeTitle,
    },
    {
      fetchImpl: resolvedFetch,
      aborted: abortedError,
      unavailable: () =>
        new MoreflowChatbotError({
          code: 'TURNSTILE_VERIFICATION_UNAVAILABLE',
          message: 'Bot verification is temporarily unavailable.',
          retryable: true,
        }),
    }
  );
  const accountIds = new Map<string, Promise<string>>();

  async function post(
    url: string,
    body: Record<string, unknown>,
    init: { signal?: AbortSignal | undefined; headers?: Record<string, string> }
  ) {
    if (init.signal?.aborted) throw abortedError(init.signal);
    let response: Response;
    try {
      response = await resolvedFetch(url, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        headers: { 'content-type': 'application/json', ...init.headers },
        body: JSON.stringify(body),
        ...(init.signal ? { signal: init.signal } : {}),
      });
    } catch (cause) {
      if (init.signal?.aborted) throw abortedError(init.signal);
      throw new MoreflowChatbotError(
        networkErrorInit('The chatbot booking request could not reach the network.', cause)
      );
    }
    const payload = await readResponseBody(response);
    if (!response.ok) {
      throw operationError({
        responseBody: payload,
        status: response.status,
        retryAfter: response.headers.get('retry-after') ?? undefined,
      });
    }
    return normalizeChatbotOperationPayload(payload);
  }

  const operation = (
    operationId: string,
    input: Record<string, unknown>,
    init: { signal?: AbortSignal | undefined; headers?: Record<string, string> } = {}
  ) => post(`${baseUrl}/operations/${operationId}`, input, init);

  // The hold needs the meeting type's account; the public meeting type read names it, once per type.
  function accountIdFor(meetingTypeId: string, signal: AbortSignal | undefined): Promise<string> {
    const cached = accountIds.get(meetingTypeId);
    if (cached) return cached;
    const pending = operation(chatbotBookingOperationIds.meetingTypeGet, { meetingTypeId }, { signal }).then(
      (value) => {
        const accountId = isRecord(value) ? stringValue(value.accountId) : undefined;
        if (!accountId)
          throw new MoreflowChatbotError({
            message: 'The meeting type response has no account.',
            code: 'INVALID_RESPONSE',
            responseBody: value,
          });
        return accountId;
      }
    );
    accountIds.set(meetingTypeId, pending);
    pending.catch(() => accountIds.delete(meetingTypeId));
    return pending;
  }

  return {
    async listSlots(input, requestOptions = {}) {
      return asBookingSlotPage(
        await operation(chatbotBookingOperationIds.slotsList, compact({ ...input }), requestOptions)
      );
    },
    async getSlotSummary(input, requestOptions = {}) {
      return asBookingSlotSummary(
        await operation(chatbotBookingOperationIds.slotSummaryGet, compact({ ...input }), requestOptions)
      );
    },
    async reserveSlot(input, requestOptions = {}) {
      const { signal } = requestOptions;
      const accountId = await accountIdFor(input.meetingTypeId, signal);
      const idempotencyKey = requestOptions.idempotencyKey ?? createRandomId();
      const guest = input.guest ? compact({ ...input.guest }) : undefined;
      const body = compact({
        accountId,
        meetingTypeId: input.meetingTypeId,
        calendarId: input.calendarId,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        timezone: input.timezone,
        // A hold names the guest only with an email address; the confirmation sends the details.
        ...(guest && typeof guest.email === 'string' ? { guest } : {}),
      });
      const value = await operationChallenge.run(chatbotBookingOperationIds.reservationCreate, {
        signal,
        send: (token) =>
          operation(chatbotBookingOperationIds.reservationCreate, body, {
            signal,
            headers: { 'idempotency-key': idempotencyKey, ...(token ? { 'x-captcha-response': token } : {}) },
          }),
      });
      return asBookingReservation(value);
    },
    async confirm(input, requestOptions = {}) {
      const { signal } = requestOptions;
      const { chatbotId, attribution, ...rest } = input;
      const idempotencyKey = requestOptions.idempotencyKey ?? createRandomId();
      const body = compact({ ...rest, ...(attribution ? { attribution } : {}) });
      for (let attempt = 0; ; attempt += 1) {
        const token = chatbotChallenge.isRequired(chatbotId)
          ? await chatbotChallenge.getToken(chatbotId, signal)
          : undefined;
        try {
          return asBookingResult(
            await post(`${baseUrl}/chatbots/${encodeURIComponent(chatbotId)}/bookings`, body, {
              signal,
              headers: { 'idempotency-key': idempotencyKey, ...(token ? { 'x-captcha-response': token } : {}) },
            })
          );
        } catch (error) {
          // A challenge refusal happens before execution, so the same idempotency key retries safely.
          if (isChatbotChallengeError(error)) {
            chatbotChallenge.require(chatbotId);
            if (attempt === 0) continue;
          }
          throw error;
        }
      }
    },
  };
}
