"""
LLM AGENT — Ollama Interface  (v2)
====================================
Thin wrapper around Ollama's local REST API (http://localhost:11434).
Enhancements:
  - Retry loop (3 attempts, 2s backoff) on transient network errors
  - Prompt length guard: truncates if > MAX_PROMPT_CHARS
  - Verbose mode (DEMO_VERBOSE env var) injects chain-of-thought hint
  - Falls back gracefully with structured message if Ollama is unavailable
"""

import json
import os
import re
import time
import urllib.request
import urllib.error
from typing import Optional

OLLAMA_URL    = "http://localhost:11434/api/generate"
DEFAULT_MODEL = "llama3.2:3b"   # swap to mistral:7b or any installed model

MAX_PROMPT_CHARS = 8000   # increased for multipart prompts (homepage generator etc.)
MAX_RETRIES      = 3
RETRY_DELAY_S    = 2.0

DEMO_VERBOSE = os.getenv("DEMO_VERBOSE", "true").lower() in ("true", "1", "yes")


def _is_ollama_running() -> bool:
    try:
        with urllib.request.urlopen("http://localhost:11434/api/tags", timeout=3) as r:
            return r.status == 200
    except Exception:
        return False


def _truncate_prompt(prompt: str) -> str:
    """Truncate prompt to MAX_PROMPT_CHARS to prevent OOM on small models."""
    if len(prompt) <= MAX_PROMPT_CHARS:
        return prompt
    return prompt[:MAX_PROMPT_CHARS] + "\n[... truncated for length ...]"


def query(
    prompt: str,
    model: str = DEFAULT_MODEL,
    system: str = "",
    verbose_hint: bool = False,
) -> str:
    """
    Send a prompt to the local Ollama instance with retry.
    Returns the generated text, or an error message string.
    """
    prompt = _truncate_prompt(prompt)

    # In DEMO_VERBOSE mode, append a chain-of-thought hint
    if DEMO_VERBOSE and verbose_hint:
        prompt += "\n\nThink step-by-step and be detailed in your reasoning before giving the final answer."

    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "options": {
            "temperature": 0.3
        }
    }
    if system:
        payload["system"] = system

    data = json.dumps(payload).encode("utf-8")

    last_error = ""
    for attempt in range(1, MAX_RETRIES + 1):
        req = urllib.request.Request(
            OLLAMA_URL,
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                return result.get("response", "").strip()
        except urllib.error.URLError as e:
            last_error = f"__OLLAMA_UNAVAILABLE__: {e}"
            if attempt < MAX_RETRIES:
                time.sleep(RETRY_DELAY_S)
        except Exception as e:
            last_error = f"__LLM_ERROR__: {e}"
            break  # non-network errors → don't retry

    return last_error


def _parse_json(raw: str) -> dict:
    """Best-effort JSON extraction from LLM output."""
    if raw.startswith("__"):
        return {"error": raw, "plan": []}
    # Strip markdown code fences
    clean = re.sub(r"```(?:json)?", "", raw).strip().rstrip("`").strip()
    try:
        return json.loads(clean)
    except json.JSONDecodeError:
        pass
    # Try JSON object
    m = re.search(r"\{.*\}", clean, re.DOTALL)
    if m:
        try:
            return json.loads(m.group())
        except Exception:
            pass
    # Try JSON array
    m2 = re.search(r"\[.*\]", clean, re.DOTALL)
    if m2:
        try:
            return json.loads(m2.group())
        except Exception:
            pass
    return {"raw": raw, "plan": []}


def query_json(
    prompt: str,
    model: str = DEFAULT_MODEL,
    system: str = "",
    verbose_hint: bool = False,
) -> dict:
    """
    Like query() but parses the output as JSON.
    Falls back to { "raw": text, "plan": [] }.
    """
    prompt = _truncate_prompt(prompt)

    if DEMO_VERBOSE and verbose_hint:
        prompt += "\n\nThink step-by-step and be detailed in your reasoning before giving the final answer."

    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "format": "json",  # Enforce JSON output from Ollama
        "options": {
            "temperature": 0.3
        }
    }
    if system:
        payload["system"] = system

    data = json.dumps(payload).encode("utf-8")

    last_error = ""
    for attempt in range(1, MAX_RETRIES + 1):
        req = urllib.request.Request(
            OLLAMA_URL,
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                return _parse_json(result.get("response", "").strip())
        except urllib.error.URLError as e:
            last_error = f"__OLLAMA_UNAVAILABLE__: {e}"
            if attempt < MAX_RETRIES:
                time.sleep(RETRY_DELAY_S)
        except Exception as e:
            last_error = f"__LLM_ERROR__: {e}"
            break

    return {"raw": last_error, "plan": [], "error": last_error}

