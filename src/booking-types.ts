import { isRecord, stringValue } from './internal/values';
import type { ChatbotClientId } from './index';
import type { ChatbotSendResult } from './public-types';

/** How the booking form asks for the guest's phone number. */
export type ChatbotBookingPhoneField = 'required' | 'optional' | 'hidden';

/** Where a booked meeting takes place. */
export type ChatbotMeetingLocationType =
  | 'physical'
  | 'phone'
  | 'google_meet'
  | 'microsoft_teams'
  | 'fahrplan'
  | 'custom_link'
  | 'moreflow_room';

/** A checkbox the meeting type asks the guest to tick, worded in both languages. */
export interface ChatbotBookingCheckbox {
  id: string;
  text: { en: string; de: string };
  required: boolean;
}

/**
 * The inline booking of a chatbot (`config.booking`): the linked meeting type the chat books
 * through `listBookingSlots`, `reserveBookingSlot` and `confirmBooking`. Null when the chatbot
 * offers no inline booking.
 */
export interface ChatbotPublicBooking {
  meetingTypeId: string;
  calendarId: string | null;
  name: string;
  description: string | null;
  durationMinutes: number;
  /** IANA time zone of the meeting type; the visitor picks slots in their own. */
  timezone: string;
  locationType: ChatbotMeetingLocationType | null;
  bookingPhoneField: ChatbotBookingPhoneField | null;
  customBookingCheckboxes: ChatbotBookingCheckbox[];
  /** Days ahead the visitor may book; null without a limit. */
  previewDays: number | null;
  privacyPolicyUrl: string | null;
}

/** Guest details the chat already collected; the booking form starts with them. */
export interface ChatbotBookingPrefill {
  firstName?: string | undefined;
  lastName?: string | undefined;
  email?: string | undefined;
  phoneNumber?: string | undefined;
}

export interface ChatbotBookingOfferAction {
  type: 'booking_offer';
  meetingTypeId: string;
  prefill: ChatbotBookingPrefill;
}

export interface ChatbotBookingConfirmedAction {
  type: 'booking_confirmed';
  meetingId: string;
  meetingName: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  locationType: ChatbotMeetingLocationType | null;
}

/** The inline action of an assistant message: render the booking widget, or the booking receipt. */
export type ChatbotMessageAction = ChatbotBookingOfferAction | ChatbotBookingConfirmedAction;

/** A bookable slot start (RFC 3339 UTC); it ends `durationMinutes` later. */
export interface ChatbotBookingSlot {
  startsAt: string;
  seatsAvailable: number | null;
}

export interface ChatbotBookingSlotPage {
  items: ChatbotBookingSlot[];
  nextCursor: string | null;
}

export interface ChatbotBookingSlotSummary {
  date: string;
  timezone: string;
  slotCount: number;
  /** A connected calendar could not be read, so some times offer no slots. */
  degraded: boolean;
  externalCalendarAvailability: 'available' | 'degraded' | 'not_required';
}

/** A slot hold; its id confirms the booking. */
export interface ChatbotBookingReservation {
  id: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: string;
  expiresAt: string | null;
}

export interface ChatbotBookingGuest {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string | undefined;
}

export interface ChatbotBookingCheckboxAnswer {
  id: string;
  checked: boolean;
  required: boolean;
  text: { en: string; de: string };
}

export interface ChatbotBookingResult {
  threadId: string;
  meetingId: string;
  clientId: ChatbotClientId | null;
  assistantMessageId: string;
  response: string;
  action: ChatbotBookingConfirmedAction;
  trace?: Record<string, unknown> | undefined;
}

const phoneFields: readonly ChatbotBookingPhoneField[] = ['required', 'optional', 'hidden'];
const locationTypes: readonly ChatbotMeetingLocationType[] = [
  'physical',
  'phone',
  'google_meet',
  'microsoft_teams',
  'fahrplan',
  'custom_link',
  'moreflow_room',
];

