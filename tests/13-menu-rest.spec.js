// #13 Menu, the rest: shots and shot sets, the spirits / wine / beer accordions (native disclosure) and the NX0 partner
// sticker at the foot of the menu. Both languages, with and without JavaScript.
// The shots, sets and drinks come from the backend (#40), which the seed fills with the menu as it was: the expected
// drinks and prices come straight from the prototype's data (design-system/data.js), the menu's source of truth. Each
// of the three is a Section of the menu, under its name (#60, #63).
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const H = require('./helpers');

/* ---------- the menu as the prototype's data has it ---------- */
const DATA = (() => {
  const sandbox = { window: {} };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox.window);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'design-system', 'data.js'), 'utf8'), sandbox.window);
  return sandbox.window.OC;
})();

const T = {
  bg: {
    shotsH: 'Шотове', shotsPour: 'По 25 ml.', setsH: 'Сетове', shotsWord: 'шота', spH: 'Спиртни напитки',
    spSaid: 'Уиски, джин, вино, бира. Мерим по 50 ml, текилата по 25.',
    nx0H: 'Касовата бележка тук струва нещо.', get: 'Изтегли NX0', cats: 'Категории', call: 'Обади се',
    unavailable: 'Тази част от менюто не е достъпна в момента. Маса запазваш на +359 899 666 633.'
  },
  en: {
    shotsH: 'Shots', shotsPour: '25 ml each.', setsH: 'Sets', shotsWord: 'shots', spH: 'Spirits',
    spSaid: 'Whisky, gin, wine, beer. We pour 50 ml, tequila 25.',
    nx0H: 'Your receipt here is worth something.', get: 'Download NX0', cats: 'Categories', call: 'Call',
    unavailable: 'This part of the menu isn’t available right now. Book a table on +359 899 666 633.'
  }
};
const CATS = DATA.menu.map(m => m.id);   // vodka gin tequila whisky irish bourbon digestif wine beer soft
const PHONE = 'tel:+359899666633';

// What is in each shot, in Bulgarian on the BG menu (the prototype's data has it in English only): brand names stay as
// they are, the rest is translated
const SHOT_ING_BG = {
  'Adios': 'Jägermeister, малинов шнапс, Aftershock', 'B-68': 'Kahlúa, Baileys, абсент', 'Strawberry NI': 'ром, ягода, Baileys',
  'B-52': 'Kahlúa, Baileys, Cointreau', 'Blow Job': 'Kahlúa, Baileys, бита сметана', 'Bolivian Kiss': 'Agwa de Bolivia, лайм',
  'Brain Tumor': 'Carpano Dry, гренадин, Baileys', 'Brave Bull': 'текила, Kahlúa, какаов ликьор', 'Hot Jump': 'самбука, ром, Tabasco',
  'Slippery Nipple': 'самбука, Baileys, гренадин', 'Sticky Fingers': 'Aftershock Red, уиски', 'Coco-Loco': 'водка, какао, Frangelico',
  'Thin Red Line': 'текила, самбука, Tabasco', 'Viagra': 'мента, амарето, Baileys, какао', 'Cool Kiss': 'Aftershock Red, Baileys',
  'Goodbye Johnnie': 'текила, ананасов ром', 'Hammer': 'Aftershock Black, абсент', 'K-For': 'ментов шнапс, Jägermeister',
  'No Name': 'Baileys, Licor 43, Cointreau', 'Peach Lady': 'праскова, ананасов ром, гренадин', 'Red Devil': 'Aftershock Red, абсент'
};
const shotIng = (lang, name, en) => (lang === 'bg' ? SHOT_ING_BG[name] : en);
// the serving as each language writes it: EN uses the decimal point (0.5 l), BG the comma (0,5 l)
const vol = (lang, v) => (lang === 'en' ? v.replace(/(\d),(\d)/, '$1.$2') : v);
// a price the bar has not confirmed (Averna) shows a dash where the price goes: no marker, no guess
const ASK = { bg: '—', en: '—' };
const IVORY = 'rgb(243, 235, 221)';

