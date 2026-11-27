import type { Card, Offer } from './shared.js';

const status = document.querySelector<HTMLParagraphElement>('#status')!;
const slot = document.querySelector<HTMLDivElement>('#demo-card')!;
const input = document.querySelector<HTMLInputElement>('#uri')!;
const publisher = document.querySelector('main')!.dataset.publisher!;
const uri = new URL(location.href).searchParams.get('uri');
input.value = uri ?? '';

async function decorate(card: HTMLElement, link: HTMLAnchorElement) {
  const article = new URL(link.href);
  if (article.origin !== publisher || article.username || article.password) return;

  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    try {
      const response = await fetch(new URL('/api/sponsor-offers', article.origin), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ articlePath: article.pathname }),
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(1000),
      });
      if (!response.ok) return;
      const offer: Offer = await response.json();
      if (typeof offer.offerId !== 'string' || !Number.isFinite(offer.expiresAt) ||
          typeof offer.creative?.id !== 'string' || typeof offer.creative.title !== 'string' ||
          typeof offer.creative.imageUrl !== 'string') return;

      const asset = new URL(offer.creative.imageUrl, article.origin);
      if (asset.origin !== article.origin) return;
      const image = new Image();
      image.referrerPolicy = 'no-referrer';
      image.alt = '';
      image.src = asset.href;
      await image.decode();
      const remaining = offer.expiresAt - Date.now();
      if (remaining <= 0) return;

      const ad = document.createElement('aside');
      ad.setAttribute('aria-label', 'Sponsored');
      ad.dataset.creativeId = offer.creative.id;
      const label = document.createElement('small');
      label.textContent = 'Sponsored';
      const title = document.createElement('strong');
      title.textContent = offer.creative.title;
      const copy = document.createElement('div');
      copy.append(label, title);
      ad.append(image, copy);

      const sponsoredLink = new URL(article);
      sponsoredLink.searchParams.set('sponsor_offer', offer.offerId);
      card.append(ad);
      link.href = sponsoredLink.href;
      const clear = () => {
        ad.remove();
        link.href = article.href;
      };
      setTimeout(clear, remaining);
      link.addEventListener('click', () => {
        if (Date.now() >= offer.expiresAt) clear();
      });
    } catch {
      // The article link is available throughout the optional ad request.
    }
  });
  observer.observe(card);
}

async function loadCard() {
  status.textContent = 'Loading preview…';
  try {
    const query = uri === null ? '' : '?' + new URLSearchParams({ uri });
    const response = await fetch('/api/card' + query);
    if (!response.ok) {
      status.textContent = await response.text();
      return;
    }
    const card: Card = await response.json();
    const article = document.createElement('article');
    const link = document.createElement('a');
    link.href = card.uri;
    const heading = document.createElement('strong');
    heading.textContent = card.title;
    link.append(heading);
    if (card.thumb) {
      const thumb = new Image();
      thumb.alt = '';
      thumb.referrerPolicy = 'no-referrer';
      thumb.src = card.thumb;
      link.append(thumb);
    }
    const description = document.createElement('p');
    description.textContent = card.description;
    const host = document.createElement('small');
    host.textContent = new URL(card.uri).host;
    article.append(link, description, host);
    slot.replaceChildren(article);
    status.textContent = '';
    void decorate(article, link);
  } catch {
    status.textContent = 'Could not load the preview.';
  }
}

void loadCard();
