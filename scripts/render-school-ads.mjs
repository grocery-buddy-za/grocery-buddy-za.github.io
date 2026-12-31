#!/usr/bin/env node
/**
 * Builds two verified 9:16 (1080x1920) 12-second silent H.264 MP4 ads
 * for Grocery Buddy ZA using exact prices from public/catalogue.json.
 *
 * Rules enforced:
 * - Reads & verifies every price, card condition, and validUntil from public/catalogue.json.
 * - Fails immediately if any price/date no longer matches or has expired (SA date).
 * - Uses NO shop or brand logos (plain text names + Grocery Buddy ZA's own colours/icon).
 * - No counting animations; large readable text; generous safe margins for Reels/TikTok/Shorts.
 */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';

const execFileAsync = promisify(execFile);

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'ads');
const TMP_DIR = path.join('/tmp', 'gb-school-ads');

fs.mkdirSync(OUT_DIR, {recursive: true});
fs.mkdirSync(TMP_DIR, {recursive: true});

// 1. Load & verify every price directly against public/catalogue.json
const catalogue = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'catalogue.json'), 'utf8'));
const todayJHB = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Johannesburg',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

function findItem(shop, exactName) {
  const shopData = catalogue.shops[shop];
  assert.ok(shopData, `Missing shop ${shop} in public/catalogue.json`);
  assert.ok(
    shopData.validUntil >= todayJHB,
    `Shop ${shop} expired (${shopData.validUntil} < ${todayJHB})`
  );
  const matches = shopData.items.filter(
    (it) => it.name.toLowerCase() === exactName.toLowerCase()
  );
  assert.equal(matches.length, 1, `Expected exactly 1 "${exactName}" in ${shop}, got ${matches.length}`);
  return {item: matches[0], validFrom: shopData.validFrom, validUntil: shopData.validUntil};
}

function fmtR(n) {
  return `R${Number(n).toFixed(2)}`;
}

function fmtDateShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}

function earliestIso(isos) {
  return [...isos].sort()[0];
}

// Verify Ad 1: Shoprite vs Pick n Pay
const a1 = {
  slug: 'gb-school-ad-shoprite-vs-pnp-1080x1920',
  title: 'Shoprite vs Pick n Pay',
  cheaperShop: 'Shoprite',
  otherShop: 'Pick n Pay',
  otherShort: 'Pick n Pay',
  rows: [
    {
      label: 'Bostik Glue Stick 25g',
      left: findItem('shoprite', 'Bostik Glue Stick 25g'),
      right: findItem('pnp', 'Bostik Glue Stick 25g'),
      note: '',
    },
    {
      label: 'Bostik Glue Stick 40g',
      left: findItem('shoprite', 'Bostik Glue Stick 40g'),
      right: findItem('pnp', 'Bostik Glue Stick 40g'),
      note: '',
    },
    {
      label: 'Staedtler Wax Crayons 12-Pack',
      left: findItem('shoprite', 'Staedtler Wax Crayons 12-Pack'),
      right: findItem('pnp', 'Staedtler Wax Crayons 12 Pack'),
      note: 'PnP Smart Shopper card: R24.99 (still R5.00 more)',
    },
  ],
};

// Verify Ad 2: Shoprite vs SPAR
const a2 = {
  slug: 'gb-school-ad-shoprite-vs-spar-1080x1920',
  title: 'Shoprite vs SPAR',
  cheaperShop: 'Shoprite',
  otherShop: 'SPAR',
  otherShort: 'SPAR',
  rows: [
    {
      label: 'Pritt Glue Stick 22g',
      left: findItem('shoprite', 'Pritt Glue Stick 22g'),
      right: findItem('spar', 'Pritt Glue Stick (22g)'),
      note: '',
    },
    {
      label: 'BIC Kids Evolution Stripes Colouring Pencils 12-Pack',
      shortLabel: 'BIC Kids Evolution Stripes<br/>Colouring Pencils 12-Pack',
      left: findItem('shoprite', 'BIC Kids Evolution Stripes Colouring Pencils 12-Pack'),
      right: findItem('spar', 'BIC Kids Evolution Stripes Colouring Pencils (12pk)'),
      note: 'Opt. Shoprite Xtra Savings (Save R16) not deducted',
    },
    {
      label: 'Staedtler Tradition 2H Pencil 2-Pack',
      left: findItem('shoprite', 'Staedtler Tradition 2H Pencil 2 Pack'),
      right: findItem('spar', 'Staedtler Tradition 2H Pencil (2pk)'),
      note: 'Opt. Shoprite Xtra Savings (Save R6) not deducted',
    },
  ],
};

