import {
  type ChatbotBookingResult,
  type ChatbotClient,
  type ChatbotMessage,
  type ChatbotMessageAction,
  type ChatbotPublicConfig,
  createChatbotClient,
} from '../index';
import { createEmbedAdsConsent, type EmbedAdsConsent } from './chatbot-sdk-ads-consent';
import { createEmbedBookingCard, createEmbedBookingReceipt, embedBookingStyles } from './chatbot-sdk-booking';
import { embedBookingCopy } from './chatbot-sdk-booking-copy';
import { type ChatbotSdkConfig, type ChatbotSdkOptions, createConfig, inferApiBaseUrl } from './chatbot-sdk-config';
import { createEmbedConsent, type EmbedConsent } from './chatbot-sdk-consent';
import { chatbotWidgetCopy, embedLanguage } from './chatbot-sdk-copy';

/**
 * MoreFlow Chatbot SDK UI entrypoint.
 *
 * This entry handles embed presentation and
 * commands. The headless client owns visitor identity, storage, API
 * transport, canonical config normalization, metadata, and thread adoption.
 */

type MessageRating = 'up' | 'down' | null;

interface UiMessage {
  id: string;
  role: 'assistant' | 'error' | 'visitor';
  text: string;
  pending: boolean;
  /** True only when `id` is the persisted chatbot message ID the server can rate. */
  persisted: boolean;
  /** Undefined until history loads or a visitor chooses a rating. Null means explicitly unrated. */
  rating: MessageRating | undefined;
  ratingPending: boolean;
  /** The persisted inline action: a booking offer renders the booking card, a confirmation its receipt. */
  action: ChatbotMessageAction | null;
}

interface InstanceElements {
  root?: HTMLDivElement;
  panel?: HTMLDivElement;
  messages?: HTMLDivElement;
  input?: HTMLTextAreaElement;
  send?: HTMLButtonElement;
  button?: HTMLButtonElement;
  teasers?: HTMLDivElement;
}

interface ChatbotInstance {
  chatbotId: string;
  config: ChatbotSdkConfig;
  client: ChatbotClient;
  chatbot: ChatbotPublicConfig | null;
  messages: UiMessage[];
  busy: boolean;
  isOpen: boolean;
  elements: InstanceElements;
  consent?: EmbedConsent | undefined;
  adsConsent: EmbedAdsConsent;
  teaserTimer?: number | undefined;
  /** Live booking cards by offer message id; they keep their state across message re-renders. */
  bookingCards: Map<string, HTMLElement>;
}

type ChatbotCommand = ['init', string, ChatbotSdkOptions?] | ['open' | 'close' | 'destroy', string];
type MfChatApi = ((command: ChatbotCommand[0], ...args: unknown[]) => void) & {
  q?: unknown[];
};

declare global {
  interface Window {
    mfChat?: MfChatApi | undefined;
    mfChatSDKLoaded?: boolean | undefined;
    MoreFlowChat?: string | undefined;
  }
}

const instances = new Map<string, ChatbotInstance>();
/** The latest `init` or `destroy` per chatbot; a config that loads for an older `init` is dropped. */
const latestInit = new Map<string, symbol>();
let ready = false;
let uiMessageSequence = 0;

const sdkScript = document.currentScript ?? document.getElementById('moreflow-chat-sdk');
const DEFAULT_API_BASE_URL = inferApiBaseUrl(sdkScript as HTMLScriptElement | null) ?? 'https://api.moreflow.io';

function log(config: ChatbotSdkConfig, ...args: unknown[]): void {
  if (config.debug) console.log('[MoreFlow Chat]', ...args);
}

function warn(...args: unknown[]): void {
  console.warn(...args);
}

function nextUiMessageId(): string {
  uiMessageSequence += 1;
  return `mf_ui_${uiMessageSequence}`;
}

function chatbotName(chatbot: ChatbotPublicConfig | null, config: ChatbotSdkConfig): string {
  return chatbot?.name || config.widgetText || 'Chat';
}

function chatbotWelcome(chatbot: ChatbotPublicConfig | null, config: ChatbotSdkConfig): string {
  const welcomeMessage = chatbot?.settings.welcomeMessage;
  return (
    config.welcomeMessage ||
    (typeof welcomeMessage === 'string' ? welcomeMessage : '') ||
    chatbotWidgetCopy(chatbot?.settings ?? null).welcomeMessage
  );
}

