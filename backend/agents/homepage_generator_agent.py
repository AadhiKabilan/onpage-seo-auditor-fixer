"""
HOMEPAGE GENERATOR AGENT — AI Home Page Generator (SEO-Based)  (v1)
=====================================================================
Independent module that generates a fully SEO-optimized homepage HTML
from user-supplied business details.

Four sequential LLM reasoning agents:
  1. ContentStrategist   — derives brand messaging, USPs, copy pillars
  2. SEOPlanner          — produces SEO blueprint: title, meta, H1, H2s, keywords, schema
  3. CopywriterAgent     — writes all section copy (hero, features, CTA, footer …)
  4. HTMLBuilderAgent    — assembles complete, valid, SEO-optimized HTML file

Uses the same llm_agent (Ollama) and DEFAULT_MODEL as the rest of the project.
Zero coupling to the audit/fix pipeline.
"""

from __future__ import annotations

import json
import os
from typing import Optional, Callable
from agents import llm_agent

DEMO_VERBOSE = os.getenv("DEMO_VERBOSE", "true").lower() in ("true", "1", "yes")


# ── Prompt templates ──────────────────────────────────────────────────────────

_STRATEGIST_SYSTEM = (
    "You are a senior brand strategist and digital marketing expert. "
    "Analyze business inputs and produce a compelling content strategy. "
    "Be concise, specific, and audience-focused. Respond in plain text."
)

_STRATEGIST_PROMPT = """\
Business Details:
- Name: {business_name}
- Type: {business_type}
- Services: {services}
- Target Audience: {target_audience}
- Primary Keyword: {primary_keyword}
- Location: {location}
- Tone: {tone}

Produce a content strategy with:
1. Core value proposition (1 sentence)
2. 3 unique selling points (USPs) — specific, benefits-focused
3. Primary pain point the business solves
4. Trust signals to highlight (awards, years experience, customer count, etc.)
5. Recommended call-to-action phrase
6. One-paragraph brand voice guidance for this tone: {tone}

Be concrete. No fluff."""


_SEO_PLANNER_SYSTEM = (
    "You are an expert on-page SEO strategist. Produce a structured SEO blueprint "
    "for a homepage. Follow these SEO rules strictly: "
    "title 50-60 chars, meta description 150-160 chars, one H1 with primary keyword, "
    "H2s descriptive and keyword-rich, schema markup recommended. "
    "Respond ONLY with valid JSON."
)

_SEO_PLANNER_PROMPT = """\
Business: {business_name} ({business_type})
Services: {services}
Target Audience: {target_audience}
Primary Keyword: {primary_keyword}
Secondary Keywords: {secondary_keywords}
Location: {location}
Content Strategy: {strategy}

Return a JSON SEO blueprint:
{{
  "title": "50-60 char page title with primary keyword",
  "meta_description": "150-160 char compelling meta description",
  "h1": "Main heading with primary keyword",
  "h2_list": ["Section heading 1", "Section heading 2", "Section heading 3", "Section heading 4"],
  "canonical_url": "/",
  "lang": "en",
  "schema_type": "LocalBusiness or Organization or Service",
  "og_title": "Open Graph title",
  "og_description": "Open Graph description",
  "keywords": ["{primary_keyword}", "keyword2", "keyword3", "keyword4", "keyword5"],
  "structured_data_fields": {{
    "name": "{business_name}",
    "description": "one-line description",
    "serviceType": "main service"
  }}
}}
Return ONLY valid JSON."""


_COPYWRITER_SYSTEM = (
    "You are an expert homepage copywriter who writes compelling, conversion-optimized "
    "web copy. Write in the specified tone. Every section must be concise, benefit-focused, "
    "and naturally include the primary keyword. Respond ONLY with valid JSON."
)

