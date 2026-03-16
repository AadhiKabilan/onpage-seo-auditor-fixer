"""
CRAWLER AGENT
=============
Playwright-based crawler. Saves rendered HTML and extracts structured SEO fields.
Features:
  - 3-attempt retry with exponential back-off
  - 60 s page timeout
  - Realistic Chrome user-agent to reduce bot-blocking
  - Stealth launch flags (no fingerprinting, random viewport)
  - Graceful fallback to requests+BeautifulSoup if Playwright is unavailable
  - Structured error dicts so the frontend receives clear failure messages
"""

import os, re, json, asyncio, time, random, logging
from pathlib import Path
from urllib.parse import urlparse, urljoin
from collections import Counter
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

try:
    from playwright.async_api import async_playwright, TimeoutError as PWTimeout
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    PLAYWRIGHT_AVAILABLE = False
    PWTimeout = Exception

try:
    import requests
    REQUESTS_AVAILABLE = True
except ImportError:
    REQUESTS_AVAILABLE = False

# Realistic desktop Chrome user-agent — avoids simple bot-detection
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/122.0.0.0 Safari/537.36"
)

# Playwright launch args that reduce fingerprinting and help with blocked sites
_LAUNCH_ARGS = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-blink-features=AutomationControlled",
    "--disable-infobars",
    "--disable-extensions",
    "--no-first-run",
    "--ignore-certificate-errors",
    "--disable-web-security",
    "--allow-running-insecure-content",
]

MAX_RETRIES      = 3
BASE_BACKOFF_SEC = 2.0   # 2 s, 4 s, 8 s
PAGE_TIMEOUT_MS  = 60_000


def _friendly_error(raw: str) -> str:
    """Convert a raw exception message into a short user-friendly string."""
    raw_lower = raw.lower()
    if "err_connection_timed_out" in raw_lower or "timed out" in raw_lower:
        return (
            "Connection timed out after 3 attempts. "
            "The site may be slow, unreachable, or blocking automated crawlers. "
            "Try again or use a locally saved HTML folder instead."
        )
    if "err_name_not_resolved" in raw_lower or "name_not_resolved" in raw_lower:
        return "Domain could not be resolved. Check the URL for typos and verify your internet connection."
    if "err_connection_refused" in raw_lower:
        return "Connection refused by the server. The site may be down."
    if "err_too_many_redirects" in raw_lower:
        return "Too many redirects — the site may have a redirect loop."
    if "ssl" in raw_lower or "certificate" in raw_lower:
        return "SSL/certificate error. The site has an invalid HTTPS certificate."
    if "403" in raw_lower or "forbidden" in raw_lower:
        return "403 Forbidden — the server is blocking automated access to this URL."
    if "404" in raw_lower:
        return "404 Not Found — the URL does not exist."
    if "500" in raw_lower or "502" in raw_lower or "503" in raw_lower:
        return "Server error (5xx) — the website is experiencing issues. Try again later."
    # Truncate raw message to keep it readable
    return raw[:200] if len(raw) > 200 else raw


