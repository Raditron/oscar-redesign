import type { ScheduleProvider } from '../../application/ports/schedule-provider.ts';
import { DayHours, WeeklySchedule } from '../../domain/shared/weekly-schedule.ts';
import type { VenueSettingsRepository } from '../../domain/venue-settings/venue-settings-repository.ts';

/**
 * Before the first save there are no VenueSettings, so no hours: every day counts as closed, and an Event is upcoming
 * from its own date in Sofia, with no night carried past midnight.
 */
const NEVER_OPEN = WeeklySchedule.of({
  monday: DayHours.closed(),
  tuesday: DayHours.closed(),
  wednesday: DayHours.closed(),
  thursday: DayHours.closed(),
  friday: DayHours.closed(),
  saturday: DayHours.closed(),
  sunday: DayHours.closed(),
});

/**
 * Adapter: the ScheduleProvider port, answered with the WeeklySchedule an Admin keeps in the VenueSettings. It reads
 * them at every call, so the hours an Admin saves decide which Events are upcoming at once, with no restart. It is
 * the one thing that changed to make the hours editable: the Events code is as it was.
 */
export class VenueSettingsScheduleProvider implements ScheduleProvider {
  private readonly venueSettings: VenueSettingsRepository;

  constructor(venueSettings: VenueSettingsRepository) {
    this.venueSettings = venueSettings;
  }

  async weeklySchedule(): Promise<WeeklySchedule> {
    const saved = await this.venueSettings.find();
    return saved === undefined ? NEVER_OPEN : saved.weeklySchedule;
  }
}
