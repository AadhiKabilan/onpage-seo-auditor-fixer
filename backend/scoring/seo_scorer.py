"""
SEO SCORING SYSTEM
==================
Weighted On-Page SEO score (0–100).

Research basis:
  - Moz On-Page Ranking Factors Study (2021)
  - Backlinko 11.8M Google Results Study (2020)
  - Google Search Quality Evaluator Guidelines (2022)
  - Ahrefs On-Page SEO Checklist

Category weights (total = 100):
  Title Tag           15
  Meta Description    10
  Headings            12
  Content             20
  Images               8
  Links                8
  Technical           17
  Schema               5
  Semantic Relevance   5

Category Importance Multipliers (how harshly issues are penalised per category):
  Critical categories (1.4×): Title Tag, Technical, Content
  High categories    (1.2×): Headings, Meta Description, Semantic Relevance
  Standard categories(1.0×): Links, Images, Schema
"""

from dataclasses import dataclass, field

CATEGORY_WEIGHTS = {
    "Title Tag": 15, "Meta Description": 10, "Headings": 12,
    "Content": 20, "Images": 8, "Links": 8,
    "Technical": 17, "Schema": 5, "Semantic Relevance": 5,
}

# --- NEW: how important each category is for deduction severity ---
CATEGORY_IMPORTANCE = {
    "Title Tag":          1.4,   # Critical — directly affects CTR & rankings
    "Technical":          1.4,   # Critical — crawlability, speed, indexation
    "Content":            1.4,   # Critical — relevance & depth are core signals
    "Headings":           1.2,   # High — structure & keyword placement
    "Meta Description":   1.2,   # High — strong CTR impact
    "Semantic Relevance": 1.2,   # High — topical authority
    "Links":              1.0,   # Standard
    "Images":             1.0,   # Standard
    "Schema":             1.0,   # Standard
}

# --- STRENGTHENED: severity now causes much larger deductions ---
SEV_FACTOR = {
    "critical": 1.0,   # was 1.0  — kept, but base formula now much stronger
    "warning":  0.65,  # was 0.5  — bumped up
    "info":     0.25,  # was 0.15 — bumped up
}

# --- NEW: deduction base fraction of the category's max points per issue ---
# Old code used 0.6 × (impact/10) which gave tiny hits.
# New formula uses a steeper base so real problems genuinely hurt.
DEDUCTION_BASE = 0.75   # fraction of max_points that a score-10 critical issue can remove


@dataclass
class CategoryScore:
    name: str
    max_points: float
    earned_points: float
    issues: list = field(default_factory=list)

    @property
    def percentage(self): return (self.earned_points / self.max_points * 100) if self.max_points else 0

    @property
    def grade(self): return _grade(self.percentage)


@dataclass
class SEOScore:
    total_score: float
    grade: str
    category_scores: list
    issues: list
    validation_reasoning: str
    recommendations: list
    score_breakdown: dict
    bonuses: list