function effectivePrimaryColor(chatbot: ChatbotPublicConfig | null, config: ChatbotSdkConfig): string {
  const primaryColor = chatbot?.embedSettings.primaryColor;
  return config.primaryColor || (typeof primaryColor === 'string' ? primaryColor : '') || '#111827';
}

function injectStyles(): void {
  if (document.getElementById('moreflow-chatbot-sdk-styles')) return;
  const style = document.createElement('style');
  style.id = 'moreflow-chatbot-sdk-styles';
  style.textContent = `
    .mf-chat-root, .mf-chat-root * { box-sizing: border-box; }
    .mf-chat-root { --mf-chat-color: #111827; color: #111827; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
    .mf-chat-button { align-items: center; background: var(--mf-chat-color); border: 0; border-radius: 999px; bottom: 20px; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.28); color: #fff; cursor: pointer; display: flex; height: 60px; justify-content: center; padding: 0; position: fixed; transition: transform 160ms ease, box-shadow 160ms ease; width: 60px; z-index: 2147483000; }
    .mf-chat-button:hover { box-shadow: 0 14px 34px rgba(15, 23, 42, 0.34); transform: translateY(-1px) scale(1.03); }
    .mf-chat-button-left { left: 20px; }
    .mf-chat-quick-replies { display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 8px; }
    .mf-chat-quick-reply { background: #fff; border: 1px solid #d1d5db; border-radius: 12px; color: var(--mf-chat-color); cursor: pointer; font: inherit; font-size: 13px; padding: 6px 12px; text-align: left; }
    .mf-chat-quick-reply:focus-visible { outline: 2px solid var(--mf-chat-color); outline-offset: 2px; }
    .mf-chat-quick-reply:disabled { cursor: default; opacity: 0.5; }
    .mf-chat-button-right { right: 20px; }
    .mf-chat-panel { background: #fff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px; box-shadow: 0 12px 48px rgba(15, 23, 42, 0.16); display: flex; flex-direction: column; overflow: hidden; }
    .mf-chat-panel-widget { bottom: 92px; height: min(660px, calc(100dvh - 120px)); position: fixed; width: min(408px, calc(100vw - 40px)); z-index: 2147483001; }
    .mf-chat-panel-left { left: 20px; }
    .mf-chat-panel-right { right: 20px; }
    .mf-chat-panel-inline { height: 560px; min-height: 420px; width: 100%; }
    .mf-chat-hidden { display: none !important; }
    .mf-chat-header { align-items: center; background: var(--mf-chat-color); color: #fff; display: flex; gap: 12px; min-height: 60px; padding: 12px 14px 12px 16px; }
    .mf-chat-title { flex: 1; font-size: 15px; font-weight: 650; line-height: 1.2; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mf-chat-icon-button { align-items: center; background: rgba(255, 255, 255, 0.12); border: 0; border-radius: 10px; color: #fff; cursor: pointer; display: flex; height: 36px; justify-content: center; padding: 0; width: 36px; }
    .mf-chat-icon-button:hover { background: rgba(255, 255, 255, 0.2); }
    .mf-chat-messages { background: #fff; display: flex; flex: 1; flex-direction: column; gap: 14px; overflow-y: auto; overscroll-behavior: contain; padding: 20px 16px; }
    .mf-chat-message { border-radius: 16px; font-size: 14px; line-height: 1.55; max-width: 86%; overflow-wrap: anywhere; padding: 10px 12px; white-space: pre-wrap; }
    .mf-chat-message-assistant { align-self: flex-start; background: #f3f4f6; border-bottom-left-radius: 5px; color: #111827; }
    .mf-chat-message-visitor { align-self: flex-end; background: var(--mf-chat-color); border-bottom-right-radius: 5px; color: #fff; }
    .mf-chat-ratings { align-self: flex-start; display: flex; gap: 4px; margin-top: -4px; }
    .mf-chat-rating-button { align-items: center; background: transparent; border: 0; border-radius: 8px; color: #6b7280; cursor: pointer; display: flex; height: 28px; justify-content: center; padding: 0; width: 28px; }
    .mf-chat-rating-button:hover { background: #f1f5f9; color: #111827; }
    .mf-chat-rating-button:disabled { cursor: progress; opacity: 0.6; }
    .mf-chat-rating-button[aria-pressed="true"] { color: var(--mf-chat-color); }
    .mf-chat-rating-button svg { fill: none; }
    .mf-chat-rating-button[aria-pressed="true"] svg { fill: currentColor; }
    .mf-chat-message-error { align-self: center; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; max-width: 100%; }
    .mf-chat-composer { align-items: flex-end; background: #fff; border: 1px solid #d1d5db; border-radius: 16px; margin: 8px 12px 12px; display: flex; gap: 4px; padding: 5px; }
    .mf-chat-input { border: 0; background: transparent; min-width: 0; color: #111827; flex: 1; font: inherit; font-size: 16px; line-height: 1.35; max-height: 120px; min-height: 42px; outline: none; padding: 10px 12px; resize: none; }
    .mf-chat-composer:focus-within { border-color: var(--mf-chat-color); box-shadow: 0 0 0 3px rgba(17, 24, 39, 0.12); }
    .mf-chat-send { align-items: center; background: var(--mf-chat-color); border: 0; border-radius: 12px; color: #fff; cursor: pointer; display: flex; flex: 0 0 auto; font: inherit; font-size: 14px; font-weight: 650; height: 42px; justify-content: center; min-width: 66px; padding: 0 14px; }
    .mf-chat-send:disabled { cursor: not-allowed; opacity: 0.6; }
    .mf-chat-teasers { bottom: 94px; display: flex; flex-direction: column; gap: 10px; max-width: min(320px, calc(100vw - 32px)); position: fixed; z-index: 2147482999; }
    .mf-chat-teasers-left { left: 20px; }
    .mf-chat-teasers-right { right: 20px; }
    .mf-chat-teaser { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14); color: #111827; cursor: pointer; font-size: 14px; line-height: 1.4; padding: 10px 12px; }
    .mf-chat-teaser-close { align-self: flex-end; background: #fff; border: 1px solid #e5e7eb; border-radius: 999px; color: #4b5563; cursor: pointer; height: 28px; width: 28px; }
    @media (max-width: 640px) { .mf-chat-panel-widget { border-radius: 14px; bottom: 8px; height: calc(100dvh - 16px); left: 8px; right: 8px; top: 8px; width: auto; } .mf-chat-button { bottom: 16px; } .mf-chat-button-left { left: 16px; } .mf-chat-button-right { right: 16px; } }
  ${embedBookingStyles}
  `;
  document.head.appendChild(style);
}

