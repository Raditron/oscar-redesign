// The composition root: the one place that decides which implementation each port gets and builds every object,
// by hand, through constructors. No DI container: the whole object graph is readable top to bottom right here.
// Each aggregate adds its repository, its service and its router below, in the same three steps.
import type { Express } from 'express';
import type { Db } from 'mongodb';
import { AdminAuthService } from './application/auth/admin-auth-service.ts';
import { FailedLoginLimit } from './application/auth/failed-login-limit.ts';
import { BaseSpiritService } from './application/base-spirits/base-spirit-service.ts';
import { addStartingBaseSpirits } from './application/base-spirits/starting-base-spirits.ts';
import { CategoryService } from './application/categories/category-service.ts';
import { CocktailService } from './application/cocktails/cocktail-service.ts';
import { EventService } from './application/events/event-service.ts';
import { HappyHourService } from './application/happy-hour/happy-hour-service.ts';
import { addStartingHappyHour } from './application/happy-hour/starting-happy-hour.ts';
import { HealthService } from './application/health/health-service.ts';
import type { Clock } from './application/ports/clock.ts';
import { SectionService } from './application/sections/section-service.ts';
import { addStartingSections } from './application/sections/starting-sections.ts';
import { SpecialNightService } from './application/special-nights/special-night-service.ts';
import { VenueSettingsService } from './application/venue-settings/venue-settings-service.ts';
import type { Config } from './config.ts';
import { BcryptAdminPassword } from './infrastructure/auth/bcrypt-admin-password.ts';
import { JwtSessionTokens } from './infrastructure/auth/jwt-session-tokens.ts';
import { MongoBaseSpiritRepository } from './infrastructure/mongo/mongo-base-spirit-repository.ts';
import { MongoCategoryRepository } from './infrastructure/mongo/mongo-category-repository.ts';
import { MongoCocktailRepository } from './infrastructure/mongo/mongo-cocktail-repository.ts';
import { MongoDatabaseProbe } from './infrastructure/mongo/mongo-database-probe.ts';
import { MongoEventRepository } from './infrastructure/mongo/mongo-event-repository.ts';
import { MongoHappyHourRepository } from './infrastructure/mongo/mongo-happy-hour-repository.ts';
import { MongoPhotoStore } from './infrastructure/mongo/mongo-photo-store.ts';
import { MongoSectionRepository } from './infrastructure/mongo/mongo-section-repository.ts';
import { MongoSpecialNightRepository } from './infrastructure/mongo/mongo-special-night-repository.ts';
import { MongoVenueSettingsRepository } from './infrastructure/mongo/mongo-venue-settings-repository.ts';
import { VenueSettingsScheduleProvider } from './infrastructure/schedule/venue-settings-schedule-provider.ts';
import { loginRouter } from './interface/http/auth/login-router.ts';
import { requireAdmin } from './interface/http/auth/require-admin.ts';
import { baseSpiritsRouter } from './interface/http/base-spirits/base-spirits-router.ts';
import { categoriesRouter } from './interface/http/categories/categories-router.ts';
import { cocktailsRouter } from './interface/http/cocktails/cocktails-router.ts';
import { eventsRouter } from './interface/http/events/events-router.ts';
import { happyHourRouter } from './interface/http/happy-hour/happy-hour-router.ts';
import { healthRouter } from './interface/http/health/health-router.ts';
import { createHttpApp } from './interface/http/http-app.ts';
import type { Logger } from './interface/http/logger.ts';
import { photosRouter } from './interface/http/photos/photos-router.ts';
import { sectionsRouter } from './interface/http/sections/sections-router.ts';
import { specialNightsRouter } from './interface/http/special-nights/special-nights-router.ts';
import { venueSettingsRouter } from './interface/http/venue-settings/venue-settings-router.ts';

/**
 * What differs between a real run and a test, so it is handed in rather than created here: main.ts passes the
 * real env config, database, system clock and console; tests pass an in-memory database, a fixed clock and a
 * silent logger.
 */
export interface AppDependencies {
  readonly config: Config;
  readonly db: Db;
  readonly clock: Clock;
  readonly logger: Logger;
}

