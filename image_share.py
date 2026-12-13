# Run on Windows: 1) Open Command Prompt in this repo folder (Python 3.9+ built-in libraries only - no pip install needed)
#                 2) Run: python image_share.py

from __future__ import annotations

import argparse
import csv
import datetime as _dt
import json
import os
import random
import re
import struct
import sys
import tempfile
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

# Ensure Windows consoles print UTF-8 product names without UnicodeEncodeError
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

# ---------------------------------------------------------------------------
# EASILY EDITABLE STORE OWN-BRAND LIST (case-insensitive brand & name prefix)
# ---------------------------------------------------------------------------
HOUSE_BRANDS: list[str] = [
    # Pick n Pay
    "Pick n Pay",
    "Pick 'n Pay",
    "PnP",
    "Pick n Pay Choice",
    "PnP Choice",
    "No Name",
    "Live Well",
    "Crafted Collection",
    # Shoprite
    "Shoprite",
    "Ritebrite",
    "Ritebrand",
    "Rite Brand",
    "Pot O' Gold",
    "Pot O Gold",
    "House Brand",
    "Housebrand",
    # Checkers
    "Checkers",
    "Checkers Housebrand",
    "Checkers House Brand",
    "Simple Truth",
    "Forage and Feast",
    "Forage & Feast",
    # Makro
    "Makro",
    "Aro",
    "M",
    "Best Cook",
    "Home Square",
    "Taste & More",
    "Golden Ray",
    "Dew Drop",
    "Yum Fun",
    "Shibobo",
    # Clicks
    "Clicks",
    "Clicks Club",
    "Clicks Smartbite",
    "Clicks Essentials",
    "Sorbet",
    # Dis-Chem
    "Dis-Chem",
    "Dischem",
    "Disprex",
    "Lifestyle Food",
    # Woolworths
    "Woolworths",
    "Woolies",
    "Woolworths Food",
    "WLab",
    "W.Lab",
    "WBeauty",
    "WCollection",
    # Other SA store house brands
    "Spar",
    "Spar Enjoy",
    "Boxer",
]

UNKNOWN_BRAND_VALUES: set[str] = {
    "",
    "unknown",
    "n/a",
    "na",
    "none",
    "null",
    "nil",
    "generic",
    "unbranded",
    "no brand",
    "nobrand",
    "various",
    "assorted",
    "other",
    "-",
    "--",
}

FILLER_WORDS: set[str] = {
    "the",
    "a",
    "an",
    "and",
    "with",
    "for",
    "of",
    "in",
    "on",
    "by",
    "per",
    "ea",
    "each",
    "pack",
    "packs",
    "promo",
    "promotion",
    "special",
    "deal",
    "save",
    "now",
    "only",
    "new",
    "flavour",
    "flavor",
    "flavoured",
    "flavored",
    "style",
    "selected",
    "variants",
    "assorted",
    "product",
}

IMAGE_FIELDS_PRIORITY: tuple[str, ...] = ("image_web", "image_url", "image", "img", "thumbnail")
VALID_IMAGE_EXTS: set[str] = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"}

REPO_ROOT = Path(__file__).resolve().parent
DEFAULT_INPUT_PATH = REPO_ROOT / "public" / "catalogue.json"
DEFAULT_OUTPUT_PATH = REPO_ROOT / "catalogue_with_fallbacks.json"
DEFAULT_REPORT_PATH = REPO_ROOT / "fallback_report.csv"
DEFAULT_PUBLIC_DIR = REPO_ROOT / "public"
DEFAULT_CACHE_PATH = REPO_ROOT / "fallback_image_cache.json"

VERIFY_TIMEOUT_SEC = 8.0
VERIFY_RETRIES = 2
VERIFY_WORKERS = 6
MIN_HOST_INTERVAL_SEC = 0.15
MIN_IMAGE_BYTES = 256
MIN_IMAGE_DIM_PX = 24
CACHE_TTL_SEC = 7 * 24 * 3600


# ---------------------------------------------------------------------------
# NORMALIZATION & ELIGIBILITY HELPERS (strict, zero fuzzy matching)
# ---------------------------------------------------------------------------

def _clean_text(value: Any) -> str:
    if value is None:
        return ""
    text = unicodedata.normalize("NFKC", str(value)).strip()
    return text


def _normalize_phrase(text: str) -> str:
    s = _clean_text(text).lower()
    if not s:
        return ""
    # Turn Kellogg's / Nando's / Pot O' Gold cleanly before stripping punctuation
    s = s.replace("\u2019", "'").replace("\u2018", "'")
    s = re.sub(r"'s\b", "s", s)
    s = s.replace("'", "")
    s = s.replace("&", " and ")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return " ".join(s.split())


def _build_house_brand_rules(brands: list[str]) -> tuple[set[str], list[str]]:
    exact_norms: set[str] = set()
    prefix_norms: list[str] = []
    for raw in brands:
        norm = _normalize_phrase(raw)
        if not norm:
            continue
        exact_norms.add(norm)
        # Single-letter brand markers (like "M") should only match explicit brand field,
        # never arbitrary product-name prefixes starting with "M ".
        if len(norm) >= 2:
            prefix_norms.append(norm)
    # Longest prefixes first for clean determinism
    prefix_norms = sorted(set(prefix_norms), key=len, reverse=True)
    return exact_norms, prefix_norms


HOUSE_BRAND_EXACT, HOUSE_BRAND_PREFIXES = _build_house_brand_rules(HOUSE_BRANDS)


def is_house_brand(brand: Any, name: Any) -> bool:
    brand_norm = _normalize_phrase(_clean_text(brand))
    name_norm = _normalize_phrase(_clean_text(name))

    if brand_norm:
        if brand_norm in HOUSE_BRAND_EXACT:
            return True
        for hb in HOUSE_BRAND_PREFIXES:
            # Whole-word phrase containment in brand (e.g. "pick n pay choice" contains "pick n pay")
            if brand_norm == hb or brand_norm.startswith(hb + " ") or (" " + hb + " ") in (" " + brand_norm + " "):
                return True

    if name_norm:
        for hb in HOUSE_BRAND_PREFIXES:
            if name_norm == hb or name_norm.startswith(hb + " "):
                return True

    return False


