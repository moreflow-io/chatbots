import {
  type ChatbotBookingConfirmedAction,
  type ChatbotBookingOfferAction,
  type ChatbotBookingResult,
  type ChatbotClient,
  type ChatbotPublicBooking,
  chatbotBookingPhoneField,
  chatbotBookingSlotEnd,
} from '../index';
import type { EmbedBookingCopy } from './chatbot-sdk-booking-copy';

/**
 * The script embed's inline booking card (vanilla DOM): live slots of one day in the visitor's time
 * zone, the slot hold, a compact confirmation that asks only for missing details, and the receipt.
 * The card owns its element and state, so the widget's message re-render keeps it as it is.
 */

export const embedBookingStyles = `
  .mf-chat-booking { align-self: flex-start; background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; display: flex; flex-direction: column; font-size: 13px; gap: 10px; max-width: 92%; padding: 12px; width: 100%; }
  .mf-chat-booking-title { font-size: 14px; font-weight: 650; }
  .mf-chat-booking-meta, .mf-chat-booking-note { color: #6b7280; font-size: 12px; }
  .mf-chat-booking-nav { align-items: center; display: flex; justify-content: space-between; }
  .mf-chat-booking-nav button, .mf-chat-booking-link { background: transparent; border: 0; color: var(--mf-chat-color); cursor: pointer; font: inherit; padding: 4px 6px; }
  .mf-chat-booking-nav button:disabled { cursor: default; opacity: 0.35; }
  .mf-chat-booking-slots { display: grid; gap: 6px; grid-template-columns: repeat(3, 1fr); }
  .mf-chat-booking-slot { background: #fff; border: 1px solid var(--mf-chat-color); border-radius: 10px; color: var(--mf-chat-color); cursor: pointer; font: inherit; font-variant-numeric: tabular-nums; padding: 7px 4px; }
  .mf-chat-booking-slot:focus-visible, .mf-chat-booking input:focus-visible, .mf-chat-booking select:focus-visible { outline: 2px solid var(--mf-chat-color); outline-offset: 1px; }
  .mf-chat-booking-warning { background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; color: #92400e; padding: 8px 10px; }
  .mf-chat-booking-error { background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; color: #991b1b; padding: 8px 10px; }
  .mf-chat-booking-selected, .mf-chat-booking-prefill { align-items: center; border: 1px solid #e5e7eb; border-radius: 10px; display: flex; gap: 8px; justify-content: space-between; padding: 8px 10px; }
  .mf-chat-booking-prefill { background: #f9fafb; }
  .mf-chat-booking-prefill span { min-width: 0; overflow-wrap: anywhere; }
  .mf-chat-booking label { display: flex; flex-direction: column; gap: 4px; }
  .mf-chat-booking input[type="text"], .mf-chat-booking input[type="email"], .mf-chat-booking input[type="tel"], .mf-chat-booking select { border: 1px solid #d1d5db; border-radius: 10px; font: inherit; padding: 8px 10px; }
  .mf-chat-booking .mf-chat-booking-check { align-items: flex-start; flex-direction: row; gap: 8px; }
  .mf-chat-booking-invalid { color: #b91c1c; font-size: 12px; }
  .mf-chat-booking-submit { background: var(--mf-chat-color); border: 0; border-radius: 10px; color: #fff; cursor: pointer; font: inherit; font-weight: 650; padding: 10px; }
  .mf-chat-booking-submit:disabled { cursor: not-allowed; opacity: 0.6; }
`;

export interface EmbedBookingCardOptions {
  client: ChatbotClient;
  booking: ChatbotPublicBooking;
  offer: ChatbotBookingOfferAction;
  copy: EmbedBookingCopy;
  onConfirmed(result: ChatbotBookingResult): void;
}

type GuestField = 'firstName' | 'lastName' | 'email' | 'phoneNumber';
type DayState =
  | { status: 'loading' }
  | { status: 'error'; cause: unknown }
  | { status: 'ready'; slots: string[]; degraded: boolean };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export function embedVisitorTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch (cause) {
    if (!(cause instanceof RangeError || cause instanceof ReferenceError || cause instanceof TypeError)) throw cause;
    return 'UTC';
  }
}

// Reuse the same formatter across the visible booking slots.
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify([locale, options]);
  const cached = dateFormatters.get(key);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(locale, options);
  if (dateFormatters.size >= 256) dateFormatters.clear();
  dateFormatters.set(key, formatter);
  return formatter;
}

