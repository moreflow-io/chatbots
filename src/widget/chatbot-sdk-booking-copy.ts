import type { ChatbotMeetingLocationType, ChatbotPublicConfig } from '../index';
// Named JSON imports: the SDK bundle keeps only these strings of the shared message catalogs.
import {
  chatbot_booking_change_time as changeTimeDe,
  chatbot_booking_confirmed_email as confirmedEmailDe,
  chatbot_booking_confirmed_email_formal as confirmedEmailFormalDe,
  chatbot_booking_confirmed_title as confirmedTitleDe,
  public_booking_location_custom_link as customLinkDe,
  chatbot_booking_degraded as degradedDe,
  chatbot_booking_duration as durationDe,
  chatbot_booking_edit_details as editDetailsDe,
  chatbot_booking_email as emailDe,
  chatbot_booking_failed as failedDe,
  chatbot_booking_failed_formal as failedFormalDe,
  chatbot_booking_first_name as firstNameDe,
  public_booking_location_google_meet as googleMeetDe,
  chatbot_booking_hold_failed as holdFailedDe,
  chatbot_booking_hold_failed_formal as holdFailedFormalDe,
  chatbot_booking_holding as holdingDe,
  public_booking_location_in_person as inPersonDe,
  chatbot_booking_invalid_email as invalidEmailDe,
  chatbot_booking_last_name as lastNameDe,
  chatbot_booking_load_failed as loadFailedDe,
  chatbot_booking_loading as loadingDe,
  chatbot_booking_next_day as nextDayDe,
  chatbot_booking_no_slots as noSlotsDe,
  chatbot_booking_optional as optionalDe,
  public_booking_location_phone as phoneCallDe,
  chatbot_booking_phone as phoneDe,
  chatbot_booking_previous_day as previousDayDe,
  chatbot_booking_privacy_consent as privacyConsentDe,
  chatbot_booking_privacy_link as privacyLinkDe,
  chatbot_booking_required as requiredDe,
  chatbot_booking_retry as retryDe,
  public_booking_location_moreflow_room as roomDe,
  chatbot_booking_submit as submitDe,
  chatbot_booking_submitting as submittingDe,
  public_booking_location_microsoft_teams as teamsDe,
  chatbot_booking_timezone as timeZoneDe,
  chatbot_booking_title as titleDe,
} from './de.generated.json';
import {
  chatbot_booking_change_time as changeTimeEn,
  chatbot_booking_confirmed_email as confirmedEmailEn,
  chatbot_booking_confirmed_title as confirmedTitleEn,
  public_booking_location_custom_link as customLinkEn,
  chatbot_booking_degraded as degradedEn,
  chatbot_booking_duration as durationEn,
  chatbot_booking_edit_details as editDetailsEn,
  chatbot_booking_email as emailEn,
  chatbot_booking_failed as failedEn,
  chatbot_booking_first_name as firstNameEn,
  public_booking_location_google_meet as googleMeetEn,
  chatbot_booking_hold_failed as holdFailedEn,
  chatbot_booking_holding as holdingEn,
  public_booking_location_in_person as inPersonEn,
  chatbot_booking_invalid_email as invalidEmailEn,
  chatbot_booking_last_name as lastNameEn,
  chatbot_booking_load_failed as loadFailedEn,
  chatbot_booking_loading as loadingEn,
  chatbot_booking_next_day as nextDayEn,
  chatbot_booking_no_slots as noSlotsEn,
  chatbot_booking_optional as optionalEn,
  public_booking_location_phone as phoneCallEn,
  chatbot_booking_phone as phoneEn,
  chatbot_booking_previous_day as previousDayEn,
  chatbot_booking_privacy_consent as privacyConsentEn,
  chatbot_booking_privacy_link as privacyLinkEn,
  chatbot_booking_required as requiredEn,
  chatbot_booking_retry as retryEn,
  public_booking_location_moreflow_room as roomEn,
  chatbot_booking_submit as submitEn,
  chatbot_booking_submitting as submittingEn,
  public_booking_location_microsoft_teams as teamsEn,
  chatbot_booking_timezone as timeZoneEn,
  chatbot_booking_title as titleEn,
} from './en.generated.json';

