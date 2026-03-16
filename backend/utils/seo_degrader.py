"""
SEO DEGRADER
============
Intentionally degrades HTML to create test cases for the audit system.
13 degradation modes covering all major On-Page SEO factors.
"""

import re, random
from bs4 import BeautifulSoup

ALL_MODES = [
    "remove_title","shorten_title","remove_meta_desc","remove_h1",
    "duplicate_h1","skip_heading_levels","remove_alt_text",
    "keyword_stuff_title","remove_canonical","remove_viewport",
    "noindex","thin_content","remove_schema",
]


class SEODegrader:
    def degrade(self, html: str, modes: list = None, random_count: int = None):
        if random_count:
            modes = random.sample(ALL_MODES, min(random_count, len(ALL_MODES)))
        elif not modes:
            modes = ALL_MODES

        soup = BeautifulSoup(html, "lxml")
        applied = []
        for mode in modes:
            fn = getattr(self, f"_{mode}", None)
            if fn and fn(soup):
                applied.append(mode)
        return str(soup), applied

    def _remove_title(self, s):
        t = s.find("title")
        if t: t.decompose(); return True

    def _shorten_title(self, s):
        t = s.find("title")
        if t and t.string: t.string = t.string[:8]; return True

    def _remove_meta_desc(self, s):
        t = s.find("meta", attrs={"name": re.compile(r"description", re.I)})
        if t: t.decompose(); return True

    def _remove_h1(self, s):
        hs = s.find_all("h1")
        for h in hs: h.decompose()
        return bool(hs)

    def _duplicate_h1(self, s):
        h = s.find("h1")
        if h:
            from bs4 import BeautifulSoup as BS
            clone = BS(str(h), "lxml").find("h1")
            h.insert_after(clone); return True

    def _skip_heading_levels(self, s):
        hs = s.find_all("h2")
        for h in hs: h.name = "h4"
        return bool(hs)

    def _remove_alt_text(self, s):
        imgs = s.find_all("img")
        for img in imgs:
            if "alt" in img.attrs: del img["alt"]
        return bool(imgs)

    def _keyword_stuff_title(self, s):
        t = s.find("title")
        if t and t.string:
            w = t.string.split()[0] if t.string.split() else "keyword"
            t.string = " ".join([w]*6); return True

    def _remove_canonical(self, s):
        t = s.find("link", rel=lambda r: r and "canonical" in r)
        if t: t.decompose(); return True

    def _remove_viewport(self, s):
        t = s.find("meta", attrs={"name": re.compile(r"viewport", re.I)})
        if t: t.decompose(); return True

    def _noindex(self, s):
        head = s.find("head")
        if head:
            tag = s.new_tag("meta", attrs={"name":"robots","content":"noindex, nofollow"})
            head.append(tag); return True

    def _thin_content(self, s):
        body = s.find("body")
        if body:
            text = body.get_text(" ").split()[:25]
            for tag in body.find_all(True):
                if tag.name not in ["head","html","body","meta","link","script","style"]:
                    tag.decompose()
            p = s.new_tag("p"); p.string = " ".join(text)
            body.append(p); return True

    def _remove_schema(self, s):
        scripts = s.find_all("script", type="application/ld+json")
        for sc in scripts: sc.decompose()
        return bool(scripts)