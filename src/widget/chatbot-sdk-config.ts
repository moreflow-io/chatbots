import type { ChatbotPublicConfig } from '../index';
import type { ChatbotWidgetCopy } from './chatbot-sdk-copy';

/** Options of the hosted chatbot snippet (`mfChat('init', id, options)`) and their defaults. */

export type EmbedType = 'widget' | 'inline';
export type ThemeMode = 'light' | 'dark' | 'system';
export type TeaserMessage = string | { text?: string | undefined };

export interface TeaserOptions {
  enabled?: boolean | undefined;
  messages?: TeaserMessage[] | undefined;
  initialDelay?: number | undefined;
  animationDelay?: number | undefined;
}

export interface ChatbotSdkOptions {
  baseUrl?: string | undefined;
  /** Owned API origin when baseUrl points to a customer proxy. */
  challengeBaseUrl?: string | undefined;
  debug?: boolean | undefined;
  /**
   * The visitor's language as a BCP 47 tag. Unset, the page's `<html lang>` decides. The chatbot's
   * default language applies when the chatbot does not have the language enabled.
   */
  language?: string | undefined;
  embedType?: EmbedType | undefined;
  containerSelector?: string | null | undefined;
  primaryColor?: string | null | undefined;
  themeMode?: ThemeMode | undefined;
  widgetText?: string | undefined;
  placeholder?: string | undefined;
  sendLabel?: string | undefined;
  newChatLabel?: string | undefined;
  closeLabel?: string | undefined;
  rateHelpfulLabel?: string | undefined;
  rateNotHelpfulLabel?: string | undefined;
  errorMessage?: string | undefined;
  consentRequiredLabel?: string | undefined;
  consentRequiredHint?: string | undefined;
  welcomeMessage?: string | null | undefined;
  mobileBreakpoint?: number | undefined;
  teaserMessages?: TeaserOptions | undefined;
  /**
   * The visitor's tracking consent from the site's consent banner. Without it
   * the widget sends only the UTM parameters and ad click ids of the page URL;
   * pass a consent check that returns true once the visitor agreed to also
   * capture ad cookies and keep the values in browser storage. For a chatbot
   * whose ads consent source is `website_consent` it is also the advertising
   * consent sent as `adsConsent`; with `widget_prompt` and ad tracking, the
   * widget's own prompt decides both instead.
   */
  acquisitionTracking?: boolean | (() => boolean) | undefined;
}

export interface ChatbotSdkConfig extends Omit<ChatbotWidgetCopy, 'welcomeMessage'> {
  baseUrl: string;
  challengeBaseUrl: string | undefined;
  debug: boolean;
  embedType: EmbedType;
  containerSelector: string | null;
  primaryColor: string | null;
  themeMode: ThemeMode;
  widgetText: string;
  /** The snippet's welcome; the chatbot's own welcome and then the default copy apply without it. */
  welcomeMessage: string | null;
  mobileBreakpoint: number;
  teaserMessages: Required<TeaserOptions>;
  acquisitionTracking: boolean | (() => boolean) | undefined;
}

export const DEFAULT_CONFIG: Omit<ChatbotSdkConfig, 'baseUrl' | Exclude<keyof ChatbotWidgetCopy, 'welcomeMessage'>> = {
  challengeBaseUrl: undefined,
  debug: false,
  embedType: 'widget',
  containerSelector: null,
  primaryColor: null,
  themeMode: 'system',
  widgetText: 'Chat',
  welcomeMessage: null,
  mobileBreakpoint: 640,
  acquisitionTracking: undefined,
  teaserMessages: {
    enabled: false,
    messages: [],
    initialDelay: 2000,
    animationDelay: 1500,
  },
};

function knownApiBaseUrl(url: URL): string | null {
  if (url.hostname === 'app.moreflow.io') return 'https://api.moreflow.io';
  if (url.hostname === 'dev.moreflow.io') return 'https://dev-api.moreflow.io';
  if (url.hostname === 'api.moreflow.io' || url.hostname === 'dev-api.moreflow.io') {
    return url.origin;
  }
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    const apiUrl = new URL(url.origin);
    apiUrl.port = '3100';
    return apiUrl.origin;
  }
  return null;
}

