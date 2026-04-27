"""
Integration Test — AI Homepage Generator Module
=================================================
Verifies: POST /api/generate-homepage → poll until done → download HTML

Usage (backend must be running):
    cd "c:\\Aadhi Kabilan\\Projects\\Final Year Project\\module-1\\backend"
    python tests/test_homepage_generator.py
"""

import json
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

BASE = "http://localhost:8000"

PASS = "\033[92m✓\033[0m"
FAIL = "\033[91m✗\033[0m"
INFO = "\033[94mℹ\033[0m"

SAMPLE_REQUEST = {
    "business_name": "Bright Digital Agency",
    "business_type": "Digital Marketing Agency",
    "services": ["SEO Consulting", "Web Design", "Content Marketing"],
    "target_audience": "Small and medium businesses looking to grow online",
    "primary_keyword": "digital marketing agency",
    "secondary_keywords": ["SEO services", "website design", "content strategy"],
    "location": "Austin, TX",
    "tone": "professional",
    "model": "llama3.2:3b",
}


def check(label: str, condition: bool, detail: str = "") -> bool:
    icon = PASS if condition else FAIL
    print(f"  {icon}  {label}" + (f"  —  {detail}" if detail else ""))
    return condition


def http_get(path: str) -> dict:
    with urllib.request.urlopen(f"{BASE}{path}", timeout=10) as r:
        return json.loads(r.read())


def http_post(path: str, body: dict) -> dict:
    data = json.dumps(body).encode()
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read())


def test_health():
    print("\n[1] Health check")
    try:
        data = http_get("/api/health")
        check("Backend reachable", True, f"version {data.get('version')}")
        return True
    except Exception as e:
        check("Backend reachable", False, str(e))
        print("    → Make sure FastAPI is running: uvicorn main:app --reload --port 8000")
        return False


def test_generate_homepage():
    print("\n[2] POST /api/generate-homepage — start generation")
    try:
        resp = http_post("/api/generate-homepage", SAMPLE_REQUEST)
        gen_id = resp.get("gen_id", "")
        status = resp.get("status", "")
        check("Returns gen_id",   bool(gen_id),       gen_id[:12] + "...")
        check("Status is queued", status == "queued", status)
        if not gen_id:
            return False
    except Exception as e:
        check("POST /api/generate-homepage", False, str(e))
        return False

    # Poll until done (max 3 min — LLM can be slow)
    print(f"\n  {INFO}  Polling /api/generate-homepage/{gen_id[:8]}…")
    print(f"  {INFO}  This may take 60–150 seconds depending on your GPU/CPU…")
    result = None
    for attempt in range(90):  # 90 × 2s = 3 min max
        time.sleep(2)
        try:
            poll = http_get(f"/api/generate-homepage/{gen_id}")
            st = poll.get("status", "")
            step = poll.get("current_step", "")
            if attempt % 5 == 0:
                print(f"    →  [{attempt*2}s] status={st} step={step}")
            if st == "done":
                result = poll.get("result", {})
                break
            if st == "error":
                check("Generation completed", False, poll.get("error", "unknown error"))
                return False
        except Exception as poll_err:
            print(f"    ⚠  Poll error: {poll_err}")

    if not result:
        check("Generation completed within timeout", False, "Timed out after 180s")
        return False

    print("\n[3] Verify result payload")
    check("Result has html_filename",    bool(result.get("html_filename")),   result.get("html_filename", ""))
    check("Result has download_url",     bool(result.get("download_url")),    result.get("download_url", ""))
    meta = result.get("metadata", {})
    check("Metadata has title",          bool(meta.get("title")),             meta.get("title", "")[:60])
    check("Metadata has meta_description", bool(meta.get("meta_description")), f"{len(meta.get('meta_description',''))} chars")
    check("Metadata has h1",             bool(meta.get("h1")),                meta.get("h1", "")[:60])
    check("Metadata has keywords",       isinstance(meta.get("keywords"), list) and len(meta.get("keywords", [])) > 0,
          ", ".join(meta.get("keywords", [])[:3]))
    check("Metadata has schema_type",    bool(meta.get("schema_type")),       meta.get("schema_type", ""))

    print("\n[4] GET /api/generate-homepage/{id}/download — download HTML")
    try:
        with urllib.request.urlopen(f"{BASE}/api/generate-homepage/{gen_id}/download", timeout=15) as r:
            html_bytes = r.read()
        html = html_bytes.decode("utf-8", errors="ignore")
        check("Download returns non-empty HTML",     len(html) > 500,              f"{len(html):,} bytes")
        check("Has <!DOCTYPE html>",                 "<!doctype html" in html.lower())
        check("Has <title> tag",                     "<title>" in html.lower())
        check("Has <meta name=\"description\">",     'meta name="description"' in html.lower() or "meta name='description'" in html.lower())
        check("Has JSON-LD structured data",         "application/ld+json" in html)
        check("Has exactly one <h1>",                html.lower().count("<h1") == 1, f"{html.lower().count('<h1')} found")
        check("Has <header> semantic element",       "<header" in html.lower())
        check("Has <footer> semantic element",       "<footer" in html.lower())
        check("Contains business name",              SAMPLE_REQUEST["business_name"] in html)
        check("Contains primary keyword",            SAMPLE_REQUEST["primary_keyword"].lower() in html.lower())

        # Optionally save to disk for manual inspection
        out_path = Path("tests") / "sample_generated_homepage.html"
        out_path.write_text(html, encoding="utf-8")
        print(f"\n  {INFO}  Saved generated HTML to: {out_path}")

    except Exception as e:
        check("Download HTML", False, str(e))
        return False

    return True


if __name__ == "__main__":
    print("=" * 60)
    print("  AI Homepage Generator — Integration Test")
    print("=" * 60)
    print(f"  Target backend: {BASE}")
    print(f"  Business: {SAMPLE_REQUEST['business_name']}")

    results = []
    if not test_health():
        print("\n⛔  Backend not reachable — stopping.")
        sys.exit(1)

    results.append(test_generate_homepage())

    passed = sum(results)
    total = len(results)
    print("\n" + "=" * 60)
    print(f"  Result: {passed}/{total} test groups passed")
    print("=" * 60)
    sys.exit(0 if all(results) else 1)
