import type { Weekday } from '../../../domain/shared/calendar-date.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import type { DayHours } from '../../../domain/shared/weekly-schedule.ts';
import type { VenueSettings } from '../../../domain/venue-settings/venue-settings.ts';

// How the VenueSettings look on the wire, the same for guests and for the admin panel: the HTTP layer decides this,
// not the domain.

/** One weekday's hours, HH:MM on Sofia's wall clock; a close after midnight is the earlier time. Null on a closed day. */
export type DayHoursJson = { readonly opensAt: string; readonly closesAt: string } | null;

export interface VenueSettingsJson {
  readonly weeklySchedule: Readonly<Record<Weekday, DayHoursJson>>;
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

export function venueSettingsJson({ weeklySchedule, happyHour, contacts }: VenueSettings): VenueSettingsJson {
  return {
    weeklySchedule: {
      monday: dayHoursJson(weeklySchedule.hoursOn('monday')),
      tuesday: dayHoursJson(weeklySchedule.hoursOn('tuesday')),
      wednesday: dayHoursJson(weeklySchedule.hoursOn('wednesday')),
      thursday: dayHoursJson(weeklySchedule.hoursOn('thursday')),
      friday: dayHoursJson(weeklySchedule.hoursOn('friday')),
      saturday: dayHoursJson(weeklySchedule.hoursOn('saturday')),
      sunday: dayHoursJson(weeklySchedule.hoursOn('sunday')),
    },
    happyHour: { from: happyHour.from.toString(), to: happyHour.to.toString(), discountPercent: happyHour.discountPercent },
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
