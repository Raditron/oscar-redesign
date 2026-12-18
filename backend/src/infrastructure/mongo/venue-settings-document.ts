import { eachWeekday, type Weekday } from '../../domain/shared/calendar-date.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { TimeOfDay } from '../../domain/shared/time-of-day.ts';
import { DayHours, WeeklySchedule } from '../../domain/shared/weekly-schedule.ts';
import { HappyHourWindow } from '../../domain/happy-hour/happy-hour-window.ts';
import type { OneWindowHappyHour } from '../../domain/happy-hour/one-window-happy-hour.ts';
import { Contacts } from '../../domain/venue-settings/contacts.ts';
import { EmailAddress } from '../../domain/venue-settings/email-address.ts';
import { InstagramHandle } from '../../domain/venue-settings/instagram-handle.ts';
import { PhoneNumber } from '../../domain/venue-settings/phone-number.ts';
import { VenueSettings } from '../../domain/venue-settings/venue-settings.ts';
import { WebLink } from '../../domain/venue-settings/web-link.ts';
import { restoring } from './restoring.ts';

/** The one document in the `venueSettings` collection: there is exactly one VenueSettings, so one fixed id. */
export const VENUE_SETTINGS_ID = 'venue-settings';

/** One weekday's hours, HH:MM on the bar's wall clock; null on a closed day. */
type DayHoursDocument = { readonly opensAt: string; readonly closesAt: string } | null;

/**
 * How the VenueSettings are kept in the `venueSettings` collection: plain data that MongoDB can store. As with every
 * document, its shape is a storage decision and the VenueSettings' is a domain one; this file is where the two meet.
 *
 * What it keeps is everything of the VenueSettings, `_id` apart (toVenueSettingsFields): a save sets those fields and
 * leaves any other alone, so the `happyHour` a backend before #65 kept here stays, as the old happy hour the site's
 * fallback and the starting HappyHour read (VenueSettingsRepository.findOldHappyHour).
 */
export interface VenueSettingsDocument {
  readonly _id: typeof VENUE_SETTINGS_ID;
  readonly weeklySchedule: Readonly<Record<Weekday, DayHoursDocument>>;
  readonly contacts: {
    readonly reservationPhone: string;
    readonly generalEmail: string;
    readonly eventsEmail: string;
    readonly eventsPhone: string;
    readonly address: PlainLocalizedText;
    readonly mapsUrl: string;
    readonly instagramHandle: string;
    readonly facebookUrl: string;
  };
  /** Only on a document a backend before #65 saved (or the seed of one): never written by this one. */
  readonly happyHour?: { readonly from: string; readonly to: string; readonly discountPercent: number };
}

/** The fields a save sets, which is every one of the VenueSettings. */
export type VenueSettingsFields = Omit<VenueSettingsDocument, '_id' | 'happyHour'>;

export function toVenueSettingsFields(venueSettings: VenueSettings): VenueSettingsFields {
  const { weeklySchedule, contacts } = venueSettings;
  return {
    weeklySchedule: eachWeekday((weekday) => dayHoursDocument(weeklySchedule.hoursOn(weekday))),
    contacts: {
      reservationPhone: contacts.reservationPhone.toString(),
      generalEmail: contacts.generalEmail.toString(),
      eventsEmail: contacts.eventsEmail.toString(),
      eventsPhone: contacts.eventsPhone.toString(),
      address: contacts.address.toPlain(),
      mapsUrl: contacts.mapsUrl.toString(),
      instagramHandle: contacts.instagramHandle.toString(),
      facebookUrl: contacts.facebookUrl.toString(),
    },
  };
}

/** The way back goes through the domain's own factories (see `restoring`). */
export function toVenueSettings(document: VenueSettingsDocument): VenueSettings {
  return restoring('venueSettings', document._id, () => {
    const { weeklySchedule } = document;
    return VenueSettings.of({
      weeklySchedule: WeeklySchedule.of(eachWeekday((weekday) => dayHours(weeklySchedule[weekday]))),
      contacts: Contacts.of({
        reservationPhone: PhoneNumber.parse(document.contacts.reservationPhone),
        generalEmail: EmailAddress.parse(document.contacts.generalEmail),
        eventsEmail: EmailAddress.parse(document.contacts.eventsEmail),
        eventsPhone: PhoneNumber.parse(document.contacts.eventsPhone),
        address: LocalizedText.of(document.contacts.address),
        mapsUrl: WebLink.parse(document.contacts.mapsUrl),
        instagramHandle: InstagramHandle.parse(document.contacts.instagramHandle),
        facebookUrl: WebLink.parse(document.contacts.facebookUrl),
      }),
    });
  });
}

/** The happy hour the document was saved with before #65, if it has one. */
export function toOldHappyHour(document: VenueSettingsDocument): OneWindowHappyHour | undefined {
  const { happyHour } = document;
  if (happyHour === undefined) return undefined;
  return restoring('venueSettings', document._id, () => ({
    window: HappyHourWindow.of({ from: TimeOfDay.parse(happyHour.from), to: TimeOfDay.parse(happyHour.to) }),
    discountPercent: happyHour.discountPercent,
  }));
}

function dayHoursDocument(hours: DayHours): DayHoursDocument {
  return hours.times === null ? null : { opensAt: hours.times.opensAt.toString(), closesAt: hours.times.closesAt.toString() };
}

function dayHours(document: DayHoursDocument): DayHours {
  return document === null ? DayHours.closed() : DayHours.open(TimeOfDay.parse(document.opensAt), TimeOfDay.parse(document.closesAt));
}