function iconSvg(name: 'chat' | 'close' | 'reset' | 'thumbUp' | 'thumbDown'): string {
  if (name === 'thumbUp') {
    return '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  if (name === 'thumbDown') {
    return '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  if (name === 'close') {
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  }
  if (name === 'reset') {
    return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v6h6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  return '<svg width="27" height="27" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 13a6 6 0 0 1-6 6H7l-4 3V8a6 6 0 0 1 6-6h5a6 6 0 0 1 6 6v5a6 6 0 0 1-6 6Z" fill="currentColor"/><path d="M18.5 3.5v4M16.5 5.5h4" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>';
}

function createMessage(role: UiMessage['role'], text = '', id = nextUiMessageId()): UiMessage {
  return { id, role, text, pending: false, persisted: false, rating: undefined, ratingPending: false, action: null };
}

function ratingsEnabled(instance: ChatbotInstance): boolean {
  return instance.chatbot?.embedSettings.messageRatingsEnabled !== false;
}

function canRateMessage(message: UiMessage): boolean {
  return message.role === 'assistant' && message.persisted && !message.pending;
}

function messageText(record: ChatbotMessage): string {
  const content = record.content ?? record.response ?? record.text;
  return typeof content === 'string' ? content : '';
}

function appendMessage(instance: ChatbotInstance, message: UiMessage): void {
  instance.messages.push(message);
  renderMessages(instance);
}

function renderMessages(instance: ChatbotInstance): void {
  const list = instance.elements.messages;
  if (!list) return;
  list.innerHTML = '';
  if (instance.messages.length === 0) {
    instance.messages.push(createMessage('assistant', chatbotWelcome(instance.chatbot, instance.config)));
  }
  // A manual scan: the bundle targets ES2019 browsers, which lack findLastIndex.
  let lastReceipt = -1;
  instance.messages.forEach((message, index) => {
    if (message.action?.type === 'booking_confirmed') lastReceipt = index;
  });
  for (const [index, message] of instance.messages.entries()) {
    const bubble = document.createElement('div');
    bubble.className = `mf-chat-message ${
      message.role === 'visitor'
        ? 'mf-chat-message-visitor'
        : message.role === 'error'
          ? 'mf-chat-message-error'
          : 'mf-chat-message-assistant'
    }`;
    bubble.textContent = message.pending ? '...' : message.text;
    list.appendChild(bubble);
    const booking = bookingElement(instance, message, index < lastReceipt);
    if (booking) list.appendChild(booking);
    if (ratingsEnabled(instance) && canRateMessage(message)) list.appendChild(renderRatings(instance, message));
  }
  renderQuickReplies(instance, list);
  list.scrollTop = list.scrollHeight;
}

/** The booking card of an open offer (none once a later receipt exists) or the receipt of a confirmed booking. */
function bookingElement(instance: ChatbotInstance, message: UiMessage, superseded: boolean): HTMLElement | null {
  const action = message.action;
  if (!action) return null;
  const copy = embedBookingCopy(instance.chatbot?.settings);
  if (action.type === 'booking_confirmed') return createEmbedBookingReceipt(action, copy);
  const booking = instance.chatbot?.booking;
  if (!booking || superseded || action.meetingTypeId !== booking.meetingTypeId) return null;
  let card = instance.bookingCards.get(message.id);
  if (!card) {
    card = createEmbedBookingCard({
      client: instance.client,
      booking,
      offer: action,
      copy,
      onConfirmed: (result) => bookingConfirmed(instance, result),
    });
    instance.bookingCards.set(message.id, card);
  }
  return card;
}

/** Adds the persisted receipt message once; a replayed booking returns the same message id. */
function bookingConfirmed(instance: ChatbotInstance, result: ChatbotBookingResult): void {
  if (!instance.messages.some((message) => message.id === result.assistantMessageId)) {
    const receipt = createMessage('assistant', result.response, result.assistantMessageId || nextUiMessageId());
    receipt.persisted = Boolean(result.assistantMessageId);
    receipt.action = result.action;
    instance.messages.push(receipt);
  }
  renderMessages(instance);
}

/** The opener's quick replies, offered until the visitor sends the first message. Plain text, native buttons. */
function renderQuickReplies(instance: ChatbotInstance, list: HTMLDivElement): void {
  const replies = instance.chatbot?.quickReplies ?? [];
  if (replies.length === 0 || instance.messages.some((message) => message.role === 'visitor')) return;
  const group = document.createElement('div');
  group.className = 'mf-chat-quick-replies';
  for (const reply of replies) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mf-chat-quick-reply';
    button.textContent = reply;
    button.disabled = composerLocked(instance);
    button.addEventListener('click', () => void sendQuickReply(instance, reply));
    group.appendChild(button);
  }
  list.appendChild(group);
}

