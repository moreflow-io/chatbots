import type { ChatbotBookingResult } from './booking-types';
import type { ChatbotConfirmBookingInput, ChatbotBookingRequestOptions } from './booking-transport';
import type { ChatbotClient } from './index';
import type { ChatbotSessionBookingOutcome, ChatbotSessionMessage, ChatbotSessionError } from './session-types';

/**
 * The session messages after a booking confirmed: the persisted receipt message is appended once
 * (a replayed booking returns the same message id), so the thread shows the receipt instead of an
 * active slot picker, exactly as a reload of the history does.
 */
export function messagesWithBookingReceipt(
  messages: readonly ChatbotSessionMessage[],
  result: ChatbotBookingResult
): ChatbotSessionMessage[] {
  const receipt: ChatbotSessionMessage = {
    id: result.assistantMessageId || `booking-${result.meetingId}`,
    role: 'assistant',
    text: result.response,
    status: 'sent',
    action: result.action,
    pending: false,
    failed: false,
  };
  return messages.some((message) => message.id === receipt.id)
    ? messages.map((message) => (message.id === receipt.id ? receipt : message))
    : [...messages, receipt];
}

/** Confirms a held slot through the client and reports the outcome without throwing. */
export async function confirmSessionBooking(
  client: ChatbotClient,
  input: ChatbotConfirmBookingInput,
  options: ChatbotBookingRequestOptions,
  describe: (error: unknown) => ChatbotSessionError
): Promise<ChatbotSessionBookingOutcome> {
  try {
    return { status: 'booked', result: await client.confirmBooking(input, options) };
  } catch (error) {
    if (options.signal?.aborted) return { status: 'aborted' };
    return { status: 'error', error: describe(error) };
  }
}