function dayInZone(instant: Date, timeZone: string): string {
  // i18n-ignore: en-CA yields the YYYY-MM-DD day key the slot lookup matches, never displayed.
  return dateFormatter('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function format(iso: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  return dateFormatter(locale, options).format(new Date(iso));
}

function dateTimeLabel(startsAt: string, timeZone: string, locale: string): string {
  return format(startsAt, locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
}

function bookingMeta(
  copy: EmbedBookingCopy,
  name: string,
  minutes: number,
  location: string | null,
  extra?: string
): string {
  return [name, minutes > 0 ? copy.duration(minutes) : null, location, extra].filter(Boolean).join(' · ');
}

/** The receipt of a confirmed booking, persisted as the message action so a reload shows it again. */
export function createEmbedBookingReceipt(action: ChatbotBookingConfirmedAction, copy: EmbedBookingCopy): HTMLElement {
  const timeZone = embedVisitorTimeZone();
  const minutes = Math.round((Date.parse(action.endsAt) - Date.parse(action.startsAt)) / 60_000);
  const card = element('div', 'mf-chat-booking mf-chat-booking-receipt');
  card.append(
    element('div', 'mf-chat-booking-title', `✓ ${copy.confirmedTitle}`),
    element('div', '', dateTimeLabel(action.startsAt, timeZone, copy.locale)),
    element(
      'div',
      'mf-chat-booking-meta',
      bookingMeta(copy, action.meetingName, minutes, copy.location(action.locationType), timeZone)
    ),
    element('div', 'mf-chat-booking-note', copy.confirmedEmail)
  );
  return card;
}

function newBookingKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** The live booking card of a `booking_offer` message. */
export function createEmbedBookingCard({
  client,
  booking,
  offer,
  copy,
  onConfirmed,
}: EmbedBookingCardOptions): HTMLElement {
  const card = element('div', 'mf-chat-booking');
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', copy.title);
  const phoneField = chatbotBookingPhoneField(booking);
  const fields: GuestField[] = [
    'firstName',
    'lastName',
    'email',
    ...(phoneField === 'hidden' ? [] : ['phoneNumber' as const]),
  ];
  const values: Record<GuestField, string> = {
    firstName: offer.prefill.firstName ?? '',
    lastName: offer.prefill.lastName ?? '',
    email: offer.prefill.email ?? '',
    phoneNumber: offer.prefill.phoneNumber ?? '',
  };
  const checked: Record<string, boolean> = {};
  let timeZone = embedVisitorTimeZone();
  let today = dayInZone(new Date(), timeZone);
  let date = today;
  let day: DayState = { status: 'loading' };
  let selection: {
    startsAt: string;
    endsAt: string;
    reservationId: string | null;
    holdFailure: { cause: unknown } | null;
  } | null = null;
  let privacy = false;
  let showErrors = false;
  let editingDetails = false;
  let submitting = false;
  let error = '';
  // One key per logical confirm request (hold + payload), so identical retries replay instead of booking twice.
  let bookingKey = newBookingKey();
  let lastConfirmPayload: string | null = null;
  let loadSequence = 0;

  function resetBookingKey(): void {
    bookingKey = newBookingKey();
    lastConfirmPayload = null;
  }

  const required = (field: GuestField) => field !== 'phoneNumber' || phoneField === 'required';
  const fieldError = (field: GuestField) => {
    const value = values[field].trim();
    if (!value) return required(field) ? copy.required : '';
    return field === 'email' && !emailPattern.test(value) ? copy.invalidEmail : '';
  };
  // Details the chat collected are only confirmed in a summary line the visitor can open to edit; the rest is asked.
  const collected = fields.filter((field) => values[field].trim() && !fieldError(field));
  const summarized = (field: GuestField) => !editingDetails && collected.includes(field) && !fieldError(field);
  const lastDay =
    booking.previewDays && booking.previewDays > 0 ? () => addDays(today, booking.previewDays! - 1) : () => null;

  async function loadDay(): Promise<void> {
    const sequence = ++loadSequence;
    day = { status: 'loading' };
    render();
    try {
      const query = { meetingTypeId: booking.meetingTypeId, date, timeZone };
      const [summary, page] = await Promise.all([
        client.getBookingSlotSummary(query),
        client.listBookingSlots({ ...query, limit: 100 }),
      ]);
      if (sequence !== loadSequence) return;
      day = { status: 'ready', slots: page.items.map((slot) => slot.startsAt), degraded: summary.degraded };
    } catch (cause) {
      if (sequence !== loadSequence) return;
      day = { status: 'error', cause };
    }
    render();
  }

  async function hold(startsAt: string): Promise<void> {
    const endsAt = chatbotBookingSlotEnd(startsAt, booking.durationMinutes);
    selection = { startsAt, endsAt, reservationId: null, holdFailure: null };
    resetBookingKey();
    error = '';
    render();
    try {
      const reservation = await client.reserveBookingSlot({
        meetingTypeId: booking.meetingTypeId,
        calendarId: booking.calendarId,
        startsAt,
        endsAt,
        timezone: timeZone,
        ...(values.email.trim() ? { guest: { email: values.email.trim() } } : {}),
      });
      if (selection?.startsAt === startsAt) selection.reservationId = reservation.id;
    } catch (cause) {
      if (selection?.startsAt === startsAt) selection.holdFailure = { cause };
    }
    render();
  }

  async function submit(): Promise<void> {
    showErrors = true;
    const valid =
      fields.every((field) => !fieldError(field)) &&
      privacy &&
      booking.customBookingCheckboxes.every((box) => !box.required || checked[box.id]);
    if (!valid || !selection?.reservationId || submitting) {
      render();
      return;
    }
    submitting = true;
    error = '';
    render();
    const phoneNumber = values.phoneNumber.trim();
    const payload = {
      reservationId: selection.reservationId,
      startsAt: selection.startsAt,
      endsAt: selection.endsAt,
      timezone: timeZone,
      guest: {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        ...(phoneField !== 'hidden' && phoneNumber ? { phoneNumber } : {}),
      },
      customCheckboxes: booking.customBookingCheckboxes.map((box) => ({
        id: box.id,
        checked: checked[box.id] === true,
        required: box.required,
        text: box.text,
      })),
      privacyConsent: true as const,
      locale: copy.locale,
    };
    const serializedPayload = JSON.stringify(payload);
    if (lastConfirmPayload !== null && lastConfirmPayload !== serializedPayload) {
      bookingKey = newBookingKey();
    }
    lastConfirmPayload = serializedPayload;
    try {
      const result = await client.confirmBooking(payload, { idempotencyKey: bookingKey });
      submitting = false;
      onConfirmed(result);
      return;
    } catch (cause) {
      const code = typeof cause === 'object' && cause !== null && 'code' in cause ? String(cause.code) : '';
      if (['CONFLICT', 'RESERVATION_UNAVAILABLE', 'RESERVATION_EXPIRED'].includes(code)) {
        selection = null;
        resetBookingKey();
        error = copy.holdFailed;
        submitting = false;
        void loadDay();
        return;
      }
      if (code === 'IDEMPOTENCY_CONFLICT') {
        resetBookingKey();
      }
      error = copy.failed;
    }
    submitting = false;
    render();
  }

  function goToDay(offset: number): void {
    date = addDays(date, offset);
    void loadDay();
  }

  function changeTime(): void {
    selection = null;
    error = '';
    render();
  }

  function renderPicker(): HTMLElement[] {
    const nav = element('div', 'mf-chat-booking-nav');
    const previous = button('', '‹', () => goToDay(-1));
    previous.setAttribute('aria-label', copy.previousDay);
    previous.disabled = date <= today;
    const next = button('', '›', () => goToDay(1));
    next.setAttribute('aria-label', copy.nextDay);
    const last = lastDay();
    next.disabled = last !== null && date >= last;
    nav.append(
      previous,
      element(
        'strong',
        '',
        format(`${date}T12:00:00Z`, copy.locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
      ),
      next
    );
    const parts: HTMLElement[] = [nav];
    if (day.status === 'loading') parts.push(element('div', 'mf-chat-booking-note', copy.loading));
    if (day.status === 'error') {
      const failure = element('div', 'mf-chat-booking-error', copy.loadFailed);
      failure.append(
        ' ',
        button('mf-chat-booking-link', copy.retry, () => void loadDay())
      );
      parts.push(failure);
    }
    if (day.status === 'ready') {
      if (day.degraded) parts.push(element('div', 'mf-chat-booking-warning', copy.degraded));
      if (day.slots.length === 0) parts.push(element('div', 'mf-chat-booking-note', copy.noSlots));
      const grid = element('div', 'mf-chat-booking-slots');
      for (const startsAt of day.slots) {
        grid.appendChild(
          button(
            'mf-chat-booking-slot',
            format(startsAt, copy.locale, { hour: '2-digit', minute: '2-digit', timeZone }),
            () => void hold(startsAt)
          )
        );
      }
      if (day.slots.length) parts.push(grid);
    }
    const zoneLabel = element('label', 'mf-chat-booking-meta', copy.timeZone);
    const zones = element('select');
    for (const zone of [...new Set([embedVisitorTimeZone(), booking.timezone, timeZone])]) {
      const option = element('option', '', zone);
      option.value = zone;
      option.selected = zone === timeZone;
      zones.appendChild(option);
    }
    zones.addEventListener('change', () => {
      timeZone = zones.value;
      today = dayInZone(new Date(), timeZone);
      date = today;
      void loadDay();
    });
    zoneLabel.appendChild(zones);
    parts.push(zoneLabel);
    return parts;
  }

  function renderDetails(current: NonNullable<typeof selection>): HTMLElement[] {
    const selected = element('div', 'mf-chat-booking-selected');
    selected.append(
      element('strong', '', dateTimeLabel(current.startsAt, timeZone, copy.locale)),
      button('mf-chat-booking-link', copy.changeTime, changeTime)
    );
    const parts: HTMLElement[] = [selected];
    if (current.holdFailure) return [...parts, element('div', 'mf-chat-booking-warning', copy.holdFailed)];
    if (!current.reservationId) parts.push(element('div', 'mf-chat-booking-note', copy.holding));
    const form = element('form');
    form.noValidate = true;
    form.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    const summary = fields.filter(summarized).map((field) => values[field].trim());
    if (summary.length) {
      const prefill = element('div', 'mf-chat-booking-prefill mf-chat-booking-meta');
      const edit = button('mf-chat-booking-link', copy.editDetails, () => {
        editingDetails = true;
        render();
        card.querySelector<HTMLInputElement>('input[name="firstName"]')?.focus();
      });
      prefill.append(element('span', '', summary.join(' · ')), edit);
      form.appendChild(prefill);
    }
    const labels: Record<GuestField, string> = {
      firstName: copy.firstName,
      lastName: copy.lastName,
      email: copy.email,
      phoneNumber: phoneField === 'optional' ? `${copy.phone} (${copy.optional})` : copy.phone,
    };
    for (const field of fields) {
      if (summarized(field)) continue;
      const label = element('label', '', labels[field]);
      const input = element('input');
      input.type = field === 'email' ? 'email' : field === 'phoneNumber' ? 'tel' : 'text';
      input.name = field;
      input.value = values[field];
      input.addEventListener('input', () => {
        values[field] = input.value;
      });
      label.appendChild(input);
      if (showErrors && fieldError(field))
        label.appendChild(element('span', 'mf-chat-booking-invalid', fieldError(field)));
      form.appendChild(label);
    }
    const checkbox = (
      text: string,
      isChecked: boolean,
      onChange: (value: boolean) => void,
      invalid: boolean,
      link?: string | null
    ) => {
      const label = element('label', 'mf-chat-booking-check');
      const input = element('input');
      input.type = 'checkbox';
      input.checked = isChecked;
      input.addEventListener('change', () => onChange(input.checked));
      const textNode = element('span', invalid ? 'mf-chat-booking-invalid' : '', text);
      if (link) {
        const anchor = element('a', '', copy.privacyLink);
        anchor.href = link;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        textNode.append(' ', anchor);
      }
      label.append(input, textNode);
      return label;
    };
    for (const box of booking.customBookingCheckboxes) {
      const onChange = (value: boolean) => {
        checked[box.id] = value;
      };
      form.appendChild(
        checkbox(
          box.text[copy.locale],
          checked[box.id] === true,
          onChange,
          showErrors && box.required && !checked[box.id]
        )
      );
    }
    const onPrivacy = (value: boolean) => {
      privacy = value;
    };
    form.appendChild(
      checkbox(copy.privacyConsent, privacy, onPrivacy, showErrors && !privacy, booking.privacyPolicyUrl)
    );
    if (error) form.appendChild(element('div', 'mf-chat-booking-error', error));
    const send = element('button', 'mf-chat-booking-submit', submitting ? copy.submitting : copy.submit);
    send.type = 'submit';
    send.disabled = submitting || !current.reservationId;
    form.appendChild(send);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void submit();
    });
    return [...parts, form];
  }

  function render(): void {
    card.replaceChildren(
      element('div', 'mf-chat-booking-title', copy.title),
      element(
        'div',
        'mf-chat-booking-meta',
        bookingMeta(copy, booking.name, booking.durationMinutes, copy.location(booking.locationType))
      ),
      ...(error && !selection ? [element('div', 'mf-chat-booking-warning', error)] : []),
      ...(selection ? renderDetails(selection) : renderPicker())
    );
  }

  void loadDay();
  return card;
}
