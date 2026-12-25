import type { ChatbotClient } from './index';
import type { ChatbotMessageRating } from './public-types';
import type { ChatbotSessionError, ChatbotSessionRatingOutcome } from './session-types';
export type ChatbotSessionRatingValue = 'up' | 'down';
export declare function ratingsRecordFromList(ratings: readonly Pick<ChatbotMessageRating, 'messageId' | 'rating'>[]): Readonly<Record<string, ChatbotSessionRatingValue>>;
export declare function withMessageRating(current: Readonly<Record<string, ChatbotSessionRatingValue>>, messageId: ChatbotMessageRating['messageId'], rating: ChatbotSessionRatingValue | null): Readonly<Record<string, ChatbotSessionRatingValue>>;
export declare function rateSessionMessage(params: {
    client: ChatbotClient;
    messageId: ChatbotMessageRating['messageId'];
    rating: ChatbotSessionRatingValue;
    getRatings(): Readonly<Record<string, ChatbotSessionRatingValue>>;
    getPendingRatings(): Readonly<Record<string, boolean>>;
    updateRatings(ratings: Readonly<Record<string, ChatbotSessionRatingValue>>): void;
    confirmRating(value: ChatbotSessionRatingValue | null): void;
    updatePending(pendingRatings: Readonly<Record<string, boolean>>): void;
    isCurrent(): boolean;
    describeError(error: unknown): ChatbotSessionError;
}): Promise<ChatbotSessionRatingOutcome>;
