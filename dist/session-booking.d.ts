import type { ChatbotBookingResult } from './booking-types';
import type { ChatbotConfirmBookingInput, ChatbotBookingRequestOptions } from './booking-transport';
import type { ChatbotClient } from './index';
import type { ChatbotSessionBookingOutcome, ChatbotSessionMessage, ChatbotSessionError } from './session-types';
/**
 * The session messages after a booking confirmed: the persisted receipt message is appended once
 * (a replayed booking returns the same message id), so the thread shows the receipt instead of an
 * active slot picker, exactly as a reload of the history does.
 */
export declare function messagesWithBookingReceipt(messages: readonly ChatbotSessionMessage[], result: ChatbotBookingResult): ChatbotSessionMessage[];
/** Confirms a held slot through the client and reports the outcome without throwing. */
export declare function confirmSessionBooking(client: ChatbotClient, input: ChatbotConfirmBookingInput, options: ChatbotBookingRequestOptions, describe: (error: unknown) => ChatbotSessionError): Promise<ChatbotSessionBookingOutcome>;
