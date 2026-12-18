import type { CategoryRepository } from '../../domain/categories/category-repository.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import { COCKTAIL_GROUP_KEYS, HappyHour, type HappyHourDetails, type KnownKeys } from '../../domain/happy-hour/happy-hour.ts';
import type { HappyHourRepository } from '../../domain/happy-hour/happy-hour-repository.ts';
import type { VenueSettingsRepository } from '../../domain/venue-settings/venue-settings-repository.ts';
import { startingHappyHour } from './starting-happy-hour.ts';

/** What the service is built from: where the HappyHour is kept, and what its overrides may name. */
export interface HappyHourServiceParts {
  readonly happyHours: HappyHourRepository;
  /** The old happy hour in it, which the starting HappyHour is built from while none is kept. */
  readonly venueSettings: VenueSettingsRepository;
  /** Every Category, with its MenuItems: the keys and the drinks a override may name. */
  readonly categories: CategoryRepository;
  /** Every Cocktail: the drinks a override may name. */
  readonly cocktails: CocktailRepository;
}

/**
 * The use cases for the HappyHour (#65), one method each. A service orchestrates: it loads and saves through the
 * HappyHourRepository and leaves every rule to the domain (a window, a percentage, a note are checked as the body is
 * parsed into them, and the percentage rule is HappyHour.percentFor). What it adds is the one thing the domain can't
 * know: which categories and drinks the menu has now, to drop the overrides of those that are gone (H5).
 */
export class HappyHourService {
  private readonly happyHours: HappyHourRepository;
  private readonly venueSettings: VenueSettingsRepository;
  private readonly categories: CategoryRepository;
  private readonly cocktails: CocktailRepository;

  constructor({ happyHours, venueSettings, categories, cocktails }: HappyHourServiceParts) {
    this.happyHours = happyHours;
    this.venueSettings = venueSettings;
    this.categories = categories;
    this.cocktails = cocktails;
  }

  /**
   * What guests and the admin panel read: the HappyHour as last saved, or the starting one when none is kept (a backend
   * adds it as it starts, so only a database that went without that is read so), less the overrides of a category or a
   * drink that is gone. The stored one is left as it is: the next save drops them.
   */
  async get(): Promise<HappyHour> {
    const saved = (await this.happyHours.find()) ?? (await startingHappyHour(this.venueSettings));
    return saved.withoutUnknown(await this.knownKeys());
  }

  /** Saves the HappyHour as given, whole, less the overrides of what is gone, and returns it as saved. */
  async replace(details: HappyHourDetails): Promise<HappyHour> {
    const replacement = HappyHour.of(details).withoutUnknown(await this.knownKeys());
    await this.happyHours.save(replacement);
    return replacement;
  }

  /**
   * The keys and ids the menu has now. The ids of drinks that are hidden count too: hiding is not deleting, and the
   * drink may be shown again. A Special night's own items don't: they are never discounted (H6).
   */
  private async knownKeys(): Promise<KnownKeys> {
    const [categories, cocktails] = await Promise.all([this.categories.findAll(), this.cocktails.findAll()]);
    return {
      categoryKeys: new Set([...COCKTAIL_GROUP_KEYS, ...categories.map((category) => category.id)]),
      drinkIds: new Set([...cocktails.map((cocktail) => cocktail.id), ...categories.flatMap((category) => category.items.map((item) => item.id))]),
    };
  }
}
