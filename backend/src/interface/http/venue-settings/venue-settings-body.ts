import { z } from 'zod';
import { eachWeekday } from '../../../domain/shared/calendar-date.ts';
import { TimeOfDay } from '../../../domain/shared/time-of-day.ts';
import { DayHours, WeeklySchedule } from '../../../domain/shared/weekly-schedule.ts';
import { LocalizedText } from '../../../domain/shared/localized-text.ts';
import { addressLine, Contacts } from '../../../domain/venue-settings/contacts.ts';
import { EmailAddress } from '../../../domain/venue-settings/email-address.ts';
import { InstagramHandle } from '../../../domain/venue-settings/instagram-handle.ts';
import { PhoneNumber } from '../../../domain/venue-settings/phone-number.ts';
import type { VenueSettingsDetails } from '../../../domain/venue-settings/venue-settings.ts';
import { WebLink } from '../../../domain/venue-settings/web-link.ts';
import { parsedText, viaDomain } from '../body-fields.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  weeklySchedule: 'Enter the hours of each weekday, monday to sunday.',
  day: 'Enter the opening and closing time of the day, or null when the bar is closed.',
  opensAt: 'Enter the opening time as HH:MM, e.g. 18:00.',
  closesAt: 'Enter the closing time as HH:MM, e.g. 03:00 for three in the morning.',
  contacts: 'Enter the contacts.',
  address: 'Enter the address in Bulgarian and in English.',
  addressBg: 'Enter the Bulgarian address: street, postcode and city, e.g. ул. „Славянска“ 15, 1000 София.',
  addressEn: 'Enter the English address: street, postcode and city, e.g. 15 Slavyanska St, 1000 Sofia.',
  reservationPhone: 'Enter the reservation phone in international form, e.g. +359 899 666 633.',
  generalEmail: 'Enter the general email address, e.g. oscarclub.sf@gmail.com.',
  eventsEmail: 'Enter the events email address, e.g. events@oscarclubsofia.com.',
  eventsPhone: 'Enter the events phone in international form, e.g. +359 883 30 50 55.',
  mapsUrl: 'Enter the Google Maps link to the bar, starting with https://.',
  instagramHandle: 'Enter the Instagram handle alone, e.g. oscarclub_official.',
  facebookUrl: 'Enter the link to the Facebook page, starting with https://.',
} as const;

// A day is closed (null), or has both times; a day that opens and closes at the same time is refused by DayHours,
// and the refusal is on the day.
const dayHours = z
  .object(
    {
      opensAt: parsedText(MESSAGES.opensAt, TimeOfDay.parse),
      closesAt: parsedText(MESSAGES.closesAt, TimeOfDay.parse),
    },
    { error: MESSAGES.day },
  )
  .nullable()
  .transform(viaDomain((times) => (times === null ? DayHours.closed() : DayHours.open(times.opensAt, times.closesAt))));

const weeklySchedule = z
  .object(eachWeekday(() => dayHours), { error: MESSAGES.weeklySchedule })
  .transform((days) => WeeklySchedule.of(days));

// The address in both languages, each one the site can cut ("<street>, <postcode> <city>": addressLine, the
// domain's), so a refusal stands on the language it is about
const address = z
  .object(
    { bg: parsedText(MESSAGES.addressBg, addressLine), en: parsedText(MESSAGES.addressEn, addressLine) },
    { error: MESSAGES.address },
  )
  .transform((texts) => LocalizedText.of(texts));

const contacts = z
  .object(
    {
      reservationPhone: parsedText(MESSAGES.reservationPhone, PhoneNumber.parse),
      generalEmail: parsedText(MESSAGES.generalEmail, EmailAddress.parse),
      eventsEmail: parsedText(MESSAGES.eventsEmail, EmailAddress.parse),
      eventsPhone: parsedText(MESSAGES.eventsPhone, PhoneNumber.parse),
      address,
      mapsUrl: parsedText(MESSAGES.mapsUrl, WebLink.parse),
      instagramHandle: parsedText(MESSAGES.instagramHandle, InstagramHandle.parse),
      facebookUrl: parsedText(MESSAGES.facebookUrl, WebLink.parse),
    },
    { error: MESSAGES.contacts },
  )
  .transform((details) => Contacts.of(details));

/**
 * The body of PUT /admin/venue-settings: the VenueSettings as the admin panel sends them, all of it, since a save
 * replaces them whole. The `happyHour` an admin panel from before #65 still sends along is not read: the happy hour is the
 * HappyHour aggregate's now (PUT /admin/happy-hour), and zod drops what a schema doesn't name.
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`contacts.eventsEmail`),
 * and a body that passes is turned into domain values here, at the edge. A time, a phone, an email or a link is
 * parsed by its own value object, so its rule is the domain's and its message is the domain's too. A closed day is an
 * explicit null, never a missing key.
 */
export const VenueSettingsBody = z
  .object({ weeklySchedule, contacts })
  .transform((details): VenueSettingsDetails => details);
