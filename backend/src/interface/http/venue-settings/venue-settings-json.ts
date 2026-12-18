import { eachWeekday, type Weekday } from '../../../domain/shared/calendar-date.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import type { DayHours } from '../../../domain/shared/weekly-schedule.ts';
import type { VenueSettingsWithOldHappyHour } from '../../../application/venue-settings/venue-settings-service.ts';

// How the VenueSettings look on the wire, the same for guests and for the admin panel: the HTTP layer decides this,
// not the domain.

/** One weekday's hours, HH:MM on Sofia's wall clock; a close after midnight is the earlier time. Null on a closed day. */
export type DayHoursJson = { readonly opensAt: string; readonly closesAt: string } | null;

export interface VenueSettingsJson {
  readonly weeklySchedule: Readonly<Record<Weekday, DayHoursJson>>;
  /**
   * The happy hour as the site before #65 reads it, one window and one percentage, worked out from the HappyHour
   * (HappyHour.asOneWindow): the site and the admin panel of today read `happyHour.from` unconditionally. Dropped in a
   * follow-up, once the new site is uploaded.
   */
  readonly happyHour: { readonly from: string; readonly to: string; readonly discountPercent: number };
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
}

export function venueSettingsJson({ venueSettings, happyHour }: VenueSettingsWithOldHappyHour): VenueSettingsJson {
  const { weeklySchedule, contacts } = venueSettings;
  return {
    weeklySchedule: eachWeekday((weekday) => dayHoursJson(weeklySchedule.hoursOn(weekday))),
    happyHour: { from: happyHour.window.from.toString(), to: happyHour.window.to.toString(), discountPercent: happyHour.discountPercent },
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

function dayHoursJson(hours: DayHours): DayHoursJson {
  return hours.times === null ? null : { opensAt: hours.times.opensAt.toString(), closesAt: hours.times.closesAt.toString() };
}
