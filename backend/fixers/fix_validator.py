"""
FIX VALIDATOR — Module 3
=========================
Re-runs the SEO detector + scorer on the fixed HTML and returns comparison metrics.
"""

from pathlib import Path
from agents.crawler_agent import CrawlerAgent
from agents.detection_agent import DetectionAgent
from scoring.seo_scorer import SEOScorer


def validate_fix(
    fixed_html: str,
    url: str,
    before_score: int,
    before_issues: list,
) -> dict:
    """
    Re-run detection + scoring on fixed_html and return a comparison dict.
    """
    crawler  = CrawlerAgent()
    detector = DetectionAgent()
    scorer   = SEOScorer()

    fields  = crawler._extract_fields(fixed_html, url=url)
    issues  = detector.detect(fields)
    result  = scorer.score(fields, issues)

    after_score = result.total_score

    # Compute improvement list
    before_severities = {i.get("title", i.get("message", "")): i["severity"] for i in before_issues}
    after_severities  = {i.get("title", i.get("message", "")): i["severity"] for i in issues}
    improvements = []
    for title, sev in before_severities.items():
        if title not in after_severities or after_severities[title] != sev:
            improvements.append(f"Fixed: {title}")

    if not improvements:
        # Fallback: count-based summary
        bc = sum(1 for i in before_issues if i["severity"] == "critical")
        ac = sum(1 for i in issues if i["severity"] == "critical")
        if ac < bc:
            improvements.append(f"Critical issues reduced: {bc} → {ac}")

    return {
        "before_score":  before_score,
        "after_score":   after_score,
        "score_delta":   after_score - before_score,
        "grade":         result.grade,
        "improvements":  improvements,
        "after_issues":  issues[:10],
        "after_counts": {
            "critical": sum(1 for i in issues if i["severity"] == "critical"),
            "warning":  sum(1 for i in issues if i["severity"] == "warning"),
            "info":     sum(1 for i in issues if i["severity"] == "info"),
        },
    }
