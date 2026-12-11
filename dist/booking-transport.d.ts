import { type ChatbotBookingCheckboxAnswer, type ChatbotBookingGuest, type ChatbotBookingReservation, type ChatbotBookingResult, type ChatbotBookingSlotPage, type ChatbotBookingSlotSummary } from './booking-types';
import type { ChatbotRequestOptions, CreateChatbotOperationTransportOptions } from './index';
export declare const chatbotBookingOperationIds: {
    readonly meetingTypeGet: 'meetings.public.types.get';
    readonly slotsList: 'meetings.public.slots.list';
    readonly slotSummaryGet: 'meetings.public.slots.summary.get';
    readonly reservationCreate: 'meetings.public.reservations.create';
};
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
    getSlotSummary(input: Omit<ChatbotBookingSlotQuery, 'cursor' | 'limit'>, options?: ChatbotRequestOptions): Promise<ChatbotBookingSlotSummary>;
    reserveSlot(input: ChatbotReserveBookingSlotInput, options?: ChatbotBookingRequestOptions): Promise<ChatbotBookingReservation>;
    confirm(input: ChatbotConfirmBookingInput & {
        chatbotId: string;
        threadId: string;
        visitorId: string;
    }, options?: ChatbotBookingRequestOptions): Promise<ChatbotBookingResult>;
}
/**
 * The inline booking calls of a chatbot: live slots and the slot hold through the public scheduling
 * operations, the confirmation through the chatbot's own booking route. Mutations carry an
 * Idempotency-Key and answer a bot challenge the same way messages do.
 */
export declare function createChatbotBookingTransport(options?: CreateChatbotOperationTransportOptions): ChatbotBookingTransport;