class SEOScorer:
    def score(self, fields: dict, issues: list) -> SEOScore:
        cats = {n: CategoryScore(n, p, float(p)) for n, p in CATEGORY_WEIGHTS.items()}

        for iss in issues:
            cat = iss.get("category")
            if cat not in cats:
                continue

            impact     = iss.get("seo_impact_score", 5)          # 1–10
            sev        = iss.get("severity", "info")
            importance = CATEGORY_IMPORTANCE.get(cat, 1.0)        # NEW: category multiplier

            # Deduction formula (strengthened):
            #   base        = DEDUCTION_BASE × max_points         (max possible hit per perfect-10 critical issue)
            #   scaled      × (impact / 10)                       (scale by how impactful this specific issue is)
            #   scaled      × SEV_FACTOR[sev]                     (scale by severity)
            #   scaled      × importance                          (scale by how critical the category is)
            deduct = (
                DEDUCTION_BASE
                * cats[cat].max_points
                * (impact / 10)
                * SEV_FACTOR[sev]
                * importance
            )

            cats[cat].earned_points = max(0, cats[cat].earned_points - deduct)
            cats[cat].issues.append(iss)

        total = sum(c.earned_points for c in cats.values())

        # Bonuses kept but made modest — a bad site shouldn't be rescued by OG tags
        bonuses = []
        if fields.get("schema_markup"):
            total = min(100, total + 1.0); bonuses.append("Structured data present (+1.0 pts)")
        if fields.get("open_graph", {}).get("title"):
            total = min(100, total + 0.5); bonuses.append("Open Graph tags present (+0.5 pts)")
        if fields.get("canonical_url"):
            total = min(100, total + 0.5); bonuses.append("Canonical URL set (+0.5 pts)")
        if fields.get("lang_attribute"):
            total = min(100, total + 0.3); bonuses.append("Language attribute set (+0.3 pts)")

        total = round(total, 1)
        grade = _grade(total)
        reasoning = _reasoning(total, grade, cats, issues, bonuses)

        recs = sorted(
            issues,
            key=lambda i: ({"critical": 0, "warning": 1, "info": 2}[i["severity"]], -i["seo_impact_score"])
        )
        recs = [{"priority": i + 1, **r} for i, r in enumerate(recs[:6])]

        breakdown = {
            n: {
                "earned": round(c.earned_points, 2),
                "max": c.max_points,
                "pct": round(c.percentage, 1),
                "grade": c.grade,
                "importance_multiplier": CATEGORY_IMPORTANCE.get(n, 1.0),
            }
            for n, c in cats.items()
        }

        return SEOScore(
            total_score=total, grade=grade,
            category_scores=[
                {
                    "name": c.name, "max": c.max_points, "earned": round(c.earned_points, 2),
                    "pct": round(c.percentage, 1), "grade": c.grade, "issue_count": len(c.issues),
                    "importance": CATEGORY_IMPORTANCE.get(c.name, 1.0),
                }
                for c in cats.values()
            ],
            issues=issues, validation_reasoning=reasoning,
            recommendations=recs, score_breakdown=breakdown, bonuses=bonuses
        )


def _grade(s):
    if s >= 90: return "A+"
    if s >= 80: return "A"
    if s >= 70: return "B"
    if s >= 60: return "C"
    if s >= 50: return "D"
    return "F"


def _reasoning(total, grade, cats, issues, bonuses):
    crit = sum(1 for i in issues if i["severity"] == "critical")
    warn = sum(1 for i in issues if i["severity"] == "warning")
    info = sum(1 for i in issues if i["severity"] == "info")
    lines = [
        f"Overall SEO Score: {total}/100 (Grade: {grade})",
        "",
        "Scoring Methodology:",
        "Based on Moz On-Page Ranking Factors, Backlinko 11.8M-result study,",
        "Google Search Quality Evaluator Guidelines, and Ahrefs On-Page SEO checklist.",
        "",
        f"Issue Summary: {crit} critical | {warn} warnings | {info} info",
        "",
        "Category Importance Multipliers:",
        "  Critical (1.4×): Title Tag, Technical, Content",
        "  High     (1.2×): Headings, Meta Description, Semantic Relevance",
        "  Standard (1.0×): Links, Images, Schema",
        "",
        "Category Breakdown:"
    ]
    for c in sorted(cats.values(), key=lambda x: x.percentage):
        imp = CATEGORY_IMPORTANCE.get(c.name, 1.0)
        lines.append(f"  {c.name:<22} {c.percentage:5.1f}%  Grade: {c.grade}  Importance: {imp}×")
    if bonuses:
        lines.append("\nBonuses Applied:")
        for b in bonuses:
            lines.append(f"  + {b}")
    lines.append("\nGrade Scale: A+(90-100) A(80-89) B(70-79) C(60-69) D(50-59) F(<50)")
    return "\n".join(lines)