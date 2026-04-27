"""
SEO OPTIMIZER AGENT — Multi-Agent LLM Reasoning Pipeline  (v2)
================================================================
Four sequential reasoning agents that transform raw SEO audit data into
a structured, actionable optimization plan.

Agents:
  1. IssueInterpreter    — identifies root causes from SEO issues
  2. PriorityPlanner     — ranks issues by impact + urgency (with numeric score)
  3. OptimizationGenerator — writes concrete fix suggestions
  4. StrategyPlanner     — assembles the final structured plan

Enhancements v2:
  - Priority Planner returns explicit priority (High/Medium/Low) + impact_score (0-100)
  - DEMO_VERBOSE mode: each agent emits intermediate reasoning steps
  - Per-agent outcome summaries with sample items (first 5)
  - Retry and token/length guard via updated llm_agent
"""

from __future__ import annotations
import os
import time
from typing import Callable, Optional
from agents import llm_agent

DEMO_VERBOSE = os.getenv("DEMO_VERBOSE", "true").lower() in ("true", "1", "yes")


# ── Prompt Templates ──────────────────────────────────────────────────────────

_INTERPRETER_SYSTEM = (
    "You are an expert SEO analyst. Read the audit data and identify ROOT CAUSES "
    "of poor SEO performance. Be concise and technical. "
    + ("Think step-by-step and explain your reasoning for each root cause. " if DEMO_VERBOSE else "")
    + "Respond in plain text."
)

_INTERPRETER_PROMPT = """SEO Audit Data:
URL: {url}
Score: {score}/100 | Grade: {grade}
Title: {title}
Meta Description: {meta_desc}
H1 Tags: {h1_tags}
Word Count: {word_count}
Missing Alt Text: {missing_alt}
Issues ({issue_count} total):
{issues_list}

Identify the 3-5 most critical root causes of the poor SEO performance.
For each root cause, explain:
1. What is broken
2. Why it matters for SEO ranking
3. How severe it is (critical/high/medium/low)

Focus on causes, not symptoms."""


_PLANNER_SYSTEM = (
    "You are an SEO priority strategist. Given root cause analysis, rank fixes "
    "by SEO impact. You MUST include priority (High/Medium/Low) and impact_score (0-100) for each item. "
    "Output a ranked JSON array. Respond ONLY with JSON."
)

_PLANNER_PROMPT = """Root Cause Analysis:
{root_causes}

Current SEO Issues:
{issues_list}

Return a JSON array of objects ranked by priority (1=highest). Each object MUST have:
- priority_rank (number: 1 = highest priority)
- priority (string: EXACTLY one of "High", "Medium", "Low")
- impact_score (integer 0-100: estimated SEO impact if fixed)
- issue (string: what is broken)
- reason (string: why fixing this will improve ranking)
- impact (string: high/medium/low — same as priority)
- category (string: e.g. "On-page", "Technical", "Content", "Schema")
- effort (string: "Low", "Medium", "High" — how hard to implement)

Example:
[{{"priority_rank": 1, "priority": "High", "impact_score": 85, "issue": "Missing title tag", "reason": "Title tags are the #1 on-page ranking signal", "impact": "high", "category": "On-page", "effort": "Low"}}]

Return ONLY valid JSON array, no explanation."""


_OPTIMIZER_SYSTEM = (
    "You are an expert on-page SEO copywriter and technical SEO engineer. "
    "Generate specific, actionable fixes and improved content. Be concrete and specific."
)

_OPTIMIZER_PROMPT = """Page Info:
URL: {url}
Current Title: {title}
Current Meta Description: {meta_desc}
H1 Tags: {h1_tags}
H2 Tags: {h2_tags}
Word Count: {word_count}
Content Snippet: {snippet}
Identified Issues: {issues_list}

For each of these issues, provide:
1. An optimized title tag (50-60 chars)
2. An optimized meta description (150-160 chars)  
3. A suggested primary H1
4. 3 keyword suggestions relevant to this page
5. Whether schema markup should be added (and what type)
6. A brief content improvement suggestion
7. An alt text template for images

Return as JSON:
{{
  "title": "...",
  "meta_description": "...",
  "h1": "...",
  "keywords": ["...", "...", "..."],
  "schema_type": "...",
  "content_suggestion": "...",
  "alt_text_template": "..."
}}
Return ONLY valid JSON."""


_STRATEGY_SYSTEM = (
    "You are an SEO project manager. Compile a clear, actionable SEO optimization plan "
    "with estimated score improvements per fix."
)

