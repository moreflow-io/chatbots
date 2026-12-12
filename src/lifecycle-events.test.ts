import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chatbotOperationIds,
  chatbotVisitorStorageKey,
  createChatbotClient,
  createChatbotSession,
  createMemoryStorage,
} from './index';

const chatbotId = '3f1a9c02-5b6d-4e71-9c8a-2d4f6b8e0a13';

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('@moreflow/chatbots top-of-funnel lifecycle events', () => {
  it('emits widget_loaded, widget_opened, and first_message_sent without visitorId or storage writes when no consent is given', async () => {
    vi.stubGlobal('window', {});
    const storage = createMemoryStorage();
    const tracked: Array<Record<string, unknown>> = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      if (url.endsWith(`/operations/${chatbotOperationIds.eventsTrack}`)) {
        tracked.push(body);
        return jsonResponse({ recorded: true });
      }
      if (url.endsWith(`/operations/${chatbotOperationIds.getPublic}`)) {
        return jsonResponse({
          chatbot: {
            id: chatbotId,
            name: 'Support',
            mode: 'chat',
            settings: {},
            embedSettings: {},
            leadFields: [],
            leadConsent: [],
          },
          experiment: { key: 'opener-test', variant: 'variant-b' },
        });
      }
      return jsonResponse({ threadId: 'thread-1', response: 'Hello!' });
    });

    const client = createChatbotClient({
      chatbotId,
      storage,
      baseUrl: 'https://api.moreflow.test',
      lifecycleTracking: true,
      fetchImpl,
    });

    await client.loadConfig();
    await Promise.resolve();
    expect(storage.getItem(chatbotVisitorStorageKey(chatbotId))).toBeNull();

    const opened = await client.trackWidgetOpened();
    expect(opened).toBe(true);
    // Deduplicated per session: second open does not fire another request.
    const openedAgain = await client.trackWidgetOpened();
    expect(openedAgain).toBe(false);
    expect(storage.getItem(chatbotVisitorStorageKey(chatbotId))).toBeNull();

    await client.send({ message: 'Hi there' });
    await Promise.resolve();
    await client.send({ message: 'Follow-up message' });
    await Promise.resolve();

    expect(tracked).toHaveLength(3);
    expect(tracked.map((event) => event.eventType)).toEqual(['widget_loaded', 'widget_opened', 'first_message_sent']);
    const sessionKey = tracked[0]?.sessionKey;
    expect(typeof sessionKey).toBe('string');
    for (const event of tracked) {
      expect(event.chatbotId).toBe(chatbotId);
      expect(event.sessionKey).toBe(sessionKey);
      expect(event.visitorId).toBeUndefined();
      expect(event.experimentKey).toBe('opener-test');
      expect(event.experimentVariant).toBe('variant-b');
    }
  });

  it('attaches visitorId when acquisitionTracking consent is granted and resets session on forgetVisitor', async () => {
    const storage = createMemoryStorage();
    const tracked: Array<Record<string, unknown>> = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      if (url.endsWith(`/operations/${chatbotOperationIds.eventsTrack}`)) {
        tracked.push(body);
        return jsonResponse({ recorded: true });
      }
      return jsonResponse({
        chatbot: {
          id: chatbotId,
          name: 'Support',
          mode: 'chat',
          settings: {},
          embedSettings: {},
          leadFields: [],
          leadConsent: [],
        },
      });
    });

    const client = createChatbotClient({
      chatbotId,
      storage,
      baseUrl: 'https://api.moreflow.test',
      acquisitionTracking: true,
      lifecycleTracking: true,
      fetchImpl,
    });

    const firstVisitorId = client.visitorId;
    await client.trackWidgetOpened();
    expect(tracked).toHaveLength(1);
    expect(tracked[0]?.visitorId).toBe(firstVisitorId);

    const firstSessionKey = tracked[0]?.sessionKey;
    client.forgetVisitor();
    await client.trackWidgetOpened();
    expect(tracked).toHaveLength(2);
    expect(tracked[1]?.sessionKey).not.toBe(firstSessionKey);
    expect(tracked[1]?.visitorId).not.toBe(firstVisitorId);
  });

  it('swallows tracking errors without breaking anonymous chat flow and exposes trackWidgetOpened on session', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith(`/operations/${chatbotOperationIds.eventsTrack}`)) {
        throw new Error('network down');
      }
      return jsonResponse({
        chatbot: {
          id: chatbotId,
          name: 'Support',
          mode: 'chat',
          settings: {},
          embedSettings: {},
          leadFields: [],
          leadConsent: [],
        },
      });
    });

    const client = createChatbotClient({
      chatbotId,
      storage: createMemoryStorage(),
      baseUrl: 'https://api.moreflow.test',
      lifecycleTracking: true,
      fetchImpl,
    });
    const session = createChatbotSession(client);
    await session.ready;
    expect(session.getSnapshot().status).toBe('ready');
    await expect(session.trackWidgetOpened()).resolves.toBe(false);
  });
});