_COPYWRITER_PROMPT = """\
Business: {business_name} ({business_type})
Services: {services}
Target Audience: {target_audience}
Primary Keyword: {primary_keyword}
Tone: {tone}
Brand Strategy: {strategy}
SEO Blueprint: {seo_plan}

Write homepage copy for all sections. Return as JSON:
{{
  "hero_headline": "Primary H1 headline (same as SEO h1, punchy)",
  "hero_subheadline": "2-3 sentence hero sub-text expanding the value proposition",
  "hero_cta_primary": "Primary CTA button label",
  "hero_cta_secondary": "Secondary CTA button label",
  "about_heading": "About section H2",
  "about_text": "2-3 sentences about the business",
  "services": [
    {{"name": "Service 1", "description": "2-sentence benefit-focused description", "icon": "emoji"}},
    {{"name": "Service 2", "description": "2-sentence benefit-focused description", "icon": "emoji"}},
    {{"name": "Service 3", "description": "2-sentence benefit-focused description", "icon": "emoji"}}
  ],
  "why_us_heading": "Why Choose Us H2",
  "why_us_points": [
    {{"title": "Point 1", "detail": "One sentence"}},
    {{"title": "Point 2", "detail": "One sentence"}},
    {{"title": "Point 3", "detail": "One sentence"}}
  ],
  "cta_section_heading": "Final CTA section heading",
  "cta_section_text": "1-2 sentences urging action",
  "cta_button_label": "Final CTA button text",
  "footer_tagline": "Short footer tagline"
}}
Return ONLY valid JSON."""


_HTML_BUILDER_SYSTEM = (
    "You are an expert frontend developer and SEO engineer. "
    "Generate complete, valid, production-ready HTML5 with inline CSS. "
    "The page must be: fully self-contained (no external dependencies), "
    "mobile-responsive, visually polished, and SEO-perfect. "
    "Include all required meta tags, schema markup as JSON-LD, and semantic HTML. "
    "Respond with ONLY the complete HTML document — no explanation."
)

_HTML_BUILDER_PROMPT = """\
Generate a complete, beautiful, SEO-optimized homepage HTML for:

Business: {business_name} ({business_type})
Tone: {tone}
Location: {location}

SEO Blueprint:
{seo_plan}

Page Copy:
{copy}

REQUIREMENTS:
1. Complete HTML5 document with <!DOCTYPE html>
2. All meta tags: charset, viewport, title, meta description, canonical, og:title, og:description, og:type, twitter:card, lang attribute
3. JSON-LD structured data ({schema_type} schema) in <head>
4. Semantic HTML: <header>, <nav>, <main>, <section>, <article>, <footer>
5. Exactly ONE <h1> tag (from seo blueprint)
6. H2 tags for each section heading
7. Mobile-responsive inline CSS (flexbox/grid, media queries)
8. Beautiful design: gradient hero, card-based services, clean typography (use system fonts or Google Fonts via CDN)
9. All sections: Hero, About, Services, Why Us, CTA, Footer
10. No placeholder images — use CSS gradient backgrounds or emoji icons
11. Include a sticky/fixed navigation bar with business name and anchor links
12. Footer with business name, tagline, copyright {year}

Color palette: derive from business type and tone. Use modern gradients.
Make it visually stunning and professional.

Output ONLY the complete HTML. Start with <!DOCTYPE html>."""


# ── Agent orchestrator ────────────────────────────────────────────────────────

