import { describe, expect, it, vi } from 'vitest';
import { normalizeChatbotConfig } from './config';
import type { ChatbotClient } from './index';
import type { ChatbotPublicConfig } from './public-types';
import { createChatbotSession } from './session';

function publicConfig(embedSettings: ChatbotPublicConfig['embedSettings'] = {}): ChatbotPublicConfig {
  return {
    id: 'bot_1',
    name: 'Test Bot',
    mode: 'chat',
    settings: { addressForm: 'formal' },
    embedSettings,
    leadFields: [],
    funnelSettings: {},
    supportSettings: {},
    leadConsent: [],
    booking: null,
  };
}

function createFakeClient(options: {
  threadId?: string | null;
  embedSettings?: ChatbotPublicConfig['embedSettings'];
  initialRatings?: Array<{ messageId: string; rating: 'up' | 'down' | null }>;
  setRating?: ChatbotClient['setMessageRating'];
}) {
  let threadId: string | null = options.threadId ?? 'thread_1';
  const listMessageRatings = vi.fn().mockResolvedValue({
    ratings: (options.initialRatings ?? []).map((item) => ({
      chatbotId: 'bot_1',
      threadId: threadId ?? 'thread_1',
      visitorId: 'vis_1',
      ...item,
    })),
  });
  const setMessageRating =
    options.setRating ??
    vi.fn(async ({ messageId, rating }: { messageId: string; rating: 'up' | 'down' | null }) => ({
      rating: {
        chatbotId: 'bot_1',
        threadId: threadId ?? 'thread_1',
        messageId,
        visitorId: 'vis_1',
        rating,
      },
    }));

  const client = {
    loadConfig: vi.fn().mockResolvedValue(publicConfig(options.embedSettings)),
    listMessages: vi.fn().mockResolvedValue({
      items: [{ id: 'msg_1', role: 'assistant', text: 'Hallo!' }],
      hasMore: false,
    }),
    listMessageRatings,
    setMessageRating,
    getThreadId: () => threadId,
    reset: vi.fn(() => {
      threadId = null;
    }),
    trackWidgetOpened: vi.fn().mockResolvedValue(true),
  } as unknown as ChatbotClient;

  return { client, listMessageRatings, setMessageRating };
}

describe('createChatbotSession message ratings', () => {
  it('loads persisted ratings on start and toggles them via rateMessage', async () => {
    const { client, listMessageRatings, setMessageRating } = createFakeClient({
      initialRatings: [{ messageId: 'msg_1', rating: 'up' }],
    });
    const session = createChatbotSession(client);
    await session.ready;

    expect(listMessageRatings).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot().ratings).toEqual({ msg_1: 'up' });

    const clearOutcome = await session.rateMessage('msg_1', 'up');
    expect(clearOutcome.status).toBe('rated');
    expect(setMessageRating).toHaveBeenCalledWith({ messageId: 'msg_1', rating: null });
    expect(session.getSnapshot().ratings).toEqual({});

    const downOutcome = await session.rateMessage('msg_1', 'down');
    expect(downOutcome.status).toBe('rated');
    expect(session.getSnapshot().ratings).toEqual({ msg_1: 'down' });

    session.reset();
    expect(session.getSnapshot().ratings).toEqual({});
  });

  it('reverts optimistic rating when setMessageRating fails', async () => {
    const { client } = createFakeClient({
      initialRatings: [{ messageId: 'msg_1', rating: 'up' }],
      setRating: vi.fn().mockRejectedValue(new Error('network error')),
    });
    const session = createChatbotSession(client);
    await session.ready;

    const outcome = await session.rateMessage('msg_1', 'down');
    expect(outcome.status).toBe('error');
    expect(session.getSnapshot().ratings).toEqual({ msg_1: 'up' });
    expect(session.getSnapshot().pendingRatings).toEqual({});
  });

  it('keeps a reset thread empty when the previous rating list fails late', async () => {
    const { client, listMessageRatings } = createFakeClient({});
    const pending = Promise.withResolvers<never>();
    listMessageRatings.mockReturnValueOnce(pending.promise);
    const session = createChatbotSession(client);
    const load = session.ready;
    await vi.waitFor(() => expect(listMessageRatings).toHaveBeenCalledOnce());
    session.reset();
    pending.reject(new Error('network error'));
    await load;
    expect(session.getSnapshot().messages.map((message) => message.id)).toEqual(['welcome']);
  });

  it('rolls back pending ratings on dispose and accepts another vote after restart', async () => {
    const pending = Promise.withResolvers<never>();
    const { client, setMessageRating } = createFakeClient({ initialRatings: [{ messageId: 'msg_1', rating: 'up' }] });
    const session = createChatbotSession(client);
    await session.ready;
    vi.mocked(setMessageRating).mockReturnValueOnce(pending.promise);
    const vote = session.rateMessage('msg_1', 'down');
    session.dispose();
    expect(session.getSnapshot()).toMatchObject({ ratings: { msg_1: 'up' }, pendingRatings: {} });
    await session.start();
    expect((await session.rateMessage('msg_1', 'down')).status).toBe('rated');
    pending.reject(new Error('late failure'));
    expect(await vote).toEqual({ status: 'aborted' });
    expect(session.getSnapshot().ratings).toEqual({ msg_1: 'down' });
  });

  it('skips ratings when embedSettings.messageRatingsEnabled is false', async () => {
    const { client, listMessageRatings, setMessageRating } = createFakeClient({
      embedSettings: { messageRatingsEnabled: false },
      initialRatings: [{ messageId: 'msg_1', rating: 'up' }],
    });
    const session = createChatbotSession(client);
    await session.ready;

    expect(listMessageRatings).not.toHaveBeenCalled();
    expect(session.getSnapshot().ratings).toEqual({});
    const outcome = await session.rateMessage('msg_1', 'up');
    expect(outcome).toEqual({ status: 'ignored' });
    expect(setMessageRating).not.toHaveBeenCalled();
  });

  it('ignores rateMessage before config has loaded', async () => {
    const { client, setMessageRating } = createFakeClient({
      embedSettings: { messageRatingsEnabled: false },
    });
    const session = createChatbotSession(client, { autoStart: false });

    const outcome = await session.rateMessage('msg_1', 'up');
    expect(outcome).toEqual({ status: 'ignored' });
    expect(setMessageRating).not.toHaveBeenCalled();
  });

  it('preserves explicit false, true, and omitted messageRatingsEnabled in normalizeChatbotConfig', () => {
    expect(
      normalizeChatbotConfig({
        id: 'bot_1',
        name: 'Bot',
        mode: 'chat',
        embed_settings: { message_ratings_enabled: false },
      }).embedSettings.messageRatingsEnabled
    ).toBe(false);
    expect(
      normalizeChatbotConfig({ id: 'bot_1', name: 'Bot', mode: 'chat', embedSettings: { messageRatingsEnabled: true } })
        .embedSettings.messageRatingsEnabled
    ).toBe(true);
    expect(
      normalizeChatbotConfig({ id: 'bot_1', name: 'Bot', mode: 'chat', embedSettings: {} }).embedSettings
        .messageRatingsEnabled
    ).toBeUndefined();
  });
});
