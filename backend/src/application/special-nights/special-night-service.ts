import type { CategoryRepository } from '../../domain/categories/category-repository.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import type { SectionRepository } from '../../domain/sections/section-repository.ts';
import type { LocalizedText } from '../../domain/shared/localized-text.ts';
import type { Photo } from '../../domain/shared/photo.ts';
import { guestMenuOf, type GuestMenu, type RegularMenu } from '../../domain/special-nights/guest-menu.ts';
import { refuseUnknownPicks } from '../../domain/special-nights/special-night-menu.ts';
import { inAdminListOrder } from '../../domain/special-nights/special-night-lists.ts';
import { isOn, refuseDeletingTheNightOn, refuseEmptyMenu } from '../../domain/special-nights/special-night-on.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';
import { SpecialNight, type SpecialNightDetails } from '../../domain/special-nights/special-night.ts';
import { PhotoFiles, type PhotoUpload } from '../photos/photo-files.ts';
import type { PhotoStore } from '../ports/photo-store.ts';
import { SpecialNightNotFoundError } from './special-night-errors.ts';

/**
 * A night's details as one Save of its form sends them. Whether it shows the regular menu too (#59) may be left out:
 * the admin panel from before #59 doesn't know it, and the bar may still have that panel for a while once the backend
 * is deployed (the site goes up apart from it, by FTP). Its Saves must never change the switch, so a new night sent
 * without it is off, and a change sent without it keeps what the night has.
 */
export type SentDetails = Omit<SpecialNightDetails, 'showsRegularMenu'> & { readonly showsRegularMenu?: boolean };

/** What the form sends for a new Special night: its details, and its Banner, uploaded with them. */
export interface NewSpecialNightInput {
  readonly details: SentDetails;
  readonly banner: PhotoUpload;
}

/**
 * The Banner as one Save of a night's form sends it: a new one, uploaded (its bytes and alt text), or the words for
 * the one it has (its alt text alone). There is no way to send none: a Special night always has its Banner.
 */
export type BannerChange = PhotoUpload | { readonly alt: LocalizedText };

/** What one Save of a Special night's form sends: which night, its details, and its Banner. */
export interface SpecialNightChange {
  readonly id: string;
  readonly details: SentDetails;
  readonly banner: BannerChange;
}

/**
 * A Special night as guests see it: the night itself (its title, short text and Banner, read from it) and its Guest
 * menu, worked out from the regular menu as it is now.
 */
export interface NightForGuests {
  readonly night: SpecialNight;
  readonly menu: GuestMenu;
}

/** A Special night as the admin panel gets it: the night, and whether it is the one that is On (#49). */
export interface NightForAdmin {
  readonly night: SpecialNight;
  readonly on: boolean;
}

/** What the service is built from: where the nights are kept, the store their Banners go in, and the regular menu. */
export interface SpecialNightServiceParts {
  readonly nights: SpecialNightRepository;
  readonly banners: PhotoStore;
  /** The regular menu a night's Picks are of. */
  readonly cocktails: CocktailRepository;
  readonly categories: CategoryRepository;
  /** The Sections the regular menu's Categories stand in (#60), as the regular menu under a night shows them. */
  readonly sections: SectionRepository;
}

