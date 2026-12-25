import {
  type ChatbotLeadConsentAnswer,
  type ChatbotLeadConsentPurpose,
  type ChatbotLeadConsentRequest,
  chatbotLeadConsentAnswers,
  chatbotLeadConsentFromError,
  missingRequiredChatbotLeadConsent,
} from '../index';

/**
 * The embed's lead consent box (moreflow-2xe2o.5.12). When the chatbot requires a consent, a new
 * thread shows every requested consent as a checkbox with the account's text, verbatim, and the
 * visitor's choices go with the first message. A message the server refuses for consent shows the
 * box again. Without a required consent nothing is shown and the chatbot asks in the conversation.
 */
export interface EmbedConsent {
  readonly element: HTMLDivElement;
  /** Shows the box for a new thread, or hides it for an existing one. */
  update(requests: readonly ChatbotLeadConsentRequest[], hasThread: boolean): void;
  /** The answers to send with the next message, or undefined while the box is hidden. */
  answers(): ChatbotLeadConsentAnswer[] | undefined;
  /** True while a required consent is not ticked; also reveals the hint. */
  blocked(): boolean;
  /** Shows the box again for a consent error; returns false for any other error. */
  showForError(requests: readonly ChatbotLeadConsentRequest[], error: unknown): boolean;
  hide(): void;
}

const CONSENT_STYLES = `
  .mf-chat-consent { background: #fff; border-top: 1px solid #e5e7eb; display: flex; flex-direction: column; font-size: 13px; gap: 8px; line-height: 1.4; padding: 10px 12px 0; }
  .mf-chat-consent-option { align-items: flex-start; color: #111827; cursor: pointer; display: flex; gap: 8px; white-space: pre-wrap; }
  .mf-chat-consent-option input { accent-color: var(--mf-chat-color); flex: 0 0 auto; margin: 2px 0 0; }
  .mf-chat-consent-required, .mf-chat-consent-hint { color: #6b7280; }
  .mf-chat-consent-hint-idle { visibility: hidden; }
`;

function injectConsentStyles(): void {
  if (document.getElementById('moreflow-chatbot-sdk-consent-styles')) return;
  const style = document.createElement('style');
  style.id = 'moreflow-chatbot-sdk-consent-styles';
  style.textContent = CONSENT_STYLES;
  document.head.appendChild(style);
}

/** Current requests with any newer wording from a consent error replacing the loaded one. */
function mergeRequests(
  loaded: readonly ChatbotLeadConsentRequest[],
  fromError: readonly ChatbotLeadConsentRequest[]
): ChatbotLeadConsentRequest[] {
  const merged = loaded.map((request) => {
    const newer = fromError.find((entry) => entry.purpose === request.purpose);
    return newer ? { ...newer, required: request.required || newer.required } : request;
  });
  return [...merged, ...fromError.filter((entry) => !loaded.some((request) => request.purpose === entry.purpose))];
}

export function createEmbedConsent(labels: { required: string; hint: string }): EmbedConsent {
  injectConsentStyles();
  const element = document.createElement('div');
  element.className = 'mf-chat-consent mf-chat-hidden';
  let shown: ChatbotLeadConsentRequest[] = [];
  let decisions: Partial<Record<ChatbotLeadConsentPurpose, boolean>> = {};
  // The hint keeps its space while hidden so ticking a box never moves the checkboxes under a tap.
  const hint = document.createElement('div');
  hint.className = 'mf-chat-consent-hint mf-chat-consent-hint-idle';
  hint.setAttribute('aria-live', 'polite');
  hint.textContent = labels.hint;

  function showHint(visible: boolean): void {
    hint.classList.toggle('mf-chat-consent-hint-idle', !visible);
  }

  function answers(): ChatbotLeadConsentAnswer[] | undefined {
    if (shown.length === 0) return undefined;
    return chatbotLeadConsentAnswers(
      shown,
      Object.fromEntries(shown.map((request) => [request.purpose, decisions[request.purpose] === true]))
    );
  }

  function isBlocked(): boolean {
    return missingRequiredChatbotLeadConsent(shown, answers()).length > 0;
  }

  function render(): void {
    element.replaceChildren();
    element.classList.toggle('mf-chat-hidden', shown.length === 0);
    for (const request of shown) {
      const option = document.createElement('label');
      option.className = 'mf-chat-consent-option';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = decisions[request.purpose] === true;
      checkbox.required = request.required;
      checkbox.addEventListener('change', () => {
        decisions = { ...decisions, [request.purpose]: checkbox.checked };
        if (!isBlocked()) showHint(false);
      });
      const text = document.createElement('span');
      text.textContent = request.text;
      if (request.required) {
        const marker = document.createElement('span');
        marker.className = 'mf-chat-consent-required';
        marker.textContent = ` (${labels.required})`;
        text.appendChild(marker);
      }
      option.append(checkbox, text);
      element.appendChild(option);
    }
    element.appendChild(hint);
  }

  /** Every showing starts unticked: a tick is consent only for the conversation it was given in. */
  function show(requests: readonly ChatbotLeadConsentRequest[]): void {
    shown = [...requests];
    decisions = {};
    showHint(false);
    render();
  }

  return {
    element,
    update(requests, hasThread) {
      show(!hasThread && requests.some((request) => request.required) ? requests : []);
    },
    answers,
    blocked() {
      const blocked = isBlocked();
      showHint(blocked);
      return blocked;
    },
    showForError(requests, error) {
      const fromError = chatbotLeadConsentFromError(error);
      if (fromError.length === 0) return false;
      show(mergeRequests(requests, fromError));
      return true;
    },
    hide() {
      show([]);
    },
  };
}