async function sendQuickReply(instance: ChatbotInstance, reply: string): Promise<void> {
  if (composerLocked(instance) || instance.consent?.blocked()) return;
  await sendText(instance, reply);
}

function renderRatings(instance: ChatbotInstance, message: UiMessage): HTMLDivElement {
  const group = document.createElement('div');
  group.className = 'mf-chat-ratings';
  const options: Array<{ rating: Exclude<MessageRating, null>; label: string; icon: 'thumbUp' | 'thumbDown' }> = [
    { rating: 'up', label: instance.config.rateHelpfulLabel, icon: 'thumbUp' },
    { rating: 'down', label: instance.config.rateNotHelpfulLabel, icon: 'thumbDown' },
  ];
  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mf-chat-rating-button';
    button.innerHTML = iconSvg(option.icon);
    button.title = option.label;
    button.setAttribute('aria-label', option.label);
    button.setAttribute('aria-pressed', String(message.rating === option.rating));
    button.dataset.messageId = message.id;
    button.dataset.rating = option.rating;
    button.disabled = message.ratingPending;
    button.addEventListener('click', () => void rateMessage(instance, message, option.rating, button));
    group.appendChild(button);
  }
  return group;
}

async function rateMessage(
  instance: ChatbotInstance,
  message: UiMessage,
  rating: Exclude<MessageRating, null>,
  button: HTMLButtonElement
): Promise<void> {
  if (message.ratingPending) return;
  const previousRating = message.rating;
  const nextRating = previousRating === rating ? null : rating;
  const hadFocus = document.activeElement === button;
  message.rating = nextRating;
  message.ratingPending = true;
  renderMessages(instance);
  try {
    await instance.client.setMessageRating({ messageId: message.id, rating: nextRating });
  } catch (error) {
    message.rating = previousRating;
    log(instance.config, 'Unable to save message rating:', error);
  } finally {
    message.ratingPending = false;
    renderMessages(instance);
    if (hadFocus) focusRatingButton(instance, message.id, rating);
  }
}