export interface EmbedBookingCopy {
  locale: 'de' | 'en';
  title: string;
  timeZone: string;
  previousDay: string;
  nextDay: string;
  loading: string;
  noSlots: string;
  degraded: string;
  loadFailed: string;
  retry: string;
  changeTime: string;
  holding: string;
  holdFailed: string;
  editDetails: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  optional: string;
  required: string;
  invalidEmail: string;
  privacyConsent: string;
  privacyLink: string;
  submit: string;
  submitting: string;
  failed: string;
  confirmedTitle: string;
  confirmedEmail: string;
  duration(minutes: number): string;
  location(type: ChatbotMeetingLocationType | null): string | null;
}

type CopySettings = Partial<Pick<ChatbotPublicConfig['settings'], 'language' | 'addressForm'>>;

/** The booking card copy in the chatbot's language and German form of address, as the widget's other copy. */
export function embedBookingCopy(settings: CopySettings | null | undefined): EmbedBookingCopy {
  if (settings?.language === 'en') {
    const locations: Record<ChatbotMeetingLocationType, string> = {
      physical: inPersonEn,
      phone: phoneCallEn,
      google_meet: googleMeetEn,
      microsoft_teams: teamsEn,
      custom_link: customLinkEn,
      moreflow_room: roomEn,
    };
    return {
      locale: 'en',
      title: titleEn,
      timeZone: timeZoneEn,
      previousDay: previousDayEn,
      nextDay: nextDayEn,
      loading: loadingEn,
      noSlots: noSlotsEn,
      degraded: degradedEn,
      loadFailed: loadFailedEn,
      retry: retryEn,
      changeTime: changeTimeEn,
      holding: holdingEn,
      holdFailed: holdFailedEn,
      editDetails: editDetailsEn,
      firstName: firstNameEn,
      lastName: lastNameEn,
      email: emailEn,
      phone: phoneEn,
      optional: optionalEn,
      required: requiredEn,
      invalidEmail: invalidEmailEn,
      privacyConsent: privacyConsentEn,
      privacyLink: privacyLinkEn,
      submit: submitEn,
      submitting: submittingEn,
      failed: failedEn,
      confirmedTitle: confirmedTitleEn,
      confirmedEmail: confirmedEmailEn,
      duration: (minutes) => durationEn.replace('{minutes}', String(minutes)),
      location: (type) => (type ? locations[type] : null),
    };
  }
  const formal = settings?.addressForm !== 'informal';
  const locations: Record<ChatbotMeetingLocationType, string> = {
    physical: inPersonDe,
    phone: phoneCallDe,
    google_meet: googleMeetDe,
    microsoft_teams: teamsDe,
    custom_link: customLinkDe,
    moreflow_room: roomDe,
  };
  return {
    locale: 'de',
    title: titleDe,
    timeZone: timeZoneDe,
    previousDay: previousDayDe,
    nextDay: nextDayDe,
    loading: loadingDe,
    noSlots: noSlotsDe,
    degraded: degradedDe,
    loadFailed: loadFailedDe,
    retry: retryDe,
    changeTime: changeTimeDe,
    holding: holdingDe,
    holdFailed: formal ? holdFailedFormalDe : holdFailedDe,
    editDetails: editDetailsDe,
    firstName: firstNameDe,
    lastName: lastNameDe,
    email: emailDe,
    phone: phoneDe,
    optional: optionalDe,
    required: requiredDe,
    invalidEmail: invalidEmailDe,
    privacyConsent: privacyConsentDe,
    privacyLink: privacyLinkDe,
    submit: submitDe,
    submitting: submittingDe,
    failed: formal ? failedFormalDe : failedDe,
    confirmedTitle: confirmedTitleDe,
    confirmedEmail: formal ? confirmedEmailFormalDe : confirmedEmailDe,
    duration: (minutes) => durationDe.replace('{minutes}', String(minutes)),
    location: (type) => (type ? locations[type] : null),
  };
}
