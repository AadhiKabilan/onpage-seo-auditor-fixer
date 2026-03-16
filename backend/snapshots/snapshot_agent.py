"""
SNAPSHOT AGENT  v2.0  —  Correct Offline Page Capture
======================================================

Root causes of broken styling in v1 (all fixed here):

1. CSS url() resolved against PAGE base instead of CSS file's own URL
   → background images, fonts inside CSS were fetching from wrong base
2. CSS file contents were never rewritten  — only the HTML href was updated
   → browser loaded local CSS but fonts/bg still pointed at live origin
3. <base href="origin"> was injected into saved HTML
   → that makes the browser ignore every local path and re-fetch from origin
4. All assets flattened into one folder; CSS url() made paths invalid
   → fixed by preserving relative paths within each CSS's rewritten content
5. srcset attribute never rewritten in the HTML rewriter
6. inline style="background-image:url(...)" completely missed

Solution:  Two-pass pipeline
  Pass 1 : Download every HTML-referenced asset, record url→local mappings.
  Pass 2 : For every downloaded CSS file, parse its url() values, download
           those secondary assets (fonts, images referenced from CSS),
           rewrite the CSS content with relative paths from the CSS file's
           own location, and save the updated CSS in place.

Folder layout that is produced:

  snapshot/<audit_id>/
    index.html              ← rewritten HTML, base tag REMOVED
    assets/
      css/                  ← stylesheet files with rewritten url()
      js/                   ← script files
      images/               ← images referenced from HTML
      fonts/                ← fonts referenced from CSS
      other/                ← everything else
"""

import asyncio
import hashlib
import os
import re
import zipfile
from pathlib import Path
from typing import Callable
from urllib.parse import urljoin, urlparse, unquote, urldefrag

from bs4 import BeautifulSoup, Comment

try:
    import aiohttp
    AIOHTTP_AVAILABLE = True
except ImportError:
    AIOHTTP_AVAILABLE = False

try:
    from playwright.async_api import async_playwright
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    PLAYWRIGHT_AVAILABLE = False


SNAPSHOT_BASE = Path(os.environ.get("SNAPSHOT_DIR", "data/snapshots"))
MAX_ASSETS    = int(os.environ.get("MAX_ASSETS", "300"))
PAGE_TIMEOUT  = int(os.environ.get("PAGE_TIMEOUT_MS", "45000"))
ASSET_TIMEOUT = aiohttp.ClientTimeout(total=20) if AIOHTTP_AVAILABLE else None
CONCURRENT    = 12

# ── MIME → sub-folder + extension ─────────────────────────────────────────────
MIME_TABLE = {
    "text/css":                     ("css",    ".css"),
    "text/javascript":              ("js",     ".js"),
    "application/javascript":       ("js",     ".js"),
    "application/x-javascript":     ("js",     ".js"),
    "image/png":                    ("images", ".png"),
    "image/jpeg":                   ("images", ".jpg"),
    "image/gif":                    ("images", ".gif"),
    "image/svg+xml":                ("images", ".svg"),
    "image/webp":                   ("images", ".webp"),
    "image/avif":                   ("images", ".avif"),
    "image/x-icon":                 ("images", ".ico"),
    "font/woff":                    ("fonts",  ".woff"),
    "font/woff2":                   ("fonts",  ".woff2"),
    "font/ttf":                     ("fonts",  ".ttf"),
    "font/otf":                     ("fonts",  ".otf"),
    "application/font-woff":        ("fonts",  ".woff"),
    "application/font-woff2":       ("fonts",  ".woff2"),
    "application/x-font-ttf":      ("fonts",  ".ttf"),
    "application/vnd.ms-fontobject":("fonts",  ".eot"),
}

EXT_TO_FOLDER = {
    ".css":  "css",   ".js": "js",
    ".png":  "images",".jpg": "images",".jpeg": "images",
    ".gif":  "images",".svg": "images",".webp": "images",
    ".avif": "images",".ico": "images",
    ".woff": "fonts", ".woff2": "fonts",".ttf": "fonts",
    ".otf":  "fonts", ".eot": "fonts",
}

