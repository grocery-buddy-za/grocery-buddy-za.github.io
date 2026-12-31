import {
  CATEGORIES,
  CLASSIFICATION_ORDER,
  isNonAlcoholicBeverage,
  NON_APPLIANCES_CONTEXT_RE,
  NON_BABY_CONTEXT_RE,
  NON_BAKERY_CONTEXT_RE,
  NON_DAIRY_CONTEXT_RE,
  NON_DRINKS_CONTEXT_RE,
  NON_FROZEN_CONTEXT_RE,
  NON_HEALTH_HARD_RE,
  NON_HEALTH_SOFT_RE,
  NON_HOT_CONTEXT_RE,
  NON_LIQUOR_CONTEXT_RE,
  NON_MEAT_CONTEXT_RE,
  NON_OUTDOOR_CONTEXT_RE,
  NON_PANTRY_CONTEXT_RE,
  NON_PET_CONTEXT_RE,
  NON_PRODUCE_CONTEXT_RE,
  NON_SNACKS_CONTEXT_RE,
  STRICT_HEALTH_SIGNAL_RE,
} from '../data/categories';
import rawApprovedProduceFile from '../data/approved-produce.json';
import rawOverridesFile from '../data/category-overrides.json';
import type {CategoryKey} from '../types/grocery';
import {
  hasAmbiguousSingleWordMatch,
  isStrictFreshProduceMainItem,
  matchBrandOrMainItemRule,
  matchStrongProductTypeRule,
  type ClassificationConfidence,
  type ClassificationResult,
} from './mainItemRules';
import {mapSourceCategory} from './sourceCategory';

export interface CategoryOverrideRule {
  exact?: string;
  contains?: string;
  regex?: string;
  category: CategoryKey;
}

export interface ClassifyOptions {
  sourceCategory?: string;
  customOverrides?: CategoryOverrideRule[];
  approvedProduceSet?: Set<string>;
}

interface CompiledOverride {
  exact?: string;
  contains?: string;
  regex?: RegExp;
  category: CategoryKey;
  label: string;
}

const VALID_CATEGORIES = new Set<CategoryKey>(CATEGORIES.map((c) => c.key));

const CATEGORY_REGEX_MAP = new Map<CategoryKey, RegExp>();
for (const def of CATEGORIES) {
  if (def.regex) CATEGORY_REGEX_MAP.set(def.key, def.regex);
}

const NON_PRODUCE_ORDER = CLASSIFICATION_ORDER.filter((k) => k !== 'produce');

const SIMPLE_NEGATIVE_GUARD: Partial<Record<CategoryKey, RegExp>> = {
  pet: NON_PET_CONTEXT_RE,
  baby: NON_BABY_CONTEXT_RE,
  frozen: NON_FROZEN_CONTEXT_RE,
  hot: NON_HOT_CONTEXT_RE,
  drinks: NON_DRINKS_CONTEXT_RE,
  snacks: NON_SNACKS_CONTEXT_RE,
  bakery: NON_BAKERY_CONTEXT_RE,
  dairy: NON_DAIRY_CONTEXT_RE,
  meat: NON_MEAT_CONTEXT_RE,
  pantry: NON_PANTRY_CONTEXT_RE,
  produce: NON_PRODUCE_CONTEXT_RE,
  outdoor: NON_OUTDOOR_CONTEXT_RE,
  appliances: NON_APPLIANCES_CONTEXT_RE,
};

function compileOverrides(rules: CategoryOverrideRule[]): CompiledOverride[] {
  const compiled: CompiledOverride[] = [];
  for (const rule of rules) {
    if (!rule || !VALID_CATEGORIES.has(rule.category) || rule.category === 'all') {
      continue;
    }
    if (typeof rule.exact === 'string' && rule.exact.trim()) {
      const exact = rule.exact.trim().toLowerCase();
      compiled.push({exact, category: rule.category, label: `override:exact:${exact}`});
    } else if (typeof rule.contains === 'string' && rule.contains.trim()) {
      const contains = rule.contains.trim().toLowerCase();
      compiled.push({
        contains,
        category: rule.category,
        label: `override:contains:${contains}`,
      });
    } else if (typeof rule.regex === 'string' && rule.regex.trim()) {
      try {
        compiled.push({
          regex: new RegExp(rule.regex, 'i'),
          category: rule.category,
          label: `override:regex:${rule.regex}`,
        });
      } catch {
        // Ignore malformed user regex override instead of crashing boot
      }
    }
  }
  return compiled;
}

