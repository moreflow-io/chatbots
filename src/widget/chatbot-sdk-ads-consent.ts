import {
  type AcquisitionTrackingSetting,
  type ChatbotAdsConsentDecision,
  type ChatbotAdsConsentMode,
  type ChatbotPublicConfig,
  chatbotAdsConsentMode,
  readChatbotAdsConsent,
  storeChatbotAdsConsent,
} from '../index';
// Named JSON imports: the SDK bundle keeps only these strings of the shared message catalogs.
import {
  chatbot_ads_consent_accept as acceptDe,
  chatbot_ads_consent_decline as declineDe,
  chatbot_ads_consent_label as labelDe,
  chatbot_widget_ads_consent_text as textDe,
  chatbot_widget_ads_consent_text_formal as textFormalDe,
} from './de.generated.json';
import {
  chatbot_ads_consent_accept as acceptEn,
  chatbot_ads_consent_decline as declineEn,
  chatbot_ads_consent_label as labelEn,
  chatbot_widget_ads_consent_text as textEn,
} from './en.generated.json';

/**
 * The script embed's advertising consent (moreflow-cvshhm). The chatbot's `embedSettings.adsConsentSource`
 * picks where it comes from:
 *
 * - `widget_prompt` (the default): a chatbot that reports leads to Meta, TikTok or ChatGPT Ads
 *   (`settings.adsTracking`) asks the visitor with an Ablehnen/Zulassen prompt, like the hosted chat,
 *   and the visitor can chat only after answering. The answer is kept per chatbot in this browser.
 *   Only a grant lets the client read ad cookies.
 * - `website_consent`: the embedding site's consent banner, through the snippet's
 *   `acquisitionTracking` consent hook; without a hook there is no consent.
 *
 * Every message carries the result as `metadata.adsConsent`, so the server reports a lead to the ad
 * platforms only with consent.
 */
export interface EmbedAdsConsent {
  readonly element: HTMLDivElement;
  /** Applies the loaded chatbot config: shows the prompt when the visitor has to answer it. */
  configure(chatbot: ChatbotPublicConfig): void;
  /** True while the prompt waits for the visitor's answer; sending is blocked until then. */
  blocking(): boolean;
  /** The `adsConsent` every message carries. */
  adsConsent(): boolean;
  /** Whether the client may read ad cookies and keep attribution in browser storage. */
  acquisitionTracking(): boolean;
}

const ADS_CONSENT_STYLES = `
  .mf-chat-ads-consent { background: #fff; border-top: 1px solid #e5e7eb; display: flex; flex-direction: column; font-size: 13px; gap: 8px; line-height: 1.4; padding: 10px 12px 0; }
  .mf-chat-ads-consent-text { color: #111827; margin: 0; }
  .mf-chat-ads-consent-actions { display: flex; gap: 8px; justify-content: flex-end; }
  .mf-chat-ads-consent-button { border-radius: 10px; cursor: pointer; font: inherit; font-size: 13px; font-weight: 600; min-height: 36px; padding: 0 14px; }
  .mf-chat-ads-consent-decline { background: #fff; border: 1px solid #d1d5db; color: #111827; }
  .mf-chat-ads-consent-accept { background: var(--mf-chat-color); border: 0; color: #fff; }
  .mf-chat-ads-consent-button:focus-visible { outline: 2px solid var(--mf-chat-color); outline-offset: 2px; }
`;

function injectAdsConsentStyles(): void {
  if (document.getElementById('moreflow-chatbot-sdk-ads-consent-styles')) return;
  const style = document.createElement('style');
  style.id = 'moreflow-chatbot-sdk-ads-consent-styles';
  style.textContent = ADS_CONSENT_STYLES;
  document.head.appendChild(style);
}

/** The prompt copy in the chatbot's language and German form of address, like the hosted chat. */
function promptCopy(chatbot: ChatbotPublicConfig) {
  if (chatbot.settings.language === 'en') {
    return { label: labelEn, text: textEn, accept: acceptEn, decline: declineEn };
  }
  const text = chatbot.settings.addressForm === 'informal' ? textDe : textFormalDe;
  return { label: labelDe, text, accept: acceptDe, decline: declineDe };
}

function readConsent(setting: AcquisitionTrackingSetting | undefined): { allowed: boolean; cause?: unknown } {
  try {
    return { allowed: (typeof setting === 'function' ? setting() : setting) === true };
  } catch (cause) {
    return { allowed: false, cause };
  }
}

export function createEmbedAdsConsent(options: {
  chatbotId: string;
  /** The snippet's `acquisitionTracking` consent hook: the site's consent banner. */
  siteConsent: AcquisitionTrackingSetting | undefined;
  /** Called after the visitor answered the prompt, so the composer can be enabled. */
  onAnswer(): void;
}): EmbedAdsConsent {
  injectAdsConsentStyles();
  const element = document.createElement('div');
  element.className = 'mf-chat-ads-consent mf-chat-hidden';
  element.setAttribute('role', 'region');
  // Until the config is loaded nothing can be sent; the site's consent decides cookie access.
  let source: ChatbotAdsConsentMode = 'none';
  let decision: ChatbotAdsConsentDecision | null = null;

  function answer(value: ChatbotAdsConsentDecision): void {
    decision = value;
    storeChatbotAdsConsent(options.chatbotId, value);
    element.classList.add('mf-chat-hidden');
    options.onAnswer();
  }

  function render(chatbot: ChatbotPublicConfig): void {
    const copy = promptCopy(chatbot);
    element.setAttribute('aria-label', copy.label);
    const text = document.createElement('p');
    text.className = 'mf-chat-ads-consent-text';
    text.textContent = copy.text;
    const actions = document.createElement('div');
    actions.className = 'mf-chat-ads-consent-actions';
    const decline = document.createElement('button');
    decline.type = 'button';
    decline.className = 'mf-chat-ads-consent-button mf-chat-ads-consent-decline';
    decline.textContent = copy.decline;
    decline.addEventListener('click', () => answer('denied'));
    const accept = document.createElement('button');
    accept.type = 'button';
    accept.className = 'mf-chat-ads-consent-button mf-chat-ads-consent-accept';
    accept.textContent = copy.accept;
    accept.addEventListener('click', () => answer('granted'));
    actions.append(decline, accept);
    element.replaceChildren(text, actions);
    element.classList.toggle('mf-chat-hidden', decision !== null);
  }

  return {
    element,
    configure(chatbot) {
      source = chatbotAdsConsentMode(chatbot);
      if (source !== 'widget_prompt') {
        element.classList.add('mf-chat-hidden');
        return;
      }
      decision = readChatbotAdsConsent(options.chatbotId);
      render(chatbot);
    },
    blocking: () => source === 'widget_prompt' && decision === null,
    adsConsent() {
      if (source === 'widget_prompt') return decision === 'granted';
      if (source === 'website_consent') return readConsent(options.siteConsent).allowed;
      return false;
    },
    acquisitionTracking() {
      // A prompted chat reads ad cookies only after the visitor allowed it, whatever the site says.
      if (source === 'widget_prompt') return decision === 'granted';
      return readConsent(options.siteConsent).allowed;
    },
  };
}