class HomePageGeneratorAgent:
    """
    4-agent pipeline to generate an SEO-optimized homepage.

    on_step(step_name, status, data) — optional progress callback.
    """

    def __init__(self, model: str = llm_agent.DEFAULT_MODEL, llm_provider=None, llm_mode: str = "offline"):
        self.model = model
        # llm_provider should be a module with query() and query_json() — e.g. llm_agent or openrouter_agent
        self.llm = llm_provider if llm_provider is not None else llm_agent
        self.llm_mode = llm_mode

    def run(
        self,
        business_name: str,
        business_type: str,
        services: list,
        target_audience: str,
        primary_keyword: str,
        secondary_keywords: list,
        location: str = "",
        tone: str = "professional",
        year: str = "2025",
        on_step: Optional[Callable] = None,
    ) -> dict:
        """
        Run the 4-agent pipeline.
        Returns dict with: strategy, seo_plan, copy, html, metadata
        """

        def _step(name: str, status: str, data: dict = {}):
            if on_step:
                on_step(name, status, data)

        services_str = ", ".join(services) if services else "General Services"
        secondary_kw_str = ", ".join(secondary_keywords) if secondary_keywords else primary_keyword
        location_str = location or "Online"

        # ── Agent 1: Content Strategist ───────────────────────────────────────
        _step("content_strategist", "running", {
            "description": "Analyzing business details to build brand messaging and content strategy",
            "substep": "Identifying USPs, pain points, and tone of voice…"
        })

        prompt1 = _STRATEGIST_PROMPT.format(
            business_name=business_name,
            business_type=business_type,
            services=services_str,
            target_audience=target_audience,
            primary_keyword=primary_keyword,
            location=location_str,
            tone=tone,
        )
        strategy = self.llm.query(
            prompt1, model=self.model,
            system=_STRATEGIST_SYSTEM,
            verbose_hint=DEMO_VERBOSE,
        )

        strategy_lines = [l.strip() for l in strategy.split("\n") if l.strip()]
        _step("content_strategist", "done", {
            "output": strategy[:400],
            "sample_items": strategy_lines[:5],
            "item_count": len(strategy_lines),
        })

        # ── Agent 2: SEO Planner ──────────────────────────────────────────────
        _step("seo_planner", "running", {
            "description": "Building SEO blueprint — title, meta, headings, schema, keywords",
            "substep": "Applying SEO best practices to structure the page…"
        })

        prompt2 = _SEO_PLANNER_PROMPT.format(
            business_name=business_name,
            business_type=business_type,
            services=services_str,
            target_audience=target_audience,
            primary_keyword=primary_keyword,
            secondary_keywords=secondary_kw_str,
            location=location_str,
            strategy=strategy[:600],
        )
        seo_plan = self.llm.query_json(
            prompt2, model=self.model,
            system=_SEO_PLANNER_SYSTEM,
            verbose_hint=False,
        )

        # Fallbacks for required fields
        seo_plan.setdefault("title", f"{business_name} | {primary_keyword}")
        seo_plan.setdefault("meta_description", f"{business_name} — {business_type} specializing in {services_str[:80]}.")
        seo_plan.setdefault("h1", f"Expert {primary_keyword} Services")
        seo_plan.setdefault("h2_list", ["Our Services", "Why Choose Us", "How It Works", "Get Started"])
        seo_plan.setdefault("schema_type", "Organization")
        seo_plan.setdefault("lang", "en")
        seo_plan.setdefault("canonical_url", "/")
        seo_plan.setdefault("keywords", [primary_keyword] + secondary_keywords[:4])

        _step("seo_planner", "done", {
            "sample_items": [
                f"Title: {seo_plan.get('title', '')} ({len(seo_plan.get('title',''))} chars)",
                f"Meta: {seo_plan.get('meta_description', '')[:80]}… ({len(seo_plan.get('meta_description',''))} chars)",
                f"H1: {seo_plan.get('h1', '')}",
                f"Schema: {seo_plan.get('schema_type', '')}",
                f"Keywords: {', '.join(seo_plan.get('keywords', [])[:3])}",
            ],
            "title": seo_plan.get("title", ""),
            "meta_description": seo_plan.get("meta_description", ""),
            "schema_type": seo_plan.get("schema_type", ""),
        })

        # ── Agent 3: Copywriter ───────────────────────────────────────────────
        _step("copywriter", "running", {
            "description": "Writing all homepage sections — hero, services, why us, CTA, footer",
            "substep": "Crafting conversion-optimized copy for each section…"
        })

        prompt3 = _COPYWRITER_PROMPT.format(
            business_name=business_name,
            business_type=business_type,
            services=services_str,
            target_audience=target_audience,
            primary_keyword=primary_keyword,
            tone=tone,
            strategy=strategy[:500],
            seo_plan=json.dumps(
                {k: seo_plan[k] for k in ("title", "h1", "h2_list", "keywords") if k in seo_plan},
                ensure_ascii=False
            ),
        )
        copy_data = self.llm.query_json(
            prompt3, model=self.model,
            system=_COPYWRITER_SYSTEM,
            verbose_hint=False,
        )

        # Fallbacks
        copy_data.setdefault("hero_headline", seo_plan.get("h1", f"Welcome to {business_name}"))
        copy_data.setdefault("hero_subheadline", f"We help {target_audience} with {services_str}.")
        copy_data.setdefault("hero_cta_primary", "Get Started")
        copy_data.setdefault("hero_cta_secondary", "Learn More")
        copy_data.setdefault("about_heading", f"About {business_name}")
        copy_data.setdefault("about_text", f"{business_name} is a {business_type} serving {target_audience}.")
        copy_data.setdefault("services", [
            {"name": s.strip(), "description": f"Professional {s.strip()} tailored to your needs.", "icon": "⚡"}
            for s in services[:3]
        ])
        copy_data.setdefault("why_us_heading", "Why Choose Us")
        copy_data.setdefault("why_us_points", [
            {"title": "Expertise", "detail": "Years of proven industry experience."},
            {"title": "Results", "detail": "Measurable outcomes for every client."},
            {"title": "Support", "detail": "Always here when you need us."},
        ])
        copy_data.setdefault("cta_section_heading", "Ready to Get Started?")
        copy_data.setdefault("cta_section_text", f"Contact {business_name} today and take the first step.")
        copy_data.setdefault("cta_button_label", "Contact Us Now")
        copy_data.setdefault("footer_tagline", f"Your trusted {business_type} partner.")

        _step("copywriter", "done", {
            "sample_items": [
                f"Hero: {copy_data.get('hero_headline', '')[:80]}",
                f"CTA: {copy_data.get('hero_cta_primary', '')}",
                f"Services: {len(copy_data.get('services', []))} sections",
                f"Why Us: {len(copy_data.get('why_us_points', []))} points",
                f"Footer: {copy_data.get('footer_tagline', '')[:60]}",
            ],
        })

        # ── Agent 4: HTML Builder ─────────────────────────────────────────────
        _step("html_builder", "running", {
            "description": "Assembling final SEO-optimized HTML document with styling and structured data",
            "substep": "Building full HTML5 page with schema, meta tags, and responsive CSS…"
        })

        prompt4 = _HTML_BUILDER_PROMPT.format(
            business_name=business_name,
            business_type=business_type,
            tone=tone,
            location=location_str,
            seo_plan=json.dumps(seo_plan, ensure_ascii=False, indent=2)[:1200],
            copy=json.dumps(copy_data, ensure_ascii=False, indent=2)[:1200],
            schema_type=seo_plan.get("schema_type", "Organization"),
            year=year,
        )
        raw_html = self.llm.query(
            prompt4, model=self.model,
            system=_HTML_BUILDER_SYSTEM,
            verbose_hint=False,
        )

        # Clean up any accidental markdown fencing
        html_content = _extract_html(raw_html, seo_plan, copy_data, business_name, year)

        _step("html_builder", "done", {
            "sample_items": [
                f"HTML length: {len(html_content):,} characters",
                f"Has <title>: {'yes' if '<title>' in html_content.lower() else 'NO — fallback used'}",
                f"Has <meta name=\"description\">: {'yes' if 'description' in html_content.lower() else 'check manually'}",
                f"Has JSON-LD: {'yes' if 'application/ld+json' in html_content else 'check manually'}",
                f"Has <h1>: {'yes' if '<h1' in html_content.lower() else 'NO — check'}",
            ],
        })

        return {
            "strategy": strategy,
            "seo_plan": seo_plan,
            "copy": copy_data,
            "html": html_content,
            "metadata": {
                "title": seo_plan.get("title", ""),
                "meta_description": seo_plan.get("meta_description", ""),
                "h1": seo_plan.get("h1", ""),
                "keywords": seo_plan.get("keywords", []),
                "schema_type": seo_plan.get("schema_type", ""),
                "h2_list": seo_plan.get("h2_list", []),
                "model_used": self.model,
                "business_name": business_name,
                "business_type": business_type,
            },
        }