CSS_URL_RE = re.compile(
    r"""url\(\s*(?P<q>['"]?)(?P<val>[^'"\)\s]+)(?P=q)\s*\)""",
    re.IGNORECASE,
)
CSS_IMPORT_RE = re.compile(
    r"""@import\s+(?:url\(\s*)?(?P<q>['"])(?P<val>[^'"]+)(?P=q)""",
    re.IGNORECASE,
)


class SnapshotAgent:

    def __init__(self, base_dir: Path | None = None):
        self.base_dir = base_dir or SNAPSHOT_BASE
        self.base_dir.mkdir(parents=True, exist_ok=True)

    # ──────────────────────────────────────────────────────────────────────────
    # Public entry point
    # ──────────────────────────────────────────────────────────────────────────

    async def capture(
        self,
        url: str,
        audit_id: str,
        on_progress: Callable[[int, int], None] | None = None,
        on_log: Callable[[str], None] | None = None,
    ) -> dict:
        snap_dir  = self.base_dir / audit_id
        asset_dir = snap_dir / "assets"
        for sub in ["css", "js", "images", "fonts", "other"]:
            (asset_dir / sub).mkdir(parents=True, exist_ok=True)

        def log(msg: str):
            if on_log:
                on_log(msg)

        if not PLAYWRIGHT_AVAILABLE:
            log("Playwright not available — using requests fallback")
            return await self._capture_fallback(url, snap_dir, on_progress, log)

        # ── Render ────────────────────────────────────────────────────────────
        log(f"Rendering {url} with headless Chromium…")
        html, page_url = await self._render_page(url, log)

        if not AIOHTTP_AVAILABLE:
            log("aiohttp not installed — saving raw HTML only")
            (snap_dir / "index.html").write_text(html, encoding="utf-8")
            return {"snapshot_dir": str(snap_dir), "snapshot_zip": None,
                    "status": "no_aiohttp", "asset_count": 0}

        # ── Pass 1 : discover + download HTML-referenced assets ───────────────
        html_assets = self._discover_html_assets(html, page_url)
        html_assets = list(dict.fromkeys(html_assets))[:MAX_ASSETS]
        log(f"Pass 1: downloading {len(html_assets)} HTML-referenced assets…")

        url_to_info: dict[str, dict] = {}   # url → {local_path, rel_from_html, type}
        total = len(html_assets)

        connector = aiohttp.TCPConnector(ssl=False)
        headers   = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                                   "AppleWebKit/537.36 (KHTML, like Gecko) "
                                   "Chrome/120.0.0.0 Safari/537.36",
                     "Accept-Encoding": "identity"}
        sem = asyncio.Semaphore(CONCURRENT)
        done_count = 0

        async def fetch(session: aiohttp.ClientSession, asset_url: str):
            nonlocal done_count
            async with sem:
                try:
                    async with session.get(asset_url,
                                           timeout=ASSET_TIMEOUT,
                                           allow_redirects=True) as resp:
                        if resp.status != 200:
                            return asset_url, None
                        data = await resp.read()
                        ct   = resp.headers.get("Content-Type", "")
                        info = self._place_asset(asset_url, ct, asset_dir)
                        info["local_path"].parent.mkdir(parents=True, exist_ok=True)
                        info["local_path"].write_bytes(data)
                        info["raw_content_type"] = ct
                        return asset_url, info
                except Exception as exc:
                    log(f"  skip: {asset_url[:70]} ({exc.__class__.__name__})")
                    return asset_url, None
                finally:
                    done_count += 1
                    if on_progress:
                        on_progress(done_count, total)

        async with aiohttp.ClientSession(connector=connector,
                                         headers=headers) as session:
            results = await asyncio.gather(
                *[fetch(session, u) for u in html_assets]
            )

        for asset_url, info in results:
            if info:
                url_to_info[asset_url] = info

        # ── Pass 2 : rewrite CSS files + download secondary assets ────────────
        css_assets = [
            (asset_url, info)
            for asset_url, info in url_to_info.items()
            if self._is_css(asset_url, info.get("raw_content_type", ""))
        ]
        log(f"Pass 2: rewriting {len(css_assets)} CSS files + their sub-assets…")

        async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(ssl=False),
                                         headers=headers) as session:
            for css_url, css_info in css_assets:
                await self._rewrite_css_file(
                    css_url, css_info, asset_dir, session, url_to_info, log
                )

        log("Rewriting HTML…")
        final_html = self._rewrite_html(html, url_to_info, page_url, snap_dir)
        (snap_dir / "index.html").write_text(final_html, encoding="utf-8")
        log(f"Saved index.html ({len(final_html):,} bytes)")

        zip_path = self.base_dir / f"{audit_id}.zip"
        self._zip_directory(snap_dir, zip_path)
        log(f"Zipped snapshot → {zip_path.name}")

        return {
            "snapshot_dir":  str(snap_dir),
            "snapshot_zip":  str(zip_path),
            "status":        "ok",
            "asset_count":   len(url_to_info),
        }

    # ──────────────────────────────────────────────────────────────────────────
    # Playwright render
    # ──────────────────────────────────────────────────────────────────────────

    async def _render_page(self, url: str, log) -> tuple[str, str]:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(headless=True)
            ctx = await browser.new_context(
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/120.0.0.0 Safari/537.36"
                ),
                viewport={"width": 1440, "height": 900},
            )
            page = await ctx.new_page()
            try:
                # Try networkidle first (ideal), fall back to domcontentloaded
                # for sites that never reach networkidle (analytics, WebSockets, etc.)
                try:
                    await page.goto(url, wait_until="networkidle", timeout=PAGE_TIMEOUT)
                    log(f"Page loaded (networkidle): {page.url}")
                except Exception as e:
                    log(f"networkidle timed out ({e.__class__.__name__}) — retrying with domcontentloaded…")
                    try:
                        await page.goto(url, wait_until="domcontentloaded", timeout=PAGE_TIMEOUT)
                        log(f"Page loaded (domcontentloaded): {page.url}")
                    except Exception as e2:
                        log(f"domcontentloaded also failed ({e2.__class__.__name__}) — using partial content")

                # Let JS settle for 2 seconds so dynamic content renders
                try:
                    await page.wait_for_timeout(2000)
                except Exception:
                    pass

                final_url = page.url
                html = await page.content()
                log(f"Rendered: {final_url} ({len(html):,} bytes)")
                return html, final_url
            finally:
                await browser.close()

    # ──────────────────────────────────────────────────────────────────────────
    # Asset discovery from HTML
    # ──────────────────────────────────────────────────────────────────────────

    def _discover_html_assets(self, html: str, base_url: str) -> list[str]:
        soup = BeautifulSoup(html, "lxml")
        urls = []

        def add(raw: str):
            if not raw:
                return
            clean, _ = urldefrag(raw.strip())   # strip fragment
            abs_url = urljoin(base_url, clean)
            if abs_url.startswith("http"):
                urls.append(abs_url)

        # <link href="..."> — stylesheets, icons, preloads
        for tag in soup.find_all("link", href=True):
            add(tag["href"])

        # <script src="...">
        for tag in soup.find_all("script", src=True):
            add(tag["src"])

        # <img src="..." srcset="...">
        for tag in soup.find_all("img"):
            add(tag.get("src", ""))
            for part in tag.get("srcset", "").split(","):
                add(part.strip().split(" ")[0])

        # <source src="..." srcset="...">
        for tag in soup.find_all("source"):
            add(tag.get("src", ""))
            for part in tag.get("srcset", "").split(","):
                add(part.strip().split(" ")[0])

        # <video poster="...">
        for tag in soup.find_all("video", poster=True):
            add(tag["poster"])

        # <use xlink:href="..."> (inline SVG)
        for tag in soup.find_all(attrs={"xlink:href": True}):
            add(tag["xlink:href"])

        # url() inside <style> blocks
        for style_tag in soup.find_all("style"):
            css = style_tag.get_text() or ""
            for m in CSS_URL_RE.finditer(css):
                add(m.group("val"))

        # url() inside inline style="" attributes
        for tag in soup.find_all(style=True):
            for m in CSS_URL_RE.finditer(tag["style"]):
                add(m.group("val"))

        return urls

    # ──────────────────────────────────────────────────────────────────────────
    # Asset placement — returns path info for one asset URL
    # ──────────────────────────────────────────────────────────────────────────

    def _place_asset(self, asset_url: str, content_type: str, asset_dir: Path) -> dict:
        """
        Determine:
          - which sub-folder (css/js/images/fonts/other)
          - safe filename (hash-stable)
          - relative path from index.html  (e.g. assets/css/main_abc12345.css)
          - relative path from asset_dir   (e.g. css/main_abc12345.css)
        """
        url_path   = urlparse(asset_url).path
        _, url_ext = os.path.splitext(url_path)
        url_ext    = url_ext.lower().split("?")[0]  # strip query in ext

        ct_base    = content_type.split(";")[0].strip().lower()
        ct_folder, ct_ext = MIME_TABLE.get(ct_base, ("other", ""))

        # prefer URL extension over MIME if it's a known type
        ext    = url_ext if url_ext in EXT_TO_FOLDER else (ct_ext or url_ext or ".bin")
        folder = EXT_TO_FOLDER.get(ext, ct_folder if ct_folder != "other" else "other")

        # deterministic filename: original basename + 8-char URL hash
        stem = re.sub(r"[^\w\-.]", "_", unquote(url_path.rstrip("/").split("/")[-1]))[:50]
        stem = stem or "resource"
        h    = hashlib.md5(asset_url.encode()).hexdigest()[:8]
        fname = f"{stem}_{h}{ext}"

        local_path  = asset_dir / folder / fname
        rel_from_html  = f"assets/{folder}/{fname}"   # relative from index.html
        rel_from_assets = f"{folder}/{fname}"           # relative from asset_dir root

        return {
            "local_path":       local_path,
            "rel_from_html":    rel_from_html,
            "rel_from_assets":  rel_from_assets,
            "folder":           folder,
            "ext":              ext,
        }

    # ──────────────────────────────────────────────────────────────────────────
    # CSS rewriter (Pass 2)
    # ──────────────────────────────────────────────────────────────────────────

    async def _rewrite_css_file(
        self,
        css_url: str,
        css_info: dict,
        asset_dir: Path,
        session: "aiohttp.ClientSession",
        url_to_info: dict,
        log,
    ):
        """
        For a downloaded CSS file:
          1. Parse every url() and @import value.
          2. Resolve each against the CSS file's own URL (not the page URL!).
          3. Download any missing secondary assets.
          4. Rewrite the CSS text so all url() point to paths relative
             to the CSS file's own location inside assets/.
          5. Overwrite the CSS file on disk with the rewritten content.

        Key insight: a CSS at  assets/css/main.css  referencing  url(../fonts/x.woff2)
        must be rewritten so that path becomes  ../fonts/x_<hash>.woff2  —
        i.e. still relative to the CSS file, not to index.html.
        """
        local_path: Path = css_info["local_path"]
        if not local_path.exists():
            return

        try:
            css_text = local_path.read_text(encoding="utf-8", errors="replace")
        except Exception:
            return

        # collect all referenced sub-URLs
        sub_refs: dict[str, str] = {}   # original_val → resolved_absolute_url

        for m in CSS_URL_RE.finditer(css_text):
            raw = m.group("val").strip()
            if raw.startswith("data:") or raw.startswith("#"):
                continue
            abs_sub = urljoin(css_url, raw)
            if abs_sub.startswith("http"):
                sub_refs[raw] = abs_sub

        for m in CSS_IMPORT_RE.finditer(css_text):
            raw = m.group("val").strip()
            abs_sub = urljoin(css_url, raw)
            if abs_sub.startswith("http"):
                sub_refs[raw] = abs_sub

        # download sub-assets not already in url_to_info
        sem = asyncio.Semaphore(CONCURRENT)

        async def fetch_sub(sub_url: str):
            if sub_url in url_to_info:
                return
            async with sem:
                try:
                    async with session.get(sub_url, timeout=ASSET_TIMEOUT,
                                           allow_redirects=True) as resp:
                        if resp.status != 200:
                            return
                        data = await resp.read()
                        ct   = resp.headers.get("Content-Type", "")
                        info = self._place_asset(sub_url, ct, asset_dir)
                        info["local_path"].parent.mkdir(parents=True, exist_ok=True)
                        info["local_path"].write_bytes(data)
                        info["raw_content_type"] = ct
                        url_to_info[sub_url] = info
                except Exception as exc:
                    log(f"  css-sub skip: {sub_url[:70]} ({exc.__class__.__name__})")

        await asyncio.gather(*[fetch_sub(abs_u) for abs_u in sub_refs.values()])

        # ── Rewrite CSS text ──────────────────────────────────────────────────
        # The CSS file lives at: asset_dir / css_info["folder"] / css_filename
        # e.g.                   asset_dir/css/main.css
        # A sub-asset lives at:  asset_dir / sub_info["folder"] / sub_filename
        # e.g.                   asset_dir/fonts/font.woff2
        #
        # Relative path from the CSS file to the sub-asset:
        #   ../fonts/font_<hash>.woff2
        #
        # We compute this using Python's os.path.relpath.

        css_folder = local_path.parent     # e.g.  asset_dir/css

        def replacement(original_val: str) -> str:
            abs_sub = sub_refs.get(original_val)
            if abs_sub and abs_sub in url_to_info:
                sub_local: Path = url_to_info[abs_sub]["local_path"]
                rel = os.path.relpath(sub_local, css_folder).replace("\\", "/")
                return rel
            return original_val

        def rewrite_url_match(m: re.Match) -> str:
            val  = m.group("val").strip()
            if val.startswith("data:") or val.startswith("#"):
                return m.group(0)
            new_val = replacement(val)
            return f"url('{new_val}')"

        new_css = CSS_URL_RE.sub(rewrite_url_match, css_text)

        # also handle @import "..."
        def rewrite_import_match(m: re.Match) -> str:
            val     = m.group("val").strip()
            new_val = replacement(val)
            q = m.group("q")
            prefix = m.group(0).split(q)[0]   # "@import " or "@import url("
            return f'{prefix}{q}{new_val}{q}'

        new_css = CSS_IMPORT_RE.sub(rewrite_import_match, new_css)

        local_path.write_text(new_css, encoding="utf-8")

    # ──────────────────────────────────────────────────────────────────────────
    # HTML rewriter
    # ──────────────────────────────────────────────────────────────────────────

    def _rewrite_html(
        self,
        html: str,
        url_to_info: dict,
        base_url: str,
        snap_dir: Path,
    ) -> str:
        soup = BeautifulSoup(html, "lxml")

        # ── REMOVE any existing <base> tags — they break offline loading ──────
        for base_tag in soup.find_all("base"):
            base_tag.decompose()

        def local_rel(raw_url: str) -> str | None:
            """Return relative local path for a URL, or None if not downloaded."""
            if not raw_url:
                return None
            clean, _ = urldefrag(raw_url.strip())
            abs_url  = urljoin(base_url, clean)
            info     = url_to_info.get(abs_url)
            return info["rel_from_html"] if info else None

        def rewrite_attr(tag, attr: str):
            val = tag.get(attr)
            if not val:
                return
            loc = local_rel(val)
            if loc:
                tag[attr] = loc

        def rewrite_srcset(tag, attr: str):
            val = tag.get(attr, "")
            if not val:
                return
            parts   = val.split(",")
            rewritten = []
            for part in parts:
                pieces = part.strip().split()
                if not pieces:
                    continue
                url_part   = pieces[0]
                descriptor = " ".join(pieces[1:])
                loc = local_rel(url_part)
                new_url = loc if loc else url_part
                rewritten.append(f"{new_url} {descriptor}".strip())
            tag[attr] = ", ".join(rewritten)

        # <link href="...">
        for tag in soup.find_all("link", href=True):
            rewrite_attr(tag, "href")

        # <script src="...">
        for tag in soup.find_all("script", src=True):
            rewrite_attr(tag, "src")

        # <img src="..." srcset="...">
        for tag in soup.find_all("img"):
            rewrite_attr(tag, "src")
            rewrite_srcset(tag, "srcset")

        # <source src="..." srcset="...">
        for tag in soup.find_all("source"):
            rewrite_attr(tag, "src")
            rewrite_srcset(tag, "srcset")

        # <video poster="...">
        for tag in soup.find_all("video", poster=True):
            rewrite_attr(tag, "poster")

        # <use xlink:href="...">
        for tag in soup.find_all(attrs={"xlink:href": True}):
            rewrite_attr(tag, "xlink:href")

        # inline style="... url(...) ..." attributes
        for tag in soup.find_all(style=True):
            style = tag["style"]

            def rewrite_inline(m: re.Match) -> str:
                val = m.group("val").strip()
                if val.startswith("data:") or val.startswith("#"):
                    return m.group(0)
                loc = local_rel(val)
                return f"url('{loc}')" if loc else m.group(0)

            tag["style"] = CSS_URL_RE.sub(rewrite_inline, style)

        # <style> blocks — rewrite url() the same way
        for style_tag in soup.find_all("style"):
            css = style_tag.get_text() or ""

            def rewrite_style_block(m: re.Match) -> str:
                val = m.group("val").strip()
                if val.startswith("data:") or val.startswith("#"):
                    return m.group(0)
                loc = local_rel(val)
                return f"url('{loc}')" if loc else m.group(0)

            new_css = CSS_URL_RE.sub(rewrite_style_block, css)
            style_tag.string = new_css

        # Inject a comment for easy identification
        head = soup.find("head")
        if head:
            comment = Comment(
                " Offline snapshot captured by SEO Auditor "
                f"from {base_url} "
            )
            head.insert(0, comment)

        return str(soup)

    # ──────────────────────────────────────────────────────────────────────────
    # Helpers
    # ──────────────────────────────────────────────────────────────────────────

    @staticmethod
    def _is_css(url: str, content_type: str) -> bool:
        ct_base = content_type.split(";")[0].strip().lower()
        if ct_base == "text/css":
            return True
        path = urlparse(url).path.lower().split("?")[0]
        return path.endswith(".css")

    @staticmethod
    def _zip_directory(source_dir: Path, zip_path: Path):
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            for fpath in source_dir.rglob("*"):
                if fpath.is_file():
                    zf.write(fpath, fpath.relative_to(source_dir.parent))

    # ── Fallback: no Playwright ───────────────────────────────────────────────

    async def _capture_fallback(self, url, snap_dir, on_progress, log):
        try:
            import requests as _req
            log("Fetching page with requests (no JS rendering)")
            r = _req.get(url, timeout=15, headers={
                "User-Agent": "Mozilla/5.0 (compatible; SEOSnapshotBot/1.0)"
            })
            html = r.text
        except Exception as e:
            return {"snapshot_dir": str(snap_dir), "snapshot_zip": None,
                    "status": f"fallback_error: {e}", "asset_count": 0}

        (snap_dir / "index.html").write_text(html, encoding="utf-8")
        zip_path = self.base_dir / f"{snap_dir.name}.zip"
        self._zip_directory(snap_dir, zip_path)
        log("Fallback snapshot saved (no asset rewriting)")
        return {
            "snapshot_dir": str(snap_dir),
            "snapshot_zip": str(zip_path),
            "status": "fallback_ok",
            "asset_count": 0,
        }
