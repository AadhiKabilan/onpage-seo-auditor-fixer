"""
DETECTION AGENT
===============
Identifies On-Page SEO issues using:
  1. Rule-based checks (title, meta, headings, images, links, technical)
  2. Semantic mismatch via Sentence-BERT (or TF-IDF cosine fallback)

Based on: Moz On-Page Factors, Backlinko 11.8M study, Google QE Guidelines.
"""

import re, math
from collections import Counter

try:
    from sentence_transformers import SentenceTransformer, util as sbert_util
    _SBERT = SentenceTransformer("all-MiniLM-L6-v2")
    SBERT_AVAILABLE = True
except Exception:
    SBERT_AVAILABLE = False

TITLE_MIN, TITLE_MAX = 30, 60
META_MIN, META_MAX   = 120, 160
WORD_COUNT_MIN       = 300
SEM_THRESHOLD        = 0.45

STOPWORDS = {
    "the","a","an","and","or","but","in","on","at","to","for","of","with","is","are",
    "was","were","be","been","have","has","had","do","does","did","will","would",
    "could","should","may","might","this","that","these","those","it","its","they",
    "them","their","we","our","you","your","he","she","his","her","i","my","me","us",
}


def _issue(id, category, severity, description, evidence, recommendation, impact):
    return dict(issue_id=id, category=category, severity=severity,
                description=description, evidence=evidence,
                recommendation=recommendation, seo_impact_score=impact)


