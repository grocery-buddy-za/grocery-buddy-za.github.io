interface RunningShopperTrackProps {
  itemCount?: number;
}

export function RunningShopperSvg({className = 'h-12 w-auto'}: {className?: string}) {
  return (
    <svg
      viewBox="0 0 116 66"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Motion speed lines behind runner */}
      <line
        x1="2"
        y1="22"
        x2="14"
        y2="22"
        stroke="#FB923C"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.7"
      />
      <line
        x1="5"
        y1="30"
        x2="18"
        y2="30"
        stroke="#FDBA74"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.85"
      />
      <line
        x1="0"
        y1="38"
        x2="12"
        y2="38"
        stroke="#EA580C"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.6"
      />

      {/* Running Guy Pushing Cart */}
      <g className="gb-runner-body">
        {/* Back leg */}
        <g className="gb-leg-back">
          <path
            d="M32 37L25 48L20 55"
            stroke="#1E293B"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="15" y="54" width="9" height="4" rx="2" fill="#EA580C" />
        </g>

        {/* Front leg */}
        <g className="gb-leg-front">
          <path
            d="M34 37L40 48L36 56"
            stroke="#0F172A"
            strokeWidth="4.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="33" y="54.5" width="9.5" height="4" rx="2" fill="#FFFFFF" stroke="#EA580C" strokeWidth="1.2" />
        </g>

        {/* Back arm reaching handle */}
        <path
          d="M35 23L46 28L56 26"
          stroke="#C2783B"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Shorts & Bright Orange Shirt Torso leaning forward */}
        <path d="M27 33H39L38 41H28L27 33Z" fill="#18181B" />
        <path
          d="M27 21C27 18.8 29 17 31.5 17H36.5C39 17 41 18.8 40.5 21.5L39 34H27L27 21Z"
          fill="#EA580C"
        />
        {/* White buddy stripe on tee */}
        <path d="M28 25.5H39.5" stroke="#FED7AA" strokeWidth="2" />

        {/* Head & Cap */}
        <circle cx="35.5" cy="11.5" r="5.5" fill="#C68642" />
        {/* Happy smile */}
        <path
          d="M37 13C38 13.7 39.2 13.5 39.8 12.8"
          stroke="#3F210D"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle cx="38.2" cy="10.4" r="0.85" fill="#18181B" />
        {/* Orange Cap */}
        <path
          d="M29.8 10.5C30 6.8 33 5 36.2 5C39.2 5 41 6.8 41 9.5H29.8Z"
          fill="#EA580C"
        />
        <path
          d="M35.5 9.5H44"
          stroke="#C2410C"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Front arm gripping cart handle */}
        <path
          d="M34 22L44 29L57 24"
          stroke="#D99457"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Shopping Cart (Trolley) Loaded with Groceries */}
      <g>
        {/* Groceries peeking inside cart */}
        <rect x="67" y="15" width="9" height="14" rx="2.5" fill="#0EA5E9" />
        <rect x="69.5" y="12" width="4" height="3.5" rx="1" fill="#0369A1" />
        <ellipse
          cx="80"
          cy="19"
          rx="6"
          ry="8"
          transform="rotate(-12 80 19)"
          fill="#F59E0B"
        />
        <circle cx="91" cy="20" r="6" fill="#16A34A" />
        <circle cx="88" cy="24" r="4.5" fill="#EF4444" />

        {/* Cart handle grip */}
        <path
          d="M54 23H60.5L67 45H96"
          stroke="#334155"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="52" y="21" width="7.5" height="4" rx="2" fill="#EA580C" />

        {/* Cart wire basket */}
        <path
          d="M62 24H105L99 42H66L62 24Z"
          fill="#FFFFFF"
          fillOpacity="0.8"
          stroke="#475569"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Basket grid ribs */}
        <line x1="64" y1="30" x2="103" y2="30" stroke="#94A3B8" strokeWidth="1.5" />
        <line x1="65" y1="36" x2="101" y2="36" stroke="#94A3B8" strokeWidth="1.5" />
        <line x1="74" y1="24" x2="76" y2="42" stroke="#94A3B8" strokeWidth="1.5" />
        <line x1="85" y1="24" x2="86" y2="42" stroke="#94A3B8" strokeWidth="1.5" />
        <line x1="95" y1="24" x2="94" y2="42" stroke="#94A3B8" strokeWidth="1.5" />

        {/* Lower chassis */}
        <path
          d="M67 45L64 51H98"
          stroke="#475569"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Spinning Back Wheel */}
        <g className="gb-wheel">
          <circle cx="67" cy="56" r="5" fill="#1E293B" />
          <circle cx="67" cy="56" r="2.2" fill="#EA580C" />
          <line x1="67" y1="51.5" x2="67" y2="60.5" stroke="#94A3B8" strokeWidth="1.2" />
          <line x1="62.5" y1="56" x2="71.5" y2="56" stroke="#94A3B8" strokeWidth="1.2" />
        </g>

        {/* Spinning Front Wheel */}
        <g className="gb-wheel">
          <circle cx="95" cy="56" r="5" fill="#1E293B" />
          <circle cx="95" cy="56" r="2.2" fill="#EA580C" />
          <line x1="95" y1="51.5" x2="95" y2="60.5" stroke="#94A3B8" strokeWidth="1.2" />
          <line x1="90.5" y1="56" x2="99.5" y2="56" stroke="#94A3B8" strokeWidth="1.2" />
        </g>
      </g>
    </svg>
  );
}

export function RunningShopperTrack({itemCount = 0}: RunningShopperTrackProps) {
  return (
    <section
      aria-label="Grocery Buddy SA specials runner"
      className="relative overflow-hidden rounded-2xl border border-orange-200/80 dark:border-orange-900/50 bg-gradient-to-r from-orange-50 via-amber-50/70 to-orange-50 dark:from-orange-950/35 dark:via-zinc-900 dark:to-orange-950/25 px-4 py-2.5"
    >
      <div className="relative h-14 w-full overflow-hidden">
        {/* Moving runner & shopping cart */}
        <div className="gb-runner-carrier absolute bottom-0.5 flex items-end">
          <RunningShopperSvg className="h-14 w-auto" />
        </div>

        {/* Scrolling road lane dashes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden"
        >
          <div className="gb-road-dashes h-full w-[calc(100%+64px)] bg-[repeating-linear-gradient(to_right,#EA580C_0px,#EA580C_16px,transparent_16px,transparent_32px)] opacity-35 dark:opacity-50" />
        </div>

        {/* Quiet status caption pinned top-right */}
        <div className="pointer-events-none relative z-10 flex h-full items-start justify-end">
          <span className="rounded-lg bg-white/85 dark:bg-zinc-900/85 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:text-orange-300 ring-1 ring-orange-200/70 dark:ring-orange-800/50 backdrop-blur-xs">
            {itemCount > 0
              ? `Chasing best prices for ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`
              : 'Dashing across Checkers, PnP, Shoprite, Woolworths & Boxer'}
          </span>
        </div>
      </div>
    </section>
  );
}
