"""
HUGGING FACE AGENT — Online LLM Interface (SDK-based)
========================================================
Drop-in replacement that routes requests to the
Hugging Face Inference API using the official `openai` Python SDK.

Public API:
  query(prompt, model, system, verbose_hint, image_url=None) -> str
  query_json(prompt, model, system, verbose_hint, image_url=None) -> dict

Key design:
  - Uses `openai` pip package (pip install openai)
  - API key loaded from HF_TOKEN env var OR hugging face key.txt
  - Compatible with Hugging Face message routing.
  - Supports optional image_url parameter for multimodal inputs.
"""

import json
import os
import re
import time
from pathlib import Path
from typing import Optional, Union

try:
    from openai import OpenAI as _OpenAIClient
    _SDK_AVAILABLE = True
except ImportError:
    _SDK_AVAILABLE = False
    _OpenAIClient = None   # will raise a clear error at call time


# ── Configuration ──────────────────────────────────────────────────────────────

DEFAULT_MODEL = "google/gemma-4-31B-it:fastest"
FALLBACK_MODELS = [
    "google/gemma-4-31B-it:fastest",
    "meta-llama/Llama-3.2-11B-Vision-Instruct"
]

MAX_PROMPT_CHARS = 8000
MAX_RETRIES      = 3
RETRY_DELAY_S    = 5.0

DEMO_VERBOSE = os.getenv("DEMO_VERBOSE", "true").lower() in ("true", "1", "yes")


# ── API key loading ────────────────────────────────────────────────────────────

def _load_api_key() -> str:
    """
    Load Hugging Face API key from:
    1. HF_TOKEN environment variable
    2. hugging face key.txt
    Returns empty string if not found.
    """
    key = os.getenv("HF_TOKEN", "")
    if key:
        return key

    # Search multiple candidate paths
    candidates = [
        Path(__file__).parent.parent.parent / "hugging face key.txt",   # module-1/
        Path(__file__).parent.parent / "hugging face key.txt",          # backend/
        Path("hugging face key.txt"),                                    # cwd
    ]
    for key_path in candidates:
        if key_path.exists():
            try:
                for line in key_path.read_text(encoding="utf-8").splitlines():
                    line = line.strip()
                    if line and not line.startswith("#"):
                        return line
            except Exception:
                pass

    return ""


# ── Helpers ────────────────────────────────────────────────────────────────────

def _truncate_prompt(prompt: str) -> str:
    if len(prompt) <= MAX_PROMPT_CHARS:
        return prompt
    return prompt[:MAX_PROMPT_CHARS] + "\n[... truncated for length ...]"


def _parse_json(raw: str) -> dict:
    """Best-effort JSON extraction from LLM output."""
    if raw.startswith("__"):
        return {"error": raw, "plan": []}
    clean = re.sub(r"```(?:json)?", "", raw).strip().rstrip("`").strip()
    try:
        return json.loads(clean)
    except json.JSONDecodeError:
        pass
    m = re.search(r"\{.*\}", clean, re.DOTALL)
    if m:
        try:
            return json.loads(m.group())
        except Exception:
            pass
    m2 = re.search(r"\[.*\]", clean, re.DOTALL)
    if m2:
        try:
            return json.loads(m2.group())
        except Exception:
            pass
    return {"raw": raw, "plan": []}


def _build_messages(prompt: str, system: str, image_url: Optional[str] = None) -> list:
    """
    Build the messages list. Supports multimodal injection if image_url is provided.
    """
    messages = []
    if system:
        messages.append({"role": "system", "content": system})

    if image_url:
        messages.append({
            "role": "user",
            "content": [
                {"type": "text", "text": prompt},
                {
                    "type": "image_url",
                    "image_url": {
                        "url": image_url,
                    },
                },
            ],
        })
    else:
        messages.append({"role": "user", "content": prompt})
        
    return messages


def _call_sdk(prompt: str, model: str, system: str, image_url: Optional[str] = None) -> str:
    """
    Make one chat call via the hugging face router.
    Returns the assistant's text content.
    """
    if not _SDK_AVAILABLE:
        raise RuntimeError(
            "openai SDK not installed. Run: pip install openai"
        )

    api_key = _load_api_key()
    if not api_key:
        return "__HF_NO_KEY__: No API key found in HF_TOKEN env var or hugging face key.txt"

    messages = _build_messages(prompt, system, image_url)

    try:
        client = _OpenAIClient(
            base_url="https://router.huggingface.co/v1",
            api_key=api_key
        )
        # Configure High Timeout for slow LLMs
        response = client.chat.completions.create(
            model=model, 
            messages=messages,
            timeout=120.0
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        # Any error — re-raise so callers can handle/retry
        raise


# ── Public API ─────────────────────────────────────────────────────────────────

def query(
    prompt: str,
    model: str = DEFAULT_MODEL,
    system: str = "",
    verbose_hint: bool = False,
    image_url: Optional[str] = None,
) -> str:
    """
    Send a prompt to Hugging Face Inference API.
    Returns generated text or error string.
    """
    prompt = _truncate_prompt(prompt)
    if DEMO_VERBOSE and verbose_hint:
        prompt += "\n\nThink step-by-step and be detailed in your reasoning before giving the final answer."

    last_error = ""
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            return _call_sdk(prompt, model, system, image_url)
        except Exception as e:
            err_str = str(e)
            last_error = f"__HF_ERROR__: {err_str}"
            # Retry on 429 / 5xx / timeouts
            if any(term in err_str for term in ("429", "500", "502", "503", "timeout", "timed out")):
                if attempt < MAX_RETRIES:
                    time.sleep(RETRY_DELAY_S * attempt)
                    continue
            break

    return last_error


def query_json(
    prompt: str,
    model: str = DEFAULT_MODEL,
    system: str = "",
    verbose_hint: bool = False,
    image_url: Optional[str] = None,
) -> dict:
    """
    Like query() but parses output as JSON.
    """
    prompt = _truncate_prompt(prompt)
    if DEMO_VERBOSE and verbose_hint:
        prompt += "\n\nThink step-by-step and be detailed in your reasoning before giving the final answer."

    last_error = ""
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            raw = _call_sdk(prompt, model, system, image_url)
            return _parse_json(raw)
        except Exception as e:
            err_str = str(e)
            last_error = f"__HF_ERROR__: {err_str}"
            if any(term in err_str for term in ("429", "500", "502", "503", "timeout", "timed out")):
                if attempt < MAX_RETRIES:
                    time.sleep(RETRY_DELAY_S * attempt)
                    continue
            break

    return {"raw": last_error, "plan": [], "error": last_error}
