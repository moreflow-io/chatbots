import type { ChatbotClient } from './index';
import type { ChatbotMessageRating } from './public-types';
import type { ChatbotSessionError, ChatbotSessionRatingOutcome } from './session-types';

export type ChatbotSessionRatingValue = 'up' | 'down';

export function ratingsRecordFromList(
  ratings: readonly Pick<ChatbotMessageRating, 'messageId' | 'rating'>[]
): Readonly<Record<string, ChatbotSessionRatingValue>> {
  const next: Record<string, ChatbotSessionRatingValue> = {};
  for (const item of ratings) {
    if (item.rating === 'up' || item.rating === 'down') {
      next[item.messageId] = item.rating;
    }
  }
  return next;
}

export function withMessageRating(
  current: Readonly<Record<string, ChatbotSessionRatingValue>>,
  messageId: ChatbotMessageRating['messageId'],
  rating: ChatbotSessionRatingValue | null
): Readonly<Record<string, ChatbotSessionRatingValue>> {
  if (rating === null) {
    if (!(messageId in current)) return current;
    const { [messageId]: _removed, ...rest } = current;
    return rest;
  }
  return { ...current, [messageId]: rating };
}

export async function rateSessionMessage(params: {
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
}): Promise<ChatbotSessionRatingOutcome> {
  const { messageId, rating } = params;
  if (!messageId.trim() || !params.client.getThreadId() || params.getPendingRatings()[messageId]) {
    return { status: 'ignored' };
  }
  const previousRating = params.getRatings()[messageId] ?? null;
  const nextRating: ChatbotSessionRatingValue | null = previousRating === rating ? null : rating;
  params.updateRatings(withMessageRating(params.getRatings(), messageId, nextRating));
  params.updatePending({ ...params.getPendingRatings(), [messageId]: true });

  try {
    const result = await params.client.setMessageRating({ messageId, rating: nextRating });
    if (!params.isCurrent()) return { status: 'aborted' };
    params.confirmRating(result.rating.rating);
    params.updateRatings(withMessageRating(params.getRatings(), messageId, result.rating.rating));
    return { status: 'rated', rating: result.rating };
  } catch (error) {
    if (!params.isCurrent()) return { status: 'aborted' };
    params.updateRatings(withMessageRating(params.getRatings(), messageId, previousRating));
    return { status: 'error', error: params.describeError(error) };
  } finally {
    if (params.isCurrent()) {
      const { [messageId]: _done, ...rest } = params.getPendingRatings();
      params.updatePending(rest);
    }
  }
}