_STRATEGY_PROMPT = """Based on this analysis:

Priority Ranked Issues: {priority_plan}
Optimization Suggestions: {optimizations}

Create a structured implementation plan. Return as JSON:
{{
  "executive_summary": "...",
  "estimated_score_improvement": "...",
  "top_quick_wins": ["...", "...", "..."],
  "plan": [
    {{
      "priority": 1,
      "title": "Fix title tag",
      "action": "Replace current title with optimized version",
      "suggestion": "New Title Here",
      "effort": "Low",
      "impact": "High",
      "priority_label": "High",
      "impact_score": 85,
      "category": "On-page",
      "reason": "Title tags are the #1 on-page ranking signal"
    }}
  ]
}}
Return ONLY valid JSON."""


# ── Agent Orchestrator ────────────────────────────────────────────────────────

class SEOOptimizerAgent:
    """
    Orchestrates 4 reasoning agents to produce an optimization plan.

    on_step(step_name: str, status: 'running'|'done', data: dict) — optional callback
    """

    def __init__(self, model: str = llm_agent.DEFAULT_MODEL, llm_provider=None, llm_mode: str = "offline"):
        self.model = model
        self.llm = llm_provider or llm_agent
        self.llm_mode = llm_mode

    def run(
        self,
        audit_result: dict,
        on_step: Optional[Callable] = None,
    ) -> dict:
        """
        Run the 4-agent pipeline on audit_result.
        Returns a dict with keys: root_causes, priority_list, optimizations, plan, summary
        """
        fields = audit_result.get("fields", {})
        issues = audit_result.get("issues", [])
        url    = audit_result.get("url", "unknown")
        score  = audit_result.get("total_score", 0)
        grade  = audit_result.get("grade", "F")

        issues_list = "\n".join(
            f"  [{i['severity'].upper()}] {i.get('title', i.get('message', ''))}"
            for i in issues[:15]
        )

        def _step(name: str, status: str, data: dict = {}):
            if on_step:
                on_step(name, status, data)

        import concurrent.futures

        def run_agent1_and_2():
            # ── Agent 1: Issue Interpreter ────────────────────────────────────────
            _step("issue_interpreter", "running", {
                "description": "Analyzing audit data to identify root causes of poor SEO performance",
                "substep": "Reading issues and extracting patterns…"
            })
            prompt1 = _INTERPRETER_PROMPT.format(
                url=url, score=score, grade=grade,
                title=fields.get("title", "MISSING"),
                meta_desc=fields.get("meta_description", "MISSING"),
                h1_tags=", ".join(fields.get("h1_tags", [])) or "MISSING",
                word_count=fields.get("word_count", 0),
                missing_alt=fields.get("missing_alt_count", 0),
                issue_count=len(issues),
                issues_list=issues_list,
            )
            root_causes = self.llm.query(
                prompt1, model=self.model,
                system=_INTERPRETER_SYSTEM,
                verbose_hint=DEMO_VERBOSE,
            )

            rc_lines = [l.strip() for l in root_causes.split("\n") if l.strip()]
            rc_sample = rc_lines[:5]

            _step("issue_interpreter", "done", {
                "output":      root_causes[:400],
                "sample_items": rc_sample,
                "item_count":  len(rc_lines),
            })

            # ── Agent 2: Priority Planner ─────────────────────────────────────────
            _step("priority_planner", "running", {
                "description": "Ranking all issues by SEO impact and effort to fix",
                "substep": "Computing impact scores and prioritization matrix…"
            })
            prompt2 = _PLANNER_PROMPT.format(
                root_causes=root_causes[:800],
                issues_list=issues_list,
            )
            priority_data = self.llm.query_json(
                prompt2, model=self.model,
                system=_PLANNER_SYSTEM,
                verbose_hint=False,   # JSON only — no CoT
            )

            priority_list = (
                priority_data if isinstance(priority_data, list)
                else priority_data.get("plan", priority_data.get("issues", []))
            )
            if not isinstance(priority_list, list):
                priority_list = []

            # Ensure required fields exist and normalise priority label
            for item in priority_list:
                if "priority" not in item or item["priority"] not in ("High", "Medium", "Low"):
                    impact = str(item.get("impact", "")).lower()
                    item["priority"] = (
                        "High" if impact == "high"
                        else "Medium" if impact == "medium"
                        else "Low"
                    )
                if "impact_score" not in item:
                    item["impact_score"] = (
                        85 if item["priority"] == "High"
                        else 55 if item["priority"] == "Medium"
                        else 25
                    )

            _step("priority_planner", "done", {
                "count": len(priority_list),
                "sample_items": priority_list[:5],
                "high_count":   sum(1 for i in priority_list if i.get("priority") == "High"),
                "medium_count": sum(1 for i in priority_list if i.get("priority") == "Medium"),
                "low_count":    sum(1 for i in priority_list if i.get("priority") == "Low"),
            })

            return root_causes, priority_list

        def run_agent3():
            # ── Agent 3: Optimization Generator ──────────────────────────────────
            _step("optimization_generator", "running", {
                "description": "Generating optimized title, meta description, H1, keywords, and schema",
                "substep": "Writing SEO-optimized content suggestions…"
            })
            h2_preview = ", ".join(fields.get("h2_tags", [])[:3]) or "none"
            snippet    = (fields.get("meta_description") or
                          " ".join(str(fields.get("word_count", "")).split()[:50]))
            prompt3 = _OPTIMIZER_PROMPT.format(
                url=url,
                title=fields.get("title", "MISSING"),
                meta_desc=fields.get("meta_description", "MISSING"),
                h1_tags=", ".join(fields.get("h1_tags", [])) or "MISSING",
                h2_tags=h2_preview,
                word_count=fields.get("word_count", 0),
                snippet=snippet[:300],
                issues_list=issues_list[:600],
            )
            optimizations = self.llm.query_json(
                prompt3, model=self.model,
                system=_OPTIMIZER_SYSTEM,
                verbose_hint=False,
            )

            opt_keys = [k for k in optimizations if k not in ("error", "raw", "plan")]
            _step("optimization_generator", "done", {
                "keys":           opt_keys,
                "sample_items":   [f"{k}: {str(v)[:80]}" for k, v in optimizations.items() if k not in ("error", "raw")][:5],
                "title":          optimizations.get("title", ""),
                "meta_description": optimizations.get("meta_description", ""),
                "schema_type":    optimizations.get("schema_type", ""),
            })
            return optimizations

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            future_opt = executor.submit(run_agent3)
            future_int_plan = executor.submit(run_agent1_and_2)
            
            optimizations = future_opt.result()
            root_causes, priority_list = future_int_plan.result()

        # ── Agent 4: Strategy Planner ─────────────────────────────────────────
        _step("strategy_planner", "running", {
            "description": "Assembling final prioritized implementation plan from all agent outputs",
            "substep": "Combining root causes, priorities and optimizations into action items…"
        })
        import json as _json
        prompt4 = _STRATEGY_PROMPT.format(
            priority_plan=_json.dumps(priority_list[:5], ensure_ascii=False),
            optimizations=_json.dumps(optimizations, ensure_ascii=False),
        )
        strategy   = self.llm.query_json(
            prompt4, model=self.model,
            system=_STRATEGY_SYSTEM,
            verbose_hint=DEMO_VERBOSE,
        )
        plan_items = strategy.get("plan", [])

        # Merge optimization suggestions into plan items where possible
        for item in plan_items:
            if not item.get("suggestion"):
                t = item.get("title", "").lower()
                if "title" in t and optimizations.get("title"):
                    item["suggestion"] = optimizations["title"]
                elif "meta" in t and optimizations.get("meta_description"):
                    item["suggestion"] = optimizations["meta_description"]
                elif "h1" in t and optimizations.get("h1"):
                    item["suggestion"] = optimizations["h1"]
                elif "schema" in t and optimizations.get("schema_type"):
                    item["suggestion"] = f"Add {optimizations['schema_type']} schema markup"

            # Ensure priority fields from priority_list are carried into plan
            if not item.get("priority_label") and priority_list:
                matched = next(
                    (p for p in priority_list
                     if str(p.get("priority_rank", "")) == str(item.get("priority", ""))),
                    None
                )
                if matched:
                    item["priority_label"] = matched.get("priority", "Medium")
                    item["impact_score"]   = matched.get("impact_score", 50)

        _step("strategy_planner", "done", {
            "plan_items":       len(plan_items),
            "sample_items":     [
                f"#{i.get('priority', idx+1)}: {i.get('title', '')} [{i.get('priority_label', '')}]"
                for idx, i in enumerate(plan_items[:5])
            ],
            "executive_summary": strategy.get("executive_summary", "")[:200],
            "top_quick_wins":    strategy.get("top_quick_wins", [])[:3],
        })

        return {
            "root_causes":          root_causes,
            "priority_list":        priority_list,
            "optimizations":        optimizations,
            "plan":                 plan_items,
            "executive_summary":    strategy.get("executive_summary", ""),
            "estimated_improvement": strategy.get("estimated_score_improvement", ""),
            "top_quick_wins":       strategy.get("top_quick_wins", []),
            "model_used":           self.model,
        }
