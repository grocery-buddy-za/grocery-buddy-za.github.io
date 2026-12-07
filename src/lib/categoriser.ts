import {
  CATEGORIES,
  CLASSIFICATION_ORDER,
  MULTI_ALC_BUNDLE_RE,
  NON_ALCOHOLIC_BEV_RE,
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
  NON_PANTRY_CONTEXT_RE,
  NON_PET_CONTEXT_RE,
  NON_PRODUCE_CONTEXT_RE,
  NON_SNACKS_CONTEXT_RE,
  STRICT_HEALTH_SIGNAL_RE,
} from '../data/categories';
import rawOverridesFile from '../data/category-overrides.json';
import type {CategoryKey} from '../types/grocery';

export interface CategoryOverrideRule {
  exact?: string;
  contains?: string;
  regex?: string;
  category: CategoryKey;
}

interface CompiledOverride {
  exact?: string;
  contains?: string;
  regex?: RegExp;
  category: CategoryKey;
}

const VALID_CATEGORIES = new Set<CategoryKey>(CATEGORIES.map((c) => c.key));

const CATEGORY_REGEX_MAP = new Map<CategoryKey, RegExp>();
for (const def of CATEGORIES) {
  if (def.regex) CATEGORY_REGEX_MAP.set(def.key, def.regex);
}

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
  appliances: NON_APPLIANCES_CONTEXT_RE,
};

function compileOverrides(rules: CategoryOverrideRule[]): CompiledOverride[] {
  const compiled: CompiledOverride[] = [];
  for (const rule of rules) {
    if (!rule || !VALID_CATEGORIES.has(rule.category) || rule.category === 'all') {
      continue;
    }
    if (typeof rule.exact === 'string' && rule.exact.trim()) {
      compiled.push({
        exact: rule.exact.trim().toLowerCase(),
        category: rule.category,
      });
    } else if (typeof rule.contains === 'string' && rule.contains.trim()) {
      compiled.push({
        contains: rule.contains.trim().toLowerCase(),
        category: rule.category,
      });
    } else if (typeof rule.regex === 'string' && rule.regex.trim()) {
      try {
        compiled.push({
          regex: new RegExp(rule.regex, 'i'),
          category: rule.category,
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

const MAX_CACHE_SIZE = 30_000;
const defaultCache = new Map<string, CategoryKey>();

export function clearCategoriserCache(): void {
  defaultCache.clear();
}

function matchOverride(
  rawName: string,
  lowerName: string,
  overrides: CompiledOverride[]
): CategoryKey | null {
  for (let i = 0; i < overrides.length; i++) {
    const rule = overrides[i];
    if (rule.exact && lowerName === rule.exact) return rule.category;
    if (rule.contains && lowerName.includes(rule.contains)) return rule.category;
    if (rule.regex && rule.regex.test(rawName)) return rule.category;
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
    if (NON_ALCOHOLIC_BEV_RE.test(name) && !MULTI_ALC_BUNDLE_RE.test(name)) {
      return true;
    }
    return false;
  }
  const guard = SIMPLE_NEGATIVE_GUARD[key];
  return Boolean(guard && guard.test(name));
}

/**
 * Deterministic, cached product categoriser shared by runtime (`matcher.ts`)
 * and build-time chunking (`scripts/split-catalogue.mjs`).
 */
export function classifyCategory(
  name: string,
  customOverrides?: CategoryOverrideRule[]
): CategoryKey {
  if (typeof name !== 'string') return 'other';
  const trimmed = name.trim();
  if (!trimmed) return 'other';
  const lower = trimmed.toLowerCase();

  const useDefaultCache = customOverrides === undefined;
  if (useDefaultCache) {
    const cached = defaultCache.get(lower);
    if (cached !== undefined) return cached;
  }

  const overrides = useDefaultCache
    ? DEFAULT_OVERRIDES
    : compileOverrides(customOverrides);

  let detected = matchOverride(trimmed, lower, overrides);

  if (!detected) {
    detected = 'other';
    for (let i = 0; i < CLASSIFICATION_ORDER.length; i++) {
      const key = CLASSIFICATION_ORDER[i];
      if (isBlockedByContext(key, trimmed)) continue;
      const re = CATEGORY_REGEX_MAP.get(key);
      if (re && re.test(trimmed)) {
        detected = key;
        break;
      }
    }
  }

  if (useDefaultCache) {
    if (defaultCache.size >= MAX_CACHE_SIZE) defaultCache.clear();
    defaultCache.set(lower, detected);
  }

  return detected;
}

export {CLASSIFICATION_ORDER};