def normalize_brand(brand: Any, name: Any) -> tuple[str | None, str]:
    """
    Returns (normalized_brand, reason):
      - (norm_brand, 'ok') if eligible third-party/national brand
      - (None, 'house_brand') if matched HOUSE_BRANDS on brand or name prefix
      - (None, 'missing_brand') if brand is empty or unknown
    """
    raw_brand = _clean_text(brand)
    if is_house_brand(raw_brand, name):
        return None, "house_brand"

    brand_norm = _normalize_phrase(raw_brand)
    if not brand_norm or raw_brand.lower() in UNKNOWN_BRAND_VALUES or brand_norm in UNKNOWN_BRAND_VALUES:
        return None, "missing_brand"

    return brand_norm, "ok"


def _format_num(val: float) -> str:
    if abs(val - round(val)) < 1e-6:
        return str(int(round(val)))
    return f"{val:.3f}".rstrip("0").rstrip(".")


def _standardize_unit(num_str: str, unit_raw: str) -> str:
    val = float(num_str.replace(",", "."))
    u = unit_raw.lower().strip()
    if u in {"l", "ℓ", "lt", "ltr", "litre", "litres", "liter", "liters"}:
        # Express in ml canonical form so 1L == 1000ml and 1.5L == 1500ml
        return f"vol:{_format_num(val * 1000.0)}ml"
    if u == "ml":
        return f"vol:{_format_num(val)}ml"
    if u in {"kg", "kgs"}:
        # Express in g canonical form so 1kg == 1000g and 2.5kg == 2500g
        return f"mass:{_format_num(val * 1000.0)}g"
    if u in {"g", "gm", "gms", "gram", "grams"}:
        return f"mass:{_format_num(val)}g"
    if u in {"pk", "pack", "packs", "s", "tabs", "tablets", "caps", "capsules", "rolls", "roll", "sheets", "sheet", "teabags", "bags", "bag", "wipes", "nappies", "pcs", "pc", "pieces", "piece"}:
        canon = {
            "pk": "count",
            "pack": "count",
            "packs": "count",
            "s": "count",
            "pcs": "count",
            "pc": "count",
            "pieces": "count",
            "piece": "count",
            "rolls": "roll",
            "roll": "roll",
            "sheets": "sheet",
            "sheet": "sheet",
            "tabs": "tab",
            "tablets": "tab",
            "caps": "cap",
            "capsules": "cap",
            "teabags": "bag",
            "bags": "bag",
            "bag": "bag",
        }.get(u, u)
        return f"cnt:{_format_num(val)}{canon}"
    return f"other:{_format_num(val)}{u}"


_UNIT_WORDS = r"(?:ml|l|ℓ|lt|ltr|litres?|liters?|kgs?|gms?|grams?|g)"
_COUNT_WORDS = r"(?:pk|packs?|s|tabs?|tablets?|caps?|capsules?|rolls?|sheets?|teabags?|bags?|wipes?|nappies?|pcs?|pieces?)"

_MULTIPACK_RE = re.compile(
    rf"\b(\d+)\s*[x×\*]\s*(\d+(?:[.,]\d+)?)\s*({_UNIT_WORDS})\b",
    re.IGNORECASE,
)
_PACK_PREFIX_RE = re.compile(
    rf"\b(\d+)\s*(?:-\s*)?(?:pack|pk|pck)\b",
    re.IGNORECASE,
)
_SINGLE_UNIT_RE = re.compile(
    rf"\b(\d+(?:[.,]\d+)?)\s*({_UNIT_WORDS}|{_COUNT_WORDS})\b",
    re.IGNORECASE,
)


def extract_size_and_pack(text: str, explicit_size: Any = None, explicit_pack: Any = None) -> tuple[str, int, str]:
    """
    Extracts canonical (size_norm, pack_count, text_with_size_removed).
    Rejects ambiguous cases by preserving every non-unit word cleanly.
    """
    work = _clean_text(text).replace("\u2113", "l")

    pack_count = 1
    if explicit_pack is not None:
        try:
            p = int(float(str(explicit_pack).strip()))
            if p > 1:
                pack_count = p
        except Exception:
            pass

    size_norms: list[str] = []

    def _on_multipack(m: re.Match[str]) -> str:
        nonlocal pack_count
        qty = int(m.group(1))
        if qty >= 1:
            pack_count = qty
        size_norms.append(_standardize_unit(m.group(2), m.group(3)))
        return " "

    work = _MULTIPACK_RE.sub(_on_multipack, work)

    def _on_single_unit(m: re.Match[str]) -> str:
        unit_str = _standardize_unit(m.group(1), m.group(2))
        # Distinguish a pure count pack suffix (e.g., "6 pack") when explicit/mass size also exists
        if unit_str.startswith("cnt:") and m.group(2).lower() in {"pk", "pack", "packs"}:
            nonlocal pack_count
            try:
                qty = int(float(m.group(1).replace(",", ".")))
                if qty > 1 and pack_count == 1:
                    pack_count = qty
                    return " "
            except Exception:
                pass
        size_norms.append(unit_str)
        return " "

    work = _SINGLE_UNIT_RE.sub(_on_single_unit, work)

    def _on_pack_prefix(m: re.Match[str]) -> str:
        nonlocal pack_count
        qty = int(m.group(1))
        if qty > 1 and pack_count == 1:
            pack_count = qty
        return " "

    work = _PACK_PREFIX_RE.sub(_on_pack_prefix, work)

    if explicit_size is not None and str(explicit_size).strip():
        exp_str = _clean_text(explicit_size).replace("\u2113", "l")
        m_exp_multi = _MULTIPACK_RE.search(exp_str)
        if m_exp_multi:
            qty = int(m_exp_multi.group(1))
            if qty >= 1 and pack_count == 1:
                pack_count = qty
            size_norms.append(_standardize_unit(m_exp_multi.group(2), m_exp_multi.group(3)))
        else:
            m_exp = _SINGLE_UNIT_RE.search(exp_str)
            if m_exp:
                size_norms.append(_standardize_unit(m_exp.group(1), m_exp.group(2)))
            else:
                norm_exp = _normalize_phrase(exp_str)
                if norm_exp:
                    size_norms.append(f"raw:{norm_exp}")

    # Deduplicate exact identical size readings; keep order if distinct sizes appear (conflict safety)
    dedup_sizes: list[str] = []
    for s in size_norms:
        if s not in dedup_sizes:
            dedup_sizes.append(s)

    size_key = "|".join(dedup_sizes)
    return size_key, pack_count, work