/**
 * The use cases for Special nights, one method each. A service orchestrates: it loads and saves through the
 * SpecialNightRepository, keeps, copies and discards Banner files through the PhotoStore, and leaves every rule to the
 * domain: the night keeps its Banner and its menu and names its copy, special-night-lists.ts orders the nights,
 * refuseUnknownPicks refuses a Pick of something the regular menu doesn't have, and special-night-on.ts says what may be
 * On (#49): a night with a menu to show (a line on its own, or the regular menu under it, #59), and not deleted while
 * it is. The rules about the night and the regular menu at once get what the Cocktails' and the Categories'
 * repositories have, from the service.
 *
 * Which night is On is the repository's one pointer, written in one call (switchOn, switchOff), so at most one night is
 * on and a swap is one change. A check and the write after it are two steps, as for a slug, with nothing to hold them
 * together (no transactions, no locking: one Admin, the bar's staff, is assumed). So two requests at the very same
 * moment, in two tabs, can each pass its check before the other writes:
 *   - a night deleted as it is switched on can leave the pointer naming a night that isn't there, which guests read as
 *     none On (the next switch writes the pointer anew);
 *   - a night switched on as it is saved with nothing on its menu (the save asked whether it was On before it was), or
 *     saved so as it is switched on (the switch counted the lines it had before), is On with an empty menu.
 * The last is what deleting a Cocktail or Category does to the night that is On, by design (the drop is silent): guests
 * see its Banner and title over an empty menu, until an Admin adds a line or switches it off.
 *
 * A Banner is a file and a night is a document, and no one save covers both. So, as for a Cocktail's photo, the order
 * is always: keep the new file (uploaded, or copied), save the night, then discard the file it no longer uses
 * (PhotoFiles, application/photos/photo-files.ts). A night never points at a file that isn't there; if its save
 * fails, the new file is discarded again. Discarding never fails (see PhotoStore), so a saved change is answered as
 * saved.
 */
export class SpecialNightService {
  private readonly nights: SpecialNightRepository;
  private readonly banners: PhotoFiles;
  private readonly cocktails: CocktailRepository;
  private readonly categories: CategoryRepository;
  private readonly sections: SectionRepository;

  constructor({ nights, banners, cocktails, categories, sections }: SpecialNightServiceParts) {
    this.nights = nights;
    this.banners = new PhotoFiles(banners);
    this.cocktails = cocktails;
    this.categories = categories;
    this.sections = sections;
  }

  /**
   * The night that is On, as guests see it; undefined when none is, or when the night the On pointer names is gone
   * (deleted at the very moment it was switched on: see SpecialNightRepository).
   */
  async onForGuests(): Promise<NightForGuests | undefined> {
    const id = await this.nights.idOfTheNightOn();
    const night = id === null ? undefined : await this.nights.findById(id);
    return night === undefined ? undefined : this.forGuests(night);
  }

  /**
   * The night with that id as guests would see it if it were On, whether it is or not: what the admin panel's preview
   * shows (#50). It only reads, so which night is On stays as it is. Throws SpecialNightNotFoundError.
   */
  async previewForGuests(id: string): Promise<NightForGuests> {
    return this.forGuests(await this.found(id));
  }

  /** What the admin panel lists: every Special night, by its Bulgarian title, each saying whether it is On. */
  async listForAdmin(): Promise<NightForAdmin[]> {
    const [nights, idOn] = await Promise.all([this.nights.findAll(), this.nights.idOfTheNightOn()]);
    return inAdminListOrder(nights).map((night) => ({ night, on: isOn({ night, idOn }) }));
  }

  /**
   * Switches the night on, in place of the one that is On, if any: one change, so guests never see both, or neither
   * (see SpecialNightRepository). Switching on the one that is On changes nothing. Throws SpecialNightNotFoundError.
   */
  async switchOn(id: string): Promise<void> {
    const night = await this.found(id);
    refuseEmptyMenu({ night, ...(await this.regularMenu()) });
    await this.nights.switchOn(id);
  }

  /**
   * Switches the night off, if it is the one that is On: then no night is, and guests see the regular menu. One that
   * isn't On is left off, and the one that is stays on. Throws SpecialNightNotFoundError.
   */
  async switchOff(id: string): Promise<void> {
    await this.found(id);
    await this.nights.switchOff(id);
  }

  /**
   * Adds a Special night with its Banner. Throws what the night refuses, UnknownPickError for a Pick of something not on
   * the regular menu, and UnsupportedPhotoError when the Banner isn't a JPEG, PNG or WebP image. Sent without the
   * switch for the regular menu (SentDetails), it is off.
   */
  async add({ details: { showsRegularMenu = false, ...details }, banner }: NewSpecialNightInput): Promise<NightForAdmin> {
    const create = async (kept: Photo) => {
      const night = SpecialNight.create({ details: { ...details, showsRegularMenu }, banner: kept });
      refuseUnknownPicks({ picks: night.picks, ...(await this.regularMenu()) });
      await this.nights.save(night);
      return { night, on: false };
    };
    return this.banners.withUploadKept({ upload: banner, work: create });
  }