const DEFAULT_OVERRIDES = compileOverrides(
  Array.isArray(rawOverridesFile?.overrides)
    ? (rawOverridesFile.overrides as CategoryOverrideRule[])
    : []
);

const DEFAULT_APPROVED_PRODUCE = new Set<string>(
  Array.isArray(rawApprovedProduceFile?.approved)
    ? rawApprovedProduceFile.approved
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    : []
);

export function isApprovedProduceName(
  name: string,
  approvedSet: Set<string> = DEFAULT_APPROVED_PRODUCE
): boolean {
  return approvedSet.has(name.trim().toLowerCase());
}

export function getApprovedProduceList(): string[] {
  return [...DEFAULT_APPROVED_PRODUCE];
}

const MAX_CACHE_SIZE = 30_000;
const defaultCache = new Map<string, CategoryKey>();

export function clearCategoriserCache(): void {
  defaultCache.clear();
}

function matchOverride(
  rawName: string,
  lowerName: string,
  overrides: CompiledOverride[]
): {category: CategoryKey; label: string} | null {
  for (let i = 0; i < overrides.length; i++) {
    const rule = overrides[i];
    if (rule.exact && lowerName === rule.exact) {
      return {category: rule.category, label: rule.label};
    }
    if (rule.contains && lowerName.includes(rule.contains)) {
      return {category: rule.category, label: rule.label};
    }
    if (rule.regex && rule.regex.test(rawName)) {
      return {category: rule.category, label: rule.label};
    }
  }
  return null;
}

function isBlockedByContext(key: CategoryKey, name: string): boolean {
  if (key === 'health') {
    if (NON_HEALTH_HARD_RE.test(name)) return true;
    if (NON_HEALTH_SOFT_RE.test(name) && !STRICT_HEALTH_SIGNAL_RE.test(name)) {
      return true;
    }
    return false;
  }
  if (key === 'liquor') {
    if (NON_LIQUOR_CONTEXT_RE.test(name)) return true;
    if (isNonAlcoholicBeverage(name)) return true;
    return false;
  }
  const guard = SIMPLE_NEGATIVE_GUARD[key];
  return Boolean(guard && guard.test(name));
}

/**
 * Full principled classifier returning category, confidence, reason, and head term.
 *
 * Precedence:
 * 1. Manual overrides (`src/data/category-overrides.json`).
 * 2. Strong product-type rules (`matchStrongProductTypeRule`), including the unified
 *    alcohol-free beer/wine/cider/ginger beer rule. These override retailer `sourceCategory`
 *    and ingredient or flavour words.
 * 3. Retailer-provided `sourceCategory` (mapped via `mapSourceCategory`).
 * 4. Brand + main-item head-noun rules (`matchBrandOrMainItemRule`).
 * 5. Non-produce guarded category rules in `CLASSIFICATION_ORDER` (skipping `produce`).
 * 6. Strict fresh produce main-item validator (`isStrictFreshProduceMainItem`) gated by
 *    the approved list (`src/data/approved-produce.json`). Unapproved produce candidates
 *    are routed to `other` with `reason: "unapproved-produce-candidate:..."` and `confidence: "low"`.
 * 7. Fallback to `other` with `confidence: "low"`.
 */
