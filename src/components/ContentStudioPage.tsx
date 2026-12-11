import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {postApiJson} from '../lib/api';
import {auth} from '../lib/firebase';
import {
  buildContentSpecialsFromCatalogue,
  CANVAS_DIMENSIONS,
  CONTENT_ALL_STORES,
  CONTENT_STORE_LABELS,
  type ContentCanvasFormat,
  type ContentSpecialItem,
  type ContentThemeFilter,
  countStoresInContentItems,
  extractHashtags,
  filterAndSortContentItems,
  formatPlatformCopyText,
  type GeneratedCaptionsResponse,
  makePostDownloadFilename,
  pickCheapestOfTheWeek,
  renderTillSlipPostCanvas,
  sanitizeGeneratedCaptions,
} from '../lib/contentPost';
import type {CatalogueMeta, IndexedProduct, ShopKey} from '../types/grocery';
import type {CatalogueLoadStatus} from './SignInScreen';

interface ContentStudioPageProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: CatalogueLoadStatus;
  onRetryLoad: () => void;
}

const PLATFORMS: Array<{
  key: 'facebook' | 'instagram' | 'tiktok';
  label: string;
  hint: string;
}> = [
  {key: 'facebook', label: 'Facebook', hint: '1080×1080 · Community & family'},
  {key: 'instagram', label: 'Instagram', hint: '1080×1080 · Feed & save'},
  {key: 'tiktok', label: 'TikTok', hint: '1080×1920 · Short video & Reels'},
];

const THEME_FILTERS: Array<{
  key: ContentThemeFilter;
  label: string;
}> = [
  {key: 'all', label: 'All Specials'},
  {key: 'weekend', label: 'Weekend'},
  {key: 'braai', label: 'Braai & Meat'},
  {key: 'alcohol', label: 'Alcohol'},
  {key: 'staples', label: 'Staples'},
];

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      document.body.removeChild(ta);
      return false;
    }
  }
  return false;
}

