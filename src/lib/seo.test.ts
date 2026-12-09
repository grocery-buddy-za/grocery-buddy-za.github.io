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
