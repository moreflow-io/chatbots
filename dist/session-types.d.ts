import type { ChatbotBookingRequestOptions, ChatbotConfirmBookingInput } from './booking-transport';
import type { ChatbotBookingResult } from './booking-types';
import type { ChatbotLeadConsentPurpose, ChatbotLeadConsentRequest } from './consent';
import type { describeChatbotError } from './error-messages';
import type { ChatbotMessage, ChatbotMessageRating, ChatbotPublicConfig, ChatbotSendResult } from './public-types';
export interface ChatbotSessionOptions {
    locale?: 'de' | 'en' | undefined;
    /** German form of address; defaults to the chatbot's `settings.addressForm`. */
    formality?: 'formal' | 'informal' | undefined;
    pageSize?: number | undefined;
    /** Start explicitly with start(); useful for framework effect lifecycles. */
    autoStart?: boolean | undefined;
}
export type ChatbotSessionStatus = 'loading' | 'consent' | 'ready' | 'sending' | 'error';
export type ChatbotSessionError = ReturnType<typeof describeChatbotError>;
export type ChatbotSessionMessage = ChatbotMessage & {
    pending: boolean;
    failed: boolean;
    /** Stable across retries, including a lost first-thread response. */
    clientMessageId?: string | undefined;
};
export interface ChatbotSessionConsent {
    requests: readonly ChatbotLeadConsentRequest[];
    decisions: Readonly<Partial<Record<ChatbotLeadConsentPurpose, boolean | null>>>;
    needed: boolean;
    missing: readonly ChatbotLeadConsentRequest[];
    confirmed: boolean;
}
export interface ChatbotSessionSnapshot {
    status: ChatbotSessionStatus;
    config: ChatbotPublicConfig | null;
    messages: readonly ChatbotSessionMessage[];
    ratings: Readonly<Record<string, 'up' | 'down'>>;
    pendingRatings: Readonly<Record<string, boolean>>;
    consent: ChatbotSessionConsent;
    error: ChatbotSessionError | null;
    hasMore: boolean;
    loadingMore: boolean;
}
export type ChatbotSessionSendOutcome = {
    status: 'sent';
    result: ChatbotSendResult;
} | {
    status: 'consent_required';
    restoreText: string;
} | {
    status: 'error';
    error: ChatbotSessionError;
} | {
    status: 'aborted' | 'ignored';
};
export type ChatbotSessionBookingOutcome = {
    status: 'booked';
    result: ChatbotBookingResult;
} | {
    status: 'error';
    error: ChatbotSessionError;
} | {
    status: 'aborted' | 'ignored';
};
export type ChatbotSessionRatingOutcome = {
    status: 'rated';
    rating: ChatbotMessageRating;
} | {
    status: 'error';
    error: ChatbotSessionError;
} | {
    status: 'aborted' | 'ignored';
};
export interface ChatbotSession {
    getSnapshot(): ChatbotSessionSnapshot;
    subscribe(listener: () => void): () => void;
    /** Settles after initial config/history load, with errors in the snapshot. */
    readonly ready: Promise<void>;
    start(): Promise<void>;
    send(text: string): Promise<ChatbotSessionSendOutcome>;
    retry(messageId: ChatbotMessageRating['messageId']): Promise<ChatbotSessionSendOutcome>;
    reset(): void;
    loadMore(): Promise<void>;
    /**
     * Books a held slot in the current thread. On success the receipt message (`action.type` is
     * `booking_confirmed`) is added to `messages`; errors are returned, never thrown.
     */
    confirmBooking(input: ChatbotConfirmBookingInput, options?: ChatbotBookingRequestOptions): Promise<ChatbotSessionBookingOutcome>;
    /**
     * Toggles a thumbs-up/down rating on a persisted assistant message. Clicking the active rating
     * clears it (`null`); errors revert optimistic state and are returned, never thrown.
     */
    rateMessage(messageId: ChatbotMessageRating['messageId'], rating: 'up' | 'down'): Promise<ChatbotSessionRatingOutcome>;
    consent: {
        setDecision(purpose: ChatbotLeadConsentPurpose, granted: boolean | null): void;
        acceptAll(): void;
        confirm(): boolean;
    };
    /** Emits `widget_opened` once per session for top-of-funnel tracking. Never throws. */
    trackWidgetOpened(): Promise<boolean>;
    /** Cancels requests, preserving identity/history; start() resumes an unfinished load. */
    dispose(): void;
}
