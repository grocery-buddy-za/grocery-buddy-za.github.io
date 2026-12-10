import {useState} from 'react';
import {getShopInfo} from '../lib/format';
import type {ShopKey} from '../types/grocery';

interface ShopLogoProps {
  store: ShopKey;
  size?: 'sm' | 'md';
}

export function ShopLogo({store, size = 'sm'}: ShopLogoProps) {
  const [failed, setFailed] = useState(false);
  const info = getShopInfo(store);

  if (failed) {
    return (
      <span className="inline-flex items-center text-xs font-semibold text-zinc-700 dark:text-zinc-300">
        {info.label}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md bg-white px-1 ${
        size === 'md' ? 'h-7 px-2' : 'h-5'
      }`}
    >
      <img
        src={info.logo}
        alt={info.label}
        width={size === 'md' ? 78 : 54}
        height={size === 'md' ? 16 : 12}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={
          size === 'md'
            ? 'h-4 max-w-[78px] object-contain'
            : 'h-3 max-w-[54px] object-contain'
        }
      />
    </span>
  );
}
