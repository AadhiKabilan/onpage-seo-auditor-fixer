"""
HTML FIXER — Module 3  (v2)
============================
Applies SEO optimizations directly to the rendered HTML.
Does NOT touch source code. Operates on the crawled/snapshot HTML only.

Enhancements v2:
  - Per-fix change_details: {field, before, after, confidence, reason}
  - All methods add entries to self.change_details
  - apply_all() returns fixed HTML string (same interface as v1)
  - Access detailed changes via self.change_details

Fixes applied:
  - Title tag (insert or replace)
  - Meta description (insert or replace)
  - Viewport meta (insert if missing)
  - Canonical tag (insert if missing)
  - H1 de-duplication (extra H1s → H2)
  - Alt attributes on images
  - JSON-LD schema block insertion
  - Lang attribute on <html>
"""

import re
import json
from bs4 import BeautifulSoup, Tag
from typing import Optional


class HTMLFixer:
    def __init__(self, html: str, optimizations: dict, audit_fields: dict):
        """
        html:          Raw HTML string from the crawl
        optimizations: Output from OptimizationGenerator (title, meta_description, h1, schema_type, keywords)
        audit_fields:  Extracted fields from the audit (for context)
        """
        self.html    = html
        self.opts    = optimizations or {}
        self.fields  = audit_fields or {}
        self.changes: list[str]  = []            # legacy: list of plain-text change descriptions
        self.change_details: list[dict] = []     # v2: structured before/after records

    def apply_all(self) -> str:
        """Apply all fixes and return the fixed HTML string."""
        soup = BeautifulSoup(self.html, "lxml")
        head = soup.find("head")
        if not head:
            head = soup.new_tag("head")
            if soup.html:
                soup.html.insert(0, head)

        self._fix_title(soup, head)
        self._fix_meta_description(soup, head)
        self._fix_viewport(soup, head)
        self._fix_canonical(soup, head)
        self._fix_lang(soup)
        self._fix_h1_duplicates(soup)
        self._fix_missing_alts(soup)
        self._insert_schema(soup, head)

        return str(soup)

    # ──────────────────────────────────────────────────────────────────────────
    # Internal helpers
    # ──────────────────────────────────────────────────────────────────────────

    def _record(
        self,
        field: str,
        before: str,
        after: str,
        confidence: int,        # 0-100
        reason: str,
        description: str,       # plain-text summary (for legacy .changes list)
    ):
        """Record a change in both formats."""
        self.changes.append(description)
        self.change_details.append({
            "field":       field,
            "before":      before[:200],
            "after":       after[:200],
            "confidence":  confidence,
            "reason":      reason,
            "description": description,
        })

    # ── Individual fixers ─────────────────────────────────────────────────────

    def _fix_title(self, soup: BeautifulSoup, head: Tag):
        new_title = self.opts.get("title", "")
        if not new_title:
            return
        tag = soup.find("title")
        old_title = tag.get_text(strip=True) if tag else ""
        if tag:
            tag.string = new_title
        else:
            t = soup.new_tag("title")
            t.string = new_title
            head.insert(0, t)
        if old_title != new_title:
            self._record(
                field="title",
                before=old_title or "MISSING",
                after=new_title,
                confidence=90,
                reason="Title tag is the #1 on-page SEO signal. Optimized to 50-60 chars with primary keyword.",
                description=f"Title updated: '{old_title[:40] or 'MISSING'}' → '{new_title[:40]}'",
            )

    def _fix_meta_description(self, soup: BeautifulSoup, head: Tag):
        new_desc = self.opts.get("meta_description", "")
        if not new_desc:
            return
        tag = soup.find("meta", attrs={"name": re.compile(r"description", re.I)})
        old_desc = tag.get("content", "") if tag else ""
        if tag:
            tag["content"] = new_desc
        else:
            m = soup.new_tag("meta", attrs={"name": "description", "content": new_desc})
            head.append(m)
        if old_desc != new_desc:
            action = "updated" if old_desc else "added"
            self._record(
                field="meta_description",
                before=old_desc or "MISSING",
                after=new_desc,
                confidence=85,
                reason=f"Meta description {action} to {len(new_desc)} chars (target: 150-160). "
                       "Improves CTR in search results.",
                description=f"Meta description {action} ({len(new_desc)} chars)",
            )

    def _fix_viewport(self, soup: BeautifulSoup, head: Tag):
        tag = soup.find("meta", attrs={"name": re.compile(r"viewport", re.I)})
        if not tag:
            vp = "width=device-width, initial-scale=1"
            m = soup.new_tag("meta", attrs={"name": "viewport", "content": vp})
            head.append(m)
            self._record(
                field="viewport",
                before="MISSING",
                after=vp,
                confidence=100,
                reason="Viewport meta tag is required for mobile-friendliness. "
                       "Google uses mobile-first indexing — this is critical.",
                description="Viewport meta tag added (mobile-friendly)",
            )

    def _fix_canonical(self, soup: BeautifulSoup, head: Tag):
        tag = soup.find("link", rel=lambda r: r and "canonical" in r)
        url = self.fields.get("url", "")
        if not tag and url and url.startswith("http"):
            c = soup.new_tag("link", rel="canonical", href=url)
            head.append(c)
            self._record(
                field="canonical",
                before="MISSING",
                after=url,
                confidence=80,
                reason="Canonical tag prevents duplicate content issues and consolidates "
                       "link equity to the preferred URL.",
                description=f"Canonical tag added: {url[:60]}",
            )

    def _fix_lang(self, soup: BeautifulSoup):
        html_tag = soup.find("html")
        if html_tag and not html_tag.get("lang"):
            html_tag["lang"] = "en"
            self._record(
                field="lang",
                before="MISSING",
                after="en",
                confidence=75,
                reason="The lang attribute helps search engines and screen readers "
                       "understand the page language for correct indexing and accessibility.",
                description="Lang attribute added to <html> (en)",
            )

    def _fix_h1_duplicates(self, soup: BeautifulSoup):
        h1_tags = soup.find_all("h1")
        if len(h1_tags) > 1:
            promoted = self.opts.get("h1", "")
            old_h1 = h1_tags[0].get_text(strip=True)
            if promoted:
                h1_tags[0].string = promoted
            for extra in h1_tags[1:]:
                extra.name = "h2"
            self._record(
                field="h1",
                before=f"{len(h1_tags)} H1 tags: '{old_h1[:40]}'…",
                after=promoted or old_h1,
                confidence=90,
                reason=f"Multiple H1 tags dilute heading hierarchy. "
                       f"Google prefers exactly one H1 per page. "
                       f"{len(h1_tags) - 1} extra H1(s) demoted to H2.",
                description=f"H1 de-duplicated: {len(h1_tags) - 1} extra H1(s) converted to H2",
            )
        elif len(h1_tags) == 1 and self.opts.get("h1"):
            old  = h1_tags[0].get_text(strip=True)
            new_h1 = self.opts.get("h1", "")
            if old != new_h1:
                h1_tags[0].string = new_h1
                self._record(
                    field="h1",
                    before=old,
                    after=new_h1,
                    confidence=70,
                    reason="H1 optimized with primary keyword for better topical relevance.",
                    description=f"H1 optimised: '{old[:40]}' → '{new_h1[:40]}'",
                )
        elif len(h1_tags) == 0 and self.opts.get("h1"):
            body = soup.find("body")
            if body:
                h = soup.new_tag("h1")
                h.string = self.opts["h1"]
                body.insert(0, h)
                self._record(
                    field="h1",
                    before="MISSING",
                    after=self.opts["h1"],
                    confidence=85,
                    reason="H1 tag missing — this is a significant SEO gap. "
                           "Every page needs exactly one H1 as the primary topic signal.",
                    description=f"H1 inserted: '{self.opts['h1'][:40]}'",
                )

    def _fix_missing_alts(self, soup: BeautifulSoup):
        template = self.opts.get("alt_text_template", "Image")
        fixed = 0
        for i, img in enumerate(soup.find_all("img")):
            alt = img.get("alt", None)
            if alt is None or alt.strip() == "":
                src      = img.get("src", "")
                name     = src.split("/")[-1].split("?")[0].split(".")[0]
                name     = name.replace("-", " ").replace("_", " ").strip()
                alt_text = name or f"{template} {i + 1}"
                img["alt"] = alt_text[:100]
                fixed += 1
        if fixed > 0:
            self._record(
                field="alt_text",
                before=f"{fixed} image(s) with missing alt text",
                after=f"Alt text added to all {fixed} image(s)",
                confidence=80,
                reason="Alt text improves image SEO, Google Image Search visibility, "
                       "and WCAG accessibility compliance.",
                description=f"Alt text added to {fixed} image(s)",
            )

    def _insert_schema(self, soup: BeautifulSoup, head: Tag):
        schema_type = self.opts.get("schema_type", "")
        if not schema_type:
            return
        existing = soup.find("script", type="application/ld+json")
        if existing:
            return
        url   = self.fields.get("url", "")
        title = self.opts.get("title", self.fields.get("title", ""))
        desc  = self.opts.get("meta_description", self.fields.get("meta_description", ""))
        schema = _build_schema(schema_type, url, title, desc)
        if schema:
            s = soup.new_tag("script", type="application/ld+json")
            s.string = json.dumps(schema, indent=2, ensure_ascii=False)
            head.append(s)
            self._record(
                field="schema",
                before="MISSING",
                after=f"JSON-LD {schema_type} schema block",
                confidence=85,
                reason=f"Structured data ({schema_type}) enables rich results in Google — "
                       "increases CTR by 20-30% on average.",
                description=f"JSON-LD schema inserted: {schema_type}",
            )


# ── Schema builder ─────────────────────────────────────────────────────────────

def _build_schema(schema_type: str, url: str, title: str, description: str) -> Optional[dict]:
    base = {
        "@context": "https://schema.org",
        "@type":    schema_type or "WebPage",
        "name":     title,
        "description": description,
        "url":      url,
    }
    t = (schema_type or "").lower()
    if "organization" in t:
        base["@type"] = "Organization"
        base["logo"]  = {"@type": "ImageObject", "url": f"{url}/logo.png"}
    elif "localbusiness" in t:
        base["@type"] = "LocalBusiness"
    elif "article" in t:
        base["@type"]     = "Article"
        base["headline"]  = title
    elif "product" in t:
        base["@type"] = "Product"
    return base