function focusRatingButton(instance: ChatbotInstance, messageId: string, rating: Exclude<MessageRating, null>): void {
  const buttons = instance.elements.messages?.querySelectorAll<HTMLButtonElement>('.mf-chat-rating-button') ?? [];
  for (const candidate of buttons) {
    if (candidate.dataset.messageId === messageId && candidate.dataset.rating === rating) {
      candidate.focus();
      return;
    }
  }
}

/** Sending waits for a reply in flight and for the visitor's answer to the advertising consent prompt. */
function composerLocked(instance: ChatbotInstance): boolean {
  return instance.busy || instance.adsConsent.blocking();
}

function updateComposer(instance: ChatbotInstance): void {
  const locked = composerLocked(instance);
  if (instance.elements.send) instance.elements.send.disabled = locked;
  if (instance.elements.input) instance.elements.input.disabled = locked;
}

function setBusy(instance: ChatbotInstance, busy: boolean): void {
  instance.busy = busy;
  updateComposer(instance);
}

/** Either answer to the advertising consent prompt enables chatting. */
function adsConsentAnswered(instance: ChatbotInstance): void {
  updateComposer(instance);
  renderMessages(instance);
  focusInput(instance);
}

function focusInput(instance: ChatbotInstance): void {
  instance.elements.input?.focus();
}

function buildPanel(instance: ChatbotInstance): HTMLDivElement {
  const { config } = instance;
  const isWidget = config.embedType !== 'inline';
  const isLeft = isBottomLeft(instance);
  const root = document.createElement('div');
  root.className = 'mf-chat-root';
  root.style.setProperty('--mf-chat-color', effectivePrimaryColor(instance.chatbot, config));

  const panel = document.createElement('div');
  panel.className = [
    'mf-chat-panel',
    isWidget ? 'mf-chat-panel-widget mf-chat-hidden' : 'mf-chat-panel-inline',
    isWidget ? (isLeft ? 'mf-chat-panel-left' : 'mf-chat-panel-right') : '',
  ].join(' ');

  const header = document.createElement('div');
  header.className = 'mf-chat-header';
  const title = document.createElement('div');
  title.className = 'mf-chat-title';
  title.textContent = chatbotName(instance.chatbot, config);

  const resetButton = document.createElement('button');
  resetButton.type = 'button';
  resetButton.className = 'mf-chat-icon-button';
  resetButton.innerHTML = iconSvg('reset');
  resetButton.title = config.newChatLabel;
  resetButton.setAttribute('aria-label', config.newChatLabel);
  resetButton.addEventListener('click', () => resetChat(instance));

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'mf-chat-icon-button';
  closeButton.innerHTML = iconSvg('close');
  closeButton.title = config.closeLabel;
  closeButton.setAttribute('aria-label', config.closeLabel);
  closeButton.addEventListener('click', () => close(instance.chatbotId));

  header.append(title, resetButton);
  if (isWidget) header.appendChild(closeButton);

  const messages = document.createElement('div');
  messages.className = 'mf-chat-messages';
  const form = document.createElement('form');
  form.className = 'mf-chat-composer';
  const input = document.createElement('textarea');
  input.className = 'mf-chat-input';
  input.rows = 1;
  input.placeholder = config.placeholder;
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  const send = document.createElement('button');
  send.type = 'submit';
  send.className = 'mf-chat-send';
  send.textContent = config.sendLabel;
  form.append(input, send);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void sendMessage(instance);
  });

  const consent = createEmbedConsent({ required: config.consentRequiredLabel, hint: config.consentRequiredHint });
  consent.update(instance.chatbot?.leadConsent ?? [], Boolean(instance.client.getThreadId()));
  instance.consent = consent;
  panel.append(header, messages, instance.adsConsent.element, consent.element, form);
  root.appendChild(panel);
  instance.elements.root = root;
  instance.elements.panel = panel;
  instance.elements.messages = messages;
  instance.elements.input = input;
  instance.elements.send = send;
  updateComposer(instance);
  return root;
}

