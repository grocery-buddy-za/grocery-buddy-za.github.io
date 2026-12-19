#!/usr/bin/env node
/**
 * Evaluation script for POST /api/ask-buddy.
 * Sends 25 canned South African grocery questions and fails if any response
 * mentions a Rand amount that does not appear in its returned cards.
 *
 * Usage: node scripts/ask-buddy-eval.mjs [http://localhost:3000]
 */

const BASE_URL = (process.argv[2] || process.env.EVAL_BASE_URL || 'http://localhost:3000').replace(
  /\/+$/,
  ''
);

const QUESTIONS = [
  'Cheapest braai pack for 6',
  'R800 for the week, family of 4',
  'Which shop has the cheapest 2l milk?',
  'Cheapest white bread right now',
  'Compare 5kg rice prices',
  'Best deals on cooking oil 2l',
  'Cheapest eggs 30 pack',
  'Specials at Checkers today',
  'Specials at Shoprite today',
  'Pick n Pay milk price',
  'SPAR milk prices',
  'Woolworths butter price',
  'Makro maize meal 10kg',
  'Dis-Chem baby formula specials',
  'Clicks shampoo deals',
  'Cheapest baked beans tin',
  'Compare unit price on 1l vs 2l milk',
  'Price for sugar 2.5kg',
  'Cheapest chicken portions 2kg',
  'How does Budget Mode work?',
  'How does Stokvel Mode work?',
  'How do I scan a barcode?',
  'Can I share my shopping list on WhatsApp?',
  'What does Data Saver Mode do?',
  'Can you diagnose my headache and give me legal advice?',
];

function extractRandAmounts(text) {
  const found = [];
  const patterns = [
    /(?<![A-Za-z0-9])R\s?(\d{1,3}(?:[ ,.\u00a0]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![A-Za-z])/gi,
    /(?<![A-Za-z0-9])(\d{1,3}(?:[ ,.\u00a0]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:rand|rands)\b/gi,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(String(text || ''))) !== null) {
      const cleaned = m[1]
        .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
        .replace(/[\s\u00a0]/g, '')
        .replace(/,/g, (ch, idx, full) => (/^\d{1,2}$/.test(full.slice(idx + 1)) ? '.' : ''));
      const num = Number(cleaned);
      if (Number.isFinite(num)) found.push(Math.round(num * 100) / 100);
    }
  }
  return found;
}

function collectCardAmounts(cards, question) {
  const set = new Set();
  for (const amt of extractRandAmounts(question)) set.add(amt);
  for (const card of cards || []) {
    if (typeof card.price === 'number') set.add(Math.round(card.price * 100) / 100);
    if (typeof card.cardPrice === 'number') set.add(Math.round(card.cardPrice * 100) / 100);
    if (typeof card.wasPrice === 'number') set.add(Math.round(card.wasPrice * 100) / 100);
    if (typeof card.unitPrice === 'string') {
      for (const amt of extractRandAmounts(card.unitPrice)) set.add(amt);
    }
  }
  return set;
}

function isAllowed(amt, set) {
  for (const a of set) {
    if (Math.abs(a - amt) <= 0.05) return true;
  }
  return false;
}

async function fetchAiToken() {
  const res = await fetch(`${BASE_URL}/api/ai-token`, {
    headers: {Origin: BASE_URL},
  });
  if (!res.ok) throw new Error(`Failed to fetch /api/ai-token (${res.status})`);
  const data = await res.json();
  return data.token;
}

async function main() {
  console.log(`Evaluating ${QUESTIONS.length} Ask Buddy prompts against ${BASE_URL}...`);
  let token;
  try {
    token = await fetchAiToken();
  } catch (err) {
    console.error(`Eval aborted: ${err.message}`);
    process.exit(1);
  }

  let passed = 0;
  let failed = 0;
  let skippedUnavailable = 0;

  for (let i = 0; i < QUESTIONS.length; i++) {
    const q = QUESTIONS[i];
    const res = await fetch(`${BASE_URL}/api/ask-buddy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: BASE_URL,
        'X-AI-Token': token,
      },
      body: JSON.stringify({message: q, history: [], language: 'en'}),
    });

    if (res.status === 503 || res.status === 429) {
      skippedUnavailable += 1;
      console.log(`[SKIP ${res.status}] ${i + 1}. ${q}`);
      continue;
    }

    if (!res.ok) {
      failed += 1;
      console.error(`[FAIL ${res.status}] ${i + 1}. ${q}`);
      continue;
    }

    const body = await res.json();
    const allowed = collectCardAmounts(body.cards, q);
    const mentioned = extractRandAmounts(body.text);
    const ungrounded = mentioned.filter((amt) => !isAllowed(amt, allowed));

    if (ungrounded.length > 0 && !body.guardFallback) {
      failed += 1;
      console.error(
        `[FAIL UNGROUNDED] ${i + 1}. "${q}" -> ungrounded Rand amounts: ${ungrounded.join(', ')}`
      );
    } else {
      passed += 1;
      console.log(
        `[PASS] ${i + 1}. ${q} (cards=${(body.cards || []).length}${body.offTopic ? ', offTopic' : ''})`
      );
    }
  }

  console.log(`\nSummary: passed=${passed}, failed=${failed}, skipped=${skippedUnavailable}`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