def normalize_product_key(item: dict[str, Any], brand_norm: str) -> tuple[str, str, int]:
    """
    Builds exact strict comparison key:
      (normalized_name_and_variant, normalized_size, pack_count)
    Strict token order is preserved (never sorted) so 'Chocolate Milk' != 'Milk Chocolate',
    and all non-filler flavour/variant words are kept verbatim.
    """
    name = _clean_text(item.get("name") or item.get("title") or "")
    variant = _clean_text(
        item.get("variant") or item.get("flavour") or item.get("flavor") or ""
    )
    explicit_size = item.get("size") or item.get("volume") or item.get("weight")
    explicit_pack = item.get("pack_count") or item.get("packCount") or item.get("pack")

    size_key, pack_count, remaining_name = extract_size_and_pack(
        name, explicit_size=explicit_size, explicit_pack=explicit_pack
    )
    name_norm = _normalize_phrase(remaining_name)

    # Strip leading brand prefix if duplicated in title
    brand_tokens = brand_norm.split()
    name_tokens = name_norm.split()
    while (
        brand_tokens
        and len(name_tokens) >= len(brand_tokens)
        and name_tokens[: len(brand_tokens)] == brand_tokens
    ):
        name_tokens = name_tokens[len(brand_tokens) :]

    # Strip filler words only (never strip flavour, variant, nutrition, or style tokens)
    filtered_tokens = [t for t in name_tokens if t not in FILLER_WORDS]

    if variant:
        v_size, v_pack, v_rem = extract_size_and_pack(variant)
        if v_size and not size_key:
            size_key = v_size
        if v_pack > 1 and pack_count == 1:
            pack_count = v_pack
        v_tokens = [t for t in _normalize_phrase(v_rem).split() if t not in FILLER_WORDS]
        # Append variant tokens only if the full variant phrase isn't already in product tokens
        v_phrase = " ".join(v_tokens)
        n_phrase = " ".join(filtered_tokens)
        if v_tokens and v_phrase not in n_phrase:
            filtered_tokens.extend(v_tokens)

    product_norm = " ".join(filtered_tokens)
    return product_norm, size_key, pack_count


def extract_eans(item: dict[str, Any]) -> list[str]:
    candidates: list[Any] = []
    for key in ("eans", "barcodes"):
        val = item.get(key)
        if isinstance(val, list):
            candidates.extend(val)
        elif isinstance(val, (str, int)):
            candidates.append(val)
    for key in ("ean", "barcode", "gtin"):
        val = item.get(key)
        if val is not None:
            candidates.append(val)

    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in candidates:
        digits = re.sub(r"\D", "", str(raw or ""))
        if len(digits) not in {8, 12, 13, 14}:
            continue
        if set(digits) == {"0"}:
            continue
        if digits not in seen:
            seen.add(digits)
            cleaned.append(digits)
    return cleaned


def extract_own_image(item: dict[str, Any]) -> str | None:
    for field in IMAGE_FIELDS_PRIORITY:
        val = item.get(field)
        if isinstance(val, str) and val.strip():
            return val.strip()
    imgs = item.get("images")
    if isinstance(imgs, list):
        for val in imgs:
            if isinstance(val, str) and val.strip():
                return val.strip()
    return None


# ---------------------------------------------------------------------------
# IMAGE PARSING & VERIFICATION (local public/ files first + cached HTTP)
# ---------------------------------------------------------------------------

def parse_image_dimensions(header: bytes) -> tuple[int, int]:
    """
    Pure-Python header parser for PNG, JPEG, GIF, WEBP, BMP dimensions.
    Returns (width, height) or (0, 0) if unrecognized.
    """
    if len(header) < 12:
        return 0, 0

    # PNG: 8-byte signature + IHDR chunk (width, height at bytes 16..24)
    if header.startswith(b"\x89PNG\r\n\x1a\n") and len(header) >= 24:
        try:
            w, h = struct.unpack(">II", header[16:24])
            return int(w), int(h)
        except Exception:
            return 0, 0

    # GIF: GIF87a / GIF89a + little-endian 2-byte width, height at 6..10
    if header[:6] in (b"GIF87a", b"GIF89a") and len(header) >= 10:
        try:
            w, h = struct.unpack("<HH", header[6:10])
            return int(w), int(h)
        except Exception:
            return 0, 0

    # WEBP: RIFF....WEBP + VP8 / VP8L / VP8X
    if header[:4] == b"RIFF" and header[8:12] == b"WEBP" and len(header) >= 30:
        chunk = header[12:16]
        try:
            if chunk == b"VP8X" and len(header) >= 30:
                w = 1 + int.from_bytes(header[24:27], "little")
                h = 1 + int.from_bytes(header[27:30], "little")
                return w, h
            if chunk == b"VP8L" and len(header) >= 25:
                bits = int.from_bytes(header[21:25], "little")
                w = (bits & 0x3FFF) + 1
                h = ((bits >> 14) & 0x3FFF) + 1
                return w, h
            if chunk == b"VP8 " and len(header) >= 30 and header[23:26] == b"\x9d\x01\x2a":
                w, h = struct.unpack("<HH", header[26:30])
                return w & 0x3FFF, h & 0x3FFF
        except Exception:
            return 0, 0

    # BMP
    if header[:2] == b"BM" and len(header) >= 26:
        try:
            w, h = struct.unpack("<ii", header[18:26])
            return abs(int(w)), abs(int(h))
        except Exception:
            return 0, 0

    # JPEG: walk SOF markers
    if header[:2] == b"\xff\xd8":
        i = 2
        n = len(header)
        while i + 3 < n:
            if header[i] != 0xFF:
                i += 1
                continue
            while i < n and header[i] == 0xFF:
                i += 1
            if i >= n:
                break
            marker = header[i]
            i += 1
            if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
                continue
            if i + 2 > n:
                break
            seg_len = int.from_bytes(header[i : i + 2], "big")
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                if i + 7 <= n:
                    h, w = struct.unpack(">HH", header[i + 3 : i + 7])
                    return int(w), int(h)
                break
            if seg_len < 2:
                break
            i += seg_len

    return 0, 0


_URL_DIM_RE = re.compile(r"(\d{2,4})\s*[wW]\s*[x×]\s*(\d{2,4})\s*[hH]|\b[wW]=(\d{2,4})\b")