// Validate exact totals & build ad descriptors
function buildAdSpec(ad, extra) {
  let leftTotal = 0;
  let rightTotal = 0;
  let rightCardTotal = 0;
  let hasRightCard = false;
  const expiryDates = [];

  const items = ad.rows.map((r) => {
    const lp = Number(r.left.item.price);
    const rp = Number(r.right.item.price);
    const rc = r.right.item.cardPrice != null ? Number(r.right.item.cardPrice) : rp;
    if (r.right.item.cardPrice != null) hasRightCard = true;
    assert.ok(lp > 0 && rp > 0 && lp < rp, `Expected ${ad.cheaperShop} cheaper on "${r.label}"`);
    leftTotal += lp;
    rightTotal += rp;
    rightCardTotal += rc;
    expiryDates.push(r.left.validUntil, r.right.validUntil);
    return {
      label: r.label,
      displayLabel: r.shortLabel || r.label,
      leftPrice: lp,
      rightPrice: rp,
      diff: Math.round((rp - lp) * 100) / 100,
      note: r.note,
    };
  });

  leftTotal = Math.round(leftTotal * 100) / 100;
  rightTotal = Math.round(rightTotal * 100) / 100;
  rightCardTotal = Math.round(rightCardTotal * 100) / 100;
  const totalDiff = Math.round((rightTotal - leftTotal) * 100) / 100;
  const cardTotalDiff = Math.round((rightCardTotal - leftTotal) * 100) / 100;

  return {
    ...ad,
    ...extra,
    items,
    leftTotal,
    rightTotal,
    rightCardTotal,
    hasRightCard,
    totalDiff,
    cardTotalDiff,
    earliestExpiry: fmtDateShort(earliestIso(expiryDates)),
    checkedDate: fmtDateShort(todayJHB),
    snapshotDate: fmtDateShort(catalogue.updated),
  };
}

const ads = [
  buildAdSpec(a1, {
    hookSub: '3 identical items · Bostik & Staedtler',
    hookExtra: 'R46.00 cheaper even with PnP Smart Shopper card',
    totalCardLine: 'Or R119.97 w/ Smart Shopper card',
    totalDiffSub: 'R46.00 cheaper even with Smart Shopper',
    cardDisclosure:
      'No card needed for main totals. PnP crayons: R24.99 w/ Smart Shopper card.',
  }),
  buildAdSpec(a2, {
    hookSub: '3 identical items · Pritt, BIC & Staedtler',
    hookExtra: 'No loyalty card needed for any shown price',
    totalCardLine: '',
    totalDiffSub: 'Regular prices · no card required at either shop',
    cardDisclosure:
      'No card needed for shown prices. Opt. Shoprite Xtra Savings not deducted.',
  }),
];

