"""
FASTAPI BACKEND — SEO Auditor Module 1  (v2.0)
===============================================
Endpoints:
  POST /api/audit                → start audit, returns job_id
  GET  /api/audit/{id}           → poll status / get result
  GET  /api/audit/{id}/stream    → SSE real-time event stream
  GET  /api/report/{filename}    → download PDF
  GET  /api/snapshot/{id}/download → download snapshot ZIP
  GET  /api/audits               → list recent in-memory jobs
  GET  /api/standards            → scoring methodology JSON
  GET  /api/health               → health check
  GET  /api/modes                → degradation modes
"""

import os, sys, json, uuid, asyncio, re, shutil, zipfile, io
from datetime import datetime
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

# ── Windows event-loop fix (must be before any asyncio import) ───────────────
if sys.platform.startswith("win"):
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

os.environ["PYTHONUTF8"] = "1"
try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

sys.path.insert(0, str(Path(__file__).parent))

from fastapi import FastAPI, HTTPException, BackgroundTasks, UploadFile, File, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from agents.crawler_agent    import CrawlerAgent
from agents.detection_agent  import DetectionAgent
from scoring.seo_scorer       import SEOScorer
from reports.pdf_reporter     import PDFReporter
from utils.seo_degrader       import SEODegrader, ALL_MODES
from sse_manager              import sse_manager
from snapshots.snapshot_agent import SnapshotAgent
from db.database              import init_db, register_audit, update_audit, list_audits, get_audit, slugify