def infer_dimensions_from_url(url: str) -> tuple[int, int]:
    m = _URL_DIM_RE.search(url or "")
    if not m:
        return 0, 0
    if m.group(1) and m.group(2):
        return int(m.group(1)), int(m.group(2))
    if m.group(3):
        val = int(m.group(3))
        return val, val
    return 0, 0


def resolve_local_public_path(image_ref: str, public_dir: Path) -> Path | None:
    """
    Maps local/relative image references (e.g. '/img/pnp/abc.jpg', 'public/img/checkers/a.webp',
    or GitHub repo URL pointing to this repo's public/) cleanly inside `public_dir`.
    """
    ref = _clean_text(image_ref).replace("\\", "/")
    if not ref or ref.startswith("data:"):
        return None

    rel: str | None = None
    if re.match(r"^https?://", ref, re.IGNORECASE):
        try:
            parsed = urllib.parse.urlparse(ref)
            host = (parsed.hostname or "").lower()
            path = urllib.parse.unquote(parsed.path or "")
            if host in {"grocery-buddy-za.github.io", "www.grocerybuddyza.co.za", "grocerybuddyza.co.za"}:
                rel = path.lstrip("/")
            elif host == "raw.githubusercontent.com" and "/public/" in path:
                rel = path.split("/public/", 1)[1].lstrip("/")
            elif "/public/img/" in path and "grocery-buddy-za-product-images" in path:
                rel = "img/" + path.split("/public/img/", 1)[1].lstrip("/")
        except Exception:
            rel = None
    else:
        rel = ref.split("?", 1)[0].split("#", 1)[0].lstrip("./")
        if rel.startswith("public/"):
            rel = rel[len("public/") :]

    if not rel:
        return None

    try:
        public_root = public_dir.resolve()
        candidate = (public_root / rel).resolve()
        # Prevent path traversal outside public/
        candidate.relative_to(public_root)
        if candidate.is_file():
            return candidate
    except Exception:
        return None
    return None


