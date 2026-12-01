// Seam: the domain layer, without HTTP or a database. The VenueSettings are the bar's own details: its
// WeeklySchedule, its HappyHour and its Contacts, of which there is exactly one set. Each part refuses what it can't
// be on its own (see their own tests); these check what the whole keeps.
import { describe, expect, it } from 'vitest';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { TimeOfDay } from '../../src/domain/shared/time-of-day.ts';
import { Contacts, InvalidAddressError } from '../../src/domain/venue-settings/contacts.ts';
import { EmailAddress } from '../../src/domain/venue-settings/email-address.ts';
import { HappyHour } from '../../src/domain/venue-settings/happy-hour.ts';
import { InstagramHandle } from '../../src/domain/venue-settings/instagram-handle.ts';
import { PhoneNumber } from '../../src/domain/venue-settings/phone-number.ts';
import { VenueSettings } from '../../src/domain/venue-settings/venue-settings.ts';
import { WebLink } from '../../src/domain/venue-settings/web-link.ts';
import { BAR_HOURS } from '../support/bar-hours.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

const MAPS_URL = 'https://www.google.com/maps/dir/?api=1&destination=Oscar+Club+Cocktail+bar%2C+Slavyanska+15%2C+Sofia';

const SITE_ADDRESS = { bg: 'ул. „Славянска“ 15, 1000 София', en: '15 Slavyanska St, 1000 Sofia' };

const siteContacts = (address = SITE_ADDRESS) =>
  Contacts.of({
    reservationPhone: PhoneNumber.parse('+359 899 666 633'),
    generalEmail: EmailAddress.parse('oscarclub.sf@gmail.com'),
    eventsEmail: EmailAddress.parse('events@oscarclubsofia.com'),
    eventsPhone: PhoneNumber.parse('+359 883 30 50 55'),
    address: LocalizedText.of(address),
    mapsUrl: WebLink.parse(MAPS_URL),
    instagramHandle: InstagramHandle.parse('oscarclub_official'),
    facebookUrl: WebLink.parse('https://www.facebook.com/OscarClub.sf'),
  });

const siteHappyHour = () => HappyHour.of({ from: TimeOfDay.parse('18:00'), to: TimeOfDay.parse('20:00'), discountPercent: 50 });

describe('Contacts', () => {
  it('keeps the reservation phone, the general and events emails, the events phone, the address with its directions, Instagram and Facebook', () => {
    const contacts = siteContacts();

    expect(contacts.reservationPhone.toString()).toBe('+359 899 666 633');
    expect(contacts.generalEmail.toString()).toBe('oscarclub.sf@gmail.com');
    expect(contacts.eventsEmail.toString()).toBe('events@oscarclubsofia.com');
    expect(contacts.eventsPhone.toString()).toBe('+359 883 30 50 55');
    expect(contacts.address.en).toBe('15 Slavyanska St, 1000 Sofia');
    expect(contacts.mapsUrl.toString()).toBe(MAPS_URL);
    expect(contacts.instagramHandle.toString()).toBe('oscarclub_official');
    expect(contacts.facebookUrl.toString()).toBe('https://www.facebook.com/OscarClub.sf');
  });

  // The site cuts the address at its last ", " and reads a postcode that starts with a figure, then the city
  // (js/main.js, [#39 venue]), so an address it couldn't cut is refused, in either language
  it.each([
    ['with no comma', { ...SITE_ADDRESS, bg: 'ул. „Славянска“ 15 1000 София' }],
    ['with no postcode', { ...SITE_ADDRESS, en: '15 Slavyanska St, Sofia' }],
    ['with a postcode and no city', { ...SITE_ADDRESS, en: '15 Slavyanska St, 1000' }],
    ['with nothing before the comma', { ...SITE_ADDRESS, bg: ', 1000 София' }],
  ])('refuses an address not written "street, postcode city": %s', (_case, address) => {
    expectRefusal(() => siteContacts(address), InvalidAddressError);
  });

  it('keeps an address with commas in the street, cut at the last one', () => {
    const address = { ...SITE_ADDRESS, en: 'Office 2, 15 Slavyanska St, 1000 Sofia' };

    expect(siteContacts(address).address.en).toBe('Office 2, 15 Slavyanska St, 1000 Sofia');
  });
});

describe('VenueSettings', () => {
  it('keeps the WeeklySchedule, the HappyHour and the Contacts', () => {
    const settings = VenueSettings.of({ weeklySchedule: BAR_HOURS, happyHour: siteHappyHour(), contacts: siteContacts() });

    expect(settings.weeklySchedule.hoursOn('saturday').times?.closesAt.toString()).toBe('03:00');
    expect(settings.happyHour.discountPercent).toBe(50);
    expect(settings.contacts.instagramHandle.toString()).toBe('oscarclub_official');
  });
});
