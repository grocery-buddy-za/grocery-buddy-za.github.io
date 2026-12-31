// Lists shops whose specials end within EXPIRY_WARN_DAYS (default 3) or have ended.
// Reads data/catalogue/<shop>.json. Prints nothing when every shop is fresh.
import {readdirSync, readFileSync} from 'node:fs';

const warnDays = Number(process.env.EXPIRY_WARN_DAYS || 3);
const today =
  process.env.TODAY ||
  new Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Johannesburg'}).format(new Date());

const due = readdirSync('data/catalogue')
  .filter((file) => file.endsWith('.json'))
  .map((file) => {
    const {validUntil} = JSON.parse(readFileSync(`data/catalogue/${file}`, 'utf8'));
    const days = Math.round((Date.parse(validUntil) - Date.parse(today)) / 86_400_000);
    if (!Number.isFinite(days)) throw new Error(`${file}: invalid validUntil`);
    return {shop: file.replace('.json', ''), validUntil, days};
  })
  .filter((row) => row.days <= warnDays)
  .sort((a, b) => a.days - b.days || a.shop.localeCompare(b.shop));

for (const {shop, validUntil, days} of due) {
  console.log(`- **${shop}**: ${days < 0 ? 'ENDED' : 'ends'} ${validUntil}`);
}
