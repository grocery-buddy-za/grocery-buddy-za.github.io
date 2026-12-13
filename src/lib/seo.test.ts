import assert from 'node:assert/strict';
import test from 'node:test';
import {applySeoMetadata, getViewSeoMeta, SITE_ORIGIN, VIEW_SEO_META} from './seo';
import type {AppView} from '../types/grocery';

test('getViewSeoMeta returns unique branded titles and descriptions for every AppView', () => {
  const views: AppView[] = ['buddy', 'specials', 'pantry', 'order', 'tech', 'signin'];
  const titles = new Set<string>();
  const descriptions = new Set<string>();

  for (const v of views) {
    const meta = getViewSeoMeta(v);
    assert.ok(meta.title.length >= 30 && meta.title.length <= 80, `${v} title length`);
    assert.ok(
      meta.description.length >= 110 && meta.description.length <= 180,
      `${v} description length (${meta.description.length})`
    );
    assert.ok(meta.path.startsWith('/?view='), `${v} path`);
    titles.add(meta.title);
    descriptions.add(meta.description);
  }

  assert.equal(titles.size, views.length);
  assert.equal(descriptions.size, views.length);
  assert.ok(VIEW_SEO_META.tech.title.includes('SaveTechCache ZA'));
});

test('applySeoMetadata updates document title, meta tags, and canonical URL cleanly', () => {
  const elements: Record<string, {content?: string; href?: string}> = {
    'meta[name="description"]': {content: ''},
    'meta[property="og:title"]': {content: ''},
    'meta[property="og:description"]': {content: ''},
    'meta[property="og:url"]': {content: ''},
    'meta[name="twitter:title"]': {content: ''},
    'meta[name="twitter:description"]': {content: ''},
    'link[rel="canonical"]': {href: ''},
  };

  const fakeDoc = {
    title: '',
    querySelector: (selector: string) => elements[selector] ?? null,
  } as unknown as Document;

  const specialsMeta = applySeoMetadata('specials', fakeDoc);
  assert.equal(fakeDoc.title, specialsMeta.title);
  assert.equal(elements['meta[name="description"]'].content, specialsMeta.description);
  assert.equal(elements['meta[property="og:title"]'].content, specialsMeta.title);
  assert.equal(
    elements['meta[property="og:url"]'].content,
    `${SITE_ORIGIN}/?view=specials`
  );
  assert.equal(
    elements['link[rel="canonical"]'].href,
    `${SITE_ORIGIN}/?view=specials`
  );

  applySeoMetadata('buddy', fakeDoc);
  assert.equal(elements['link[rel="canonical"]'].href, `${SITE_ORIGIN}/`);
});

test('index.html default title and description stay aligned with VIEW_SEO_META.buddy', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const decodeEntities = (s: string) =>
    s.replace(/&amp;/g, '&').replace(/&mdash;/g, '—');

  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  assert.ok(titleMatch, 'index.html should have a <title>');
  assert.equal(decodeEntities(titleMatch![1].trim()), VIEW_SEO_META.buddy.title);

  const descMatch = html.match(
    /<meta\s+name="description"\s+content="([^"]*)"/i
  );
  assert.ok(descMatch, 'index.html should have meta[name="description"]');
  assert.equal(
    decodeEntities(descMatch![1].trim()),
    VIEW_SEO_META.buddy.description
  );
});

test('applyNotFoundSeoMetadata sets 404 page title and description', async () => {
  const {applyNotFoundSeoMetadata, NOT_FOUND_SEO_META} = await import('./seo');
  const elements: Record<string, {content?: string}> = {
    'meta[name="description"]': {content: ''},
    'meta[property="og:title"]': {content: ''},
    'meta[property="og:description"]': {content: ''},
  };
  const fakeDoc = {
    title: '',
    querySelector: (sel: string) => elements[sel] ?? null,
  } as unknown as Document;

  applyNotFoundSeoMetadata(fakeDoc);
  assert.equal(fakeDoc.title, NOT_FOUND_SEO_META.title);
  assert.equal(
    elements['meta[name="description"]'].content,
    NOT_FOUND_SEO_META.description
  );
});

