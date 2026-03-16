"""
DB MODULE — SQLite Persistence for Audit Snapshots
====================================================
Provides a lightweight SQLite store for audit/snapshot records.
Falls back gracefully if DB is unavailable (in-memory jobs still work).

Table: audits
  audit_id       TEXT PK  — job UUID
  site_name      TEXT     — human-readable site name (from <title> or hostname)
  site_url       TEXT     — original URL or folder path
  slug           TEXT     — URL-safe identifier
  snapshot_path  TEXT     — path to snapshot directory
  zip_path       TEXT     — path to snapshot ZIP
  optimized_path TEXT     — path to optimized snapshot directory (nullable)
  status         TEXT     — pending | running | done | error
  score          INTEGER  — SEO total score (0-100)
  grade          TEXT     — A / B / C / D / F
  created_at     TEXT     — ISO timestamp
  updated_at     TEXT     — ISO timestamp
  metadata       TEXT     — JSON blob (extra fields)
"""

import sqlite3
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Optional

_DB_PATH: Path = Path("seo_auditor.db")


def set_db_path(path: str | Path):
    global _DB_PATH
    _DB_PATH = Path(path)


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(_DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS audits (
    audit_id       TEXT PRIMARY KEY,
    site_name      TEXT,
    site_url       TEXT,
    slug           TEXT,
    snapshot_path  TEXT,
    zip_path       TEXT,
    optimized_path TEXT,
    status         TEXT DEFAULT 'pending',
    score          INTEGER,
    grade          TEXT,
    created_at     TEXT,
    updated_at     TEXT,
    metadata       TEXT
);
CREATE INDEX IF NOT EXISTS idx_audits_status      ON audits(status);
CREATE INDEX IF NOT EXISTS idx_audits_created_at  ON audits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audits_slug        ON audits(slug);
"""


def init_db():
    """Create tables if they don't exist. Call once at startup."""
    try:
        with _connect() as conn:
            conn.executescript(SCHEMA_SQL)
    except Exception as e:
        print(f"[DB] Warning: could not init DB — {e}")


def _now() -> str:
    return datetime.utcnow().isoformat() + "Z"


def slugify(text: str) -> str:
    """Convert a URL or string to a URL-safe slug."""
    for scheme in ("https://", "http://", "file:///", "file://"):
        text = text.replace(scheme, "")
    text = re.sub(r"[^\w\-]", "_", text)
    return text[:60].strip("_") or "snapshot"


def register_audit(
    audit_id: str,
    site_url: str,
    site_name: str,
    snapshot_path: Optional[str] = None,
    zip_path: Optional[str] = None,
    status: str = "done",
    score: Optional[int] = None,
    grade: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> bool:
    """Insert or replace an audit record. Returns True on success."""
    slug = slugify(site_url)
    now = _now()
    try:
        with _connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO audits
                  (audit_id, site_name, site_url, slug,
                   snapshot_path, zip_path, status, score, grade,
                   created_at, updated_at, metadata)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                """,
                (
                    audit_id,
                    site_name,
                    site_url,
                    slug,
                    snapshot_path,
                    zip_path,
                    status,
                    score,
                    grade,
                    now,
                    now,
                    json.dumps(metadata or {}),
                ),
            )
        return True
    except Exception as e:
        print(f"[DB] register_audit error: {e}")
        return False


def update_audit(audit_id: str, **fields) -> bool:
    """Update specific fields of an audit record."""
    if not fields:
        return False
    allowed = {
        "site_name", "site_url", "slug", "snapshot_path", "zip_path",
        "optimized_path", "status", "score", "grade", "metadata",
    }
    updates = {k: v for k, v in fields.items() if k in allowed}
    if not updates:
        return False
    if "metadata" in updates and isinstance(updates["metadata"], dict):
        updates["metadata"] = json.dumps(updates["metadata"])
    updates["updated_at"] = _now()
    set_clause = ", ".join(f"{k}=?" for k in updates)
    values = list(updates.values()) + [audit_id]
    try:
        with _connect() as conn:
            conn.execute(
                f"UPDATE audits SET {set_clause} WHERE audit_id=?", values
            )
        return True
    except Exception as e:
        print(f"[DB] update_audit error: {e}")
        return False


def list_audits(limit: int = 50, search: str = "") -> list[dict]:
    """Return audits ordered by created_at desc. Optional search by site_name/site_url."""
    try:
        with _connect() as conn:
            if search:
                like = f"%{search}%"
                rows = conn.execute(
                    """
                    SELECT audit_id, site_name, site_url, slug,
                           snapshot_path, zip_path, optimized_path,
                           status, score, grade, created_at, updated_at
                    FROM audits
                    WHERE site_name LIKE ? OR site_url LIKE ? OR slug LIKE ?
                    ORDER BY created_at DESC
                    LIMIT ?
                    """,
                    (like, like, like, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT audit_id, site_name, site_url, slug,
                           snapshot_path, zip_path, optimized_path,
                           status, score, grade, created_at, updated_at
                    FROM audits
                    ORDER BY created_at DESC
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"[DB] list_audits error: {e}")
        return []


def get_audit(audit_id: str) -> Optional[dict]:
    """Fetch a single audit record by ID."""
    try:
        with _connect() as conn:
            row = conn.execute(
                "SELECT * FROM audits WHERE audit_id=?", (audit_id,)
            ).fetchone()
        return dict(row) if row else None
    except Exception as e:
        print(f"[DB] get_audit error: {e}")
        return None
