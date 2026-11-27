import {readFileSync} from 'node:fs';
import {escapeHtml} from './shared.js';

export const pilotAdvertisers = {
  'harbour-cycles': {
    name: 'Harbour Cycles',
    headline: 'Take the scenic route',
    description: 'Explore the waterfront on two wheels. Ask about hourly rentals and routes for your next visit.',
  },
  'open-bookshop': {
    name: 'Open Bookshop',
    headline: 'Find your next read',
    description: 'Browse new fiction, local history, and books for younger readers at our neighbourhood bookshop.',
  },
} as const;

export const pilotArticles = {
  harbour: {
    title: 'A new path around the harbour',
    text: 'The council has approved a public walkway along the old harbour wall. Work begins in spring, with two new access points planned near the ferry terminal.',
    format: 'icon',
    advertiser: 'harbour-cycles',
  },
  library: {
    title: 'A new chapter for the library',
    text: 'The library will reopen on Saturday after a six-month renovation. The ground floor now has a larger children’s room and a quiet study area.',
    format: 'image',
    advertiser: 'open-bookshop',
  },
  archive: {
    title: 'The town archive opens its photo collection',
    text: 'Thousands of photographs taken between 1920 and 1970 will be available to browse online. Archivists are asking residents to help identify the people and places pictured.',
    format: 'html',
    advertiser: 'open-bookshop',
  },
} as const;

const assets = {
  icon: { file: 'harbour-cycles.svg', type: 'image/svg+xml' },
  image: { file: 'bookshop-banner.png', type: 'image/png' },
  html: { file: 'bookshop-banner.html', type: 'text/html; charset=utf-8' },
} as const;

export const pilotCreativePaths = {
  icon: '/pilot/creative/' + assets.icon.file,
  image: '/pilot/creative/' + assets.image.file,
  html: '/pilot/creative/' + assets.html.file,
};

export const pilotMedia = new Map(
  Object.values(assets).map(({ file, type }) => [
    '/pilot/creative/' + file,
    { type, contents: readFileSync(new URL('../../assets/pilot/' + file, import.meta.url)) },
  ] as const),
);

export function renderPilotCreative(article: Pick<typeof pilotArticles[keyof typeof pilotArticles], 'format' | 'advertiser'>) {
  const { format, advertiser } = article;
  const sponsor = pilotAdvertisers[advertiser].name;
  const advertiserLink = (creative: string) =>
    `<a class="advertiser-link" href="/pilot/advertiser/${advertiser}" target="_blank" rel="noopener" aria-label="Visit ${escapeHtml(sponsor)}">${creative}</a>`;
  const placement = {
    icon: `<div class="icon-ad"><img src="${pilotCreativePaths.icon}" width="72" height="44" alt=""><div><strong>Harbour Cycles</strong><br>Explore the waterfront by bike</div></div>`,
    image: `<img class="banner" src="${pilotCreativePaths.image}" alt="Open Bookshop. Find your next read. Make time for a good story.">`,
    html: `<iframe title="Open Bookshop advertisement" tabindex="-1" sandbox src="${pilotCreativePaths.html}"></iframe>`,
  }[format];
  return `<aside data-creative-id="${format}" aria-label="Sponsored by ${escapeHtml(sponsor)}"><small>Advertisement</small>${advertiserLink(placement)}</aside>`;
}