/** The server-stored position is the only source; an init option named widgetPosition is ignored. */
function isBottomLeft(instance: ChatbotInstance): boolean {
  return instance.chatbot?.embedSettings.widgetPosition === 'bottom_left';
}

function createButton(instance: ChatbotInstance): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `mf-chat-button ${isBottomLeft(instance) ? 'mf-chat-button-left' : 'mf-chat-button-right'}`;
  button.innerHTML = iconSvg('chat');
  button.title = instance.config.widgetText || 'Chat';
  button.setAttribute('aria-label', instance.config.widgetText || 'Chat');
  button.addEventListener('click', () => open(instance.chatbotId));
  instance.elements.button = button;
  return button;
}

function renderInstance(instance: ChatbotInstance): void {
  injectStyles();
  const root = buildPanel(instance);
  if (instance.config.embedType === 'inline') {
    const selector = instance.config.containerSelector;
    const container = selector ? document.querySelector<HTMLElement>(selector) : null;
    if (!container) throw new Error(`Container not found: ${selector}`);
    container.innerHTML = '';
    container.appendChild(root);
    void instance.client.trackWidgetOpened();
  } else {
    document.body.append(root, createButton(instance));
    createTeasers(instance);
  }
  renderMessages(instance);
}

async function loadExistingThread(instance: ChatbotInstance): Promise<void> {
  try {
    const result = await instance.client.listMessages({ limit: 50 });
    if (result?.items.length) {
      instance.messages = result.items.map((item) => {
        const message = createMessage(item.role === 'visitor' ? 'visitor' : 'assistant', messageText(item), item.id);
        message.persisted = item.role === 'assistant';
        message.action = item.action ?? null;
        return message;
      });
      renderMessages(instance);
      if (ratingsEnabled(instance)) await loadMessageRatings(instance);
    }
  } catch (error) {
    log(instance.config, 'Unable to load existing chat thread:', error);
  }
}

async function loadMessageRatings(instance: ChatbotInstance): Promise<void> {
  try {
    const result = await instance.client.listMessageRatings();
    if (!result) return;
    const ratingsByMessageId = new Map(result.ratings.map((entry) => [entry.messageId, entry.rating]));
    for (const message of instance.messages) {
      // A rating the visitor set while the list was loading is newer than the snapshot.
      if (!message.persisted || message.rating !== undefined) continue;
      message.rating = ratingsByMessageId.get(message.id) ?? null;
    }
    renderMessages(instance);
  } catch (error) {
    log(instance.config, 'Unable to load message ratings:', error);
  }
}

async function sendMessage(instance: ChatbotInstance): Promise<void> {
  const input = instance.elements.input;
  if (!input) return;
  const text = input.value.trim();
  if (!text || composerLocked(instance) || instance.consent?.blocked()) return;
  input.value = '';
  await sendText(instance, text);
}

/** Sends one visitor message through the client and renders the reply; the typed text is restored on a consent refusal. */
async function sendText(instance: ChatbotInstance, text: string): Promise<void> {
  const input = instance.elements.input;
  appendMessage(instance, createMessage('visitor', text));
  const pendingAssistant = createMessage('assistant');
  pendingAssistant.pending = true;
  appendMessage(instance, pendingAssistant);
  setBusy(instance, true);
  try {
    const result = await instance.client.send({ message: text, consent: instance.consent?.answers() });
    instance.consent?.hide();
    pendingAssistant.pending = false;
    pendingAssistant.id = result.assistantMessageId || pendingAssistant.id;
    pendingAssistant.persisted = Boolean(result.assistantMessageId);
    pendingAssistant.text = result.response || '';
    pendingAssistant.action = result.action ?? null;
    renderMessages(instance);
  } catch (error) {
    if (instance.consent?.showForError(instance.chatbot?.leadConsent ?? [], error)) {
      // A consent refusal keeps the text so the visitor can tick the consent and send again.
      instance.messages = instance.messages.slice(0, -2);
      if (input) input.value = text;
      renderMessages(instance);
      return;
    }
    pendingAssistant.pending = false;
    pendingAssistant.role = 'error';
    pendingAssistant.text =
      (error instanceof Error && instance.config.debug ? error.message : '') || instance.config.errorMessage;
    renderMessages(instance);
  } finally {
    setBusy(instance, false);
    focusInput(instance);
  }
}