class ImageVerifier:
    def __init__(
        self,
        public_dir: Path,
        cache_path: Path,
        skip_remote_verify: bool = False,
    ) -> None:
        self.public_dir = public_dir
        self.cache_path = cache_path
        self.skip_remote_verify = skip_remote_verify
        self.cache: dict[str, dict[str, Any]] = {}
        self._host_lock = threading.Lock()
        self._last_host_time: dict[str, float] = {}
        self._load_cache()

    def _load_cache(self) -> None:
        if not self.cache_path.is_file():
            return
        try:
            with open(self.cache_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                self.cache = data
        except Exception:
            self.cache = {}

    def save_cache(self) -> None:
        try:
            tmp_path = self.cache_path.with_suffix(".json.tmp")
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(self.cache, f, ensure_ascii=False, indent=2)
            os.replace(tmp_path, self.cache_path)
        except Exception:
            pass

    def _wait_rate_limit(self, host: str) -> None:
        with self._host_lock:
            now = time.monotonic()
            last = self._last_host_time.get(host, 0.0)
            wait = MIN_HOST_INTERVAL_SEC - (now - last)
            if wait > 0:
                self._last_host_time[host] = last + MIN_HOST_INTERVAL_SEC
            else:
                self._last_host_time[host] = now
        if wait > 0:
            time.sleep(wait)

    def verify_local(self, image_ref: str) -> dict[str, Any] | None:
        local_path = resolve_local_public_path(image_ref, self.public_dir)
        if local_path is None:
            return None
        try:
            size_bytes = local_path.stat().st_size
            if size_bytes < MIN_IMAGE_BYTES:
                return {"ok": False, "is_local": True, "width": 0, "height": 0, "bytes": size_bytes}
            with open(local_path, "rb") as f:
                header = f.read(65536)
            w, h = parse_image_dimensions(header)
            if w > 0 and h > 0 and (w < MIN_IMAGE_DIM_PX or h < MIN_IMAGE_DIM_PX):
                return {"ok": False, "is_local": True, "width": w, "height": h, "bytes": size_bytes}
            return {
                "ok": True,
                "is_local": True,
                "width": w,
                "height": h,
                "bytes": size_bytes,
                "ref": image_ref,
            }
        except Exception:
            return {"ok": False, "is_local": True, "width": 0, "height": 0, "bytes": 0}

    def _verify_remote_uncached(self, url: str) -> dict[str, Any]:
        if self.skip_remote_verify:
            w, h = infer_dimensions_from_url(url)
            return {"ok": True, "is_local": False, "width": w, "height": h, "bytes": 0, "checked_at": int(time.time())}

        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            return {"ok": False, "is_local": False, "width": 0, "height": 0, "bytes": 0, "checked_at": int(time.time())}

        host = (parsed.hostname or "").lower()
        headers = {
            "User-Agent": "GroceryBuddyZA-ImageVerify/1.0 (+https://www.grocerybuddyza.co.za)",
            "Accept": "image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8",
        }

        last_err = ""
        for attempt in range(VERIFY_RETRIES + 1):
            self._wait_rate_limit(host)
            try:
                # Stream GET with Range hint (fallback seamlessly if origin ignores Range)
                req_headers = dict(headers)
                req_headers["Range"] = "bytes=0-65535"
                req = urllib.request.Request(url, headers=req_headers, method="GET")
                with urllib.request.urlopen(req, timeout=VERIFY_TIMEOUT_SEC) as resp:
                    status = getattr(resp, "status", resp.getcode())
                    ctype = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                    clen_raw = resp.headers.get("Content-Length")
                    crange_raw = resp.headers.get("Content-Range") or ""
                    body_prefix = resp.read(65536)

                if status not in (200, 206):
                    last_err = f"status_{status}"
                    if status in (429, 500, 502, 503, 504) and attempt < VERIFY_RETRIES:
                        time.sleep(0.5 * (2**attempt))
                        continue
                    break

                if not ctype.startswith("image/"):
                    last_err = f"ctype_{ctype or 'none'}"
                    break

                total_bytes = len(body_prefix)
                if "/" in crange_raw:
                    try:
                        total_bytes = int(crange_raw.rsplit("/", 1)[1])
                    except Exception:
                        pass
                elif clen_raw:
                    try:
                        total_bytes = max(total_bytes, int(clen_raw))
                    except Exception:
                        pass

                if total_bytes < MIN_IMAGE_BYTES:
                    last_err = "too_small"
                    break

                w, h = parse_image_dimensions(body_prefix)
                if w == 0 and h == 0:
                    w, h = infer_dimensions_from_url(url)
                if w > 0 and h > 0 and (w < MIN_IMAGE_DIM_PX or h < MIN_IMAGE_DIM_PX):
                    last_err = "tiny_dims"
                    break

                return {
                    "ok": True,
                    "is_local": False,
                    "width": w,
                    "height": h,
                    "bytes": total_bytes,
                    "content_type": ctype,
                    "checked_at": int(time.time()),
                }

            except urllib.error.HTTPError as exc:
                last_err = f"http_{exc.code}"
                if exc.code in (429, 500, 502, 503, 504) and attempt < VERIFY_RETRIES:
                    time.sleep(0.5 * (2**attempt))
                    continue
                # If Range returned 416 or 405, retry once without Range
                if exc.code in (405, 416) and attempt < VERIFY_RETRIES:
                    try:
                        req2 = urllib.request.Request(url, headers=headers, method="GET")
                        with urllib.request.urlopen(req2, timeout=VERIFY_TIMEOUT_SEC) as resp2:
                            status2 = getattr(resp2, "status", resp2.getcode())
                            ctype2 = (resp2.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                            prefix2 = resp2.read(65536)
                        if status2 == 200 and ctype2.startswith("image/") and len(prefix2) >= MIN_IMAGE_BYTES:
                            w, h = parse_image_dimensions(prefix2)
                            if w == 0 and h == 0:
                                w, h = infer_dimensions_from_url(url)
                            return {
                                "ok": True,
                                "is_local": False,
                                "width": w,
                                "height": h,
                                "bytes": len(prefix2),
                                "content_type": ctype2,
                                "checked_at": int(time.time()),
                            }
                    except Exception:
                        pass
                break
            except Exception as exc:
                last_err = type(exc).__name__
                if attempt < VERIFY_RETRIES:
                    time.sleep(0.5 * (2**attempt))
                    continue
                break

        return {
            "ok": False,
            "is_local": False,
            "width": 0,
            "height": 0,
            "bytes": 0,
            "error": last_err,
            "checked_at": int(time.time()),
        }

    def verify_many(self, refs: set[str]) -> dict[str, dict[str, Any]]:
        results: dict[str, dict[str, Any]] = {}
        remote_to_check: list[str] = []
        now = int(time.time())

        for ref in refs:
            if not ref:
                continue
            local_res = self.verify_local(ref)
            if local_res is not None:
                results[ref] = local_res
                continue

            if not re.match(r"^https?://", ref, re.IGNORECASE):
                # Relative path that did NOT exist under public/ -> skip as non-existent
                results[ref] = {"ok": False, "is_local": True, "width": 0, "height": 0, "bytes": 0}
                continue

            cached = self.cache.get(ref)
            if (
                not self.skip_remote_verify
                and isinstance(cached, dict)
                and (now - int(cached.get("checked_at", 0))) < CACHE_TTL_SEC
            ):
                results[ref] = cached
            else:
                remote_to_check.append(ref)

        if remote_to_check:
            if self.skip_remote_verify:
                for url in remote_to_check:
                    results[url] = self._verify_remote_uncached(url)
            else:
                with ThreadPoolExecutor(max_workers=VERIFY_WORKERS) as pool:
                    fut_map = {
                        pool.submit(self._verify_remote_uncached, url): url
                        for url in remote_to_check
                    }
                    for fut in as_completed(fut_map):
                        url = fut_map[fut]
                        try:
                            res = fut.result()
                        except Exception:
                            res = {"ok": False, "is_local": False, "width": 0, "height": 0, "bytes": 0, "checked_at": now}
                        results[url] = res
                        self.cache[url] = res
                self.save_cache()

        return results


def choose_best_candidate(
    candidates: list[tuple[str, str]],
    target_shop: str,
    verified_map: dict[str, dict[str, Any]],
) -> tuple[str, str] | None:
    """
    candidates: list of (source_shop, image_ref)
    Chooses the highest-resolution verified image (preferring local files under public/ on ties).
    Returns (source_shop, image_ref) or None if no verified candidate exists.
    """
    scored: list[tuple[tuple[int, int, int], str, str]] = []
    seen_refs: set[str] = set()

    for src_shop, ref in candidates:
        if not ref or src_shop == target_shop or ref in seen_refs:
            continue
        seen_refs.add(ref)
        meta = verified_map.get(ref)
        if not meta or not meta.get("ok"):
            continue

        is_local = 1 if meta.get("is_local") else 0
        w = int(meta.get("width") or 0)
        h = int(meta.get("height") or 0)
        pixels = w * h
        byte_size = int(meta.get("bytes") or 0)
        scored.append(((pixels, is_local, byte_size), src_shop, ref))

    if not scored:
        return None

    scored.sort(key=lambda row: row[0], reverse=True)
    _, best_shop, best_ref = scored[0]
    return best_shop, best_ref


# ---------------------------------------------------------------------------
# CORE O(n) CATALOGUE PROCESSOR
# ---------------------------------------------------------------------------

def _iter_catalogue_records(payload: Any) -> list[tuple[str, dict[str, Any]]]:
    """
    Supports both:
      1) {'updated': ..., 'shops': {'checkers': {'items': [...]}, ...}}
      2) {'items': [...]} or [...]
    Returns list of (shop_key, dict_item_ref) preserving exact object references so
    non-destructive annotation of `fallbackImage` updates the payload cleanly.
    """
    records: list[tuple[str, dict[str, Any]]] = []

    if isinstance(payload, dict) and isinstance(payload.get("shops"), dict):
        for shop_key, shop_obj in payload["shops"].items():
            if not isinstance(shop_obj, dict):
                continue
            items = shop_obj.get("items")
            if not isinstance(items, list):
                continue
            for entry in items:
                if isinstance(entry, dict):
                    records.append((str(shop_key).lower().strip(), entry))
        return records

    raw_list: list[Any] = []
    if isinstance(payload, dict) and isinstance(payload.get("items"), list):
        raw_list = payload["items"]
    elif isinstance(payload, list):
        raw_list = payload

    for entry in raw_list:
        if isinstance(entry, dict):
            shop_key = str(entry.get("store") or entry.get("shop") or "unknown").lower().strip()
            records.append((shop_key, entry))
    return records


def process_catalogue_data(
    payload: Any,
    verifier: ImageVerifier,
) -> tuple[dict[str, Any], list[dict[str, str]]]:
    """
    Reads `payload` (deepcopy or pre-loaded dict/list), writes `fallbackImage` on every
    dict item without modifying prices/names/shops/links/existing working images.
    Returns (summary_stats, report_rows).
    """
    records = _iter_catalogue_records(payload)

    # First pass: inspect every product once (O(n)) to gather own images, brand status, keys & EANs
    barcode_index: dict[str, list[tuple[str, str]]] = {}
    key_index: dict[tuple[str, str, str, int], list[tuple[str, str]]] = {}

    parsed_records: list[dict[str, Any]] = []
    candidate_refs_to_verify: set[str] = set()
    own_refs_to_verify: set[str] = set()

    for shop_key, item in records:
        try:
            name = _clean_text(item.get("name") or item.get("title") or "")
            raw_brand = item.get("brand")
            brand_norm, brand_status = normalize_brand(raw_brand, name)
            own_img = extract_own_image(item)
            if own_img:
                own_refs_to_verify.add(own_img)

            eans = extract_eans(item)
            strict_key: tuple[str, str, str, int] | None = None

            if brand_norm is not None:
                prod_norm, size_norm, pack_count = normalize_product_key(item, brand_norm)
                if prod_norm:
                    strict_key = (brand_norm, prod_norm, size_norm, pack_count)

            parsed_records.append(
                {
                    "shop": shop_key,
                    "item": item,
                    "name": name,
                    "brand_norm": brand_norm,
                    "brand_status": brand_status,
                    "own_img": own_img,
                    "eans": eans,
                    "strict_key": strict_key,
                }
            )
        except Exception:
            # Never crash on one malformed item
            parsed_records.append(
                {
                    "shop": shop_key,
                    "item": item,
                    "name": "",
                    "brand_norm": None,
                    "brand_status": "missing_brand",
                    "own_img": None,
                    "eans": [],
                    "strict_key": None,
                }
            )

    # Verify all own images once (in parallel, cached)
    verified_map = verifier.verify_many(own_refs_to_verify)

    # Populate O(n) dictionary indexes ONLY from eligible items with verified working own images
    for rec in parsed_records:
        own_img = rec["own_img"]
        if not own_img:
            continue
        v_meta = verified_map.get(own_img)
        if not v_meta or not v_meta.get("ok"):
            continue
        if rec["brand_norm"] is None:
            continue

        for ean in rec["eans"]:
            barcode_index.setdefault(ean, []).append((rec["shop"], own_img))
        if rec["strict_key"] is not None:
            key_index.setdefault(rec["strict_key"], []).append((rec["shop"], own_img))

    # Second pass: match missing/dead-image eligible products via O(1) dictionary lookups
    already_with_image = 0
    gained_image = 0
    no_image_remaining = 0
    skipped_house_brands = 0
    report_rows: list[dict[str, str]] = []

    for rec in parsed_records:
        item = rec["item"]
        own_img = rec["own_img"]
        own_ok = bool(own_img and verified_map.get(own_img, {}).get("ok"))

        # Default fallbackImage is None unless matched
        item["fallbackImage"] = None

        if rec["brand_status"] == "house_brand":
            skipped_house_brands += 1
            if own_ok:
                already_with_image += 1
            else:
                no_image_remaining += 1
            continue

        if own_ok:
            already_with_image += 1
            continue

        if rec["brand_norm"] is None:
            no_image_remaining += 1
            continue

        chosen: tuple[str, str] | None = None
        matched_by = ""

        # 1. Exact barcode / EAN match first (best)
        ean_candidates: list[tuple[str, str]] = []
        for ean in rec["eans"]:
            ean_candidates.extend(barcode_index.get(ean, ()))
        if ean_candidates:
            chosen = choose_best_candidate(ean_candidates, rec["shop"], verified_map)
            if chosen is not None:
                matched_by = "barcode"

        # 2. Strict normalized composite key match (brand + name + size + variant/flavour + pack)
        if chosen is None and rec["strict_key"] is not None:
            key_candidates = key_index.get(rec["strict_key"], ())
            if key_candidates:
                chosen = choose_best_candidate(list(key_candidates), rec["shop"], verified_map)
                if chosen is not None:
                    matched_by = "exact_key"

        if chosen is not None:
            from_shop, fallback_ref = chosen
            item["fallbackImage"] = fallback_ref
            gained_image += 1
            report_rows.append(
                {
                    "product": rec["name"],
                    "from_shop": from_shop,
                    "to_shop": rec["shop"],
                    "matched_by": matched_by,
                    "image": fallback_ref,
                }
            )
        else:
            no_image_remaining += 1

    stats = {
        "total_products": len(parsed_records),
        "already_with_images": already_with_image,
        "gained_image": gained_image,
        "no_image_remaining": no_image_remaining,
        "skipped_house_brands": skipped_house_brands,
    }
    return stats, report_rows


# ---------------------------------------------------------------------------
# BUILT-IN SELF-TESTS (abort cleanly if any check fails)
# ---------------------------------------------------------------------------

def run_self_tests() -> None:
    """
    Runs before processing any catalogue. Verifies all strict matching & safety rules:
      1. Same product at two shops -> match
      2. Different size -> no match
      3. Different flavour -> no match
      4. House brand (brand field AND product-name prefix) -> no match
      5. Missing / unknown brand -> no match
      6. Barcode match -> match (and never matches across house brands)
      Plus unit equivalence (1000ml == 1L, 6x330ml == 6 x 330 ml), local file preference,
      dead-link skipping, and preserving price/name/shop/url/own image.
    """
    with tempfile.TemporaryDirectory() as tmp_dir_str:
        tmp_public = Path(tmp_dir_str) / "public"
        (tmp_public / "img" / "pnp").mkdir(parents=True, exist_ok=True)
        (tmp_public / "img" / "checkers").mkdir(parents=True, exist_ok=True)

        # Tiny valid 64x64 and 128x128 PNG headers (> 256 bytes padding)
        def _fake_png(width: int, height: int) -> bytes:
            return (
                b"\x89PNG\r\n\x1a\n"
                + struct.pack(">I", 13)
                + b"IHDR"
                + struct.pack(">II", width, height)
                + b"\x08\x06\x00\x00\x00\x00\x00\x00\x00"
                + (b"\x00" * 300)
            )

        local_pnp_img = tmp_public / "img" / "pnp" / "coke_zero_6x330ml.png"
        local_checkers_img_hi = tmp_public / "img" / "checkers" / "clover_1l_hi.png"
        local_pnp_img_lo = tmp_public / "img" / "pnp" / "clover_1l_lo.png"
        local_house_img = tmp_public / "img" / "pnp" / "no_name_corn.png"
        local_barcode_img = tmp_public / "img" / "checkers" / "nescafe_200g.png"
        local_flavour_img = tmp_public / "img" / "pnp" / "yogurt_strawberry.png"

        local_pnp_img.write_bytes(_fake_png(200, 200))
        local_checkers_img_hi.write_bytes(_fake_png(800, 800))
        local_pnp_img_lo.write_bytes(_fake_png(120, 120))
        local_house_img.write_bytes(_fake_png(300, 300))
        local_barcode_img.write_bytes(_fake_png(400, 400))
        local_flavour_img.write_bytes(_fake_png(400, 400))

        verifier = ImageVerifier(
            public_dir=tmp_public,
            cache_path=Path(tmp_dir_str) / "cache.json",
            skip_remote_verify=False,
        )

        payload = {
            "updated": "2026-12-13",
            "shops": {
                "pnp": {
                    "validFrom": "2026-12-10",
                    "validUntil": "2026-12-20",
                    "items": [
                        # 1. Same product (multipack + unit normalization)
                        {"name": "Coca-Cola Zero Sugar 6x330ml", "brand": "Coca-Cola", "price": 69.99, "image": "/img/pnp/coke_zero_6x330ml.png"},
                        # 2. Same product size test source (1000ml vs 1L), lower res than Checkers
                        {"name": "Clover Full Cream Milk 1000 ml", "brand": "Clover", "price": 19.99, "image": "/img/pnp/clover_1l_lo.png"},
                        # 3. Flavour source (Strawberry)
                        {"name": "Danone NutriDay Smooth Yoghurt Strawberry 1kg", "brand": "Danone", "price": 39.99, "image": "/img/pnp/yogurt_strawberry.png"},
                        # 4. House brand source
                        {"name": "No Name Whole Kernel Corn 410g", "brand": "No Name", "price": 15.99, "image": "/img/pnp/no_name_corn.png"},
                        # 5. Missing brand source (not eligible even with image)
                        {"name": "Mystery Milk 1L", "price": 18.00, "image": "/img/pnp/clover_1l_lo.png"},
                        # 6. Barcode match source
                        {"name": "Nescafe Classic Coffee Jar 200g", "brand": "Nescafe", "price": 99.99, "eans": ["6009188001234"], "image": "/img/pnp/missing_dead_file.png"},
                    ],
                },
                "checkers": {
                    "validFrom": "2026-12-10",
                    "validUntil": "2026-12-20",
                    "items": [
                        # Higher resolution 1L source for Clover
                        {"name": "Clover Full Cream Milk 1 L", "brand": "Clover", "price": 18.99, "image": "/img/checkers/clover_1l_hi.png"},
                        # Barcode match target source
                        {"name": "Nescafe Classic Instant Coffee 200 g", "brand": "Nescafe", "price": 94.99, "eans": ["6009188001234"], "image": "/img/checkers/nescafe_200g.png"},
                    ],
                },
                "shoprite": {
                    "validFrom": "2026-12-10",
                    "validUntil": "2026-12-20",
                    "items": [
                        # Target 1: Same product at another shop -> SHOULD MATCH
                        {"name": "Coca-Cola Zero Sugar 6 x 330 ml", "brand": "Coca-Cola", "price": 64.99, "url": "https://www.shoprite.co.za/coke"},
                        # Target 2: Different size (2L vs 1L) -> NO MATCH
                        {"name": "Clover Full Cream Milk 2L", "brand": "Clover", "price": 35.99},
                        # Target 2b: Same size (1L) missing own image -> SHOULD MATCH highest-res (Checkers 800x800, NOT PnP 120x120)
                        {"name": "Clover Full Cream Milk 1L", "brand": "Clover", "price": 19.49},
                        # Target 3: Different flavour (Chocolate vs Strawberry) -> NO MATCH
                        {"name": "Danone NutriDay Smooth Yoghurt Chocolate 1kg", "brand": "Danone", "price": 39.99},
                        # Target 4a: House brand via name prefix even with wrong brand -> NO MATCH
                        {"name": "Pick n Pay Choice Whole Kernel Corn 410g", "brand": "Choice", "price": 14.99},
                        # Target 4b: House brand Shoprite / Ritebrite / Simple Truth / Aro / Clicks Club / Disprex / Woolies -> NO MATCH
                        {"name": "Whole Kernel Corn 410g", "brand": "Checkers Housebrand", "price": 14.99},
                        {"name": "Ritebrite Beans 410g", "brand": "Ritebrite", "price": 12.99},
                        {"name": "Simple Truth Almond Milk 1L", "brand": "Simple Truth", "price": 45.00},
                        {"name": "Aro Long Life Milk 1L", "brand": "Aro", "price": 17.00},
                        {"name": "Clicks Club Cotton Pads 80s", "brand": "Clicks Club", "price": 25.00},
                        {"name": "Disprex Pain Relief 24s", "brand": "Disprex", "price": 29.00},
                        {"name": "Woolies Free Range Eggs 12s", "brand": "Woolies", "price": 49.00},
                        # Target 5: Missing / empty / unknown brand -> NO MATCH
                        {"name": "Mystery Milk 1L", "price": 17.50},
                        {"name": "Clover Full Cream Milk 1L", "brand": "", "price": 19.49},
                        {"name": "Clover Full Cream Milk 1L", "brand": "Unknown", "price": 19.49},
                        # Word boundary sanity check: Aromat MUST NOT be blocked by "Aro" house brand!
                        {"name": "Knorr Aromat Original 75g", "brand": "Knorr", "price": 22.99},
                    ],
                },
            },
        }

        stats, _report = process_catalogue_data(payload, verifier)

        pnp_items = payload["shops"]["pnp"]["items"]
        sr_items = payload["shops"]["shoprite"]["items"]

        # Own working image untouched & fallbackImage is None
        assert pnp_items[0]["image"] == "/img/pnp/coke_zero_6x330ml.png", "Own image must never be overwritten"
        assert pnp_items[0]["fallbackImage"] is None, "Item already having working image must have fallbackImage=None"

        # Dead own image (pnp Nescafe) gains verified barcode fallback without overwriting fields
        assert pnp_items[5]["image"] == "/img/pnp/missing_dead_file.png", "Original image field must stay untouched"
        assert pnp_items[5]["fallbackImage"] == "/img/checkers/nescafe_200g.png", "Barcode match should populate fallbackImage"

        # Case 1: Same product at two shops (6x330ml vs 6 x 330 ml) -> match
        assert sr_items[0]["fallbackImage"] == "/img/pnp/coke_zero_6x330ml.png", f"Expected Coke match, got {sr_items[0]['fallbackImage']}"
        assert sr_items[0]["price"] == 64.99 and sr_items[0]["url"] == "https://www.shoprite.co.za/coke", "Price/URL must never change"

        # Case 2: Different size -> no match
        assert sr_items[1]["fallbackImage"] is None, "Different size 2L vs 1L must NOT match"

        # Case 2b: Highest-resolution verified image chosen (Checkers 800x800 > PnP 120x120)
        assert sr_items[2]["fallbackImage"] == "/img/checkers/clover_1l_hi.png", f"Expected higher-res Checkers image, got {sr_items[2]['fallbackImage']}"

        # Case 3: Different flavour -> no match
        assert sr_items[3]["fallbackImage"] is None, "Different flavour Strawberry vs Chocolate must NOT match"

        # Case 4: House brands -> no match
        for hb_idx in range(4, 12):
            assert sr_items[hb_idx]["fallbackImage"] is None, f"House brand index {hb_idx} must NOT match"

        # Case 5: Missing / empty / unknown brand -> no match
        for mb_idx in (12, 13, 14):
            assert sr_items[mb_idx]["fallbackImage"] is None, f"Missing/unknown brand index {mb_idx} must NOT match"

        # Word boundary sanity: Aromat eligible, not blocked by 'Aro'
        norm_knorr, reason_knorr = normalize_brand("Knorr", "Knorr Aromat Original 75g")
        assert norm_knorr == "knorr" and reason_knorr == "ok", "Aromat must not false-positive as Aro house brand"

        # House brand with identical EAN to another brand still blocked
        ean_house_test = {
            "shops": {
                "pnp": {"items": [{"name": "PnP Milk 1L", "brand": "PnP", "price": 18, "eans": ["6009999999991"], "image": "/img/pnp/clover_1l_lo.png"}]},
                "checkers": {"items": [{"name": "Checkers Milk 1L", "brand": "Checkers", "price": 18, "eans": ["6009999999991"]}]},
            }
        }
        process_catalogue_data(ean_house_test, verifier)
        assert ean_house_test["shops"]["checkers"]["items"][0]["fallbackImage"] is None, "House brands must never share even on barcode"

        assert stats["skipped_house_brands"] >= 9, "House brands must be counted in skipped_house_brands"


# ---------------------------------------------------------------------------
# CLI ENTRYPOINT
# ---------------------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Safe O(n) cross-shop fallbackImage matcher for Grocery Buddy ZA."
    )
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT_PATH, help="Input catalogue JSON path (left untouched)")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT_PATH, help="Output JSON path with fallbackImage added")
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT_PATH, help="Output CSV match report path")
    parser.add_argument("--public-dir", type=Path, default=DEFAULT_PUBLIC_DIR, help="Local public/ folder for local image existence checks")
    parser.add_argument("--cache", type=Path, default=DEFAULT_CACHE_PATH, help="Local JSON cache path for remote image verification")
    parser.add_argument("--self-test-only", action="store_true", help="Run built-in self-tests only and exit")
    parser.add_argument("--skip-verify", action="store_true", help="Skip live HTTP verification (local file checks still run)")
    args = parser.parse_args(argv)

    print("Running built-in self-tests...")
    try:
        run_self_tests()
    except AssertionError as exc:
        print(f"SELF-TEST FAILED: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"SELF-TEST ERROR: {exc}", file=sys.stderr)
        return 1
    print("All built-in self-tests passed.")

    if args.self_test_only:
        return 0

    if not args.input.is_file():
        print(f"ERROR: Input catalogue not found: {args.input}", file=sys.stderr)
        return 1

    start_time = time.perf_counter()
    try:
        with open(args.input, "r", encoding="utf-8") as f:
            payload = json.load(f)
    except Exception as exc:
        print(f"ERROR: Failed to read {args.input}: {exc}", file=sys.stderr)
        return 1

    verifier = ImageVerifier(
        public_dir=args.public_dir,
        cache_path=args.cache,
        skip_remote_verify=args.skip_verify,
    )

    stats, report_rows = process_catalogue_data(payload, verifier)

    # Atomic write to output JSON (never touch args.input!)
    try:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        tmp_out = args.output.with_suffix(".json.tmp")
        with open(tmp_out, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp_out, args.output)
    except Exception as exc:
        print(f"ERROR: Failed to write {args.output}: {exc}", file=sys.stderr)
        return 1

    # Write CSV report
    try:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        tmp_csv = args.report.with_suffix(".csv.tmp")
        with open(tmp_csv, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(
                f, fieldnames=["product", "from_shop", "to_shop", "matched_by", "image"]
            )
            writer.writeheader()
            writer.writerows(report_rows)
        os.replace(tmp_csv, args.report)
    except Exception as exc:
        print(f"ERROR: Failed to write {args.report}: {exc}", file=sys.stderr)
        return 1

    elapsed = time.perf_counter() - start_time
    print("\n=== Cross-Shop Fallback Summary ===")
    print(f"Total products            : {stats['total_products']:,}")
    print(f"Already with images       : {stats['already_with_images']:,}")
    print(f"Gained a fallback image   : {stats['gained_image']:,}")
    print(f"No image remaining        : {stats['no_image_remaining']:,}")
    print(f"Skipped as house brands   : {stats['skipped_house_brands']:,}")
    print(f"Elapsed time              : {elapsed:.2f}s")
    print(f"Wrote catalogue output    : {args.output}")
    print(f"Wrote CSV match report    : {args.report}")

    if report_rows:
        sample_count = min(20, len(report_rows))
        print(f"\n=== {sample_count} Random Spot-Check Matches ===")
        for i, row in enumerate(random.sample(report_rows, sample_count), start=1):
            print(
                f"{i:2d}. [{row['matched_by']}] {row['product']} | "
                f"{row['from_shop']} -> {row['to_shop']} | {row['image']}"
            )
    else:
        print("\n=== Spot-Check Matches ===\nNo new cross-shop fallback matches found.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
