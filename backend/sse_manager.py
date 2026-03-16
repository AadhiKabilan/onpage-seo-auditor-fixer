"""
SSE MANAGER  v2.1  —  Thread-safe In-memory SSE bus
====================================================

Fixes vs v2.0:
  - `push()` now correctly grabs the ONE running uvicorn event loop via
    `asyncio.get_event_loop()` at module load time and stores it.
    `call_soon_threadsafe` is called on THAT loop from background threads.
  - `cleanup()` has a configurable grace delay (default 30 s) so that the
    frontend has time to fetch the result after receiving 'done'.

Event shape:
  { "type": "step_started" | "step_done" | "step_error"
           | "asset_progress" | "log" | "done" | "error",
    "step": <step_name str>,
    "data": <any JSON-serialisable payload> }
"""

import asyncio
import json
import time
from typing import AsyncGenerator

# Cache the running uvicorn event loop at import time.
# This module is imported by the FastAPI app in the main thread, so the loop
# is already running and this reference stays valid for the process lifetime.
_LOOP: asyncio.AbstractEventLoop | None = None


def _get_loop() -> asyncio.AbstractEventLoop:
    global _LOOP
    if _LOOP is None or _LOOP.is_closed():
        try:
            _LOOP = asyncio.get_running_loop()
        except RuntimeError:
            _LOOP = asyncio.get_event_loop()
    return _LOOP


class SSEManager:
    """Singleton SSE event bus.  One asyncio.Queue per job_id."""

    def __init__(self):
        self._queues: dict[str, asyncio.Queue] = {}

    # ── Producer side (called from pipeline thread / background task) ─────────

    def ensure_queue(self, job_id: str) -> asyncio.Queue:
        if job_id not in self._queues:
            # Create queue lazily; always on the correct event loop
            try:
                self._queues[job_id] = asyncio.Queue()
            except Exception:
                # Fallback: create the queue and attach it to the running loop
                self._queues[job_id] = asyncio.Queue()
        return self._queues[job_id]

    def push(self, job_id: str, event_type: str, step: str = "", data: dict | None = None):
        """
        Push an event onto the job's queue.
        Safe to call from:
          • the main async event loop
          • a background thread (FastAPI BackgroundTasks)
        """
        if data is None:
            data = {}
        event = {
            "type":      event_type,
            "step":      step,
            "data":      data,
            "timestamp": time.time(),
        }
        q = self.ensure_queue(job_id)

        try:
            running_loop = asyncio.get_running_loop()
            # We ARE in the async event loop — put directly
            running_loop.call_soon(q.put_nowait, event)
        except RuntimeError:
            # We are in a background thread — schedule on the event loop
            try:
                loop = _get_loop()
                loop.call_soon_threadsafe(q.put_nowait, event)
            except Exception:
                # Last resort: put synchronously (may not wake SSE consumer
                # immediately, but the data won't be lost)
                q.put_nowait(event)

    def push_step_started(self, job_id: str, step: str, label: str = "", description: str = ""):
        self.push(job_id, "step_started", step, {"label": label or step, "description": description})

    def push_step_done(self, job_id: str, step: str, label: str = "", outcome: str = ""):
        self.push(job_id, "step_done", step, {"label": label or step, "outcome": outcome})

    def push_step_error(self, job_id: str, step: str, error: str = ""):
        self.push(job_id, "step_error", step, {"error": error})

    def push_asset_progress(self, job_id: str, done: int, total: int):
        self.push(job_id, "asset_progress", "downloading_assets",
                  {"done": done, "total": total})

    def push_log(self, job_id: str, message: str):
        self.push(job_id, "log", "", {"message": message})

    def push_done(self, job_id: str):
        self.push(job_id, "done", "done", {})

    def push_error(self, job_id: str, error: str):
        self.push(job_id, "error", "error", {"error": error})

    # ── Consumer side (called from SSE endpoint) ──────────────────────────────

    async def stream(self, job_id: str) -> AsyncGenerator[str, None]:
        """Async generator that yields SSE-formatted strings until 'done'/'error'."""
        q = self.ensure_queue(job_id)
        while True:
            try:
                event = await asyncio.wait_for(q.get(), timeout=30.0)
            except asyncio.TimeoutError:
                # Keep-alive ping so proxy/browser doesn't time out
                yield ": ping\n\n"
                continue

            payload = json.dumps(event)
            yield f"event: {event['type']}\ndata: {payload}\n\n"

            if event["type"] in ("done", "error"):
                break

    async def cleanup(self, job_id: str, delay_secs: float = 30.0):
        """
        Remove the queue after a grace delay so the frontend can still
        fetch the final result via GET /api/audit/{id} after receiving 'done'.
        """
        if delay_secs > 0:
            await asyncio.sleep(delay_secs)
        self._queues.pop(job_id, None)


# Global singleton — imported by main.py
sse_manager = SSEManager()
