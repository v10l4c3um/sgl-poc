import { expect, test } from '@playwright/test';
import { publisherOrigin, viewerOrigin } from '../src/shared.js';

const offerUrl = publisherOrigin + '/api/sponsor-offers';
const original = publisherOrigin + '/articles/harbour?edition=local#story';

test('offscreen cards wait and separate views click through to their own creative', async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  const a = await first.newPage();
  const b = await second.newPage();
  let requests = 0;
  a.on('request', request => {
    if (request.url() === offerUrl && request.method() === 'POST') requests++;
  });
  await a.route(viewerOrigin + '/app.js', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: "document.querySelector('#demo-card').style.paddingTop = '200vh';\n" + await response.text() });
  });
  await a.goto(viewerOrigin);
  const linkA = a.locator('article a');
  await expect(linkA).toHaveAttribute('href', original);
  await expect(linkA).not.toBeInViewport();
  expect(requests).toBe(0);
  await linkA.scrollIntoViewIfNeeded();
  const adA = a.getByRole('complementary', { name: 'Sponsored' });
  await expect(adA).toBeVisible();
  expect(requests).toBe(1);
  const idA = await adA.getAttribute('data-creative-id');

  await b.goto(viewerOrigin);
  const adB = b.getByRole('complementary', { name: 'Sponsored' });
  await expect(adB).toBeVisible();
  const idB = await adB.getAttribute('data-creative-id');
  expect(idB).not.toEqual(idA);

  await b.locator('article a').click();
  await expect(b.getByRole('complementary', { name: 'Sponsored' })).toHaveAttribute('data-creative-id', idB!);
  await linkA.click();
  await expect(a.getByRole('complementary', { name: 'Sponsored' })).toHaveAttribute('data-creative-id', idA!);
  await expect(a).toHaveURL(original);
  await expect(b).toHaveURL(original);
  await first.close();
  await second.close();
});

test('failed offer leaves the ordinary article link usable', async ({ page }) => {
  await page.route(offerUrl, route => route.abort());
  const failed = page.waitForEvent('requestfailed', request => request.url() === offerUrl);
  await page.goto(viewerOrigin);
  await failed;
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(page.locator('article a')).toHaveAttribute('href', original);
  await page.locator('article a').click();
  await expect(page.getByRole('heading', { name: 'A new path around the harbour' })).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
});

test('unsupported publisher shows a normal external card without an offer request', async ({ page }) => {
  const destination = 'https://example.org/article';
  let requestedOffer = false;
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/sponsor-offers') requestedOffer = true;
  });
  await page.route(viewerOrigin + '/api/card', route => route.fulfill({
    json: { uri: destination, title: 'External article', description: 'Another publisher.' },
  }));
  await page.route(destination, route => route.fulfill({ body: 'External article' }));
  await page.goto(viewerOrigin);
  await expect(page.locator('article a')).toHaveAttribute('href', destination);
  await expect(page.locator('aside')).toHaveCount(0);
  await page.locator('article a').click();
  await expect(page).toHaveURL(destination);
  expect(requestedOffer).toBe(false);
});

test('publisher pilot unlocks one article and charges once after a browser open', async ({page, request}) => {
  const ledger = async () => Number((await (await request.get(publisherOrigin + '/pilot/ledger')).text()).match(/<p>(\d+)<\/p>/)?.[1]);
  const before = await ledger();
  const offer = publisherOrigin + '/pilot/offer/harbour';
  await request.get(offer, {headers: {'Sec-Purpose': 'prefetch'}});
  expect(await ledger()).toBe(before);

  await page.goto(publisherOrigin + '/pilot/article/harbour');
  await expect(page.getByText('This article requires a subscription.', {exact: false})).toBeVisible();
  await page.goto(offer);
  await expect(page).toHaveURL(publisherOrigin + '/pilot/article/harbour');
  await expect(page.getByText('Sponsored access granted.')).toBeVisible();
  await expect.poll(ledger).toBe(before + 1);

  const confirmation = page.waitForResponse(publisherOrigin + '/pilot/confirm/harbour');
  await page.reload();
  expect((await confirmation).status()).toBe(204);
  expect(await ledger()).toBe(before + 1);
  await page.goto(publisherOrigin + '/pilot/article/library');
  await expect(page.getByText('This article requires a subscription.', {exact: false})).toBeVisible();
  await page.goto(publisherOrigin + '/pilot/offer/unavailable');
  await expect(page.getByRole('heading', {name: 'Sponsored offer unavailable'})).toBeVisible();
});

test('each newsroom offer carries its own creative onto the publisher article', async ({page}) => {
  const pairs = [
    ['harbour', 'icon', 'img', 'harbour-cycles.svg'],
    ['library', 'image', 'img', 'bookshop-banner.png'],
    ['archive', 'html', 'iframe', 'bookshop-banner.html'],
  ];
  for (const [article, format, element, asset] of pairs) {
    await page.goto(publisherOrigin + '/pilot/offer/' + article);
    await expect(page).toHaveURL(publisherOrigin + '/pilot/article/' + article);
    const creative = page.locator('aside[data-creative-id="' + format + '"]');
    await expect(creative.locator(element)).toHaveAttribute('src', '/pilot/creative/' + asset);
    const media = await page.request.get(publisherOrigin + '/pilot/creative/' + asset);
    expect(media.ok()).toBe(true);
  }
});

test('clicking a publisher banner opens the advertiser without adding an article view', async ({page, request}) => {
  await page.goto(publisherOrigin + '/pilot/offer/archive');
  await expect(page).toHaveURL(publisherOrigin + '/pilot/article/archive');
  const confirmation = await page.evaluate(() => fetch('/pilot/confirm/archive', {method: 'POST'}).then(response => response.status));
  expect(confirmation).toBe(204);
  const ledgerUrl = publisherOrigin + '/pilot/ledger';
  const before = await (await request.get(ledgerUrl)).text();

  const popup = page.waitForEvent('popup');
  const disclosure = await page.getByText('Advertisement', {exact: true}).boundingBox();
  expect(disclosure).not.toBeNull();
  await page.mouse.click(disclosure!.x + 10, disclosure!.y + 5);
  const advertiser = await popup;
  await expect(advertiser).toHaveURL(publisherOrigin + '/pilot/advertiser/open-bookshop');
  await expect(advertiser.getByRole('heading', {name: 'Find your next read'})).toBeVisible();
  expect(await (await request.get(ledgerUrl)).text()).toBe(before);
});

test('a standalone image client discovers and redeems a versioned offer', async ({page, request}) => {
  const discovery = await (await request.get(publisherOrigin + '/.well-known/sponsored-access')).json();
  expect(discovery.version).toBe(1);
  const endpoint = new URL(discovery.endpoint, publisherOrigin).href;
  const resolve = (article: string, formats: string[]) => request.post(endpoint, {
    data: {articleUrl: publisherOrigin + '/pilot/article/' + article, formats},
  });
  expect((await resolve('no-offer', ['image'])).status()).toBe(204);
  const original = await (await resolve('harbour', ['image'])).json();
  const newer = await (await resolve('harbour', ['icon', 'image'])).json();
  expect(original.creative.version).toBe('image-v1');
  expect(newer.creative.version).toBe('icon-v1');
  await page.goto(original.redemptionUrl);
  await expect(page.locator('aside[data-creative-id="image"] img')).toHaveAttribute('src', '/pilot/creative/bookshop-banner.png');
});