export function ContentStudioPage({
  catalogue,
  catalogueMeta,
  catalogueStatus,
  onRetryLoad,
}: ContentStudioPageProps) {
  const [includeSingleStore, setIncludeSingleStore] = useState(false);
  const [themeFilter, setThemeFilter] = useState<ContentThemeFilter>('all');
  const [storeFilter, setStoreFilter] = useState<'all' | ShopKey>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [format, setFormat] = useState<ContentCanvasFormat>('square');

  const [captions, setCaptions] = useState<GeneratedCaptionsResponse | null>(null);
  const [captionsForId, setCaptionsForId] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const allSpecials = useMemo(
    () =>
      buildContentSpecialsFromCatalogue(catalogue, catalogueMeta, {
        minStores: includeSingleStore ? 1 : 2,
        includeAlcohol: true,
        includeOutdoorBraai: true,
      }),
    [catalogue, catalogueMeta, includeSingleStore]
  );

  const themeCounts = useMemo(() => {
    return {
      all: allSpecials.length,
      weekend: filterAndSortContentItems(allSpecials, 'weekend').length,
      braai: filterAndSortContentItems(allSpecials, 'braai').length,
      alcohol: filterAndSortContentItems(allSpecials, 'alcohol').length,
      staples: filterAndSortContentItems(allSpecials, 'staples').length,
    };
  }, [allSpecials]);

  const themeFilteredItems = useMemo(
    () => filterAndSortContentItems(allSpecials, themeFilter),
    [allSpecials, themeFilter]
  );

  const storeCounts = useMemo(
    () => countStoresInContentItems(themeFilteredItems),
    [themeFilteredItems]
  );

  const filteredItems = useMemo(() => {
    const byStore =
      storeFilter === 'all'
        ? themeFilteredItems
        : themeFilteredItems.filter((item) =>
            item.stores.some((s) => s.store === storeFilter)
          );

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byStore;
    const tokens = q.split(/\s+/).filter(Boolean);
    return byStore.filter((item) => {
      const hay = `${item.productName} ${item.sizeLabel} ${item.category} ${item.stores
        .map((s) => `${s.storeLabel} ${s.store}`)
        .join(' ')}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [themeFilteredItems, storeFilter, searchQuery]);

  const cheapestOfWeek = useMemo(
    () => pickCheapestOfTheWeek(filteredItems.length > 0 ? filteredItems : allSpecials),
    [filteredItems, allSpecials]
  );

  // Keep selected item synced with active filters / catalogue load
  useEffect(() => {
    const pool = filteredItems.length > 0 ? filteredItems : allSpecials;
    if (pool.length === 0) return;
    if (!selectedId || !pool.some((item) => item.id === selectedId)) {
      const preferred =
        pickCheapestOfTheWeek(pool) || pool[0];
      setSelectedId(preferred.id);
    }
  }, [filteredItems, allSpecials, selectedId]);

  const selectedItem: ContentSpecialItem | null = useMemo(() => {
    if (allSpecials.length === 0) return null;
    return (
      filteredItems.find((item) => item.id === selectedId) ||
      allSpecials.find((item) => item.id === selectedId) ||
      cheapestOfWeek ||
      filteredItems[0] ||
      allSpecials[0]
    );
  }, [allSpecials, filteredItems, selectedId, cheapestOfWeek]);

  // Draw canvas whenever item or size changes, ensuring Google Fonts are settled when ready
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;

    renderTillSlipPostCanvas(canvas, selectedItem, format);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!active || !canvasRef.current) return;
        renderTillSlipPostCanvas(canvasRef.current, selectedItem, format);
      });
    }

    return () => {
      active = false;
    };
  }, [selectedItem, format]);

  const handleSelectCheapestOfWeek = useCallback(() => {
    if (!cheapestOfWeek) return;
    setSelectedId(cheapestOfWeek.id);
    setCaptionError(null);
  }, [cheapestOfWeek]);

  const handleSelectItem = useCallback((id: string) => {
    setSelectedId(id);
    setCaptionError(null);
  }, []);

  const handleDownloadPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedItem) return;
    renderTillSlipPostCanvas(canvas, selectedItem, format);
    const filename = makePostDownloadFilename(selectedItem.productName, format);

    const triggerLink = (href: string, revoke?: boolean) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revoke) {
        window.setTimeout(() => URL.revokeObjectURL(href), 2000);
      }
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          triggerLink(url, true);
        } else {
          triggerLink(canvas.toDataURL('image/png'));
        }
      }, 'image/png');
    } else {
      triggerLink(canvas.toDataURL('image/png'));
    }
  }, [selectedItem, format]);

  const handleGenerateCaptions = useCallback(async () => {
    if (!selectedItem || generating) return;
    setGenerating(true);
    setCaptionError(null);
    setCopiedPlatform(null);
    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => '');
      if (!idToken) {
        setCaptionError(
          'Sign in with an authorised admin account to generate social captions.'
        );
        setGenerating(false);
        return;
      }
      const raw = await postApiJson<GeneratedCaptionsResponse>(
        '/api/content-captions',
        {
          productName: selectedItem.productName,
          sizeLabel: selectedItem.sizeLabel,
          validUntilLabel: selectedItem.validUntilLabel,
          category: selectedItem.category,
          isAlcohol: selectedItem.isAlcohol,
          isBraai: selectedItem.isBraai,
          stores: selectedItem.stores.map((s) => ({
            storeLabel: s.storeLabel,
            price: s.price,
            isCheapest: s.isCheapest,
          })),
        },
        {Authorization: `Bearer ${idToken}`}
      );
      setCaptions(sanitizeGeneratedCaptions(raw));
      setCaptionsForId(selectedItem.id);
    } catch (err) {
      setCaptionError(
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Could not generate captions right now. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  }, [selectedItem, generating]);

  const handleCopyPlatform = useCallback(
    async (platform: 'facebook' | 'instagram' | 'tiktok') => {
      if (!captions) return;
      const copyText = formatPlatformCopyText(captions[platform]);
      if (!copyText) return;
      const ok = await copyTextToClipboard(copyText);
      if (ok) {
        setCopiedPlatform(platform);
        window.setTimeout(() => {
          setCopiedPlatform((cur) => (cur === platform ? null : cur));
        }, 2200);
      }
    },
    [captions]
  );

  const dims = CANVAS_DIMENSIONS[format];
  const captionsStale =
    Boolean(captions) && Boolean(selectedItem) && captionsForId !== selectedItem?.id;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111111]">
      {/* Studio Top Bar */}
      <header className="border-b-2 border-[#111111] bg-[#FFD600]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#111111] text-sm font-black text-[#FFD600]">
              GB
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1
                  style={{fontFamily: 'var(--font-flyer)'}}
                  className="truncate text-lg sm:text-xl font-extrabold tracking-tight text-[#111111]"
                >
                  Content Studio
                </h1>
                <span className="rounded border border-[#111111] bg-[#FFFDF7] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                  Admin
                </span>
              </div>
              <p className="font-mono text-[11px] font-semibold text-[#111111]/80">
                {allSpecials.length.toLocaleString()} specials across 7 stores · Weekend, Braai &amp; Alcohol enabled
              </p>
            </div>
          </div>

          <a
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-[#111111] bg-[#FFFDF7] px-3 py-1.5 text-xs font-bold text-[#111111] hover:bg-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to app</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-6">
        {catalogueStatus === 'loading' && allSpecials.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#111111]/25 bg-white p-8 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#111111]" aria-hidden="true" />
            <p className="font-mono text-sm font-semibold text-[#111111]">
              Loading weekly specials across all 7 supermarkets…
            </p>
          </div>
        ) : allSpecials.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-[#111111] bg-[#FFFDF7] p-8 text-center">
            <p className="text-base font-bold text-[#111111]">
              No matching specials found right now.
            </p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#111111] px-4 text-sm font-bold text-[#FFD600] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload weekly specials</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* LEFT: WEEKLY & WEEKEND SPECIAL PICKER */}
            <section
              aria-label="Pick weekly special"
              className="lg:col-span-4 rounded-2xl border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0px_#111111]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                  1. Pick Special
                </h2>
                {cheapestOfWeek && (
                  <button
                    type="button"
                    data-testid="pick-cheapest-week-btn"
                    onClick={handleSelectCheapestOfWeek}
                    aria-pressed={selectedItem?.id === cheapestOfWeek.id}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                      selectedItem?.id === cheapestOfWeek.id
                        ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                        : 'border-[#111111]/30 bg-[#FFFDF7] text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>Top pick</span>
                  </button>
                )}
              </div>

              {/* Search */}
              <div className="mt-3">
                <label htmlFor="content-special-search" className="sr-only">
                  Search specials
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    id="content-special-search"
                    data-testid="content-special-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search braai, beer, wine, wors, milk…"
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm text-[#111111] placeholder:text-zinc-400 focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Theme Filter Bar */}
              <div className="mt-3">
                <div
                  role="group"
                  aria-label="Special theme filters"
                  className="flex flex-wrap gap-1.5"
                >
                  {THEME_FILTERS.map((t) => {
                    const active = themeFilter === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        data-testid={`theme-filter-${t.key}`}
                        aria-pressed={active}
                        onClick={() => setThemeFilter(t.key)}
                        className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#111111] text-[#FFD600]'
                            : 'border-zinc-300 bg-[#FFFDF7] text-[#111111] hover:border-[#111111]'
                        }`}
                      >
                        {t.label}{' '}
                        <span className={active ? 'text-[#FFD600]/80' : 'text-zinc-500'}>
                          ({themeCounts[t.key]})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* All 7 Stores Filter Bar */}
              <div className="mt-2.5">
                <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-zinc-600">
                  <span>Retailers</span>
                  <button
                    type="button"
                    data-testid="toggle-single-store-btn"
                    aria-pressed={includeSingleStore}
                    onClick={() => setIncludeSingleStore((prev) => !prev)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                      includeSingleStore
                        ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                        : 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-[#111111]'
                    }`}
                  >
                    {includeSingleStore ? '1+ store deals ON' : 'Include 1-shop deals'}
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Filter by supermarket"
                  className="flex flex-wrap gap-1.5"
                >
                  <button
                    type="button"
                    data-testid="store-filter-all"
                    aria-pressed={storeFilter === 'all'}
                    onClick={() => setStoreFilter('all')}
                    className={`min-h-[32px] rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      storeFilter === 'all'
                        ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#111111]'
                    }`}
                  >
                    All Shops
                  </button>
                  {CONTENT_ALL_STORES.map((shop) => {
                    const active = storeFilter === shop;
                    const count = storeCounts[shop] || 0;
                    return (
                      <button
                        key={shop}
                        type="button"
                        data-testid={`store-filter-${shop}`}
                        aria-pressed={active}
                        onClick={() => setStoreFilter(shop)}
                        className={`min-h-[32px] rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#FFD600] text-[#111111]'
                            : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#111111]'
                        }`}
                      >
                        {CONTENT_STORE_LABELS[shop]}{' '}
                        <span className="font-mono text-[10px] text-zinc-500">
                          ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>{filteredItems.length} matching specials</span>
                {(themeFilter !== 'all' || storeFilter !== 'all' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setThemeFilter('all');
                      setStoreFilter('all');
                      setSearchQuery('');
                    }}
                    className="font-sans font-bold text-[#111111] underline cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              <div
                role="listbox"
                aria-label="Specials ready for content creation"
                className="mt-2 max-h-[280px] lg:max-h-[430px] space-y-2 overflow-y-auto pr-1"
              >
                {filteredItems.length === 0 ? (
                  <div className="py-6 px-3 text-center space-y-3">
                    <p className="text-xs text-zinc-600">
                      No matching {includeSingleStore ? '' : 'multi-store '}specials found for the current filters.
                    </p>
                    {!includeSingleStore && (
                      <button
                        type="button"
                        onClick={() => setIncludeSingleStore(true)}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-xl border-2 border-[#111111] bg-[#FFD600] px-3 text-xs font-extrabold text-[#111111] cursor-pointer"
                      >
                        Show single-store weekend deals
                      </button>
                    )}
                  </div>
                ) : (
                  filteredItems.slice(0, 120).map((item) => {
                    const active = item.id === selectedItem?.id;
                    const winnerLabel =
                      item.stores.length === 1
                        ? item.stores[0].storeLabel
                        : item.hasSingleWinner
                          ? item.cheapestStores[0]?.storeLabel
                          : item.priceDiff === 0
                            ? 'Same price'
                            : 'Tied';

                    const gridCols =
                      item.stores.length === 1
                        ? 'grid-cols-1'
                        : item.stores.length === 2
                          ? 'grid-cols-2'
                          : item.stores.length >= 4
                            ? 'grid-cols-2'
                            : 'grid-cols-3';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        data-testid="content-special-option"
                        aria-selected={active}
                        onClick={() => handleSelectItem(item.id)}
                        className={`w-full rounded-xl border-2 p-3 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#FFD600]/25'
                            : 'border-zinc-200 bg-[#FFFDF7] hover:border-[#111111]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-bold leading-snug text-[#111111]">
                            {item.productName}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {item.isAlcohol && (
                              <span className="rounded border border-[#B91C1C]/40 bg-red-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#B91C1C]">
                                18+
                              </span>
                            )}
                            {item.sizeLabel && (
                              <span className="rounded border border-[#111111]/25 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#111111]">
                                {item.sizeLabel}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className={`mt-2 grid ${gridCols} gap-1.5 font-mono text-[11px]`}>
                          {item.stores.map((row) => (
                            <div
                              key={row.store}
                              className={`flex flex-col items-center justify-center rounded px-1.5 py-1 text-center ${
                                row.isCheapest
                                  ? 'bg-[#FFD600] font-extrabold text-[#111111]'
                                  : 'bg-zinc-100 text-zinc-700'
                              }`}
                            >
                              <span className="text-[10px] font-semibold leading-tight">
                                {row.storeLabel}
                              </span>
                              <span className="tabular-nums font-bold leading-tight text-[#111111]">
                                {row.formattedPrice}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-zinc-600">
                          <span>
                            {item.stores.length === 1 ? 'Special at: ' : 'Cheapest: '}
                            <strong className="text-[#111111]">{winnerLabel}</strong>
                          </span>
                          <span className="font-mono text-[10px] font-bold text-zinc-500">
                            {item.stores.length === 1
                              ? '1-shop spotlight'
                              : `${item.stores.length} stores`}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* MIDDLE: CANVAS PREVIEW + SIZE + PNG DOWNLOAD */}
            <section
              aria-label="Post image preview and PNG export"
              className="lg:col-span-4 rounded-2xl border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0px_#111111]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                  2. Till-Slip Post Image
                </h2>
                <span className="font-mono text-xs font-bold text-zinc-600">
                  {dims.width}×{dims.height}px
                </span>
              </div>

              {/* Format Switcher */}
              <div
                role="group"
                aria-label="Image dimensions"
                className="mt-3 grid grid-cols-2 gap-2"
              >
                {(['square', 'story'] as const).map((fmt) => {
                  const active = format === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      data-testid={`format-${fmt}-btn`}
                      aria-pressed={active}
                      onClick={() => setFormat(fmt)}
                      className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#111111] bg-[#111111] text-[#FFD600]'
                          : 'border-zinc-300 bg-zinc-50 text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      {CANVAS_DIMENSIONS[fmt].shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Canvas Preview Container */}
              <div className="mt-4 flex justify-center rounded-2xl border border-zinc-200 bg-zinc-100 p-3">
                <canvas
                  ref={canvasRef}
                  data-testid="content-post-canvas"
                  data-format={format}
                  data-width={dims.width}
                  data-height={dims.height}
                  data-item-id={selectedItem?.id || ''}
                  aria-label={
                    selectedItem
                      ? `Till-slip comparison post for ${selectedItem.productName}`
                      : 'Till-slip comparison post preview'
                  }
                  className="block max-w-full w-auto max-h-[520px] h-auto rounded-xl shadow-md"
                />
              </div>

              <button
                type="button"
                data-testid="download-png-btn"
                disabled={!selectedItem}
                onClick={handleDownloadPng}
                className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#111111] bg-[#FFD600] px-4 text-sm font-extrabold text-[#111111] hover:bg-[#FFE033] active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Download PNG ({dims.fileTag})</span>
              </button>
            </section>

            {/* RIGHT: GEMINI CAPTIONS + COPY BUTTONS */}
            <section
              aria-label="Gemini social captions"
              className="lg:col-span-4 rounded-2xl border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0px_#111111]"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                  3. Hooks &amp; Captions
                </h2>
                <span className="font-mono text-[11px] font-semibold text-zinc-500">
                  Max 4 hashtags · Rands only
                </span>
              </div>

              <button
                type="button"
                data-testid="generate-captions-btn"
                disabled={!selectedItem || generating}
                onClick={() => void handleGenerateCaptions()}
                className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-sm font-extrabold text-[#FFD600] hover:bg-[#27272A] active:scale-[0.99] disabled:opacity-60 transition-all cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {generating
                    ? 'Writing SA captions with Gemini…'
                    : captions
                      ? 'Regenerate Captions (Gemini)'
                      : 'Generate Captions (Gemini)'}
                </span>
              </button>

              {selectedItem && (
                <p className="mt-2 font-mono text-[11px] text-zinc-600">
                  Selected: <strong className="text-[#111111]">{selectedItem.productName}</strong>
                  {selectedItem.sizeLabel ? ` (${selectedItem.sizeLabel})` : ''}
                </p>
              )}

              {captionsStale && !generating && (
                <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  You picked a different item. Click Regenerate Captions for updated prices.
                </p>
              )}

              {captionError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <span>{captionError}</span>
                </div>
              )}

              <div className="mt-4 space-y-3">
                {!captions ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-5 text-center text-xs leading-relaxed text-zinc-600">
                    Click <strong>Generate Captions (Gemini)</strong> to write tailored South African hooks and captions for Facebook, Instagram and TikTok using only the prices shown on your till slip.
                  </div>
                ) : (
                  PLATFORMS.map((platform) => {
                    const entry = captions[platform.key];
                    const combined = formatPlatformCopyText(entry);
                    const tagCount = extractHashtags(combined).length;
                    const isCopied = copiedPlatform === platform.key;

                    return (
                      <article
                        key={platform.key}
                        data-testid={`caption-card-${platform.key}`}
                        className="rounded-xl border border-zinc-200 bg-[#FFFDF7] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-[#111111]">
                              {platform.label}
                            </h3>
                            <p className="text-[11px] text-zinc-500">
                              {platform.hint} · {tagCount}/4 hashtags
                            </p>
                          </div>

                          <button
                            type="button"
                            data-testid={`copy-${platform.key}-btn`}
                            onClick={() => void handleCopyPlatform(platform.key)}
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              isCopied
                                ? 'border-emerald-700 bg-emerald-700 text-white'
                                : 'border-[#111111] bg-white text-[#111111] hover:bg-[#FFD600]'
                            }`}
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{isCopied ? 'Copied!' : `Copy ${platform.label}`}</span>
                          </button>
                        </div>

                        <div className="space-y-1.5 text-xs">
                          <div className="rounded-lg bg-white px-2.5 py-2 border border-zinc-200">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                              Hook
                            </span>
                            <p className="mt-0.5 font-bold text-[#111111]">
                              {entry.hook}
                            </p>
                          </div>

                          <div className="rounded-lg bg-white px-2.5 py-2 border border-zinc-200">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                              Caption
                            </span>
                            <p className="mt-0.5 whitespace-pre-line leading-relaxed text-zinc-800">
                              {entry.caption}
                            </p>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