export function inferApiBaseUrl(script: HTMLScriptElement | null): string | null {
  if (!script?.src) return null;
  try {
    return knownApiBaseUrl(new URL(script.src));
  } catch (cause) {
    if (!(cause instanceof TypeError)) throw cause;
    return null;
  }
}

function resolveApiBaseUrl(options: ChatbotSdkOptions | undefined, defaultApiBaseUrl: string): string {
  if (options?.baseUrl !== undefined) return options.baseUrl;
  return defaultApiBaseUrl;
}

/**
 * The teaser bubbles to show. A snippet carries the texts it was copied with, written in the chatbot's
 * default language, so a page in another language shows the chatbot's own teasers of that language. A
 * snippet that sets `language` itself is written for that language and keeps its texts.
 */
export function embedTeaserMessages(
  options: ChatbotSdkOptions | undefined,
  chatbot: ChatbotPublicConfig | null
): TeaserMessage[] {
  const messages = options?.teaserMessages?.messages ?? [];
  const settings = chatbot?.settings;
  const translated =
    !options?.language && settings?.defaultLanguage !== undefined && settings.language !== settings.defaultLanguage;
  if (messages.length > 0 && !translated) return messages;
  const teaser = chatbot?.embedSettings.teaser;
  return teaser?.enabled ? (teaser.messages ?? []) : [];
}

/**
 * Snippet options with defaults; `defaultApiBaseUrl` comes from the executing SDK script and
 * `copy` is the default copy in the chatbot's language. Labels set in the snippet always win.
 */
export function createConfig(
  options: ChatbotSdkOptions | undefined,
  defaultApiBaseUrl: string,
  copy: ChatbotWidgetCopy,
  chatbot: ChatbotPublicConfig | null = null
): ChatbotSdkConfig {
  const teaserOptions = options?.teaserMessages;
  return {
    baseUrl: resolveApiBaseUrl(options, defaultApiBaseUrl),
    challengeBaseUrl: options?.challengeBaseUrl,
    debug: options?.debug ?? DEFAULT_CONFIG.debug,
    embedType: options?.embedType ?? DEFAULT_CONFIG.embedType,
    containerSelector: options?.containerSelector ?? DEFAULT_CONFIG.containerSelector,
    primaryColor: options?.primaryColor ?? DEFAULT_CONFIG.primaryColor,
    themeMode: options?.themeMode ?? DEFAULT_CONFIG.themeMode,
    widgetText: options?.widgetText ?? DEFAULT_CONFIG.widgetText,
    placeholder: options?.placeholder ?? copy.placeholder,
    sendLabel: options?.sendLabel ?? copy.sendLabel,
    newChatLabel: options?.newChatLabel ?? copy.newChatLabel,
    closeLabel: options?.closeLabel ?? copy.closeLabel,
    rateHelpfulLabel: options?.rateHelpfulLabel ?? copy.rateHelpfulLabel,
    rateNotHelpfulLabel: options?.rateNotHelpfulLabel ?? copy.rateNotHelpfulLabel,
    errorMessage: options?.errorMessage ?? copy.errorMessage,
    consentRequiredLabel: options?.consentRequiredLabel ?? copy.consentRequiredLabel,
    consentRequiredHint: options?.consentRequiredHint ?? copy.consentRequiredHint,
    welcomeMessage: options?.welcomeMessage ?? DEFAULT_CONFIG.welcomeMessage,
    mobileBreakpoint: options?.mobileBreakpoint ?? DEFAULT_CONFIG.mobileBreakpoint,
    acquisitionTracking: options?.acquisitionTracking,
    teaserMessages: {
      enabled: teaserOptions?.enabled ?? DEFAULT_CONFIG.teaserMessages.enabled,
      messages: embedTeaserMessages(options, chatbot),
      initialDelay: teaserOptions?.initialDelay ?? DEFAULT_CONFIG.teaserMessages.initialDelay,
      animationDelay: teaserOptions?.animationDelay ?? DEFAULT_CONFIG.teaserMessages.animationDelay,
    },
  };
}