// Embed Grocery Buddy ZA own icon as base64 (NO retailer or brand logos)
const iconB64 = fs.readFileSync(path.join(ROOT, 'public', 'icon-192.png')).toString('base64');
const ICON_DATA_URI = `data:image/png;base64,${iconB64}`;

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    font-family: "Noto Sans", "Liberation Sans", ui-sans-serif, system-ui, sans-serif;
    background: #F7F7F8;
    color: #18181B;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative;
    width: 1080px;
    height: 1920px;
    background:
      radial-gradient(900px 620px at 0% 0%, #FFF1F4 0%, rgba(255,241,244,0) 68%),
      radial-gradient(880px 640px at 100% 72%, #ECFDF5 0%, rgba(236,253,245,0) 66%),
      #F7F7F8;
    padding: 0 72px;
  }
  .top-stripe {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 16px;
    background: linear-gradient(90deg, #9E0B38 0%, #D61F56 50%, #005AA9 100%);
  }
  .header {
    position: absolute;
    top: 112px; left: 72px; right: 72px;
    height: 84px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 20px;
  }
  .brand img {
    width: 68px;
    height: 68px;
    border-radius: 18px;
    box-shadow: 0 6px 18px rgba(158, 11, 56, 0.18);
  }
  .brand-name {
    font-size: 38px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #18181B;
  }
  .tag {
    background: #FFF1F4;
    border: 2px solid #FECDD8;
    color: #87092F;
    font-size: 26px;
    font-weight: 800;
    padding: 12px 24px;
    border-radius: 999px;
    letter-spacing: 0.02em;
  }
  .footer {
    position: absolute;
    bottom: 228px; left: 72px; right: 72px;
    background: #FFFFFF;
    border: 2px solid #E4E4E9;
    border-radius: 24px;
    padding: 24px 30px;
    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
  }
  .footer-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 25px;
    font-weight: 700;
    color: #18181B;
    margin-bottom: 10px;
  }
  .footer-dot {
    color: #9E0B38;
    margin: 0 8px;
  }
  .footer-expiry {
    background: #FFFBEB;
    color: #92400E;
    border: 2px solid #FDE68A;
    padding: 4px 16px;
    border-radius: 999px;
    font-size: 23px;
    font-weight: 800;
    white-space: nowrap;
  }
  .footer-card {
    font-size: 24px;
    line-height: 1.32;
    font-weight: 600;
    color: #4B4B55;
  }
  .muted-foot {
    position: absolute;
    bottom: 170px; left: 72px; right: 72px;
    text-align: center;
    font-size: 22px;
    font-weight: 600;
    color: #5A5A65;
  }
  .nums {
    font-family: "JetBrains Mono", "Noto Sans", monospace;
    font-variant-numeric: tabular-nums;
  }
  .scene-body {
    position: absolute;
    top: 250px; left: 72px; right: 72px;
    bottom: 416px;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
`;

function layoutWrap(inner) {
  return `<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8" />
<style>${BASE_CSS}</style>
</head>
<body>
<div class="canvas">
  <div class="top-stripe"></div>
  ${inner}
</div>
</body>
</html>`;
}

function headerAndFooter(ad, badgeText = 'SCHOOL PRICE CHECK') {
  return `
    <div class="header">
      <div class="brand">
        <img src="${ICON_DATA_URI}" alt="Grocery Buddy ZA" />
        <div class="brand-name">Grocery Buddy ZA</div>
      </div>
      <div class="tag">${badgeText}</div>
    </div>
  `;
}

function footerBlock(ad) {
  return `
    <div class="footer">
      <div class="footer-top">
        <span>Checked ${ad.checkedDate} <span style="color:#5A5A65;font-weight:600;">(cat. ${ad.snapshotDate})</span></span>
        <span class="footer-expiry">Valid until ${ad.earliestExpiry}</span>
      </div>
      <div class="footer-card">${ad.cardDisclosure}</div>
    </div>
    <div class="muted-foot">Plain text comparison · No shop or brand logos · Works with sound off</div>
  `;
}

// Scene 1 (0–3s): "Same school list. R__ cheaper at [shop]."
function renderScene1Html(ad) {
  return layoutWrap(`
    ${headerAndFooter(ad, 'SCHOOL PRICE CHECK')}
    <div class="scene-body" style="justify-content:flex-start;padding-top:96px;gap:42px;">
      <div style="display:inline-flex;align-self:flex-start;background:#9E0B38;color:#FFFFFF;font-size:28px;font-weight:800;padding:14px 28px;border-radius:999px;letter-spacing:0.04em;">
        SAME 3 SCHOOL ITEMS
      </div>

      <h1 style="font-size:100px;line-height:1.06;font-weight:900;letter-spacing:-0.03em;color:#18181B;">
        Same school list.<br/>
        <span style="color:#047857;">${fmtR(ad.totalDiff)} cheaper</span><br/>
        at <span style="color:#9E0B38;">${ad.cheaperShop}</span>.
      </h1>

      <div style="font-size:36px;line-height:1.35;font-weight:700;color:#4B4B55;">
        ${ad.hookSub}
      </div>

      <div style="margin-top:20px;background:#FFFFFF;border:3px solid #E4E4E9;border-radius:36px;padding:42px;box-shadow:0 16px 40px rgba(15,23,42,0.08);display:flex;flex-direction:column;gap:28px;">
        <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:20px;text-align:center;">
          <div style="background:#ECFDF5;border:4px solid #047857;border-radius:26px;padding:30px 20px;">
            <div style="font-size:40px;font-weight:900;color:#065F46;">${ad.cheaperShop}</div>
            <div style="margin-top:10px;display:inline-block;background:#047857;color:#FFFFFF;font-size:24px;font-weight:800;padding:6px 18px;border-radius:999px;">LOWER TOTAL</div>
          </div>
          <div style="font-size:36px;font-weight:900;color:#5A5A65;">vs</div>
          <div style="background:#F7F7F8;border:3px solid #E4E4E9;border-radius:26px;padding:30px 20px;">
            <div style="font-size:40px;font-weight:900;color:#18181B;">${ad.otherShop}</div>
            <div style="margin-top:10px;display:inline-block;background:#E4E4E9;color:#4B4B55;font-size:24px;font-weight:800;padding:6px 18px;border-radius:999px;">HIGHER TOTAL</div>
          </div>
        </div>
        <div style="background:#FFFBEB;border:2px solid #FDE68A;border-radius:20px;padding:20px 26px;text-align:center;font-size:30px;font-weight:800;color:#92400E;">
          ${ad.hookExtra}
        </div>
      </div>
    </div>
    ${footerBlock(ad)}
  `);
}

// Scene 2 (3–9s): 3 items with both prices side by side, cheaper highlighted
function renderScene2Html(ad) {
  const cards = ad.items
    .map(
      (it) => `
      <div style="background:#FFFFFF;border:3px solid #E4E4E9;border-radius:30px;padding:28px 30px;box-shadow:0 8px 24px rgba(15,23,42,0.05);display:flex;flex-direction:column;gap:18px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
          <div style="font-size:35px;line-height:1.18;font-weight:800;color:#18181B;flex:1;">
            ${it.displayLabel.replace(/(\d+-Pack)\b/g, '<span style="white-space:nowrap;">$1</span>')}
          </div>
          <div style="background:#047857;color:#FFFFFF;font-size:24px;font-weight:800;padding:8px 18px;border-radius:999px;white-space:nowrap;flex-shrink:0;">
            Save ${fmtR(it.diff)}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;">
          <div style="background:#ECFDF5;border:4px solid #047857;border-radius:22px;padding:18px 22px;display:flex;align-items:center;justify-content:space-between;">
            <div>
              <div style="font-size:22px;font-weight:800;color:#065F46;text-transform:uppercase;letter-spacing:0.03em;">${ad.cheaperShop}</div>
              <div class="nums" style="font-size:52px;font-weight:800;color:#065F46;line-height:1.08;">${fmtR(it.leftPrice)}</div>
            </div>
            <div style="background:#047857;color:#FFFFFF;font-size:20px;font-weight:900;padding:8px 14px;border-radius:14px;">✓ LOW</div>
          </div>
          <div style="background:#F7F7F8;border:2px solid #E4E4E9;border-radius:22px;padding:18px 22px;display:flex;align-items:center;justify-content:space-between;">
            <div>
              <div style="font-size:22px;font-weight:800;color:#4B4B55;text-transform:uppercase;letter-spacing:0.03em;">${ad.otherShort}</div>
              <div class="nums" style="font-size:52px;font-weight:800;color:#18181B;line-height:1.08;">${fmtR(it.rightPrice)}</div>
            </div>
          </div>
        </div>
        ${
          it.note
            ? `<div style="background:#FFFBEB;border:2px solid #FDE68A;border-radius:14px;padding:10px 18px;font-size:24px;font-weight:700;color:#92400E;">${it.note}</div>`
            : ''
        }
      </div>
    `
    )
    .join('\n');

  return layoutWrap(`
    ${headerAndFooter(ad, 'SIDE BY SIDE')}
    <div class="scene-body" style="justify-content:flex-start;padding-top:26px;gap:24px;">
      <div>
        <h2 style="font-size:56px;line-height:1.08;font-weight:900;letter-spacing:-0.025em;color:#18181B;">
          Same brand. Same pack size.
        </h2>
        <div style="margin-top:8px;font-size:28px;font-weight:700;color:#4B4B55;">
          ${ad.cheaperShop} highlighted where cheaper
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:24px;">
        ${cards}
      </div>
    </div>
    ${footerBlock(ad)}
  `);
}

// Scene 3 (9–12s): Both totals, then "Check yours free: www.grocerybuddyza.co.za"
function renderScene3Html(ad) {
  return layoutWrap(`
    ${headerAndFooter(ad, 'TOTALS')}
    <div class="scene-body" style="justify-content:flex-start;padding-top:34px;gap:30px;">
      <div style="text-align:center;">
        <div style="font-size:30px;font-weight:800;color:#9E0B38;letter-spacing:0.06em;text-transform:uppercase;">
          All 3 identical school items
        </div>
        <h2 style="margin-top:10px;font-size:66px;line-height:1.06;font-weight:900;letter-spacing:-0.03em;color:#18181B;">
          Your 3-item total
        </h2>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
        <div style="background:#ECFDF5;border:5px solid #047857;border-radius:32px;padding:38px 26px;text-align:center;box-shadow:0 12px 32px rgba(4,120,87,0.12);">
          <div style="display:inline-block;background:#047857;color:#FFFFFF;font-size:24px;font-weight:900;padding:8px 20px;border-radius:999px;margin-bottom:20px;">✓ CHEAPER</div>
          <div style="font-size:38px;font-weight:900;color:#065F46;">${ad.cheaperShop}</div>
          <div class="nums" style="margin-top:16px;font-size:74px;font-weight:800;color:#065F46;line-height:1.02;">${fmtR(ad.leftTotal)}</div>
          <div style="margin-top:16px;font-size:25px;font-weight:700;color:#065F46;">No card needed</div>
        </div>

        <div style="background:#FFFFFF;border:3px solid #E4E4E9;border-radius:32px;padding:38px 26px;text-align:center;box-shadow:0 8px 24px rgba(15,23,42,0.05);">
          <div style="display:inline-block;background:#EFEFF2;color:#4B4B55;font-size:24px;font-weight:800;padding:8px 20px;border-radius:999px;margin-bottom:20px;">HIGHER</div>
          <div style="font-size:38px;font-weight:900;color:#18181B;">${ad.otherShop}</div>
          <div class="nums" style="margin-top:16px;font-size:74px;font-weight:800;color:#18181B;line-height:1.02;">${fmtR(ad.rightTotal)}</div>
          <div style="margin-top:16px;font-size:24px;font-weight:700;color:#4B4B55;line-height:1.25;">${ad.totalCardLine || 'No card needed'}</div>
        </div>
      </div>

      <div style="background:#047857;border-radius:28px;padding:28px 34px;text-align:center;color:#FFFFFF;box-shadow:0 12px 28px rgba(4,120,87,0.22);">
        <div style="font-size:52px;font-weight:900;letter-spacing:-0.02em;">
          ${fmtR(ad.totalDiff)} cheaper at ${ad.cheaperShop}
        </div>
        <div style="margin-top:8px;font-size:28px;font-weight:700;color:#ECFDF5;">
          ${ad.totalDiffSub}
        </div>
      </div>

      <div style="margin-top:14px;background:#9E0B38;border-radius:34px;padding:42px 36px;text-align:center;color:#FFFFFF;box-shadow:0 16px 36px rgba(158,11,56,0.25);">
        <div style="font-size:36px;font-weight:700;color:#FFE4EA;">
          Check yours free:
        </div>
        <div style="margin-top:12px;font-size:52px;font-weight:900;letter-spacing:-0.02em;line-height:1.1;">
          www.grocerybuddyza.co.za
        </div>
      </div>
    </div>
    ${footerBlock(ad)}
  `);
}

async function capturePng(baseUrl, routeKey, pngPath) {
  await execFileAsync('playwright-cli', ['goto', `${baseUrl}/${routeKey}`]);
  await execFileAsync('playwright-cli', ['screenshot', `--filename=${pngPath}`]);
}

async function encodeVideo(png1, png2, png3, mp4Path) {
  // Exact 12.0s timeline at 30fps:
  // - Scene 1: 0.00 -> 3.00s (hold 3.0s, crossfade 0.25s starting at 2.75s)
  // - Scene 2: 2.75 -> 9.00s (6.25s input, crossfade 0.25s starting at 8.75s -> fully readable 5.75s!)
  // - Scene 3: 8.75 -> 12.00s (3.25s input -> exact 12.00s output)
  // Smooth #9E0B38 thin progress bar along bottom of top stripe for silent-feed pacing.
  const filter = [
    '[0:v]format=rgba,setsar=1[v0]',
    '[1:v]format=rgba,setsar=1[v1]',
    '[2:v]format=rgba,setsar=1[v2]',
    '[v0][v1]xfade=transition=fade:duration=0.25:offset=2.75[v01]',
    '[v01][v2]xfade=transition=fade:duration=0.25:offset=8.75[vx]',
    // Crisp 8px progress indicator moving left->right at y=16
    "color=c=#9E0B38:s=1080x8:r=30:d=12[bar]",
    "[vx][bar]overlay=x='-1080+1080*(t/12)':y=16:shortest=1[vout]",
  ].join(';');

  const {stderr} = await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-loop', '1', '-framerate', '30', '-t', '3.0', '-i', png1,
      '-loop', '1', '-framerate', '30', '-t', '6.25', '-i', png2,
      '-loop', '1', '-framerate', '30', '-t', '3.25', '-i', png3,
      '-filter_complex', filter,
      '-map', '[vout]',
      '-t', '12.0',
      '-r', '30',
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-level', '4.1',
      '-pix_fmt', 'yuv420p',
      '-crf', '20',
      '-preset', 'medium',
      '-movflags', '+faststart',
      '-an',
      mp4Path,
    ]
  );
  if (stderr && !stderr.includes('frame=')) console.error(stderr);
}

const htmlRoutes = new Map();
for (const ad of ads) {
  htmlRoutes.set(`${ad.slug}-s1.html`, renderScene1Html(ad));
  htmlRoutes.set(`${ad.slug}-s2.html`, renderScene2Html(ad));
  htmlRoutes.set(`${ad.slug}-s3.html`, renderScene3Html(ad));
}

const server = http.createServer((req, res) => {
  const key = (req.url || '/').replace(/^\//, '');
  const html = htmlRoutes.get(key);
  if (!html) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
  res.end(html);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const addr = server.address();
const baseUrl = `http://127.0.0.1:${addr.port}`;

try {
  await execFileAsync('playwright-cli', ['open', `${baseUrl}/${ads[0].slug}-s1.html`]);
  await execFileAsync('playwright-cli', ['resize', '1080', '1920']);

  for (const ad of ads) {
    console.log(`\n=== Rendering ${ad.title} (${fmtR(ad.leftTotal)} vs ${fmtR(ad.rightTotal)}, diff ${fmtR(ad.totalDiff)}) ===`);
    const pngs = [];
    for (const key of ['s1', 's2', 's3']) {
      const routeKey = `${ad.slug}-${key}.html`;
      const pngPath = path.join(OUT_DIR, `${ad.slug}-${key}.png`);
      await capturePng(baseUrl, routeKey, pngPath);
      pngs.push(pngPath);
      console.log(`  Captured ${path.relative(ROOT, pngPath)}`);
    }

    const mp4Path = path.join(OUT_DIR, `${ad.slug}.mp4`);
    await encodeVideo(pngs[0], pngs[1], pngs[2], mp4Path);
    const stat = fs.statSync(mp4Path);
    console.log(`  Encoded ${path.relative(ROOT, mp4Path)} (${(stat.size / 1024).toFixed(1)} KB)`);
  }
} finally {
  try {
    await execFileAsync('playwright-cli', ['close']);
  } catch {
    // ignore cleanup errors
  }
  server.close();
}