  /**
   * Replaces the night's details, and its Banner with a new one uploaded, whose old file then goes; or, with alt text
   * alone, describes the Banner it has anew, the same file. Throws SpecialNightNotFoundError when there is no night with
   * that id (before an upload is looked at), what the night refuses, UnknownPickError, SpecialNightMenuEmptyError when
   * it is On and would be left with no menu to show (guests see a change to the night that is On at once), and
   * UnsupportedPhotoError. Nothing is saved before these pass, so a refused change leaves the stored night as it was.
   * Sent without the switch for the regular menu (SentDetails), it keeps the one the night has.
   */
  async edit({ id, details: { showsRegularMenu, ...details }, banner }: SpecialNightChange): Promise<NightForAdmin> {
    const night = await this.found(id);
    const on = isOn({ night, idOn: await this.nights.idOfTheNightOn() });
    const before = night.banner;
    const change = async (kept: Photo) => {
      night.edit({ details: { ...details, showsRegularMenu: showsRegularMenu ?? night.showsRegularMenu }, banner: kept });
      const regular = await this.regularMenu();
      refuseUnknownPicks({ picks: night.picks, ...regular });
      if (on) refuseEmptyMenu({ night, ...regular });
      await this.nights.save(night);
    };
    await ('bytes' in banner ? this.banners.withUploadKept({ upload: banner, work: change }) : change(before.withAlt(banner.alt)));
    if (night.banner.file !== before.file) await this.banners.discardFileOf(before);
    return { night, on };
  }

  /**
   * Adds a copy of the night (see SpecialNight.duplicate), with a copy of its Banner in a file of its own, so that
   * deleting either night leaves the other its Banner. The copy is off, whatever the night is. Throws
   * SpecialNightNotFoundError.
   */
  async duplicate(id: string): Promise<NightForAdmin> {
    const night = await this.found(id);
    const copy = async (banner: Photo) => {
      const duplicated = night.duplicate({ banner });
      await this.nights.save(duplicated);
      return { night: duplicated, on: false };
    };
    return this.banners.withCopyKept({ photo: night.banner, work: copy });
  }

  /**
   * Throws SpecialNightNotFoundError when there is no night with that id, and SpecialNightOnError when it is the one that
   * is On. Its Banner's file goes with it.
   */
  async delete(id: string): Promise<void> {
    const night = await this.found(id);
    refuseDeletingTheNightOn({ night, idOn: await this.nights.idOfTheNightOn() });
    if (!(await this.nights.delete(id))) throw new SpecialNightNotFoundError();
    await this.banners.discardFileOf(night.banner);
  }

  /**
   * Would take the night's Banner away, which it never allows, so it never returns. Throws SpecialNightNotFoundError,
   * and BannerRequiredError.
   */
  async removeBanner(id: string): Promise<never> {
    return (await this.found(id)).removeBanner();
  }

  /** `night` as guests would see it, given the regular menu as it is now (guestMenuOf). */
  private async forGuests(night: SpecialNight): Promise<NightForGuests> {
    return { night, menu: guestMenuOf({ night, ...(await this.regularMenu()) }) };
  }

  /**
   * The regular menu as it is now: every Cocktail and Category, hidden ones included, and every Section (#60). Loaded
   * once for each use case that needs it: what a night picks may have been deleted meanwhile, in another tab.
   */
  private async regularMenu(): Promise<RegularMenu> {
    const [cocktails, categories, sections] = await Promise.all([
      this.cocktails.findAll(),
      this.categories.findAll(),
      this.sections.findAll(),
    ]);
    return { cocktails, categories, sections };
  }

  /** The Special night with that id. Throws SpecialNightNotFoundError when there is none. */
  private async found(id: string): Promise<SpecialNight> {
    const night = await this.nights.findById(id);
    if (night === undefined) throw new SpecialNightNotFoundError();
    return night;
  }
}
