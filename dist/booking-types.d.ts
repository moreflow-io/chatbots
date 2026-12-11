import type { ChatbotClientId } from './index';
import type { ChatbotSendResult } from './public-types';
/** How the booking form asks for the guest's phone number. */
export type ChatbotBookingPhoneField = 'required' | 'optional' | 'hidden';
/** Where a booked meeting takes place. */
export type ChatbotMeetingLocationType = 'physical' | 'phone' | 'google_meet' | 'microsoft_teams' | 'fahrplan' | 'custom_link' | 'moreflow_room';
/** A checkbox the meeting type asks the guest to tick, worded in both languages. */
export interface ChatbotBookingCheckbox {
    id: string;
    text: {
        en: string;
        de: string;
    };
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
    text: {
        en: string;
        de: string;
    };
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
/** The typed inline action of a message, or null when it has none or an unknown one. */
export declare function chatbotMessageAction(value: unknown): ChatbotMessageAction | null;
/** The typed inline booking of a public config, or null when the chatbot offers none. */
export declare function normalizeChatbotPublicBooking(value: unknown): ChatbotPublicBooking | null;
/**
 * The phone field the booking form shows: a phone-call meeting always requires the number, and a
 * meeting type without the setting asks for it as required (the scheduling default).
 */
export declare function chatbotBookingPhoneField(booking: Pick<ChatbotPublicBooking, 'bookingPhoneField' | 'locationType'>): ChatbotBookingPhoneField;
/** The slot end: its start plus the meeting duration. */
export declare function chatbotBookingSlotEnd(startsAt: string, durationMinutes: number): string;
export declare function asBookingSlotPage(value: unknown): ChatbotBookingSlotPage;
export declare function asBookingSlotSummary(value: unknown): ChatbotBookingSlotSummary;
export declare function asBookingReservation(value: unknown): ChatbotBookingReservation;
/** A send result with its inline action typed; an unknown action reads as none. */
export declare function asSendResult(value: unknown): ChatbotSendResult;