# ── App setup ─────────────────────────────────────────────────────────────────
app = FastAPI(
    title="SEO Auditor API",
    version="3.0.0",
    description="Agentic AI On-Page SEO Auditor — Module 1-3 with snapshots, SSE, DB & standards",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

REPORTS_DIR           = Path("reports_output")
CRAWL_DIR             = Path("crawled_sites")
SNAPSHOT_DIR          = Path(os.getenv("SNAPSHOT_DIR", "data/snapshots"))
OPTIMIZED_SNAPSHOT_DIR = Path(os.getenv("OPTIMIZED_SNAPSHOT_DIR", "data/optimized_snapshots"))
MAX_UPLOAD_MB         = int(os.getenv("MAX_UPLOAD_MB", "50"))

for d in [REPORTS_DIR, CRAWL_DIR, SNAPSHOT_DIR, OPTIMIZED_SNAPSHOT_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# Initialise persistent DB
try:
    init_db()
except Exception as _db_err:
    print(f"[main] DB init warning: {_db_err}")

STANDARDS_PATH = Path(__file__).parent / "standards" / "scoring_standards.json"

# In-memory job store  { job_id: { status, result, error, started_at } }
jobs: dict = {}

_SAFE_URL_RE = re.compile(r"^https?://[^\s<>\"']{1,2000}$")


def _extract_site_name(fields: dict, url: str) -> str:
    """
    Derive a human-friendly site name from:
    1. HTML <title> (if not generic)
    2. Hostname from URL
    3. Slug fallback
    """
    title = (fields.get("title") or "").strip()
    if title and len(title) < 80:
        return title
    try:
        hostname = urlparse(url).hostname or ""
        if hostname:
            return hostname.replace("www.", "")
    except Exception:
        pass
    return slugify(url)[:40] or "Unknown Site"


# ── Request models ─────────────────────────────────────────────────────────────
class AuditRequest(BaseModel):
    url:           Optional[str]  = None
    folder:        Optional[str]  = None
    degrade:       bool           = False
    degrade_modes: Optional[list] = None
    degrade_count: int            = 5
    generate_pdf:  bool           = True
    snapshot:      bool           = True   # NEW: save offline snapshot


# ── Input validation ───────────────────────────────────────────────────────────
def _validate_url(url: str) -> str:
    url = url.strip()
    if not _SAFE_URL_RE.match(url):
        raise ValueError(f"Invalid or unsafe URL: {url!r}")
    if any(c in url for c in ["<", ">", '"', "'"]):
        raise ValueError("URL contains disallowed characters")
    return url


# ── Pipeline ───────────────────────────────────────────────────────────────────
def _run_pipeline(job_id: str, req: AuditRequest):
    """Core audit pipeline — runs in background thread."""

    def emit_step_started(step: str, label: str = "", description: str = ""):
        jobs[job_id]["current_step"] = step
        sse_manager.push_step_started(job_id, step, label, description)

    def emit_step_done(step: str, label: str = "", outcome: str = ""):
        sse_manager.push_step_done(job_id, step, label, outcome)

    def log(msg: str):
        ts = datetime.now().strftime("%H:%M:%S")
        jobs[job_id].setdefault("logs", []).append({"time": ts, "msg": msg})
        sse_manager.push_log(job_id, msg)

    try:
        # ── Step 1: Resolve URL / Validate Input ─────────────────────────────
        emit_step_started("resolving_url", "URL Validation",
                          "Validating and normalising the target URL or folder path.")
        jobs[job_id]["status"] = "resolving_url"
        resolved_folder = None   # will be set for folder audits
        if req.url:
            url = _validate_url(req.url)
            emit_step_done("resolving_url", "URL Validation",
                           f"URL validated: {url[:80]}. Protocol: {url.split('://')[0].upper()}. Ready to crawl.")
        elif req.folder:
            # Resolve the folder path relative to the backend directory so
            # Windows relative paths like ".\audited page snapshots\..." work.
            raw_folder = req.folder.strip()
            candidate = Path(raw_folder)
            if not candidate.is_absolute():
                backend_root = Path(__file__).parent
                candidate = (backend_root / candidate).resolve()
            if not candidate.exists():
                raise ValueError(
                    f"Folder not found: {candidate}\n"
                    f"(original input: {raw_folder!r})\n"
                    f"Make sure the path is relative to the backend folder or use an absolute path."
                )
            resolved_folder = str(candidate)
            url = resolved_folder
            emit_step_done("resolving_url", "URL Validation",
                           f"Folder path resolved: {resolved_folder}. Will scan for index.html and .html files.")
        else:
            raise ValueError("Provide 'url' or 'folder'")

        # ── Step 2: Render page (crawl) ──────────────────────────────────────
        emit_step_started("rendering_page", "Page Rendering",
                          "Launching headless Chromium browser to fully render the target page including JavaScript.")
        jobs[job_id]["status"] = "crawling"

        crawler = CrawlerAgent(output_dir=str(CRAWL_DIR))
        detector = DetectionAgent()
        scorer = SEOScorer()

        if req.url:
            results = crawler.crawl([url])
            # If Playwright timed-out or was blocked, auto-fallback to requests
            if results and "error" in results[0]:
                err_msg = results[0]["error"]
                log(f"Playwright failed ({err_msg[:60]}…). Retrying via HTTP fallback…")
                emit_step_started("rendering_page", "Page Rendering",
                                  "Playwright timed out. Retrying with lightweight HTTP fetcher…")
                try:
                    fallback_result = crawler._crawl_requests(url)
                    if "error" not in fallback_result:
                        results = [fallback_result]
                        log("HTTP fallback succeeded.")
                    else:
                        # Both methods failed — raise with original Playwright error
                        raise ValueError(err_msg)
                except ValueError:
                    raise
                except Exception as fb_exc:
                    raise ValueError(err_msg) from fb_exc

            if not results or "error" in results[0]:
                raise ValueError(results[0].get("error", "Crawl failed") if results else "No result")
            fields = results[0]

        elif resolved_folder:
            results = crawler.crawl_from_folder(resolved_folder)
            if not results:
                raise ValueError(f"No HTML files found in: {resolved_folder}")
            fields = results[0]

        wc    = fields.get("word_count", 0)
        imgs  = len(fields.get("images", []))
        links = len(fields.get("internal_links", [])) + len(fields.get("external_links", []))
        log(f"Page rendered: {wc} words, {imgs} images")
        source = "HTTP fallback" if req.url and results and "page_speed_hint" in fields and "fallback" not in str(fields.get("page_speed_hint","")) else "Playwright"
        emit_step_done("rendering_page", "Page Rendering",
                       f"Page loaded ({source}). Extracted {wc} words, {imgs} images, {links} links. DOM ready for analysis.")


        # ── Step 3: DOM extraction ────────────────────────────────────────────
        emit_step_started("dom_extraction", "DOM Extraction",
                          "Parsing the raw HTML into a structured DOM tree. Identifying elements, attributes, and nested structure.")
        jobs[job_id]["status"] = "dom_extraction"
        h1c = len(fields.get("h1_tags", []))
        h2c = len(fields.get("h2_tags", []))
        h3c = len(fields.get("h3_tags", []))
        schema_types = fields.get("schema_markup", [])
        emit_step_done("dom_extraction", "DOM Extraction",
                       f"DOM parsed: {h1c} H1 tag(s), {h2c} H2, {h3c} H3. "
                       f"Schema markup: {', '.join(schema_types) if schema_types else 'none detected'}. "
                       f"OG tags: {len(fields.get('open_graph', {}))} found.")

        # ── Step 4: Asset discovery ───────────────────────────────────────────
        emit_step_started("asset_discovery", "Asset Discovery",
                          "Scanning the page for all linked assets — CSS, fonts, scripts, and media files.")
        jobs[job_id]["status"] = "asset_discovery"
        ext_links = len(fields.get("external_links", []))
        int_links = len(fields.get("internal_links", []))
        missing_alt = fields.get("missing_alt_count", 0)
        emit_step_done("asset_discovery", "Asset Discovery",
                       f"Discovered {imgs} images ({missing_alt} missing alt text), "
                       f"{int_links} internal links, {ext_links} external links.")

        # ── Step 5: SEO element parsing ───────────────────────────────────────
        emit_step_started("seo_element_parsing", "SEO Element Parsing",
                          "Extracting all SEO-critical metadata: title, meta description, canonical, lang, viewport, and Open Graph tags.")
        jobs[job_id]["status"] = "seo_element_parsing"
        title = fields.get("title", "")
        meta_desc = fields.get("meta_description", "")
        canonical = fields.get("canonical_url", "")
        lang = fields.get("lang_attribute", "")
        vp = fields.get("viewport_meta", "")
        title_status = f"'{title[:50]}' ({len(title)} chars)" if title else "MISSING"
        meta_status = f"{len(meta_desc)} chars" if meta_desc else "MISSING"
        emit_step_done("seo_element_parsing", "SEO Element Parsing",
                       f"Title: {title_status}. Meta description: {meta_status}. "
                       f"Canonical: {'set' if canonical else 'not set'}. Lang: {lang or 'not set'}. "
                       f"Viewport: {'present' if vp else 'missing'}.")

        # ── Step 6: Content analysis ──────────────────────────────────────────
        emit_step_started("content_analysis", "Content Analysis",
                          "Analysing body content depth, keyword density, readability, and heading structure.")
        jobs[job_id]["status"] = "content_analysis"
        hierarchy_ok = not fields.get("heading_hierarchy_issues", False)
        dup_h1 = fields.get("duplicate_h1", False)
        content_depth = "Thin" if wc < 300 else ("Moderate" if wc < 800 else "Rich")
        emit_step_done("content_analysis", "Content Analysis",
                       f"Content depth: {content_depth} ({wc} words). "
                       f"Heading hierarchy: {'✓ correct' if hierarchy_ok else '⚠ issues found'}. "
                       f"Duplicate H1: {'⚠ yes' if dup_h1 else '✓ no'}.")

        # ── Step 7: Optional degradation ──────────────────────────────────────
        degradations_applied = []
        if req.degrade and fields.get("raw_html_path"):
            emit_step_started("degrading", "Applying SEO Degradations",
                              "Intentionally removing SEO elements to simulate a degraded page for testing.")
            jobs[job_id]["status"] = "degrading"
            degrader = SEODegrader()
            html = Path(fields["raw_html_path"]).read_text(encoding="utf-8", errors="ignore")
            degraded_html, degradations_applied = degrader.degrade(
                html,
                modes=req.degrade_modes,
                random_count=req.degrade_count if not req.degrade_modes else None,
            )
            deg_path = Path(fields["raw_html_path"]).with_name(
                Path(fields["raw_html_path"]).stem + "_degraded.html"
            )
            deg_path.write_text(degraded_html, encoding="utf-8")
            fields = crawler._extract_fields(degraded_html, url=fields.get("url", ""))
            fields["raw_html_path"] = str(deg_path)
            fields["_degradations_applied"] = degradations_applied
            log(f"Applied {len(degradations_applied)} degradations")
            emit_step_done("degrading", "Applying SEO Degradations",
                           f"Applied {len(degradations_applied)} degradation(s): {', '.join(degradations_applied[:3])}{'...' if len(degradations_applied) > 3 else ''}.")

        # ── Step 8: Technical checks / SEO detection ──────────────────────────
        emit_step_started("technical_checks", "Technical SEO Checks",
                          "Running automated checks: robots meta, HTTPS, structured data, Open Graph, Twitter card, and mobile readiness.")
        jobs[job_id]["status"] = "detecting"
        issues = detector.detect(fields)
        critical = sum(1 for i in issues if i["severity"] == "critical")
        warnings = sum(1 for i in issues if i["severity"] == "warning")
        infos = sum(1 for i in issues if i["severity"] == "info")
        log(f"Detection complete: {len(issues)} issues found")
        emit_step_done("technical_checks", "Technical SEO Checks",
                       f"Technical audit complete. Found {len(issues)} issue(s): "
                       f"{critical} critical, {warnings} warnings, {infos} informational.")

        # ── Step 9: Score calculation ─────────────────────────────────────────
        emit_step_started("scoring", "Score Calculation",
                          "Applying weighted scoring model across all SEO dimensions to compute the final grade.")
        jobs[job_id]["status"] = "scoring"
        seo_score = scorer.score(fields, issues)
        log(f"Score: {seo_score.total_score}/100 — Grade {seo_score.grade}")

        cat_scores = seo_score.category_scores or []
        top_cats = sorted(cat_scores, key=lambda c: c.get("pct", 100))[:2]
        weak_areas = ", ".join(f"{c['name']} ({c['pct']}%)" for c in top_cats) if top_cats else "none"
        emit_step_done("scoring", "Score Calculation",
                       f"SEO Score: {seo_score.total_score}/100 — Grade {seo_score.grade}. "
                       f"Weakest areas: {weak_areas}.")

        # Store live data for polling
        jobs[job_id]["live_data"] = {
            "extracted": {
                "title":      fields.get("title", ""),
                "word_count": fields.get("word_count", 0),
                "images":     len(fields.get("images", [])),
                "missing_alts": fields.get("missing_alt_count", 0),
            },
            "issues": {
                "critical": critical,
                "warning":  warnings,
                "info":     infos,
            },
            "score": {
                "total": seo_score.total_score,
                "grade": seo_score.grade,
            },
        }

        # ── Step 10: Snapshot / Report generation ─────────────────────────────
        pdf_path = None
        if req.generate_pdf:
            emit_step_started("generating_report", "Report Generation",
                              "Compiling all findings into a structured PDF audit report with charts and recommendations.")
            jobs[job_id]["status"] = "generating_pdf"
            ts       = datetime.now().strftime("%Y%m%d_%H%M%S")
            raw_url  = str(fields.get("url", "unknown"))
            # Strip all URL schemes (including file:///) then sanitize for Windows filenames
            for scheme in ("file:///", "file://", "https://", "http://"):
                raw_url = raw_url.replace(scheme, "")
            safe = re.sub(r"[/\\:*?\"<>|\s]", "_", raw_url)[:40].strip("_") or "page"
            pdf_filename = f"seo_audit_{safe}_{ts}_{job_id[:8]}.pdf"
            pdf_path = str(REPORTS_DIR / pdf_filename)
            reporter = PDFReporter(output_path=pdf_path)
            reporter.generate(fields, seo_score)
            log(f"PDF created: {pdf_filename}")
            emit_step_done("generating_report", "Report Generation",
                           f"PDF report generated successfully: {len(seo_score.recommendations)} recommendations included. File: {pdf_filename}.")

        # ── Snapshot ──────────────────────────────────────────────────────────
        snapshot_result = {"snapshot_dir": None, "snapshot_zip": None, "status": "skipped", "asset_count": 0}
        primary_zip     = None   # set inside the snapshot block when req.url is present
        if req.snapshot and req.url:
            emit_step_started("saving_snapshot", "Snapshot Generation",
                              "Capturing a full offline snapshot of the page including all CSS, fonts, scripts, and images.")
            jobs[job_id]["status"] = "snapshotting"

            def on_asset_progress(done: int, total: int):
                sse_manager.push_asset_progress(job_id, done, total)

            def on_snap_log(msg: str):
                log(f"[snapshot] {msg}")

            snap_agent = SnapshotAgent(base_dir=SNAPSHOT_DIR)
            snap_loop  = asyncio.new_event_loop()
            total_assets = 0
            primary_zip  = None

            unique_urls = []
            seen_urls   = set()
            for i, page_fields in enumerate(results):
                page_url = page_fields.get("url", "")
                if page_url and page_url not in seen_urls:
                    unique_urls.append((i, page_url))
                    seen_urls.add(page_url)

            try:
                for idx, page_url in unique_urls:
                    page_snap_id = f"{job_id}_page{idx}"
                    log(f"Snapshotting page {idx + 1}/{len(unique_urls)}: {page_url[:60]}")
                    try:
                        snap_res = snap_loop.run_until_complete(
                            snap_agent.capture(
                                page_url, page_snap_id,
                                on_progress=on_asset_progress if idx == 0 else None,
                                on_log=on_snap_log,
                            )
                        )
                        total_assets += snap_res.get("asset_count", 0)
                        if idx == 0:
                            snapshot_result = snap_res
                            primary_zip     = snap_res.get("snapshot_zip")
                    except Exception as snap_page_err:
                        log(f"[snapshot] page {idx} warning: {snap_page_err}")

                snap_loop.close()
                log(f"Snapshot: {total_assets} total assets across {len(unique_urls)} page(s)")
                snapshot_result["asset_count"] = total_assets
                emit_step_done("saving_snapshot", "Snapshot Generation",
                               f"Snapshot captured: {total_assets} assets saved across {len(unique_urls)} page(s). Available as offline ZIP.")
            except Exception as snap_err:
                log(f"Snapshot warning: {snap_err}")
                emit_step_done("saving_snapshot", "Snapshot Generation", "Snapshot skipped (non-critical error during capture).")

        # ── Register snapshot in DB ───────────────────────────────────────────
        snap_status = snapshot_result.get("status", "skipped")
        if snap_status in ("ok", "fallback_ok"):
            site_name = _extract_site_name(fields, url)
            register_audit(
                audit_id=job_id,
                site_url=url,
                site_name=site_name,
                snapshot_path=snapshot_result.get("snapshot_dir"),
                zip_path=snapshot_result.get("snapshot_zip"),
                status="done",
                score=None,   # will be updated after scoring
                grade=None,
                metadata={"mode": "live"},
            )

        # ── Finalise ──────────────────────────────────────────────────────────
        jobs[job_id]["status"] = "finalizing"

        # Store raw HTML content for Module 3 (fixes applied to this HTML)
        raw_html_content = ""
        raw_html_path = fields.get("raw_html_path", "")
        if raw_html_path and Path(raw_html_path).exists():
            try:
                raw_html_content = Path(raw_html_path).read_text(encoding="utf-8", errors="ignore")
            except Exception:
                pass
        jobs[job_id]["raw_html_path"]    = raw_html_path
        jobs[job_id]["raw_html_content"] = raw_html_content
        jobs[job_id]["audit_fields"]     = fields

        result = {
            "job_id":       job_id,
            "url":          fields.get("url", ""),
            "total_score":  seo_score.total_score,
            "grade":        seo_score.grade,
            "issues":       seo_score.issues,
            "issue_counts": {
                "critical": sum(1 for i in seo_score.issues if i["severity"] == "critical"),
                "warning":  sum(1 for i in seo_score.issues if i["severity"] == "warning"),
                "info":     sum(1 for i in seo_score.issues if i["severity"] == "info"),
                "total":    len(seo_score.issues),
            },
            "category_scores":      seo_score.category_scores,
            "score_breakdown":      seo_score.score_breakdown,
            "recommendations":      seo_score.recommendations,
            "validation_reasoning": seo_score.validation_reasoning,
            "bonuses":              seo_score.bonuses,
            "degradations_applied": degradations_applied,
            "pdf_filename":         Path(pdf_path).name if pdf_path else None,
            "snapshot_available":   (
                snapshot_result.get("status") in ("ok", "fallback_ok")
                and snapshot_result.get("snapshot_zip") is not None
                and Path(snapshot_result["snapshot_zip"]).exists()
            ),
            "snapshot_asset_count": snapshot_result.get("asset_count", 0),
            "fields": {
                "title":                fields.get("title", ""),
                "meta_description":     fields.get("meta_description", ""),
                "word_count":           fields.get("word_count", 0),
                "images_count":         len(fields.get("images", [])),
                "missing_alt_count":    fields.get("missing_alt_count", 0),
                "h1_tags":              fields.get("h1_tags", []),
                "h2_tags":              fields.get("h2_tags", []),
                "canonical_url":        fields.get("canonical_url", ""),
                "schema_markup":        fields.get("schema_markup", []),
                "lang_attribute":       fields.get("lang_attribute", ""),
                "viewport_meta":        fields.get("viewport_meta", ""),
                "internal_links_count": len(fields.get("internal_links", [])),
                "external_links_count": len(fields.get("external_links", [])),
                "page_speed_hint":      fields.get("page_speed_hint", ""),
                "open_graph":           fields.get("open_graph", {}),
                "images":               fields.get("images", []),
                "heading_hierarchy_issues": fields.get("heading_hierarchy_issues", False),
                "duplicate_h1":         fields.get("duplicate_h1", False),
                "h3_tags":              fields.get("h3_tags", []),
            },
            "audited_at": datetime.now().isoformat(),
        }

        jobs[job_id]["status"] = "done"
        jobs[job_id]["result"] = result
        jobs[job_id]["completed_at"] = datetime.now().isoformat()
        jobs[job_id]["snapshot_zip"]    = snapshot_result.get("snapshot_zip")
        jobs[job_id]["snapshot_zip_p0"] = primary_zip

        # Update DB score/grade now that scoring is done
        try:
            update_audit(job_id, score=seo_score.total_score, grade=seo_score.grade)
        except Exception:
            pass

        sse_manager.push_done(job_id)

    except Exception as e:
        jobs[job_id]["status"] = "error"
        jobs[job_id]["error"]  = str(e)
        sse_manager.push_error(job_id, str(e))



# ── Endpoints ──────────────────────────────────────────────────────────────────


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "3.0.0", "module": "1-3"}


@app.get("/api/modes")
def get_modes():
    return {"degradation_modes": ALL_MODES}


@app.post("/api/audit")
def start_audit(req: AuditRequest, background_tasks: BackgroundTasks):
    if not req.url and not req.folder:
        raise HTTPException(400, "Provide 'url' or 'folder'")
    if req.url:
        try:
            _validate_url(req.url)
        except ValueError as e:
            raise HTTPException(400, str(e))

    job_id = str(uuid.uuid4())
    sse_manager.ensure_queue(job_id)
    jobs[job_id] = {
        "status":       "queued",
        "result":       None,
        "error":        None,
        "logs":         [],
        "live_data":    {},
        "current_step": "",
        "started_at":   datetime.now().isoformat(),
        "snapshot_zip": None,
    }
    background_tasks.add_task(_run_pipeline, job_id, req)
    return {"job_id": job_id, "status": "queued"}


@app.get("/api/audit/{job_id}")
def get_audit_status(job_id: str):
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    job = jobs[job_id]
    base = {
        "job_id":       job_id,
        "status":       job["status"],
        "current_step": job.get("current_step", ""),
        "logs":         job.get("logs", []),
        "live_data":    job.get("live_data", {}),
    }
    if job["status"] == "error":
        return {**base, "error": job["error"]}
    if job["status"] == "done":
        return {**base, "result": job["result"]}
    return base


@app.get("/api/audit/{job_id}/stream")
async def audit_stream(job_id: str):
    """Server-Sent Events stream for real-time progress."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")

    async def event_generator():
        async for chunk in sse_manager.stream(job_id):
            yield chunk
        # Grace-period cleanup: don't delete the queue immediately —
        # the frontend needs ~200ms to fetch the final result after 'done'.
        asyncio.create_task(sse_manager.cleanup(job_id, delay_secs=30.0))

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@app.get("/api/report/{filename}")
def download_report(filename: str):
    # Sanitize – only allow safe filenames
    if not re.match(r"^[\w\-\.]+\.pdf$", filename):
        raise HTTPException(400, "Invalid filename")
    path = REPORTS_DIR / filename
    if not path.exists():
        raise HTTPException(404, "Report not found")
    return FileResponse(str(path), media_type="application/pdf", filename=filename)


@app.get("/api/snapshot/{job_id}/download")
def download_snapshot(job_id: str):
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")

    # Primary path (stored directly on old jobs or as primary snapshot)
    zip_path = jobs[job_id].get("snapshot_zip")

    # Fallback: check explicit page-0 path (set by multi-page snapshot logic)
    if not zip_path or not Path(zip_path).exists():
        zip_path = jobs[job_id].get("snapshot_zip_p0")

    # Last resort: look for the file on disk using the page0 naming convention
    if not zip_path or not Path(zip_path).exists():
        candidate = SNAPSHOT_DIR / f"{job_id}_page0.zip"
        if candidate.exists():
            zip_path = str(candidate)

    if not zip_path or not Path(zip_path).exists():
        raise HTTPException(404, "Snapshot not available for this job")

    return FileResponse(
        zip_path,
        media_type="application/zip",
        filename=f"snapshot_{job_id[:8]}.zip",
    )


@app.get("/api/audits")
def list_audits(limit: int = 20):
    """Return the most recent in-memory audit jobs (newest first)."""
    items = []
    for jid, job in jobs.items():
        items.append({
            "job_id":     jid,
            "status":     job["status"],
            "url":        job.get("result", {}).get("url", "") if job.get("result") else "",
            "score":      job.get("result", {}).get("total_score", None) if job.get("result") else None,
            "grade":      job.get("result", {}).get("grade", None) if job.get("result") else None,
            "started_at": job.get("started_at", ""),
        })
    # newest first
    items.sort(key=lambda x: x["started_at"], reverse=True)
    return {"audits": items[:limit], "total": len(items)}


# ── Snapshot listing & upload ──────────────────────────────────────────────────

@app.get("/api/snapshots")
def list_snapshots(search: str = Query("", max_length=200), limit: int = 50):
    """Return saved snapshots from DB (searchable by site_name/url)."""
    rows = list_audits(limit=limit, search=search.strip())
    # Enrich with has_optimized flag
    for r in rows:
        r["has_optimized"] = bool(r.get("optimized_path"))
        r.pop("metadata", None)  # don't leak to frontend
    return {"snapshots": rows, "total": len(rows)}


@app.post("/api/upload_snapshot")
async def upload_snapshot(file: UploadFile = File(...)):
    """
    Upload a ZIP of an existing snapshot.
    - Validates ZIP mime type and size
    - Unpacks to data/snapshots/{slug}/
    - Registers as an audit record in DB
    - Returns a new audit_id
    """
    # Size guard
    content = await file.read()
    max_bytes = MAX_UPLOAD_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(413, f"ZIP too large — max {MAX_UPLOAD_MB} MB")

    # Validate it's a real ZIP
    if not zipfile.is_zipfile(io.BytesIO(content)):
        raise HTTPException(400, "Uploaded file is not a valid ZIP archive")

    audit_id = str(uuid.uuid4())
    # Derive slug from filename
    fname = (file.filename or "upload").replace(".zip", "")
    slug  = slugify(fname) or "upload"
    dest_dir = SNAPSHOT_DIR / f"{slug}-{audit_id}"
    dest_dir.mkdir(parents=True, exist_ok=True)

    # Unpack ZIP safely (prevent path traversal)
    with zipfile.ZipFile(io.BytesIO(content)) as zf:
        for member in zf.infolist():
            # Sanitize member path
            member_path = Path(member.filename)
            if member_path.is_absolute() or ".." in member_path.parts:
                continue  # skip unsafe paths
            target = dest_dir / member_path
            target.parent.mkdir(parents=True, exist_ok=True)
            if not member.is_dir():
                with zf.open(member) as src, open(target, "wb") as dst:
                    dst.write(src.read())

    # Check index.html exists
    index_candidate = dest_dir / "index.html"
    if not index_candidate.exists():
        # Try to find any HTML file
        html_files = list(dest_dir.rglob("*.html"))
        if html_files:
            index_candidate = html_files[0]

    register_audit(
        audit_id=audit_id,
        site_url=fname,
        site_name=fname.replace("_", " ").replace("-", " ").title()[:80],
        snapshot_path=str(dest_dir),
        zip_path=None,
        status="done",
        metadata={"mode": "upload", "original_filename": file.filename},
    )

    # Register as an in-memory job too so polling works
    jobs[audit_id] = {
        "status":       "done",
        "result":       {
            "job_id":  audit_id,
            "url":     str(dest_dir / "index.html"),
            "total_score": None,
            "grade":       None,
            "snapshot_available": True,
        },
        "error":        None,
        "logs":         [],
        "live_data":    {},
        "current_step": "",
        "started_at":   datetime.now().isoformat(),
        "snapshot_zip": None,
    }

    return {
        "audit_id":      audit_id,
        "slug":          slug,
        "snapshot_path": str(dest_dir),
        "index_html":    str(index_candidate) if index_candidate.exists() else None,
        "message":       "Snapshot uploaded and registered successfully",
    }


@app.get("/api/snapshots/{audit_id}/preview")
def preview_snapshot(audit_id: str):
    """
    Serve the snapshot's index.html for iframe preview.
    Content-Type: text/html.
    """
    db_rec = get_audit(audit_id)
    snap_dir = None
    if db_rec and db_rec.get("snapshot_path"):
        snap_dir = Path(db_rec["snapshot_path"])

    if snap_dir is None and audit_id in jobs:
        # Try to find from in-memory job
        job = jobs[audit_id]
        snap_zip = job.get("snapshot_zip") or job.get("snapshot_zip_p0")
        if snap_zip:
            snap_dir = Path(snap_zip).parent

    if snap_dir is None:
        raise HTTPException(404, "Snapshot directory not found")

    index_path = snap_dir / "index.html"
    if not index_path.exists():
        html_files = list(snap_dir.rglob("*.html"))
        if html_files:
            index_path = html_files[0]
        else:
            raise HTTPException(404, "No HTML file found in snapshot directory")

    content = index_path.read_text(encoding="utf-8", errors="ignore")
    return HTMLResponse(content=content)


@app.get("/api/snapshots/{audit_id}/preview/{path:path}")
def preview_snapshot_assets(audit_id: str, path: str):
    """Serve any asset files relative to the snapshot directory."""
    db_rec = get_audit(audit_id)
    snap_dir = None
    if db_rec and db_rec.get("snapshot_path"):
        snap_dir = Path(db_rec["snapshot_path"])

    if snap_dir is None and audit_id in jobs:
        job = jobs[audit_id]
        snap_zip = job.get("snapshot_zip") or job.get("snapshot_zip_p0")
        if snap_zip:
            snap_dir = Path(snap_zip).parent

    if not snap_dir or not snap_dir.exists():
        raise HTTPException(404, "Snapshot not found")

    file_path = (snap_dir / path).resolve()
    if not file_path.is_relative_to(snap_dir.resolve()):
        raise HTTPException(403, "Access denied")
    if not file_path.exists():
        raise HTTPException(404, "File not found")

    from fastapi.responses import FileResponse
    return FileResponse(str(file_path))

@app.post("/api/audit/{job_id}/retry")
def retry_audit(job_id: str, background_tasks: BackgroundTasks):
    """Re-run the same audit config as a new job (or restart a failed one)."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    old_job = jobs[job_id]
    old_result = old_job.get("result") or {}
    old_url    = old_result.get("url", "")
    if not old_url:
        raise HTTPException(400, "Cannot retry — original URL not available")

    new_job_id = str(uuid.uuid4())
    sse_manager.ensure_queue(new_job_id)
    jobs[new_job_id] = {
        "status":       "queued",
        "result":       None,
        "error":        None,
        "logs":         [],
        "live_data":    {},
        "current_step": "",
        "started_at":   datetime.now().isoformat(),
        "snapshot_zip": None,
    }

    req = AuditRequest(url=old_url if old_url.startswith("http") else None,
                       folder=old_url if not old_url.startswith("http") else None,
                       generate_pdf=True, snapshot=True)
    background_tasks.add_task(_run_pipeline, new_job_id, req)
    return {"new_job_id": new_job_id, "original_job_id": job_id, "status": "queued"}


@app.get("/api/standards")
def get_standards():
    """Return the scoring methodology and reference standards."""
    if not STANDARDS_PATH.exists():
        raise HTTPException(500, "Standards file not found on server")
    data = json.loads(STANDARDS_PATH.read_text(encoding="utf-8"))
    return JSONResponse(content=data)


# ── MODULE 2: LLM Optimization  ───────────────────────────────────────────────

class OptimizeRequest(BaseModel):
    model:        Optional[str] = "llama3.2:3b"
    llm_mode:     str           = "offline"                      # "offline" | "online"
    online_model: str           = "google/gemma-4-31B-it:fastest"          # used when llm_mode=="online"


@app.post("/api/optimize/{job_id}")
def run_optimization(job_id: str, req: OptimizeRequest = OptimizeRequest()):
    """Run 4-agent LLM reasoning pipeline on audit result. Returns optimization plan."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    job = jobs[job_id]
    if job.get("status") != "done":
        raise HTTPException(400, "Audit must be complete before optimizing")

    audit_result = job.get("result", {})
    if not audit_result:
        raise HTTPException(400, "No audit result available")

    # Check if already computed
    if job.get("optimization"):
        return {"job_id": job_id, "optimization": job["optimization"], "cached": True}

    try:
        from agents.seo_optimizer_agent import SEOOptimizerAgent
        # Select LLM provider
        if req.llm_mode == "online":
            from agents import huggingface_agent as _llm_provider
            _model = req.online_model or "google/gemma-4-31B-it:fastest"
        else:
            from agents import llm_agent as _llm_provider
            _model = req.model or "llama3.2:3b"
        agent = SEOOptimizerAgent(model=_model, llm_provider=_llm_provider, llm_mode=req.llm_mode)
        plan = agent.run(audit_result)
        jobs[job_id]["optimization"] = plan
        return {"job_id": job_id, "optimization": plan, "cached": False}
    except Exception as e:
        raise HTTPException(500, f"Optimization failed: {e}")


@app.get("/api/optimize/{job_id}")
def get_optimization(job_id: str):
    """Return cached optimization plan."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    opt = jobs[job_id].get("optimization")
    if not opt:
        raise HTTPException(404, "No optimization available — run POST /api/optimize/{job_id} first")
    return {"job_id": job_id, "optimization": opt}


# ── MODULE 3: Fix Implementation  ─────────────────────────────────────────────

FIXED_DIR = Path("data/fixed")
FIXED_DIR.mkdir(parents=True, exist_ok=True)


@app.post("/api/fix/{job_id}")
def apply_fixes(job_id: str):
    """Apply LLM-generated fixes to the crawled HTML and run validation."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    job = jobs[job_id]
    if job.get("status") != "done":
        raise HTTPException(400, "Audit must be complete before fixing")

    optimization = job.get("optimization")
    if not optimization:
        raise HTTPException(400, "Run POST /api/optimize/{job_id} first to generate a plan")

    # Get the raw HTML — from stored content or from file
    raw_html = job.get("raw_html_content", "")
    if not raw_html:
        raw_path = job.get("raw_html_path", "")
        if raw_path and Path(raw_path).exists():
            raw_html = Path(raw_path).read_text(encoding="utf-8", errors="ignore")

    if not raw_html:
        raise HTTPException(400, "No HTML content available — was the audit run with a URL or folder path?")

    audit_fields = job.get("audit_fields", {})
    if not audit_fields:
        audit_fields = job.get("result", {}).get("fields", {})
    # ensure URL is preserved from result
    if "url" not in audit_fields and "result" in job:
        audit_fields["url"] = job["result"].get("url", "")
        
    audit_result = job.get("result", {})
    url = audit_result.get("url", "")

    try:
        from fixers.html_fixer import HTMLFixer
        from fixers.fix_validator import validate_fix

        fixer = HTMLFixer(
            html=raw_html,
            optimizations=optimization.get("optimizations", {}),
            audit_fields=audit_fields,
        )
        fixed_html = fixer.apply_all()
        changes        = fixer.changes
        change_details = fixer.change_details

        # Save fixed HTML to disk (single-file fixed)
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        # Strip all URL schemes (including file:///) and sanitize for use as filename
        import re as _re
        safe_url = str(url)
        for scheme in ("https://", "http://", "file:///", "file://"):
            safe_url = safe_url.replace(scheme, "")
        safe = _re.sub(r"[^a-zA-Z0-9]", "_", safe_url)[:40].strip("_") or "local"
        fixed_filename = f"fixed_{safe}_{ts}_{job_id[:8]}.html"
        fixed_path = FIXED_DIR / fixed_filename
        fixed_path.write_text(fixed_html, encoding="utf-8")

        # ── Save optimized snapshot folder ────────────────────────────────────
        optimized_snap_dir = None
        try:
            slug = slugify(url)
            opt_dir = OPTIMIZED_SNAPSHOT_DIR / f"{slug}-{job_id}-optimized"
            opt_dir.mkdir(parents=True, exist_ok=True)

            # Copy snapshot assets if original snapshot exists
            db_rec = get_audit(job_id)
            orig_snap = db_rec.get("snapshot_path") if db_rec else None
            if orig_snap and Path(orig_snap).is_dir():
                for f_path in Path(orig_snap).rglob("*"):
                    if f_path.is_file() and f_path.name != "index.html" and not f_path.name.endswith("_fields.json"):
                        rel = f_path.relative_to(orig_snap)
                        dest = opt_dir / rel
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(str(f_path), str(dest))

            # Write the optimized index.html
            (opt_dir / "index.html").write_text(fixed_html, encoding="utf-8")
            
            # Write the _fields.json to retain original validation context (url, original checks)
            fields_out = opt_dir / "index_fields.json"
            import json
            fields_out.write_text(
                json.dumps(audit_fields, indent=2, ensure_ascii=True), encoding="utf-8"
            )
            
            optimized_snap_dir = str(opt_dir)

            # Update DB with optimized_path
            update_audit(job_id, optimized_path=optimized_snap_dir)
        except Exception as opt_err:
            print(f"[fix] Optimized snapshot warning: {opt_err}")

        # Validate
        before_score  = audit_result.get("total_score", 0)
        before_issues = audit_result.get("issues", [])
        validation = validate_fix(fixed_html, url, before_score, before_issues)

        fix_result = {
            "job_id":           job_id,
            "fixed_filename":   fixed_filename,
            "changes_applied":  changes,
            "change_details":   change_details,
            "change_count":     len(changes),
            "optimized_snapshot_path": optimized_snap_dir,
            **validation,
        }
        jobs[job_id]["fix_result"] = fix_result
        jobs[job_id]["fixed_html_path"] = str(fixed_path)
        jobs[job_id]["optimized_snap_dir"] = optimized_snap_dir
        return fix_result

    except Exception as e:
        raise HTTPException(500, f"Fix application failed: {e}")


@app.get("/api/fix/{job_id}/compare")
def get_fix_compare(job_id: str):
    """Return before/after score comparison for the applied fixes."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    fix = jobs[job_id].get("fix_result")
    if not fix:
        raise HTTPException(404, "No fix result — run POST /api/fix/{job_id} first")

    audit_result = jobs[job_id].get("result", {})
    before_score  = audit_result.get("total_score", 0)
    before_grade  = audit_result.get("grade", "F")
    after_score   = fix.get("after_score", before_score)
    after_grade   = fix.get("grade", before_grade)
    delta         = after_score - before_score

    return {
        "job_id":         job_id,
        "before": {
            "score":  before_score,
            "grade":  before_grade,
            "issues": audit_result.get("issue_counts", {}),
            "fields": {
                "title":            audit_result.get("fields", {}).get("title", ""),
                "meta_description": audit_result.get("fields", {}).get("meta_description", ""),
                "h1_tags":          audit_result.get("fields", {}).get("h1_tags", []),
                "canonical_url":    audit_result.get("fields", {}).get("canonical_url", ""),
                "lang_attribute":   audit_result.get("fields", {}).get("lang_attribute", ""),
            },
        },
        "after": {
            "score":  after_score,
            "grade":  after_grade,
            "issues": fix.get("after_counts", {}),
        },
        "delta":          delta,
        "improvement":    delta > 0,
        "change_details": fix.get("change_details", []),
        "changes_applied": fix.get("changes_applied", []),
        "change_count":   fix.get("change_count", 0),
    }


@app.get("/api/fix/{job_id}")
def get_fix_result(job_id: str):
    """Return cached fix result."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    fix = jobs[job_id].get("fix_result")
    if not fix:
        raise HTTPException(404, "No fix result — run POST /api/fix/{job_id} first")
    return fix


@app.get("/api/fix/{job_id}/download")
def download_fixed_html(job_id: str):
    """Download the fixed HTML file."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    path = jobs[job_id].get("fixed_html_path")
    if not path or not Path(path).exists():
        raise HTTPException(404, "Fixed HTML not available — run POST /api/fix/{job_id} first")
    return FileResponse(
        path,
        media_type="text/html",
        filename="optimized_page.html",
        headers={"Content-Disposition": "attachment; filename=optimized_page.html"},
    )


@app.get("/api/fix/{job_id}/preview")
def preview_fixed_html(job_id: str):
    """Serve the fixed HTML inline for iframe preview."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    path = jobs[job_id].get("fixed_html_path")
    if not path or not Path(path).exists():
        raise HTTPException(404, "Fixed HTML not available — run POST /api/fix/{job_id} first")
    content = Path(path).read_text(encoding="utf-8", errors="ignore")
    from fastapi.responses import HTMLResponse
    return HTMLResponse(content=content)


@app.get("/api/fix/{job_id}/snapshot-zip")
def download_optimized_snapshot_zip(job_id: str):
    """ZIP and stream the full optimized snapshot folder (HTML + all assets)."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")

    snap_dir = jobs[job_id].get("optimized_snap_dir")
    if not snap_dir or not Path(snap_dir).is_dir():
        raise HTTPException(404, "Optimized snapshot folder not available — run POST /api/fix/{job_id} first")

    import zipfile
    import io
    snap_path = Path(snap_dir)
    audit_result = jobs[job_id].get("result", {})
    url = audit_result.get("url", "page")
    import re as _re2
    safe_name = _re2.sub(r"[^a-zA-Z0-9]", "_", str(url).replace("https://", "").replace("http://", "").replace("file:///", ""))[:30].strip("_") or "optimized"

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for file_path in snap_path.rglob("*"):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(snap_path))
    buf.seek(0)

    from fastapi.responses import StreamingResponse
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}_optimized_snapshot.zip"'
        },
    )