class DetectionAgent:
    def detect(self, fields: dict) -> list:
        issues = []
        issues += self._title(fields)
        issues += self._meta(fields)
        issues += self._headings(fields)
        issues += self._images(fields)
        issues += self._content(fields)
        issues += self._links(fields)
        issues += self._technical(fields)
        issues += self._schema(fields)
        issues += self._semantic(fields)
        return issues

    def _title(self, f):
        issues, title, length = [], f.get("title",""), f.get("title_length",0)
        if not title:
            issues.append(_issue("T01","Title Tag","critical","Missing <title> tag",
                "No title tag found.","Add a descriptive <title> (30–60 chars) with primary keyword.",10))
        elif length < TITLE_MIN:
            issues.append(_issue("T02","Title Tag","warning","Title too short",
                f"{length} chars: '{title}'",f"Expand to {TITLE_MIN}–{TITLE_MAX} characters.",6))
        elif length > TITLE_MAX:
            issues.append(_issue("T03","Title Tag","warning","Title too long (SERP truncation)",
                f"{length} chars: '{title}'",f"Shorten to ≤{TITLE_MAX} characters.",5))
        if title:
            words = re.findall(r"\w+", title.lower())
            if words and Counter(words).most_common(1)[0][1]/len(words) > 0.4 and len(words)>3:
                issues.append(_issue("T04","Title Tag","warning","Keyword stuffing in title",
                    f"Repeated words: '{title}'","Use natural, human-readable title text.",7))
        return issues

    def _meta(self, f):
        issues, desc, length = [], f.get("meta_description",""), f.get("meta_description_length",0)
        if not desc:
            issues.append(_issue("M01","Meta Description","critical","Missing meta description",
                "No meta description found.","Add unique meta description (120–160 chars).",9))
        elif length < META_MIN:
            issues.append(_issue("M02","Meta Description","warning","Meta description too short",
                f"{length} chars: '{desc}'",f"Expand to {META_MIN}–{META_MAX} characters.",5))
        elif length > META_MAX:
            issues.append(_issue("M03","Meta Description","warning","Meta description too long",
                f"{length} chars.",f"Shorten to ≤{META_MAX} characters.",4))
        return issues

    def _headings(self, f):
        issues, h1s = [], f.get("h1_tags",[])
        if not h1s:
            issues.append(_issue("H01","Headings","critical","Missing H1 tag",
                "No <h1> found.","Add exactly one <h1> with your primary keyword.",10))
        elif len(h1s) > 1:
            issues.append(_issue("H02","Headings","warning","Multiple H1 tags",
                f"{len(h1s)} H1 tags: {h1s}","Use exactly one <h1> per page.",7))
        if f.get("heading_hierarchy_issues"):
            issues.append(_issue("H03","Headings","warning","Heading hierarchy skips levels",
                "e.g. H1 → H3 without H2.","Maintain logical H1→H2→H3 hierarchy.",5))
        for h in h1s + f.get("h2_tags",[]):
            if re.match(r"^(click here|read more|home|page|untitled|\s*)$", h, re.I):
                issues.append(_issue("H04","Headings","warning","Generic heading text",
                    f"Found: '{h}'","Use descriptive, keyword-rich heading text.",6))
                break
        return issues

    def _images(self, f):
        issues, images, missing = [], f.get("images",[]), f.get("missing_alt_count",0)
        if images and (len(images)-missing)/len(images) < 0.8:
            issues.append(_issue("I01","Images","warning","Images missing alt text",
                f"{missing}/{len(images)} images have no alt.",
                "Add descriptive alt text to all meaningful images.",7))
        data_uris = sum(1 for img in images if str(img.get("src","")).startswith("data:"))
        if data_uris:
            issues.append(_issue("I02","Images","info","Inline base64 images detected",
                f"{data_uris} data: URI images.","Serve images as external files for caching benefits.",3))
        return issues

    def _content(self, f):
        issues, wc, body = [], f.get("word_count",0), f.get("body_text_snippet","")
        if wc < WORD_COUNT_MIN:
            issues.append(_issue("C01","Content","warning","Thin content — low word count",
                f"Only {wc} words.",f"Aim for ≥{WORD_COUNT_MIN} words of unique, helpful content.",8))
        title = f.get("title","")
        if title and body:
            kws = [w for w in re.findall(r"\w{4,}", title.lower()) if w not in STOPWORDS]
            if kws:
                kw = kws[0]
                density = body.lower().count(kw)/max(wc,1)*100
                if density == 0:
                    issues.append(_issue("C02","Content","warning","Primary keyword absent from body",
                        f"'{kw}' not in body.","Include primary keyword naturally in first 100 words.",8))
                elif density > 3.5:
                    issues.append(_issue("C03","Content","warning","High keyword density",
                        f"'{kw}' at {density:.1f}%.","Keep density 1–2.5%. Over-optimisation risks penalty.",6))
        return issues

    def _links(self, f):
        issues = []
        internal = f.get("internal_links",[])
        if not internal:
            issues.append(_issue("L01","Links","warning","No internal links",
                "Zero internal links found.","Add internal links to distribute PageRank.",6))
        if len(internal) > 100:
            issues.append(_issue("L02","Links","info","Excessive internal links",
                f"{len(internal)} links.","Keep to ~100 per page to preserve link equity.",3))
        return issues

    def _technical(self, f):
        issues = []
        if not f.get("canonical_url"):
            issues.append(_issue("X01","Technical","warning","Missing canonical URL",
                "No <link rel='canonical'>.","Add canonical tag to prevent duplicate content.",6))
        if not f.get("viewport_meta"):
            issues.append(_issue("X02","Technical","critical","Missing viewport meta tag",
                "No viewport meta.","Add <meta name='viewport' content='width=device-width, initial-scale=1'>.",9))
        if not f.get("lang_attribute"):
            issues.append(_issue("X03","Technical","info","Missing lang attribute",
                "No lang on <html>.","Add lang='en' for accessibility and localisation.",3))
        robots = f.get("robots_meta","").lower()
        if "noindex" in robots:
            issues.append(_issue("X04","Technical","critical","Page set to NOINDEX",
                f"robots: '{robots}'","Remove noindex unless intentionally excluded.",10))
        if "nofollow" in robots:
            issues.append(_issue("X05","Technical","warning","Page-level NOFOLLOW",
                f"robots: '{robots}'","Verify nofollow is intentional.",5))
        og = f.get("open_graph",{})
        if not og.get("title") or not og.get("description"):
            issues.append(_issue("X06","Technical","info","Incomplete Open Graph tags",
                f"OG keys: {list(og.keys())}","Add og:title, og:description, og:image.",3))
        return issues

    def _schema(self, f):
        issues = []
        if not f.get("schema_markup"):
            issues.append(_issue("S01","Schema","info","No structured data found",
                "No JSON-LD schema detected.","Add Schema.org markup for rich results.",4))
        return issues

    def _semantic(self, f):
        issues = []
        title = f.get("title","").strip()
        meta  = f.get("meta_description","").strip()
        h1s   = f.get("h1_tags",[])
        body  = f.get("body_text_snippet","").strip()
        if not title or not body: return issues
        method = "Sentence-BERT" if SBERT_AVAILABLE else "TF-IDF cosine"
        h1_text = " ".join(h1s)

        sims = {
            "title_body": self._sim(title, body),
            "title_meta": self._sim(title, meta) if meta else 1.0,
            "h1_title":   self._sim(h1_text, title) if h1_text else 1.0,
        }

        if sims["title_body"] < SEM_THRESHOLD:
            issues.append(_issue("SM01","Semantic Relevance","critical","Title–Body semantic mismatch",
                f"[{method}] sim={sims['title_body']:.3f}. Title: '{title[:60]}' | Body: '{body[:80]}'",
                "Ensure body content is topically aligned with the title.",9))
        if meta and sims["title_meta"] < SEM_THRESHOLD:
            issues.append(_issue("SM02","Semantic Relevance","warning","Title–Meta Description mismatch",
                f"[{method}] sim={sims['title_meta']:.3f}. Meta: '{meta[:80]}'",
                "Meta description should summarise what the title promises.",7))
        if h1_text and sims["h1_title"] < SEM_THRESHOLD:
            issues.append(_issue("SM03","Semantic Relevance","warning","H1–Title semantic mismatch",
                f"[{method}] sim={sims['h1_title']:.3f}. H1: '{h1_text[:60]}'",
                "H1 and title should be semantically aligned.",6))
        return issues

    def _sim(self, a, b):
        if SBERT_AVAILABLE:
            emb = _SBERT.encode([a, b], convert_to_tensor=True)
            return float(sbert_util.cos_sim(emb[0], emb[1]))
        return self._tfidf_cosine(a, b)

    @staticmethod
    def _tfidf_cosine(a, b):
        def tok(t): return [w for w in re.findall(r"\w+", t.lower()) if w not in STOPWORDS]
        ta, tb = tok(a), tok(b)
        if not ta or not tb: return 0.0
        vocab = sorted(set(ta)|set(tb))
        docs  = [Counter(ta), Counter(tb)]
        idf   = {w: math.log(3/(sum(1 for d in docs if w in d)+1))+1 for w in vocab}
        def vec(d): la=sum(d.values()); return [d.get(w,0)/la*idf[w] for w in vocab]
        va, vb = vec(docs[0]), vec(docs[1])
        dot  = sum(x*y for x,y in zip(va,vb))
        na   = math.sqrt(sum(x**2 for x in va))
        nb   = math.sqrt(sum(x**2 for x in vb))
        return dot/(na*nb) if na and nb else 0.0