function resetChat(instance: ChatbotInstance): void {
  instance.client.reset();
  instance.bookingCards.clear();
  instance.consent?.update(instance.chatbot?.leadConsent ?? [], false);
  instance.messages = [createMessage('assistant', chatbotWelcome(instance.chatbot, instance.config))];
  renderMessages(instance);
  focusInput(instance);
}

function createTeasers(instance: ChatbotInstance): void {
  const teaserConfig = instance.config.teaserMessages;
  if (!teaserConfig.enabled || !Array.isArray(teaserConfig.messages)) return;
  const messages = teaserConfig.messages
    .map((message) => (typeof message === 'string' ? message : message?.text))
    .filter((message): message is string => Boolean(message))
    .slice(0, 3);
  if (!messages.length) return;

  const container = document.createElement('div');
  container.className = `mf-chat-teasers ${isBottomLeft(instance) ? 'mf-chat-teasers-left' : 'mf-chat-teasers-right'}`;
  container.style.display = 'none';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'mf-chat-teaser-close';
  closeButton.textContent = 'x';
  closeButton.setAttribute('aria-label', instance.config.closeLabel);
  closeButton.addEventListener('click', (event) => {
    event.stopPropagation();
    hideTeasers(instance);
  });
  container.appendChild(closeButton);
  for (const text of messages) {
    const teaser = document.createElement('button');
    teaser.type = 'button';
    teaser.className = 'mf-chat-teaser';
    teaser.textContent = text;
    teaser.addEventListener('click', () => {
      hideTeasers(instance);
      open(instance.chatbotId);
    });
    container.appendChild(teaser);
  }
  document.body.appendChild(container);
  instance.elements.teasers = container;
  instance.teaserTimer = window.setTimeout(
    () => {
      if (!instance.isOpen && instance.elements.teasers) instance.elements.teasers.style.display = 'flex';
    },
    Number(teaserConfig.initialDelay || 2000)
  );
}

function hideTeasers(instance: ChatbotInstance): void {
  if (instance.teaserTimer !== undefined) {
    window.clearTimeout(instance.teaserTimer);
    instance.teaserTimer = undefined;
  }
  if (instance.elements.teasers) instance.elements.teasers.style.display = 'none';
}

async function init(chatbotId: string, options?: ChatbotSdkOptions): Promise<void> {
  // Until the chatbot's language is known (and when it cannot be loaded) the requested language picks the copy.
  const language = embedLanguage(options?.language);
  const config = createConfig(options, DEFAULT_API_BASE_URL, chatbotWidgetCopy(null, language));
  if (!chatbotId) {
    warn('Chatbot ID is required.');
    return;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(chatbotId))) {
    warn('Chatbot ID must be the UUID from the Moreflow share snippet. Received:', chatbotId);
    renderUnavailable(chatbotId, config, new Error('Invalid chatbot ID.'));
    return;
  }
  destroy(chatbotId);
  const thisInit = Symbol(chatbotId);
  latestInit.set(chatbotId, thisInit);

  const adsConsent = createEmbedAdsConsent({
    chatbotId,
    siteConsent: config.acquisitionTracking,
    onAnswer: () => adsConsentAnswered(instance),
  });
  const instance: ChatbotInstance = {
    chatbotId,
    config,
    client: createChatbotClient({
      chatbotId,
      baseUrl: config.baseUrl,
      challengeBaseUrl: config.challengeBaseUrl,
      ...(language ? { language } : {}),
      // Both follow the chatbot's ads consent source: the widget's own prompt or the site's banner.
      acquisitionTracking: adsConsent.acquisitionTracking,
      adsConsent: adsConsent.adsConsent,
    }),
    chatbot: null,
    messages: [],
    busy: false,
    isOpen: false,
    elements: {},
    adsConsent,
    bookingCards: new Map(),
  };
  try {
    const result = await instance.client.getConfig();
    if (latestInit.get(chatbotId) !== thisInit) return;
    instance.chatbot = result.chatbot;
    instance.config = createConfig(
      options,
      DEFAULT_API_BASE_URL,
      chatbotWidgetCopy(result.chatbot.settings),
      result.chatbot
    );
    adsConsent.configure(result.chatbot);
    renderInstance(instance);
    instances.set(chatbotId, instance);
    await loadExistingThread(instance);
    log(config, 'Chatbot initialized:', chatbotId);
  } catch (error) {
    if (latestInit.get(chatbotId) !== thisInit) return;
    warn('Unable to initialize chatbot:', error);
    renderUnavailable(chatbotId, config, error);
  }
}