# ── MODULE 4: AI Home Page Generator (SEO-Based) ──────────────────────────────

HOMEPAGES_DIR = Path("data/generated_homepages")
HOMEPAGES_DIR.mkdir(parents=True, exist_ok=True)

# Separate store so existing jobs dict is never touched
gen_jobs: dict = {}


class HomePageRequest(BaseModel):
    business_name:      str
    business_type:      str
    services:           list              = []
    target_audience:    str               = ""
    primary_keyword:    str               = ""
    secondary_keywords: list              = []
    location:           Optional[str]     = ""
    tone:               str               = "professional"
    model:              Optional[str]     = "llama3.2:3b"
    llm_mode:           str               = "offline"                      # "offline" | "online"
    online_model:       str               = "google/gemma-4-31B-it:fastest"   # used when llm_mode=="online"


def _run_homepage_pipeline(gen_id: str, req: HomePageRequest):
    """Background task: run 4-agent pipeline and save HTML."""
    from datetime import datetime as _dt

    def _emit(name: str, status: str, data: dict = {}):
        gen_jobs[gen_id]["steps"][name] = {"status": status, **data}
        gen_jobs[gen_id]["current_step"] = name

    try:
        gen_jobs[gen_id]["status"] = "running"

        from agents.homepage_generator_agent import HomePageGeneratorAgent
        # Select LLM provider
        if req.llm_mode == "online":
            from agents import huggingface_agent as _llm_prov
            _model = req.online_model or "google/gemma-4-31B-it:fastest"
        else:
            from agents import llm_agent as _llm_prov
            _model = req.model or "llama3.2:3b"

        agent = HomePageGeneratorAgent(model=_model, llm_provider=_llm_prov, llm_mode=req.llm_mode)
        result = agent.run(
            business_name=req.business_name,
            business_type=req.business_type,
            services=req.services,
            target_audience=req.target_audience,
            primary_keyword=req.primary_keyword,
            secondary_keywords=req.secondary_keywords,
            location=req.location or "",
            tone=req.tone,
            year=str(_dt.now().year),
            on_step=_emit,
        )

        # Save HTML to disk
        ts = _dt.now().strftime("%Y%m%d_%H%M%S")
        import re as _re
        safe_name = _re.sub(r"[^a-zA-Z0-9]", "_", req.business_name)[:30].strip("_") or "homepage"
        filename = f"homepage_{safe_name}_{ts}_{gen_id[:8]}.html"
        file_path = HOMEPAGES_DIR / filename
        file_path.write_text(result["html"], encoding="utf-8")

        gen_jobs[gen_id]["status"]   = "done"
        gen_jobs[gen_id]["result"]   = {
            "gen_id":       gen_id,
            "html_filename": filename,
            "metadata":     result["metadata"],
            "download_url": f"/api/generate-homepage/{gen_id}/download",
            "generated_at": _dt.now().isoformat(),
        }
        gen_jobs[gen_id]["html_path"] = str(file_path)

    except Exception as e:
        gen_jobs[gen_id]["status"] = "error"
        gen_jobs[gen_id]["error"]  = str(e)


