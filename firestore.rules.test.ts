/**
 * Security TDD verification cases for Grocery Buddy ZA Firestore Rules.
 * Verifies the "Dirty Dozen" attack payloads described in security_spec.md.
 * Run against the Firebase Emulator Suite when testing rules locally.
 */
export interface RuleTestCase {
  id: number;
  name: string;
  actor: 'anonymous' | 'uidB' | 'uidA_unverified' | 'uidA_verified';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated user reads private profile',
    actor: 'anonymous',
    operation: 'get',
    path: 'users/uidA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Authenticated uidB reads uidA PII profile',
    actor: 'uidB',
    operation: 'get',
    path: 'users/uidA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Authenticated uidB attempts to list /users collection',
    actor: 'uidB',
    operation: 'list',
    path: 'users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Ghost field injection on /users/{uid}',
    actor: 'uidA_verified',
    operation: 'create',
    path: 'users/uidA',
    payload: {
      uid: 'uidA',
      ownedCards: ['xtra'],
      costPerExtraStore: 40,
      activeListId: 'default-weekly',
      budget: 1000,
      language: 'en',
      theme: 'light',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified email user writes saved list',
    actor: 'uidA_unverified',
    operation: 'create',
    path: 'users/uidA/lists/weekly',
    payload: {id: 'weekly', ownerUid: 'uidA', name: 'Weekly'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-user ownerUid spoofing on saved list create',
    actor: 'uidB',
    operation: 'create',
    path: 'users/uidA/lists/weekly',
    payload: {id: 'weekly', ownerUid: 'uidA', name: 'Weekly'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client timestamp forgery on list create',
    actor: 'uidA_verified',
    operation: 'create',
    path: 'users/uidA/lists/weekly',
    payload: {
      id: 'weekly',
      ownerUid: 'uidA',
      name: 'Weekly',
      budget: 1000,
      mode: 'mix',
      needs: [],
      order: {},
      checkedIds: [],
      customItems: [],
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerUid mutation on list update',
    actor: 'uidA_verified',
    operation: 'update',
    path: 'users/uidA/lists/weekly',
    payload: {ownerUid: 'uidB'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized document ID poisoning (> 128 chars)',
    actor: 'uidA_verified',
    operation: 'create',
    path: `users/uidA/lists/${'x'.repeat(200)}`,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Array overflow attack (> 4 loyalty cards)',
    actor: 'uidA_verified',
    operation: 'update',
    path: 'users/uidA',
    payload: {ownedCards: ['xtra', 'smart_shopper', 'wrewards', 'mcard', 'xtra']},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Family list collection enumeration via list query',
    actor: 'uidB',
    operation: 'list',
    path: 'familyLists',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Collaborator hijacks ownerUid on shared family list',
    actor: 'uidB',
    operation: 'update',
    path: 'familyLists/FAM-4A9C',
    payload: {ownerUid: 'uidB'},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Cross-user read/list on priceAlerts subcollection',
    actor: 'uidB',
    operation: 'list',
    path: 'users/uidA/priceAlerts',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Zero/negative targetPrice rejected on priceAlerts create',
    actor: 'uidA_verified',
    operation: 'create',
    path: 'users/uidA/priceAlerts/pnp-milk',
    payload: {
      id: 'pnp-milk',
      ownerUid: 'uidA',
      productId: 'pnp-milk',
      productName: 'Milk',
      store: 'pnp',
      targetPrice: 0,
      currentPrice: 25,
      enabled: true,
      pushSubscribed: true,
    },
    expected: 'PERMISSION_DENIED',
  },
];