function locationType(value: unknown): ChatbotMeetingLocationType | null {
  return locationTypes.find((entry) => entry === value) ?? null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function prefill(value: unknown): ChatbotBookingPrefill {
  const record = isRecord(value) ? value : {};
  const result: ChatbotBookingPrefill = {};
  for (const key of ['firstName', 'lastName', 'email', 'phoneNumber'] as const) {
    const entry = stringValue(record[key]);
    if (entry) result[key] = entry;
  }
  return result;
}

/** The typed inline action of a message, or null when it has none or an unknown one. */
export function chatbotMessageAction(value: unknown): ChatbotMessageAction | null {
  if (!isRecord(value)) return null;
  if (value.type === 'booking_offer') {
    const meetingTypeId = stringValue(value.meetingTypeId);
    return meetingTypeId ? { type: 'booking_offer', meetingTypeId, prefill: prefill(value.prefill) } : null;
  }
  if (value.type === 'booking_confirmed') {
    const meetingId = stringValue(value.meetingId);
    const startsAt = stringValue(value.startsAt);
    const endsAt = stringValue(value.endsAt);
    if (!meetingId || !startsAt || !endsAt) return null;
    return {
      type: 'booking_confirmed',
      meetingId,
      meetingName: stringValue(value.meetingName) ?? '',
      startsAt,
      endsAt,
      timezone: stringValue(value.timezone) ?? 'UTC',
      locationType: locationType(value.locationType),
    };
  }
  return null;
}

/** The typed inline booking of a public config, or null when the chatbot offers none. */
export function normalizeChatbotPublicBooking(value: unknown): ChatbotPublicBooking | null {
  if (!isRecord(value)) return null;
  const meetingTypeId = stringValue(value.meetingTypeId);
  const durationMinutes = numberOrNull(value.durationMinutes);
  if (!meetingTypeId || !durationMinutes) return null;
  const checkboxes = Array.isArray(value.customBookingCheckboxes) ? value.customBookingCheckboxes : [];
  return {
    meetingTypeId,
    calendarId: stringValue(value.calendarId) ?? null,
    name: stringValue(value.name) ?? '',
    description: stringValue(value.description) ?? null,
    durationMinutes,
    timezone: stringValue(value.timezone) ?? 'UTC',
    locationType: locationType(value.locationType),
    bookingPhoneField: phoneFields.find((entry) => entry === value.bookingPhoneField) ?? null,
    customBookingCheckboxes: checkboxes.filter(isRecord).flatMap((checkbox) => {
      const id = stringValue(checkbox.id);
      const text = isRecord(checkbox.text) ? checkbox.text : {};
      const en = stringValue(text.en);
      const de = stringValue(text.de);
      return id && en && de ? [{ id, text: { en, de }, required: checkbox.required === true }] : [];
    }),
    previewDays: numberOrNull(value.previewDays),
    privacyPolicyUrl: stringValue(value.privacyPolicyUrl) ?? null,
  };
}

/**
 * The phone field the booking form shows: a phone-call meeting always requires the number, and a
 * meeting type without the setting asks for it as required (the scheduling default).
 */
export function chatbotBookingPhoneField(
  booking: Pick<ChatbotPublicBooking, 'bookingPhoneField' | 'locationType'>
): ChatbotBookingPhoneField {
  if (booking.locationType === 'phone') return 'required';
  return booking.bookingPhoneField ?? 'required';
}

/** The slot end: its start plus the meeting duration. */
export function chatbotBookingSlotEnd(startsAt: string, durationMinutes: number): string {
  return new Date(Date.parse(startsAt) + durationMinutes * 60_000).toISOString();
}

export function asBookingSlotPage(value: unknown): ChatbotBookingSlotPage {
  const record = isRecord(value) ? value : {};
  const items = Array.isArray(record.items)
    ? record.items.filter(isRecord).flatMap((item) => {
        const startsAt = stringValue(item.startsAt);
        return startsAt ? [{ startsAt, seatsAvailable: numberOrNull(item.seatsAvailable) }] : [];
      })
    : [];
  return { items, nextCursor: stringValue(record.nextCursor) ?? null };
}

export function asBookingSlotSummary(value: unknown): ChatbotBookingSlotSummary {
  const record = isRecord(value) ? value : {};
  const availability = record.externalCalendarAvailability;
  return {
    date: stringValue(record.date) ?? '',
    timezone: stringValue(record.timezone) ?? 'UTC',
    slotCount: numberOrNull(record.slotCount) ?? 0,
    degraded: record.degraded === true,
    externalCalendarAvailability:
      availability === 'available' || availability === 'degraded' ? availability : 'not_required',
  };
}

export function asBookingReservation(value: unknown): ChatbotBookingReservation {
  const record = isRecord(value) ? value : {};
  return {
    id: stringValue(record.id) ?? '',
    startsAt: stringValue(record.startsAt) ?? '',
    endsAt: stringValue(record.endsAt) ?? '',
    timezone: stringValue(record.timezone) ?? 'UTC',
    status: stringValue(record.status) ?? 'held',
    expiresAt: stringValue(record.expiresAt) ?? null,
  };
}

/** A send result with its inline action typed; an unknown action reads as none. */
export function asSendResult(value: unknown): ChatbotSendResult {
  return isRecord(value) ? { ...value, action: chatbotMessageAction(value.action) } : {};
}