@app.post("/api/generate-homepage")
def start_homepage_generation(req: HomePageRequest, background_tasks: BackgroundTasks):
    """Start AI homepage generation. Returns gen_id for polling."""
    if not req.business_name or not req.business_name.strip():
        raise HTTPException(400, "business_name is required")

    gen_id = str(uuid.uuid4())
    gen_jobs[gen_id] = {
        "status":       "queued",
        "result":       None,
        "error":        None,
        "steps":        {},
        "current_step": "",
        "started_at":   datetime.now().isoformat(),
        "html_path":    None,
    }
    background_tasks.add_task(_run_homepage_pipeline, gen_id, req)
    return {"gen_id": gen_id, "status": "queued"}


@app.get("/api/generate-homepage/{gen_id}")
def get_homepage_status(gen_id: str):
    """Poll generation status. Returns result when done."""
    if gen_id not in gen_jobs:
        raise HTTPException(404, "Generation job not found")
    job = gen_jobs[gen_id]
    base = {
        "gen_id":       gen_id,
        "status":       job["status"],
        "current_step": job.get("current_step", ""),
        "steps":        job.get("steps", {}),
        "started_at":   job.get("started_at", ""),
    }
    if job["status"] == "error":
        return {**base, "error": job["error"]}
    if job["status"] == "done":
        return {**base, "result": job["result"]}
    return base