def _extract_html(raw: str, seo_plan: dict, copy_data: dict, business_name: str, year: str) -> str:
    """
    Extract clean HTML from LLM output.
    Falls back to a well-structured template if LLM output is malformed.
    """
    import re

    # Strip markdown code fences
    cleaned = re.sub(r"```(?:html)?", "", raw).strip().rstrip("`").strip()

    # If it looks like valid HTML, return it
    if cleaned.lower().startswith("<!doctype") or cleaned.lower().startswith("<html"):
        return cleaned

    # Try to find HTML in the output
    m = re.search(r"<!DOCTYPE.*?</html>", cleaned, re.IGNORECASE | re.DOTALL)
    if m:
        return m.group()

    # Ultimate fallback: build a clean HTML from our structured data
    return _build_fallback_html(seo_plan, copy_data, business_name, year)


def _build_fallback_html(seo_plan: dict, copy_data: dict, business_name: str, year: str) -> str:
    """Generate a clean, SEO-correct HTML page from structured data when LLM output is unusable."""

    title = seo_plan.get("title", f"{business_name} | Professional Services")
    meta_desc = seo_plan.get("meta_description", "")
    h1 = seo_plan.get("h1", f"Welcome to {business_name}")
    canonical = seo_plan.get("canonical_url", "/")
    lang = seo_plan.get("lang", "en")
    schema_type = seo_plan.get("schema_type", "Organization")
    keywords = ", ".join(seo_plan.get("keywords", []))
    og_title = seo_plan.get("og_title", title)
    og_desc = seo_plan.get("og_description", meta_desc)

    hero_sub = copy_data.get("hero_subheadline", "")
    cta_primary = copy_data.get("hero_cta_primary", "Get Started")
    cta_secondary = copy_data.get("hero_cta_secondary", "Learn More")
    about_heading = copy_data.get("about_heading", "About Us")
    about_text = copy_data.get("about_text", "")
    services = copy_data.get("services", [])
    why_us_heading = copy_data.get("why_us_heading", "Why Choose Us")
    why_us_points = copy_data.get("why_us_points", [])
    cta_heading = copy_data.get("cta_section_heading", "Ready to Get Started?")
    cta_text = copy_data.get("cta_section_text", "")
    cta_btn = copy_data.get("cta_button_label", "Contact Us")
    footer_tag = copy_data.get("footer_tagline", f"Your trusted {business_name} partner.")

    # Structured data
    structured_data_fields = seo_plan.get("structured_data_fields", {})
    sd_json = json.dumps({
        "@context": "https://schema.org",
        "@type": schema_type,
        "name": structured_data_fields.get("name", business_name),
        "description": structured_data_fields.get("description", meta_desc[:200]),
        "url": canonical if canonical.startswith("http") else "#",
    }, indent=2, ensure_ascii=False)

    services_html = ""
    for svc in services:
        icon = svc.get("icon", "⚡") if isinstance(svc, dict) else "⚡"
        name = svc.get("name", "") if isinstance(svc, dict) else str(svc)
        desc = svc.get("description", "") if isinstance(svc, dict) else ""
        services_html += f"""
        <article class="card">
          <div class="card-icon">{icon}</div>
          <h3>{name}</h3>
          <p>{desc}</p>
        </article>"""

    why_html = ""
    for pt in why_us_points:
        pt_title = pt.get("title", "") if isinstance(pt, dict) else str(pt)
        pt_detail = pt.get("detail", "") if isinstance(pt, dict) else ""
        why_html += f"""
        <div class="why-item">
          <span class="why-check">✓</span>
          <div><strong>{pt_title}</strong><br><span class="why-detail">{pt_detail}</span></div>
        </div>"""

    return f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title}</title>
  <meta name="description" content="{meta_desc}">
  <meta name="keywords" content="{keywords}">
  <link rel="canonical" href="{canonical}">
  <!-- Open Graph -->
  <meta property="og:type" content="website">
  <meta property="og:title" content="{og_title}">
  <meta property="og:description" content="{og_desc}">
  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="{og_title}">
  <meta name="twitter:description" content="{og_desc}">
  <!-- Structured Data -->
  <script type="application/ld+json">
{sd_json}
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}
    :root {{
      --brand: #6366f1;
      --brand-dark: #4f46e5;
      --brand-light: #a5b4fc;
      --text: #0f172a;
      --muted: #64748b;
      --bg: #ffffff;
      --surface: #f8fafc;
      --border: #e2e8f0;
      --radius: 12px;
    }}
    html {{ scroll-behavior: smooth; }}
    body {{ font-family: 'Inter', system-ui, sans-serif; color: var(--text); background: var(--bg); line-height: 1.6; }}
    /* Nav */
    nav {{ position: sticky; top: 0; z-index: 100; background: rgba(255,255,255,0.92); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); padding: 0 5%; }}
    .nav-inner {{ max-width: 1100px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; height: 64px; }}
    .nav-brand {{ font-weight: 800; font-size: 1.15rem; color: var(--brand); text-decoration: none; }}
    .nav-links {{ display: flex; gap: 2rem; list-style: none; }}
    .nav-links a {{ text-decoration: none; color: var(--muted); font-size: .9rem; font-weight: 500; transition: color .2s; }}
    .nav-links a:hover {{ color: var(--brand); }}
    .nav-cta {{ background: var(--brand); color: #fff !important; padding: .45rem 1rem; border-radius: 8px !important; }}
    /* Hero */
    .hero {{ background: linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%); color: #fff; padding: 7rem 5% 5rem; text-align: center; }}
    .hero h1 {{ font-size: clamp(2rem, 5vw, 3.5rem); font-weight: 800; line-height: 1.15; margin-bottom: 1.25rem; }}
    .hero h1 span {{ background: linear-gradient(135deg, #a5b4fc, #818cf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; }}
    .hero p {{ font-size: 1.1rem; color: #c7d2fe; max-width: 640px; margin: 0 auto 2.5rem; }}
    .hero-btns {{ display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap; }}
    .btn-primary {{ background: var(--brand); color: #fff; padding: .85rem 2rem; border-radius: 10px; font-weight: 600; text-decoration: none; font-size: .95rem; transition: background .2s, transform .15s; display: inline-block; }}
    .btn-primary:hover {{ background: var(--brand-dark); transform: translateY(-2px); }}
    .btn-secondary {{ background: rgba(255,255,255,.12); color: #fff; padding: .85rem 2rem; border-radius: 10px; font-weight: 600; text-decoration: none; font-size: .95rem; border: 1px solid rgba(255,255,255,.25); transition: background .2s; display: inline-block; }}
    .btn-secondary:hover {{ background: rgba(255,255,255,.2); }}
    /* Sections */
    section {{ padding: 5rem 5%; }}
    .section-inner {{ max-width: 1100px; margin: 0 auto; }}
    .section-title {{ font-size: 1.8rem; font-weight: 800; margin-bottom: .5rem; }}
    .section-subtitle {{ color: var(--muted); margin-bottom: 3rem; }}
    /* About */
    .about {{ background: var(--surface); }}
    .about p {{ max-width: 700px; color: var(--muted); font-size: 1.05rem; line-height: 1.8; }}
    /* Cards grid */
    .cards {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1.5rem; }}
    .card {{ background: #fff; border: 1px solid var(--border); border-radius: var(--radius); padding: 2rem; transition: box-shadow .2s, transform .2s; }}
    .card:hover {{ box-shadow: 0 8px 32px rgba(99,102,241,.1); transform: translateY(-4px); }}
    .card-icon {{ font-size: 2rem; margin-bottom: 1rem; }}
    .card h3 {{ font-size: 1.1rem; font-weight: 700; margin-bottom: .5rem; }}
    .card p {{ color: var(--muted); font-size: .9rem; line-height: 1.7; }}
    /* Why us */
    .why-us {{ background: var(--surface); }}
    .why-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1.25rem; }}
    .why-item {{ background: #fff; border: 1px solid var(--border); border-radius: var(--radius); padding: 1.5rem; display: flex; gap: 1rem; align-items: flex-start; }}
    .why-check {{ color: var(--brand); font-size: 1.25rem; font-weight: 800; flex-shrink: 0; margin-top: 2px; }}
    .why-item strong {{ font-size: .95rem; font-weight: 700; }}
    .why-detail {{ color: var(--muted); font-size: .88rem; }}
    /* CTA */
    .cta-section {{ background: linear-gradient(135deg, #4f46e5, #7c3aed); color: #fff; text-align: center; }}
    .cta-section h2 {{ font-size: 2rem; font-weight: 800; margin-bottom: .75rem; }}
    .cta-section p {{ color: #c4b5fd; margin-bottom: 2rem; max-width: 500px; margin-left: auto; margin-right: auto; }}
    .btn-white {{ background: #fff; color: var(--brand-dark); padding: .9rem 2.25rem; border-radius: 10px; font-weight: 700; text-decoration: none; display: inline-block; transition: transform .15s; }}
    .btn-white:hover {{ transform: translateY(-2px); }}
    /* Footer */
    footer {{ background: #0f172a; color: #94a3b8; text-align: center; padding: 2.5rem 5%; }}
    footer .footer-brand {{ color: #fff; font-weight: 700; font-size: 1rem; margin-bottom: .5rem; }}
    footer p {{ font-size: .85rem; }}
    /* Responsive */
    @media (max-width: 640px) {{
      .nav-links {{ display: none; }}
      .hero {{ padding: 5rem 5% 3.5rem; }}
    }}
  </style>
</head>
<body>

  <!-- Navigation -->
  <nav>
    <div class="nav-inner">
      <a class="nav-brand" href="#">{business_name}</a>
      <ul class="nav-links">
        <li><a href="#about">About</a></li>
        <li><a href="#services">Services</a></li>
        <li><a href="#why-us">Why Us</a></li>
        <li><a href="#contact" class="nav-cta">{cta_primary}</a></li>
      </ul>
    </div>
  </nav>

  <!-- Hero -->
  <header class="hero">
    <h1><span>{h1}</span></h1>
    <p>{hero_sub}</p>
    <div class="hero-btns">
      <a href="#contact" class="btn-primary">{cta_primary}</a>
      <a href="#services" class="btn-secondary">{cta_secondary}</a>
    </div>
  </header>

  <main>
    <!-- About -->
    <section class="about" id="about">
      <div class="section-inner">
        <h2 class="section-title">{about_heading}</h2>
        <p>{about_text}</p>
      </div>
    </section>

    <!-- Services -->
    <section id="services">
      <div class="section-inner">
        <h2 class="section-title">Our Services</h2>
        <p class="section-subtitle">Everything you need, expertly delivered.</p>
        <div class="cards">
          {services_html}
        </div>
      </div>
    </section>

    <!-- Why Us -->
    <section class="why-us" id="why-us">
      <div class="section-inner">
        <h2 class="section-title">{why_us_heading}</h2>
        <p class="section-subtitle">Here's what sets us apart.</p>
        <div class="why-grid">
          {why_html}
        </div>
      </div>
    </section>

    <!-- CTA -->
    <section class="cta-section" id="contact">
      <div class="section-inner">
        <h2>{cta_heading}</h2>
        <p>{cta_text}</p>
        <a href="mailto:hello@{business_name.lower().replace(' ', '')}.com" class="btn-white">{cta_btn}</a>
      </div>
    </section>
  </main>

  <!-- Footer -->
  <footer>
    <p class="footer-brand">{business_name}</p>
    <p>{footer_tag}</p>
    <p style="margin-top:.5rem">&copy; {year} {business_name}. All rights reserved.</p>
  </footer>

</body>
</html>"""
