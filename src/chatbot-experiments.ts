import {
  createExperimentRegistry,
  experimentFromResponse,
  mergeExperimentVariants,
  type PageExperimentAssignment,
  pageVisitorKey,
  trackPageExposure,
} from '@moreflow/sdk-internal/page-experiments';

/**
 * The chatbot experiment of the current page view (docs/growth-loop.md Phase 2, docs/website-analytics.md §7.3):
 * the server assigns the visitor to a variant of the opener, the shared page-experiment helpers keep the
 * assignment in memory for the page view, record the exposure through the served tracker once, and the
 * client sends the variant with the visitor's messages.
 */

export type ChatbotPageExperiment = PageExperimentAssignment;

/** The page view's visitor key, sent with every public config read. Undefined on a server. */
export const chatbotPageVisitorKey: () => string | undefined = pageVisitorKey;

const chatbotExperiments = createExperimentRegistry();

/** Keeps the assignment of a chatbot for the page view; null (no experiment) forgets it. */
export function rememberChatbotExperiment(chatbotId: string, experiment: ChatbotPageExperiment | null): void {
  chatbotExperiments.remember(chatbotId, experiment);
}

export function chatbotExperimentFor(chatbotId: string): ChatbotPageExperiment | undefined {
  return chatbotExperiments.get(chatbotId);
}

/** Reads the `experiment` of a public config response; anything that is not `{ key, variant }` strings is no assignment. */
export const experimentFromChatbotConfig: (value: unknown) => ChatbotPageExperiment | null = experimentFromResponse;

/** Records the exposure through the served tracker, once per page view and variant. Never throws. */
export function trackChatbotExposure(chatbotId: string, experiment: ChatbotPageExperiment): void {
  trackPageExposure(`chatbot:${chatbotId}`, experiment);
}

/** The page's assignments for a message: the chatbot's own first, then the tracker's; one entry per experiment key. */
export const mergeChatbotExperimentVariants = mergeExperimentVariants;
