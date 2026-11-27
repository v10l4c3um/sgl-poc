import type { ServerResponse } from 'node:http';

export const viewerOrigin = 'http://127.0.0.1:4173';
export const publisherOrigin = 'http://127.0.0.1:4174';

export interface Creative {
  id: string;
  title: string;
  imageUrl: string;
}

export interface Offer {
  offerId: string;
  expiresAt: number;
  creative: Creative;
}

export interface Card {
  uri: string;
  title: string;
  description: string;
  thumb?: string;
}

export function send(response: ServerResponse, status: number, type: string, body = '') {
  response.writeHead(status, { 'Content-Type': type });
  response.end(body);
}

export function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