@app.get("/api/generate-homepage/{gen_id}/download")
def download_generated_homepage(gen_id: str):
    """Download the generated HTML file."""
    if gen_id not in gen_jobs:
        raise HTTPException(404, "Generation job not found")
    job = gen_jobs[gen_id]
    if job["status"] != "done":
        raise HTTPException(400, "Generation not complete yet")
    html_path = job.get("html_path")
    if not html_path or not Path(html_path).exists():
        raise HTTPException(404, "Generated HTML file not found on disk")
    filename = job["result"].get("html_filename", "generated_homepage.html")
    return FileResponse(
        html_path,
        media_type="text/html",
        filename=filename,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/generate-homepage/{gen_id}/preview")
def preview_generated_homepage(gen_id: str):
    """Serve the generated HTML file inline for iframe preview."""
    if gen_id not in gen_jobs:
        raise HTTPException(404, "Generation job not found")
    job = gen_jobs[gen_id]
    if job["status"] != "done":
        raise HTTPException(400, "Generation not complete yet")
    html_path = job.get("html_path")
    if not html_path or not Path(html_path).exists():
        raise HTTPException(404, "Generated HTML file not found on disk")
    content = Path(html_path).read_text(encoding="utf-8", errors="ignore")
    from fastapi.responses import HTMLResponse
    return HTMLResponse(content=content)


# ── Serve static frontend in production ───────────────────────────────────────
frontend_dist = Path(__file__).parent.parent / "frontend" / "dist"
if frontend_dist.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="static")



if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)