/** Every price row in a section, in reading order: [{ name, price }] where price is a number, or null for a price still
 *  to confirm. A row is found by what a visitor sees: a price ("3 €" / "€3" / "—") and the
 *  drink name beside it. */
const priceRows = (pw, sectionId) => pw.locator(`#${sectionId}`).evaluate(sec => {
  const re = /^(?:(\d+) €|€(\d+)|—)$/;
  const out = [];
  const walk = document.createTreeWalker(sec, NodeFilter.SHOW_ELEMENT);
  for (let el = walk.nextNode(); el; el = walk.nextNode()) {
    if (el.children.length) continue;
    const m = re.exec(el.textContent.trim());
    if (!m) continue;
    const row = el.parentElement;
    const name = row.firstElementChild === el ? '' : row.firstElementChild.textContent.trim();
    out.push({ name, price: m[1] ? +m[1] : m[2] ? +m[2] : null });
  }
  return out;
});

/** what the data says each section lists, for one language */
const expectedShots = () => DATA.shots.map(([n]) => ({ name: n, price: 3 }));
const expectedSets = lang => DATA.shotSets.map(s => ({ name: `${s.name} · ${s.n} ${T[lang].shotsWord}`, price: s.price }));
const expectedSpirits = () => DATA.menu.flatMap(m => m.items.map(([n, p]) => ({ name: n, price: p })));

/** Wait until the category row has stopped scrolling sideways (after a jump it glides the current chip into view;
 *  clicking while it glides could hit the chip next to the one meant). */
const settled = nav => nav.evaluate(async row => {
  const frame = () => new Promise(r => requestAnimationFrame(r));
  let last = NaN;
  for (let i = 0; i < 120; i++) { await frame(); await frame(); if (row.scrollLeft === last) return; last = row.scrollLeft; }
});

/** Where the category bar ends (the pinned header + the bar), in viewport px. */
const barBottom = async (pw, lang) => {
  const c = await pw.getByRole('navigation', { name: T[lang].cats }).boundingBox();
  return c.y + c.height;
};