class CrawlerAgent:
    def __init__(self, output_dir: str = "crawled_sites"):
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)

    # ── Public API ──────────────────────────────────────────────────────────
    def crawl(self, urls: list) -> list:
        if PLAYWRIGHT_AVAILABLE:
            return asyncio.run(self._crawl_all_playwright(urls))
        elif REQUESTS_AVAILABLE:
            return [self._crawl_requests(url) for url in urls]
        else:
            raise RuntimeError("Install playwright or requests to crawl URLs.")

    def crawl_from_folder(self, folder: str) -> list:
        """
        Load .html files from *folder* and extract SEO fields.

        Smart discovery order:
          1. folder/index.html          — preferred (snapshot root)
          2. folder/**/*.html           — recursive up to 3 levels deep
          3. glob *.html at top level   — legacy fallback

        The folder path is resolved relative to the backend working directory
        so Windows relative paths like ".\\audited page snapshots\\..." work.
        """
        # Resolve path — handles both absolute and relative (including dots/spaces)
        folder_path = Path(folder.strip())
        if not folder_path.is_absolute():
            # Resolve relative to the module file location (backend root)
            backend_root = Path(__file__).parent.parent
            folder_path = (backend_root / folder_path).resolve()

        if not folder_path.exists():
            raise ValueError(
                f"Folder not found: {folder_path}\n"
                f"  (original input: {folder!r})\n"
                f"  Tip: use an absolute path or a path relative to the backend folder."
            )
        if not folder_path.is_dir():
            raise ValueError(f"Path is not a directory: {folder_path}")

        # ── Discover HTML files ──────────────────────────────────────────────
        html_files: list[Path] = []

        # 1. Prefer index.html at the snapshot root
        index = folder_path / "index.html"
        if index.exists():
            html_files = [index]
        else:
            # 2. Recurse up to 3 levels — collect all .html except _degraded
            for depth in ["*.html", "*/*.html", "*/*/*.html"]:
                found = sorted(folder_path.glob(depth))
                found = [f for f in found if "_degraded" not in f.name]
                if found:
                    html_files = found
                    break

        if not html_files:
            raise ValueError(
                f"No HTML files found in: {folder_path}\n"
                f"  Checked for index.html and *.html recursively up to 3 levels."
            )

        results = []
        for html_file in html_files:
            try:
                html = html_file.read_text(encoding="utf-8", errors="ignore")

                # Use saved source URL from _fields.json if available
                fields_json = html_file.with_name(html_file.stem + "_fields.json")
                saved_url = ""
                if fields_json.exists():
                    try:
                        saved = json.loads(fields_json.read_text(encoding="utf-8"))
                        saved_url = saved.get("url", "")
                    except Exception:
                        pass

                url = saved_url or f"file:///{html_file.as_posix()}"
                fields = self._extract_fields(html, url=url)
                fields["raw_html_path"] = str(html_file)
                fields["raw_html_content"] = html

                # Write fresh fields JSON
                out_json = html_file.with_name(html_file.stem + "_fields.json")
                out_json.write_text(
                    json.dumps(fields, indent=2, ensure_ascii=True), encoding="utf-8"
                )
                fields["structured_fields_path"] = str(out_json)
                results.append(fields)

            except Exception as e:
                logger.warning("Skipping %s: %s", html_file, e)

        return results


    # ── Playwright ──────────────────────────────────────────────────────────
    async def _crawl_all_playwright(self, urls):
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(
                headless=True,
                args=_LAUNCH_ARGS,
            )
            context = await browser.new_context(
                user_agent=_USER_AGENT,
                viewport={"width": random.randint(1280, 1920),
                           "height": random.randint(720, 1080)},
                java_script_enabled=True,
                ignore_https_errors=True,
                extra_http_headers={
                    "Accept-Language": "en-US,en;q=0.9",
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                },
            )
            # Mask navigator.webdriver to reduce automation detection
            await context.add_init_script(
                "Object.defineProperty(navigator, 'webdriver', {get: () => undefined})"
            )

            results = await asyncio.gather(
                *[self._crawl_one_with_retry(context, url) for url in urls],
                return_exceptions=True,
            )
            await browser.close()

        out = []
        for url, res in zip(urls, results):
            if isinstance(res, Exception):
                msg = str(res)
                logger.error("Crawl failed for %s: %s", url, msg)
                out.append({"url": url, "error": _friendly_error(msg)})
            else:
                out.append(res)
        return out

    async def _crawl_one_with_retry(self, context, url):
        """Attempt to crawl *url* up to MAX_RETRIES times with exponential back-off."""
        last_exc = None
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                logger.info("Crawling %s (attempt %d/%d)", url, attempt, MAX_RETRIES)
                result = await self._crawl_one(context, url)
                return result
            except Exception as exc:
                last_exc = exc
                msg = str(exc)
                logger.warning("Attempt %d failed for %s: %s", attempt, url, msg)

                if attempt < MAX_RETRIES:
                    backoff = BASE_BACKOFF_SEC * (2 ** (attempt - 1))   # 2 s, 4 s
                    logger.info("Retrying %s in %.0f s…", url, backoff)
                    await asyncio.sleep(backoff)

        raise last_exc   # re-raise after all attempts exhausted

    async def _crawl_one(self, context, url):
        page = await context.new_page()
        try:
            t0 = asyncio.get_event_loop().time()
            # First try domcontentloaded (faster), fall back to load on timeout
            try:
                await page.goto(url, wait_until="domcontentloaded",
                                timeout=PAGE_TIMEOUT_MS)
            except PWTimeout:
                logger.warning("domcontentloaded timeout for %s — retrying with 'load'", url)
                await page.goto(url, wait_until="load",
                                timeout=PAGE_TIMEOUT_MS)

            # Allow JS a moment to finish rendering
            await page.wait_for_timeout(1500)
            elapsed = int((asyncio.get_event_loop().time() - t0) * 1000)
            html = await page.content()
        finally:
            await page.close()

        return self._save_and_extract(html, url, elapsed)


    # ── Requests fallback ───────────────────────────────────────────────────
    def _crawl_requests(self, url):
        """Synchronous fallback with retry + realistic headers."""
        last_exc = None
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                t0 = time.time()
                r = requests.get(
                    url,
                    timeout=30,
                    headers={
                        "User-Agent": _USER_AGENT,
                        "Accept-Language": "en-US,en;q=0.9",
                        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
                    },
                    allow_redirects=True,
                )
                r.raise_for_status()
                elapsed = int((time.time() - t0) * 1000)
                return self._save_and_extract(r.text, url, elapsed)
            except Exception as exc:
                last_exc = exc
                if attempt < MAX_RETRIES:
                    time.sleep(BASE_BACKOFF_SEC * (2 ** (attempt - 1)))
        return {"url": url, "error": _friendly_error(str(last_exc))}


    # ── Core helpers ────────────────────────────────────────────────────────
    def _save_and_extract(self, html, url, elapsed_ms=0):
        safe = self._url_to_filename(url)
        html_path = self.output_dir / f"{safe}.html"
        html_path.write_text(html, encoding="utf-8")
        fields = self._extract_fields(html, url=url)
        fields["page_speed_hint"] = f"{elapsed_ms}ms"
        fields["raw_html_path"] = str(html_path)
        json_path = self.output_dir / f"{safe}_fields.json"
        json_path.write_text(json.dumps(fields, indent=2, ensure_ascii=True), encoding="utf-8")
        fields["structured_fields_path"] = str(json_path)
        return fields

    def _extract_fields(self, html: str, url: str = "") -> dict:
        soup = BeautifulSoup(html, "lxml")
        f = {"url": url}

        # Title
        t = soup.find("title")
        f["title"] = t.get_text(strip=True) if t else ""
        f["title_length"] = len(f["title"])

        # Meta description
        md = soup.find("meta", attrs={"name": re.compile(r"description", re.I)})
        f["meta_description"] = md.get("content", "").strip() if md else ""
        f["meta_description_length"] = len(f["meta_description"])

        # Canonical
        can = soup.find("link", rel=lambda r: r and "canonical" in r)
        f["canonical_url"] = can.get("href", "") if can else ""

        # Robots
        rob = soup.find("meta", attrs={"name": re.compile(r"robots", re.I)})
        f["robots_meta"] = rob.get("content", "") if rob else ""

        # Headings
        f["h1_tags"] = [h.get_text(strip=True) for h in soup.find_all("h1")]
        f["h2_tags"] = [h.get_text(strip=True) for h in soup.find_all("h2")]
        f["h3_tags"] = [h.get_text(strip=True) for h in soup.find_all("h3")]
        f["duplicate_h1"] = len(f["h1_tags"]) > 1
        f["heading_hierarchy_issues"] = self._check_heading_hierarchy(soup)

        # Body text
        body = soup.find("body")
        body_text = body.get_text(" ", strip=True) if body else ""
        words = body_text.split()
        f["word_count"] = len(words)
        f["body_text_snippet"] = " ".join(words[:150])

        # Images
        imgs, missing_alt = [], 0
        for img in soup.find_all("img"):
            alt = img.get("alt", None)
            has_alt = alt is not None and alt.strip() != ""
            if not has_alt: missing_alt += 1
            imgs.append({"src": img.get("src",""), "alt": alt or "", "has_alt": has_alt})
        f["images"] = imgs
        f["missing_alt_count"] = missing_alt

        # Links
        parsed_base = urlparse(url) if url.startswith("http") else None
        internal, external = [], []
        for a in soup.find_all("a", href=True):
            href = a["href"].strip()
            if not href or href.startswith("#") or href.startswith("mailto:"): continue
            abs_href = urljoin(url, href) if parsed_base else href
            ph = urlparse(abs_href)
            if parsed_base and ph.netloc == parsed_base.netloc:
                internal.append(abs_href)
            else:
                external.append(abs_href)
        f["internal_links"] = internal[:50]
        f["external_links"] = external[:50]

        # Schema
        schema_types = []
        for s in soup.find_all("script", type="application/ld+json"):
            try:
                d = json.loads(s.string or "")
                if isinstance(d, dict) and d.get("@type"): schema_types.append(d["@type"])
                elif isinstance(d, list):
                    schema_types += [x.get("@type","") for x in d if isinstance(x,dict)]
            except: pass
        f["schema_markup"] = schema_types

        # OG & Twitter
        og = {}
        for tag in soup.find_all("meta", property=re.compile(r"^og:", re.I)):
            og[tag.get("property","")[3:]] = tag.get("content","")
        f["open_graph"] = og

        tc = {}
        for tag in soup.find_all("meta", attrs={"name": re.compile(r"^twitter:", re.I)}):
            tc[tag.get("name","")[8:]] = tag.get("content","")
        f["twitter_card"] = tc

        # Lang & viewport
        html_tag = soup.find("html")
        f["lang_attribute"] = html_tag.get("lang","") if html_tag else ""
        vp = soup.find("meta", attrs={"name": re.compile(r"viewport", re.I)})
        f["viewport_meta"] = vp.get("content","") if vp else ""
        f["page_speed_hint"] = "N/A"

        return f

    @staticmethod
    def _url_to_filename(url):
        p = urlparse(url)
        name = (p.netloc + p.path).strip("/").replace("/","_")
        name = re.sub(r"[^\w\-]","_",name)
        return name[:80] or "page"

    @staticmethod
    def _check_heading_hierarchy(soup):
        levels = [int(t.name[1]) for t in soup.find_all(re.compile(r"^h[1-6]$"))]
        return any(levels[i]-levels[i-1]>1 for i in range(1,len(levels))) 