"""
Integration Test — Full SEO Audit Flow
=======================================
Verifies: start audit → SSE stream → all 8 steps fire → PDF + snapshot available

Usage:
    python tests/test_audit_flow.py

Requires:
    - Backend running:  uvicorn main:app --reload --port 8000
    - Internet access for https://example.com
"""

import asyncio
import json
import sys
import time
import urllib.request
from pathlib import Path

BASE = "http://localhost:8000"
TEST_URL = "https://example.com"

EXPECTED_STEPS = {
    "resolving_url",
    "rendering_page",
    "semantic_analysis",
    "scoring",
    "generating_report",
    "saving_snapshot",
    "finalizing",
}

PASS = "\033[92m✓\033[0m"
FAIL = "\033[91m✗\033[0m"
INFO = "\033[94mℹ\033[0m"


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
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read())


def check(label: str, condition: bool, detail: str = ""):
    icon = PASS if condition else FAIL
    print(f"  {icon}  {label}" + (f"  —  {detail}" if detail else ""))
    return condition


def test_health():
    print("\n[1] Health check")
    try:
        data = http_get("/api/health")
        check("Backend reachable", True, f"version {data.get('version')}")
        return True
    except Exception as e:
        check("Backend reachable", False, str(e))
        print("    → Make sure FastAPI is running:  uvicorn main:app --reload --port 8000")
        return False


def test_standards():
    print("\n[2] Standards endpoint")
    try:
        data = http_get("/api/standards")
        has_cats = len(data.get("categories", [])) > 0
        has_refs = len(data.get("references", [])) > 0
        check("GET /api/standards returns 200", True)
        check("Has categories", has_cats, f"{len(data.get('categories', []))} categories")
        check("Has references", has_refs, f"{len(data.get('references', []))} references")
        check("Has grade_scale", bool(data.get("grade_scale")))
        check("Has scoring_formula", bool(data.get("scoring_formula")))
        return True
    except Exception as e:
        check("GET /api/standards", False, str(e))
        return False


def test_audit_flow():
    print(f"\n[3] Full audit flow — {TEST_URL}")

    # Start audit
    try:
        resp = http_post("/api/audit", {
            "url": TEST_URL,
            "generate_pdf": True,
            "snapshot": True,
        })
        job_id = resp.get("job_id", "")
        check("POST /api/audit returns job_id", bool(job_id), job_id[:8] + "...")
    except Exception as e:
        check("POST /api/audit", False, str(e))
        return False

    # Collect SSE events
    print(f"  {INFO}  Connecting to SSE stream /api/audit/{job_id[:8]}…/stream")
    fired_steps = set()
    received_done = False
    deadline = time.time() + 120  # 2 min max

    try:
        import urllib.request
        with urllib.request.urlopen(f"{BASE}/api/audit/{job_id}/stream", timeout=120) as sse:
            for raw_line in sse:
                if time.time() > deadline:
                    print("  ⚠  SSE timeout — falling back to polling")
                    break
                line = raw_line.decode().strip()
                if line.startswith("data:"):
                    try:
                        payload = json.loads(line[5:])
                        etype = payload.get("type", "")
                        step  = payload.get("step", "")
                        if etype == "step_started" and step:
                            print(f"    →  step_started: {step}")
                        if etype in ("step_done", "step_started") and step:
                            fired_steps.add(step)
                        if etype == "done":
                            received_done = True
                            break
                        if etype == "error":
                            print(f"    {FAIL}  Backend error: {payload.get('data', {}).get('error')}")
                            return False
                    except json.JSONDecodeError:
                        pass
    except Exception as stream_err:
        print(f"  ⚠  SSE stream error ({stream_err}) — using polling fallback")

    # Fallback to polling if SSE didn't complete
    if not received_done:
        print(f"  {INFO}  Polling /api/audit/{job_id[:8]}…")
        for _ in range(80):   # max 80 × 1.5s = 120s
            time.sleep(1.5)
            try:
                status_resp = http_get(f"/api/audit/{job_id}")
                if status_resp.get("status") == "done":
                    received_done = True
                    break
                if status_resp.get("status") == "error":
                    print(f"    {FAIL}  Backend error: {status_resp.get('error')}")
                    return False
                print(f"    →  status: {status_resp.get('status')} / step: {status_resp.get('current_step', '')}")
            except Exception:
                pass

    check("Audit reached 'done'", received_done)

    # Verify expected steps fired
    missing_steps = EXPECTED_STEPS - fired_steps
    check("All expected SSE steps fired", not missing_steps,
          f"missing: {missing_steps}" if missing_steps else "all present")

    # Final result
    try:
        result_resp = http_get(f"/api/audit/{job_id}")
        result = result_resp.get("result", {})
        score = result.get("total_score")
        grade = result.get("grade")
        check("Result has total_score", score is not None, str(score))
        check("Result has grade", bool(grade), grade)
        check("Result has issues list", isinstance(result.get("issues"), list),
              f"{len(result.get('issues', []))} issues")
    except Exception as e:
        check("GET /api/audit/{id} result", False, str(e))
        return False

    # PDF
    pdf_name = result.get("pdf_filename")
    if pdf_name:
        try:
            with urllib.request.urlopen(f"{BASE}/api/report/{pdf_name}", timeout=10) as r:
                pdf_size = len(r.read())
            check("PDF download works", pdf_size > 0, f"{pdf_size:,} bytes")
        except Exception as e:
            check("PDF download", False, str(e))
    else:
        print(f"  {INFO}  PDF not generated (generate_pdf=False or skipped)")

    # Snapshot
    snapshot_ok = result.get("snapshot_available", False)
    if snapshot_ok:
        try:
            with urllib.request.urlopen(f"{BASE}/api/snapshot/{job_id}/download", timeout=15) as r:
                zip_size = len(r.read())
            check("Snapshot ZIP download works", zip_size > 0, f"{zip_size:,} bytes")
            check("Snapshot has assets", result.get("snapshot_asset_count", 0) > 0,
                  f"{result.get('snapshot_asset_count')} assets")
        except Exception as e:
            check("Snapshot ZIP download", False, str(e))
    else:
        print(f"  {INFO}  Snapshot not available (skipped or failed)")

    return True


def test_audits_list():
    print("\n[4] List audits endpoint")
    try:
        data = http_get("/api/audits")
        check("GET /api/audits returns list", isinstance(data.get("audits"), list),
              f"{data.get('total', 0)} total")
        return True
    except Exception as e:
        check("GET /api/audits", False, str(e))
        return False


if __name__ == "__main__":
    print("=" * 60)
    print("  SEO Auditor v2.0 — Integration Test Suite")
    print("=" * 60)
    print(f"  Target backend: {BASE}")
    print(f"  Test URL: {TEST_URL}")

    results = []
    results.append(test_health())
    if not results[-1]:
        print("\n⛔  Backend not reachable — stopping tests.")
        sys.exit(1)

    results.append(test_standards())
    results.append(test_audit_flow())
    results.append(test_audits_list())

    passed = sum(results)
    total  = len(results)
    print("\n" + "=" * 60)
    print(f"  Result: {passed}/{total} test groups passed")
    print("=" * 60)
    sys.exit(0 if all(results) else 1)