export function classifyProductDetailed(
  name: string,
  options?: ClassifyOptions
): ClassificationResult {
  if (typeof name !== 'string') {
    return {category: 'other', confidence: 'low', reason: 'empty-name', headTerm: ''};
  }
  const trimmed = name.trim();
  if (!trimmed) {
    return {category: 'other', confidence: 'low', reason: 'empty-name', headTerm: ''};
  }
  const lower = trimmed.toLowerCase();
  const sourceCategory =
    typeof options?.sourceCategory === 'string' && options.sourceCategory.trim()
      ? options.sourceCategory.trim()
      : undefined;

  // 1. Manual overrides
  const overrides =
    options?.customOverrides === undefined
      ? DEFAULT_OVERRIDES
      : compileOverrides(options.customOverrides);
  const overrideHit = matchOverride(trimmed, lower, overrides);
  if (overrideHit) {
    return {
      category: overrideHit.category,
      confidence: 'high',
      reason: overrideHit.label,
      headTerm: overrideHit.category,
      ...(sourceCategory ? {sourceCategory} : {}),
    };
  }

  // 2. Strong product-type rules override retailer sourceCategory and ingredient/flavour words
  const strongHit = matchStrongProductTypeRule(trimmed);
  if (strongHit) {
    return {
      ...strongHit,
      ...(sourceCategory ? {sourceCategory} : {}),
    };
  }

  // 3. Retailer-provided sourceCategory (wins over ambiguous/generic names)
  if (sourceCategory) {
    const mapped = mapSourceCategory(sourceCategory);
    if (mapped) {
      return {
        category: mapped,
        confidence: 'high',
        reason: `sourceCategory:"${sourceCategory}"`,
        headTerm: mapped,
        sourceCategory,
      };
    }
  }

  // 4. Brand + main-item head-noun rules (prevents single colour/flavour/brand words hijacking aisles)
  const brandHit = matchBrandOrMainItemRule(trimmed);
  if (brandHit) {
    return {
      ...brandHit,
      ...(sourceCategory ? {sourceCategory} : {}),
    };
  }

  // 4. Non-produce guarded category rules (checked BEFORE produce)
  for (let i = 0; i < NON_PRODUCE_ORDER.length; i++) {
    const key = NON_PRODUCE_ORDER[i];
    if (isBlockedByContext(key, trimmed)) continue;
    const re = CATEGORY_REGEX_MAP.get(key);
    if (re && re.test(trimmed)) {
      const m = trimmed.match(re);
      const headTerm = m?.[0]?.toLowerCase() || key;
      const ambiguous = hasAmbiguousSingleWordMatch(trimmed, key);
      return {
        category: key,
        confidence: ambiguous ? 'low' : 'medium',
        reason: ambiguous
          ? `ambiguous-regex:${key}:"${headTerm}"`
          : `regex:${key}:"${headTerm}"`,
        headTerm,
        ...(sourceCategory ? {sourceCategory} : {}),
      };
    }
  }

  // 5. Strict fresh produce main-item check + approved produce list gate
  const produceCheck = isStrictFreshProduceMainItem(trimmed);
  if (produceCheck.isProduce) {
    const approvedSet = options?.approvedProduceSet ?? DEFAULT_APPROVED_PRODUCE;
    if (approvedSet.has(lower)) {
      return {
        category: 'produce',
        confidence: 'high',
        reason: `approved-produce:${produceCheck.headTerm}`,
        headTerm: produceCheck.headTerm,
        ...(sourceCategory ? {sourceCategory} : {}),
      };
    }
    return {
      category: 'other',
      confidence: 'low',
      reason: `unapproved-produce-candidate:${produceCheck.headTerm}`,
      headTerm: produceCheck.headTerm,
      ...(sourceCategory ? {sourceCategory} : {}),
    };
  }

  // 6. Fallback
  return {
    category: 'other',
    confidence: 'low',
    reason: produceCheck.reason.startsWith('rejected-non-produce')
      ? 'no-main-item-match'
      : 'no-main-item-match',
    headTerm: '',
    ...(sourceCategory ? {sourceCategory} : {}),
  };
}

/**
 * Deterministic, cached product categoriser shared by runtime (`matcher.ts`)
 * and build-time chunking (`scripts/split-catalogue.mjs`).
 */
export function classifyCategory(
  name: string,
  customOverrides?: CategoryOverrideRule[],
  sourceCategory?: string
): CategoryKey {
  if (typeof name !== 'string') return 'other';
  const trimmed = name.trim();
  if (!trimmed) return 'other';
  const lower = trimmed.toLowerCase();
  const normSource =
    typeof sourceCategory === 'string' && sourceCategory.trim()
      ? sourceCategory.trim().toLowerCase()
      : '';

  const useDefaultCache = customOverrides === undefined;
  const cacheKey = normSource ? `${normSource}\0${lower}` : lower;
  if (useDefaultCache) {
    const cached = defaultCache.get(cacheKey);
    if (cached !== undefined) return cached;
  }

  const detected = classifyProductDetailed(trimmed, {
    customOverrides,
    sourceCategory: normSource ? sourceCategory : undefined,
  }).category;

  if (useDefaultCache) {
    if (defaultCache.size >= MAX_CACHE_SIZE) defaultCache.clear();
    defaultCache.set(cacheKey, detected);
  }

  return detected;
}

export {CLASSIFICATION_ORDER};
export type {ClassificationConfidence, ClassificationResult};