for (const lang of ['bg', 'en']) {
  const P = H.page(lang, 'menu');
  const L = T[lang];
  const label = id => DATA.menu.find(m => m.id === id).t[lang];

  test.describe(`${P.name}`, () => {
    test('shots: 21 at 3 € each, then the two sets, every one from the menu and nothing else', async ({ page }) => {
      await H.openPage(page, P.path, { now: H.OUTSIDE_HAPPY_HOUR });
      await H.waitUntilFilled(page);
      const shots = page.getByRole('region', { name: L.shotsH, exact: true });
      await expect(shots.getByRole('heading', { level: 2 })).toHaveText(L.shotsH);
      // the pour, once, under the name (see #60)
      await expect(shots.getByText(L.shotsPour, { exact: true })).toBeVisible();
      expect(await priceRows(page, 'shots')).toEqual(expectedShots());
      // the sets: a Section of their own, after the shots (#60)
      const sets = page.getByRole('region', { name: L.setsH, exact: true });
      await expect(sets.getByRole('heading', { level: 2 })).toHaveText(L.setsH);
      expect(await priceRows(page, 'sets')).toEqual(expectedSets(lang));
      // what is in each shot is said under its name
      for (const [n, ing] of DATA.shots) await expect(shots.getByText(shotIng(lang, n, ing), { exact: true }).first(), n).toBeVisible();
      // the BG menu says it in Bulgarian: none of the English lines is left (the ones made only of brand names stay)
      if (lang === 'bg') {
        for (const [n, ing] of DATA.shots) if (SHOT_ING_BG[n] !== ing) await expect(shots.getByText(ing, { exact: true }), n).toHaveCount(0);
      }
      for (const s of DATA.shotSets) await expect(sets.getByText(s.ing[lang], { exact: true })).toBeVisible();
    });

    test('spirits, wine and beer: ten accordions in the menu order, every drink and price, the first one open', async ({ page }) => {
      await H.openPage(page, P.path, { now: H.OUTSIDE_HAPPY_HOUR });
      await H.waitUntilFilled(page);
      const sp = page.getByRole('region', { name: L.spH, exact: true });
      await expect(sp.getByRole('heading', { level: 2 })).toHaveText(L.spH);
      // its description, under its name (see #60)
      await expect(sp.getByText(L.spSaid, { exact: true })).toBeVisible();
      // the accordions, in order, each named by its category (and its serving and count)
      const summaries = await page.locator('#spirits details > summary').allTextContents();
      // (the seeded happy hour, 50% for all, is on: each summary carries its tag, #68; its words are tests/66-happy-hour-site.spec.js's)
      const tag = lang === 'bg' ? /−50% отстъпка в happy hour /g : /−50% off in the happy hour /g;
      expect(summaries.map(s => s.replace(/\s+/g, ' ').trim().replace(tag, ''))).toEqual(DATA.menu.map(m => `${label(m.id)} ${m.vol ? vol(lang, m.vol) + ' · ' : ''}${m.items.length}`));
      expect(await page.locator('#spirits details').evaluateAll(ds => ds.map(d => d.id))).toEqual(CATS);
      // every drink and price (closed ones included: they are in the page, just folded)
      expect(await priceRows(page, 'spirits')).toEqual(expectedSpirits());
      // the first category starts open and its drinks show; the others are folded
      await expect(page.locator('#vodka')).toHaveJSProperty('open', true);
      await expect(sp.getByText('Skyy', { exact: true })).toBeVisible();
      for (const id of CATS.slice(1)) await expect(page.locator(`#${id}`)).toHaveJSProperty('open', false);
      await expect(sp.getByText('Bickens', { exact: true })).toBeHidden();
      // a price still to confirm is a dash where the price goes, never a guess and no "Питай бара" marker; the owner's
      // to-do (the old price is in leva) is not shown to guests. Plain ivory type: not gold (not a price), not a status colour
      await page.locator('#digestif > summary').click();
      const ask = page.locator('#digestif').getByText(ASK[lang], { exact: true });
      await expect(ask).toBeVisible();
      await expect(page.locator('#digestif')).not.toContainText(DATA.menu.find(m => m.id === 'digestif').note[lang]);
      await expect(page.locator('#digestif')).not.toContainText(/BGN|лева|leva|евро|euro/);
      expect(await ask.evaluate(el => getComputedStyle(el).color)).toBe(IVORY);
      // Red Bull says what it is in plain words
      await page.locator('#soft > summary').click();
      await expect(page.locator('#soft').getByText(lang === 'bg' ? 'енергийна напитка, също без захар и с вкусове' : 'energy drink, sugar-free and flavoured editions', { exact: true })).toBeVisible();
    });

    test('the accordions open and close with Enter and with Space', async ({ page }) => {
      await H.openPage(page, P.path);
      await H.waitUntilFilled(page);
      const gin = page.locator('#gin');
      const summary = gin.locator('summary');
      const bickens = page.locator('#spirits').getByText('Bickens', { exact: true });
      // reach it with Tab, the way a keyboard user does
      await page.locator('#vodka > summary').focus();
      await page.keyboard.press('Tab');
      await expect(summary).toBeFocused();
      // a visible focus ring
      expect(await summary.evaluate(el => { const cs = getComputedStyle(el); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1; })).toBe(true);
      await page.keyboard.press('Enter');
      await expect(gin).toHaveJSProperty('open', true);
      await expect(bickens).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(gin).toHaveJSProperty('open', false);
      await expect(bickens).toBeHidden();
      await page.keyboard.press('Space');
      await expect(gin).toHaveJSProperty('open', true);
      await expect(bickens).toBeVisible();
      await page.keyboard.press('Space');
      await expect(gin).toHaveJSProperty('open', false);
    });

    for (const vp of ['phone', 'tablet', 'desktop']) {
      test(`${vp}: category links for shots and every accordion land with the heading visible, and open the accordion`, async ({ page }) => {
        await page.setViewportSize(H.VIEWPORTS[vp]);
        await H.openPage(page, P.path);
        await H.waitUntilFilled(page);
        const nav = page.getByRole('navigation', { name: L.cats });
        for (const id of ['shots', ...CATS]) {
          await page.evaluate(() => scrollTo(0, 0));
          if (id !== 'shots' && id !== 'vodka') await expect(page.locator(`#${id}`)).toHaveJSProperty('open', false);
          await settled(nav);
          await nav.locator(`a[href="#${id}"]`).click();
          await expect(page).toHaveURL(new RegExp(`#${id}$`));
          const head = id === 'shots' ? page.locator('#shots h2') : page.locator(`#${id} > summary`);
          await expect(head).toBeInViewport();
          const box = await head.boundingBox();
          expect(box.y, `#${id}: heading below the bars`).toBeGreaterThanOrEqual((await barBottom(page, lang)) - 0.5);
          expect(box.y + Math.min(box.height, 40), `#${id}: heading on screen`).toBeLessThanOrEqual(H.VIEWPORTS[vp].height);
          if (id !== 'shots') {
            await expect(page.locator(`#${id}`)).toHaveJSProperty('open', true);
            // and its first drink is there to read
            await expect(page.locator(`#${id}`).getByText(DATA.menu.find(m => m.id === id).items[0][0], { exact: true })).toBeVisible();
            await page.locator(`#${id} > summary`).click();   // fold it again for the next round
          }
        }
      });
    }

    test('a link straight to an accordion (#whisky) opens it on arrival', async ({ page }) => {
      await page.setViewportSize(H.VIEWPORTS.phone);
      // the page opens on the link; the accordion arrives from the backend after
      await H.openPage(page, P.path + '#whisky');
      await expect(page.locator('#whisky')).toHaveJSProperty('open', true);
      await expect(page.locator('#whisky').getByText('Auchentoshan 12', { exact: true })).toBeVisible();
    });

    test('NX0: their own logo, unaltered, links to NX0; the download is a text link to nx0.ai/en/downloads', async ({ page, request }) => {
      await H.openPage(page, P.path);
      const nx0 = page.getByRole('region', { name: L.nx0H });
      await expect(nx0.getByRole('heading', { level: 2 })).toHaveText(L.nx0H);
      // it sits at the foot of the menu: after the accordions (drawn from the backend, so wait for them), before the footer
      await H.waitUntilFilled(page);
      const order = await page.evaluate(() => {
        const y = el => el.getBoundingClientRect().top;
        return [y(document.getElementById('spirits')), y(document.getElementById('nx0')), y(document.querySelector('footer'))];
      });
      expect(order[0]).toBeLessThan(order[1]);
      expect(order[1]).toBeLessThan(order[2]);

      // the logo is a link to NX0, opening in a new tab
      const logo = nx0.getByRole('link', { name: 'NX0', exact: true });
      await expect(logo).toHaveCount(1);
      await expect(logo).toHaveAttribute('href', /^https:\/\/nx0\.ai\/?$/);
      await expect(logo).toHaveAttribute('target', '_blank');
      await expect(logo).toHaveAttribute('rel', /noopener/);
      // unaltered: the very file from nx0.ai (as kept in the prototype), at its own proportions, with nothing drawn over it
      const img = logo.getByRole('img', { name: 'NX0' });
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth)).toBe(640);
      const shown = await img.evaluate(i => {
        const r = i.getBoundingClientRect(), cs = getComputedStyle(i), a = getComputedStyle(i.parentElement);
        return { ratio: r.width / r.height, natural: i.naturalWidth / i.naturalHeight, filter: cs.filter, opacity: +cs.opacity * +a.opacity, blend: cs.mixBlendMode, src: i.currentSrc };
      });
      expect(shown.ratio).toBeCloseTo(shown.natural, 1);
      expect(shown.filter).toBe('none');
      expect(shown.blend).toBe('normal');
      expect(shown.opacity).toBe(1);
      const served = await (await request.get(shown.src)).body();
      expect(served.equals(fs.readFileSync(path.join(__dirname, '..', 'design-system', 'img', 'nx0-logo.png'))), 'the logo file is NX0\'s own, unchanged').toBe(true);

      // the download: a text link to NX0's downloads page (the same /en/ page from both languages), opening in a new tab,
      // with the outward arrow hidden from screen readers. Two links in the strip: the logo and this one
      await expect(nx0.getByRole('link')).toHaveCount(2);
      const get = nx0.getByRole('link', { name: L.get, exact: true });
      await expect(get).toBeVisible();
      await expect(get).toHaveAttribute('href', 'https://nx0.ai/en/downloads');
      await expect(get).toHaveAttribute('target', '_blank');
      await expect(get).toHaveAttribute('rel', /noopener/);
      await expect(get.locator('.v2-ar')).toHaveAttribute('aria-hidden', 'true');
      await expect(get.locator('.v2-ar')).toHaveText('↗');
      // no "ask the bar" marker left in the strip
      await expect(nx0.getByText(/Питай бара|Ask the bar/)).toHaveCount(0);
      // styled as the site's other text links (v2-link): ivory, underlined by a hairline, not dressed as a button (gold
      // stays on the call)
      await expect(get).toHaveClass(/(^|\s)v2-link(\s|$)/);
      const look = await get.evaluate(el => {
        const a = getComputedStyle(el);
        return { color: a.color, bg: a.backgroundColor, img: a.backgroundImage, deco: a.textDecorationLine };
      });
      expect(look.color).toBe(IVORY);
      expect(look.bg).toBe('rgba(0, 0, 0, 0)');
      expect(look.img).toContain('linear-gradient');
      expect(look.deco).toBe('none');
    });

    // #20: the logo and the text sit centred between the strip's hairlines as one group (as home's story section centres
    // its pair), not hugging the left edge; at phone width they fill the column, with nothing spilling out
    for (const vp of ['phone', 'tablet', 'desktop']) {
      test(`${vp}: the NX0 strip is centred in the page column`, async ({ page }) => {
        await page.setViewportSize(H.VIEWPORTS[vp]);
        await H.openPage(page, P.path);
        await page.locator('#nx0').scrollIntoViewIfNeeded();
        const m = await page.locator('#nx0').evaluate(s => {
          const sr = s.getBoundingClientRect();
          const parts = [s.querySelector('.v2-nx0-txt'), s.querySelector('.v2-nx0-mark')].map(e => e.getBoundingClientRect());
          const left = Math.min(...parts.map(r => r.left)), right = Math.max(...parts.map(r => r.right));
          return { spaceL: left - sr.left, spaceR: sr.right - right, secL: sr.left, secR: innerWidth - sr.right, scroll: document.documentElement.scrollWidth - innerWidth };
        });
        // the strip keeps the side gutter on both sides
        expect(Math.abs(m.secL - m.secR)).toBeLessThan(2);
        // the group has (near) equal room either side, and never spills over the hairlines
        expect(Math.abs(m.spaceL - m.spaceR)).toBeLessThan(2);
        expect(m.spaceL).toBeGreaterThanOrEqual(-0.5);
        expect(m.scroll).toBe(0);
        // on a wide screen there is real room either side: it is centred, not stretched to fill. Since #28 the strip sits in
        // the menu's 1200px column (not the full width), so at 1440 that room is ~63px a side
        if (vp === 'desktop') expect(m.spaceL).toBeGreaterThan(40);
      });
    }

    for (const vp of ['phone', 'desktop']) {
      test(`${vp}: no control on the menu page is painted gold`, async ({ page }) => {
        await page.setViewportSize(H.VIEWPORTS[vp]);
        await H.openPage(page, P.path);
        await H.waitUntilFilled(page);
        await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        const gold = await page.evaluate(() => {
          const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
          const isGold = c => { const [r, g, b, a = 1] = rgb(c); return a > 0.5 && r > 150 && g > 120 && b < 130 && r - b > 60; };
          return [...document.querySelectorAll('a, button, summary, [role="button"], [role="link"]')]
            .filter(el => { const r = el.getBoundingClientRect(); return r.width && r.height && getComputedStyle(el).visibility !== 'hidden'; })
            .filter(el => isGold(getComputedStyle(el).backgroundColor))
            .map(el => ({ text: el.textContent.trim().replace(/\s+/g, ' '), href: el.getAttribute('href') }));
        });
        for (const g of gold) expect(g.href, `gold control "${g.text}"`).toBe('tel:+359899666633');
        // and nothing in the shots, the accordions or the NX0 strip is a button
        await expect(page.locator('#shots, #spirits, #nx0').getByRole('button')).toHaveCount(0);
        // #25: the menu's thumb bar no longer carries the call, so nothing on the menu is gold at all
        expect(gold.map(g => g.text)).toEqual([]);
      });

      test(`${vp}: axe stays clean with every accordion open and the NX0 strip in view`, async ({ page }) => {
        await page.setViewportSize(H.VIEWPORTS[vp]);
        await H.openPage(page, P.path);
        await H.waitUntilFilled(page);
        await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        await page.locator('#nx0').scrollIntoViewIfNeeded();
        await H.expectNoSeriousA11yViolations(page);
      });
    }

    test('the headings run in order: shots (h2), sets (h2), spirits (h2), NX0 (h2)', async ({ page }) => {
      await H.openPage(page, P.path);
      await H.waitUntilFilled(page);
      // the sets are a Section of their own (#60), so their heading is an h2 too
      const heads = await page.locator('#shots, #sets, #spirits, #nx0').getByRole('heading').evaluateAll(hs => hs.map(h => `${h.tagName} ${h.textContent.trim()}`));
      expect(heads).toEqual([`H2 ${L.shotsH}`, `H2 ${L.setsH}`, `H2 ${L.spH}`, `H2 ${L.nx0H}`]);
    });
  });

  test.describe(`${P.name} without JavaScript`, () => {
    test.use({ javaScriptEnabled: false });

    // the shots, the sets and the spirits come from the backend (#40), which needs the script; so do their names and
    // their chips (#63)
    test('the menu\'s Sections say once that they aren\'t available and give the reservation phone; the NX0 strip is all there', async ({ page }) => {
      await H.openPage(page, P.path);
      // one box and one note for all of them (see #60)
      const sections = page.locator('#menu-sections');
      await expect(sections.getByText(L.unavailable)).toBeVisible();
      await expect(sections.getByRole('link', { name: '+359 899 666 633' })).toHaveAttribute('href', PHONE);
      expect(await priceRows(page, 'menu-sections'), 'rows').toEqual([]);
      await expect(sections.getByRole('heading')).toHaveCount(0);
      await expect(sections.locator('details')).toHaveCount(0);
      // the NX0 strip is all there
      await expect(page.getByRole('region', { name: L.nx0H }).getByRole('link', { name: 'NX0', exact: true })).toBeVisible();
      await expect(page.getByRole('region', { name: L.nx0H }).getByRole('link', { name: L.get, exact: true })).toHaveAttribute('href', 'https://nx0.ai/en/downloads');
    });
  });
}

test('BG and EN list the same shots, sets and drinks, in the same order, at the same prices', async ({ browser }) => {
  const read = async lang => {
    const pw = await browser.newPage();
    await H.openPage(pw, H.page(lang, 'menu').path, { now: H.OUTSIDE_HAPPY_HOUR });
    await H.waitUntilFilled(pw);
    const strip = rows => rows.map(r => ({ name: r.name.replace(/ · \d+ (шота|shots)$/, ''), price: r.price }));
    const out = {
      shots: await priceRows(pw, 'shots'),
      sets: strip(await priceRows(pw, 'sets')),
      spirits: await priceRows(pw, 'spirits'),
      cats: await pw.locator('#spirits details').evaluateAll(ds => ds.map(d => d.id)),
      nx0: await pw.locator('#nx0 a').evaluateAll(as => as.map(a => a.href))
    };
    await pw.close();
    return out;
  };
  const bg = await read('bg'), en = await read('en');
  expect(bg.shots.length).toBe(21);
  expect(bg.sets.length).toBe(2);
  expect(bg.spirits.length).toBe(expectedSpirits().length);
  expect(en).toEqual(bg);
});
