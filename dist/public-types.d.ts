import type { ChatbotMessageAction, ChatbotPublicBooking } from './booking-types';
import type { ChatbotMessageRole, ChatbotPublicEmbedSettings, ChatbotPublicImageFields, ChatbotPublicSettings } from './config.generated';
import type { ChatbotLeadConsentRequest } from './consent';
import type { CanonicalChatbotRecord, ChatbotAccountId, ChatbotClientId, ChatbotWireId } from './index';
export type { ChatbotMessageRole, ChatbotPublicEmbedSettings, ChatbotPublicSettings } from './config.generated';
export type ChatbotPublicConfig = CanonicalChatbotRecord & {
    id: string;
    name: string;
    mode: string;
    accountId?: ChatbotAccountId | undefined;
    description?: string | undefined;
    settings: ChatbotPublicSettings;
    embedSettings: ChatbotPublicEmbedSettings;
    leadFields: CanonicalChatbotRecord[];
    funnelSettings: CanonicalChatbotRecord;
    supportSettings: CanonicalChatbotRecord;
    avatarStorageId?: string | undefined;
    avatarUrl?: ChatbotPublicImageFields['avatarUrl'] | undefined;
    companyLogoUrl?: ChatbotPublicImageFields['companyLogoUrl'] | undefined;
    /** The lead consent purposes the chatbot asks for; empty when it asks for none. */
    leadConsent: ChatbotLeadConsentRequest[];
    /** Quick reply buttons of the opener under the assigned experiment variant; absent without one. */
    quickReplies?: string[] | undefined;
    /** The inline meeting booking the chat can offer; null when it offers none. */
    booking: ChatbotPublicBooking | null;
};
export interface ChatbotPublicConfigResponse {
    chatbot: ChatbotPublicConfig;
    /** The chatbot experiment and variant the visitor is assigned to (a visitorKey was sent); null without one. */
    experiment?: {
        key: string;
        variant: string;
    } | null | undefined;
    trace?: Record<string, unknown> | undefined;
}
export interface ChatbotMessage {
    /** Server message key, distinct from account and client IDs in the public SDK. */
    id: ChatbotWireId<'message'>;
    role: ChatbotMessageRole;
    text: string;
    status?: string | undefined;
    createdAt?: string | undefined;
    updatedAt?: string | undefined;
    /** The inline action of an assistant message (booking offer or receipt); null without one. */
    action?: ChatbotMessageAction | null | undefined;
    [key: string]: unknown;
}
export interface ChatbotMessagesPage {
    items: ChatbotMessage[];
    hasMore: boolean;
    nextCursor?: string | undefined;
    trace?: Record<string, unknown> | undefined;
}
export interface ChatbotMessageRating {
    chatbotId: string;
    threadId: string;
    messageId: ChatbotMessage['id'];
    visitorId: string;
    rating: 'up' | 'down' | null;
    createdAt?: string | undefined;
    updatedAt?: string | undefined;
    [key: string]: unknown;
}
export interface ChatbotSendResult {
    threadId?: string | undefined;
    response?: string | undefined;
    assistantMessageId?: string | undefined;
    conversationId?: string | undefined;
    success?: boolean | undefined;
    clientCreated?: boolean | undefined;
    clientId?: ChatbotClientId | undefined;
    /** The inline action of the reply (booking offer or receipt); null without one. */
    action?: ChatbotMessageAction | null | undefined;
    [key: string]: unknown;
}