/** Builds the whole backend and returns it as an Express app, ready to listen() or to be called by Supertest. */
export function composeApp({ config, db, clock, logger }: AppDependencies): Express {
  // infrastructure: adapters for the ports
  const databaseProbe = new MongoDatabaseProbe(db);
  const adminPassword = new BcryptAdminPassword(config.auth.adminPasswordHash);
  const sessionTokens = new JwtSessionTokens(config.auth.jwtSecret, clock);
  const eventRepository = new MongoEventRepository(db);
  const venueSettingsRepository = new MongoVenueSettingsRepository(db);
  const happyHourRepository = new MongoHappyHourRepository(db);
  const categoryRepository = new MongoCategoryRepository(db);
  const cocktailRepository = new MongoCocktailRepository(db);
  const baseSpiritRepository = new MongoBaseSpiritRepository(db);
  const sectionRepository = new MongoSectionRepository(db);
  // Cocktails' photos are files in the database's `photos` collection, which the photos router below serves. A file it
  // can't remove is logged, like an unexpected error. At most 1120 px wide: twice the 560 CSS pixels the site shows one
  // at, for sharp phone screens.
  const cocktailPhotos = new MongoPhotoStore({ db, maxWidth: 1120, clock, log: logger });
  // Special nights' Banners, in the same collection, served the same way. At most 1920 px wide (#46): a Banner spans
  // the menu page, shown whole, on a wide screen too.
  const bannerPhotos = new MongoPhotoStore({ db, maxWidth: 1920, clock, log: logger });
  const specialNightRepository = new MongoSpecialNightRepository(db);
  // The bar's hours are the ones an Admin keeps in the VenueSettings: the one line that tells Events where to look.
  const scheduleProvider = new VenueSettingsScheduleProvider(venueSettingsRepository);

  // application: use cases, given ports only
  const health = new HealthService(databaseProbe, clock);
  const adminAuth = new AdminAuthService(adminPassword, sessionTokens, new FailedLoginLimit(), clock);
  const events = new EventService(eventRepository, scheduleProvider, clock);
  const venueSettings = new VenueSettingsService({ venueSettings: venueSettingsRepository, happyHours: happyHourRepository });
  const categories = new CategoryService({
    categories: categoryRepository,
    sections: sectionRepository,
    nights: specialNightRepository,
  });
  const cocktails = new CocktailService({
    cocktails: cocktailRepository,
    photos: cocktailPhotos,
    nights: specialNightRepository,
    baseSpirits: baseSpiritRepository,
  });
  const happyHour = new HappyHourService({
    happyHours: happyHourRepository,
    venueSettings: venueSettingsRepository,
    categories: categoryRepository,
    cocktails: cocktailRepository,
  });
  const baseSpirits = new BaseSpiritService({ baseSpirits: baseSpiritRepository, cocktails: cocktailRepository });
  const sections = new SectionService({ sections: sectionRepository, categories: categoryRepository });
  const specialNights = new SpecialNightService({
    nights: specialNightRepository,
    banners: bannerPhotos,
    cocktails: cocktailRepository,
    categories: categoryRepository,
    sections: sectionRepository,
  });

  // interface: HTTP, one router per resource
  return createHttpApp({
    cors: config.cors,
    trustProxyHops: config.trustProxyHops,
    routers: [
      healthRouter(health),
      loginRouter(adminAuth),
      eventsRouter(events),
      venueSettingsRouter(venueSettings),
      happyHourRouter(happyHour),
      categoriesRouter(categories),
      cocktailsRouter(cocktails),
      baseSpiritsRouter(baseSpirits),
      sectionsRouter(sections),
      specialNightsRouter(specialNights),
      // Either store finds any photo, Banners too: both keep their files in the one collection.
      photosRouter(cocktailPhotos),
    ],
    requireAdmin: requireAdmin(adminAuth),
    logger,
  });
}

/**
 * What a backend does on its database as it starts, before it serves anyone: the starting Base spirits (#58;
 * ARCHITECTURE.md, "Base spirits: the API"), the starting Sections (#60; "Sections: the API") and the starting HappyHour
 * (#65; "Happy hour: the API"). Apart from
 * composeApp, which only builds objects, so a test of a database that is down still composes a backend.
 */
export async function prepareDatabase(db: Db): Promise<void> {
  await addStartingBaseSpirits(new MongoBaseSpiritRepository(db));
  await addStartingSections(new MongoSectionRepository(db));
  await addStartingHappyHour({ happyHours: new MongoHappyHourRepository(db), venueSettings: new MongoVenueSettingsRepository(db) });
}