function renderUnavailable(chatbotId: string, config: ChatbotSdkConfig, error: unknown): void {
  if (config.embedType !== 'inline' || !config.containerSelector) return;
  const container = document.querySelector<HTMLElement>(config.containerSelector);
  if (!container) return;
  injectStyles();
  const root = document.createElement('div');
  root.className = 'mf-chat-root';
  const message = document.createElement('div');
  message.className = 'mf-chat-message mf-chat-message-error';
  message.textContent = config.debug && error instanceof Error ? error.message : config.errorMessage;
  root.appendChild(message);
  container.innerHTML = '';
  container.appendChild(root);
  log(config, 'Chatbot unavailable:', chatbotId, error);
}

function open(chatbotId: string): void {
  const instance = instances.get(chatbotId);
  if (!instance || instance.config.embedType === 'inline') return;
  instance.isOpen = true;
  hideTeasers(instance);
  instance.elements.panel?.classList.remove('mf-chat-hidden');
  void instance.client.trackWidgetOpened();
  if (window.innerWidth <= instance.config.mobileBreakpoint) {
    instance.elements.button?.classList.add('mf-chat-hidden');
  }
  focusInput(instance);
}

function close(chatbotId: string): void {
  const instance = instances.get(chatbotId);
  if (!instance || instance.config.embedType === 'inline') return;
  instance.isOpen = false;
  instance.elements.panel?.classList.add('mf-chat-hidden');
  instance.elements.button?.classList.remove('mf-chat-hidden');
}

function destroy(chatbotId: string): void {
  latestInit.delete(chatbotId);
  const instance = instances.get(chatbotId);
  if (!instance) return;
  if (instance.teaserTimer !== undefined) window.clearTimeout(instance.teaserTimer);
  for (const element of Object.values(instance.elements)) element?.remove();
  instances.delete(chatbotId);
}

function processCommand(command: string, ...args: unknown[]): void {
  switch (command) {
    case 'init':
      if (typeof args[0] === 'string') void init(args[0], (args[1] as ChatbotSdkOptions | undefined) ?? {});
      else warn('Chatbot ID is required.');
      break;
    case 'open':
      if (typeof args[0] === 'string') open(args[0]);
      break;
    case 'close':
      if (typeof args[0] === 'string') close(args[0]);
      break;
    case 'destroy':
      if (typeof args[0] === 'string') destroy(args[0]);
      break;
    default:
      warn('Unknown command:', command);
  }
}

function isQueuedSnippetApi(value: unknown): value is MfChatApi {
  return typeof value === 'function' && Array.isArray((value as MfChatApi).q);
}

const previousApi = window.mfChat;
let queuedCommands: unknown[] = isQueuedSnippetApi(previousApi) ? [...(previousApi.q ?? [])] : [];

const mfChat: MfChatApi = (command, ...args) => {
  if (!ready) {
    queuedCommands.push([command, ...args]);
    return;
  }
  processCommand(command, ...args);
};

// The copy-paste snippet queues its `arguments` object, which is array-like but not an array.
function isArgsLike(value: unknown): value is ArrayLike<unknown> {
  return typeof value === 'object' && value !== null && 'length' in value && typeof value.length === 'number';
}

function flushQueue(): void {
  ready = true;
  const queue = queuedCommands;
  queuedCommands = [];
  for (const queued of queue) {
    const entry = Array.isArray(queued) || isArgsLike(queued) ? Array.from(queued) : null;
    if (entry && typeof entry[0] === 'string') processCommand(entry[0], ...entry.slice(1));
  }
}

window.MoreFlowChat = 'mfChat';
window.mfChat = mfChat;
window.mfChatSDKLoaded = true;

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', flushQueue);
else flushQueue();
