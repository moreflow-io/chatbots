import type { ChatbotPublicConfig } from '../index';
// Named JSON imports: the SDK bundle keeps only these strings of the shared message catalogs.
import {
  common_close as closeDe,
  chatbot_consent_required_hint as consentHintDe,
  chatbot_consent_required_marker as consentMarkerDe,
  chatbot_rating_helpful as helpfulDe,
  chatbot_widget_new_chat as newChatDe,
  chatbot_rating_not_helpful as notHelpfulDe,
  chatbot_input_placeholder as placeholderDe,
  chatbot_widget_send as sendDe,
  chatbot_widget_unavailable as unavailableDe,
  chatbot_widget_unavailable_formal as unavailableFormalDe,
  chatbot_default_welcome as welcomeDe,
  chatbot_default_welcome_formal as welcomeFormalDe,
} from './de.generated.json';
import {
  common_close as closeEn,
  chatbot_consent_required_hint as consentHintEn,
  chatbot_consent_required_marker as consentMarkerEn,
  chatbot_rating_helpful as helpfulEn,
  chatbot_widget_new_chat as newChatEn,
  chatbot_rating_not_helpful as notHelpfulEn,
  chatbot_input_placeholder as placeholderEn,
  chatbot_widget_send as sendEn,
  chatbot_widget_unavailable as unavailableEn,
  chatbot_default_welcome as welcomeEn,
} from './en.generated.json';

/** The widget's built-in copy; a label passed in the snippet options replaces its default. */
export interface ChatbotWidgetCopy {
  placeholder: string;
  sendLabel: string;
  newChatLabel: string;
  closeLabel: string;
  rateHelpfulLabel: string;
  rateNotHelpfulLabel: string;
  errorMessage: string;
  consentRequiredLabel: string;
  consentRequiredHint: string;
  welcomeMessage: string;
}

type ChatbotCopySettings = Partial<Pick<ChatbotPublicConfig['settings'], 'language' | 'addressForm'>>;

/**
 * Before the chatbot config is loaded (or when it cannot be), the embedding page's language
 * decides; German otherwise, the product's default language.
 */
function pageSettings(requested: string | undefined): ChatbotCopySettings {
  return { language: requested?.toLowerCase().startsWith('en') ? 'en' : 'de' };
}

/** The language to ask the chatbot for: the snippet's `language` option, else the embedding page's. */
export function embedLanguage(option: string | undefined): string | undefined {
  return option || document.documentElement.lang || undefined;
}

/**
 * The default copy in the chatbot's language and German form of address (`settings.language`,
 * `settings.addressForm`), the same choice the advertising consent prompt makes.
 */
export function chatbotWidgetCopy(
  settings: ChatbotCopySettings | null,
  requested = embedLanguage(undefined)
): ChatbotWidgetCopy {
  const { language, addressForm } = settings ?? pageSettings(requested);
  if (language === 'en') {
    return {
      placeholder: placeholderEn,
      sendLabel: sendEn,
      newChatLabel: newChatEn,
      closeLabel: closeEn,
      rateHelpfulLabel: helpfulEn,
      rateNotHelpfulLabel: notHelpfulEn,
      errorMessage: unavailableEn,
      consentRequiredLabel: consentMarkerEn,
      consentRequiredHint: consentHintEn,
      welcomeMessage: welcomeEn,
    };
  }
  const informal = addressForm === 'informal';
  return {
    placeholder: placeholderDe,
    sendLabel: sendDe,
    newChatLabel: newChatDe,
    closeLabel: closeDe,
    rateHelpfulLabel: helpfulDe,
    rateNotHelpfulLabel: notHelpfulDe,
    errorMessage: informal ? unavailableDe : unavailableFormalDe,
    consentRequiredLabel: consentMarkerDe,
    consentRequiredHint: consentHintDe,
    welcomeMessage: informal ? welcomeDe : welcomeFormalDe,
  };
}
