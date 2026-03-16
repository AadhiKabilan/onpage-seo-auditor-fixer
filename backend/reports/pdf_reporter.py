"""
PDF REPORTER
============
Generates a professional On-Page SEO Audit PDF report using ReportLab.
"""

from datetime import datetime
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    HRFlowable, PageBreak, KeepTogether
)
import unicodedata
import html

import html
import unicodedata

def clean_text(text):
    if not isinstance(text, str):
        return text

    text = unicodedata.normalize("NFKD", text)

    replacements = {
        "\u2011": "-",
        "\u2013": "-",
        "\u2014": "-",
        "\u00A0": " ",
        "\u260e": "Phone:",
        "\u20b9": "Rs",
        "©": "(c)",
        "™": "TM",
        "✓": "OK"
    }

    for k, v in replacements.items():
        text = text.replace(k, v)

    # Escape HTML so ReportLab doesn't parse it
    text = html.escape(text)

    return text

C_PRIMARY  = colors.HexColor("#0F172A")
C_ACCENT   = colors.HexColor("#6366F1")
C_SUCCESS  = colors.HexColor("#10B981")
C_WARNING  = colors.HexColor("#F59E0B")
C_CRITICAL = colors.HexColor("#EF4444")
C_INFO     = colors.HexColor("#3B82F6")
C_LIGHT    = colors.HexColor("#F8FAFC")
C_MID      = colors.HexColor("#E2E8F0")

SEV_COL   = {"critical": C_CRITICAL, "warning": C_WARNING, "info": C_INFO}
GRADE_COL = {"A+": C_SUCCESS, "A": C_SUCCESS, "B": colors.HexColor("#84CC16"),
             "C": C_WARNING, "D": colors.HexColor("#F97316"), "F": C_CRITICAL}


class PDFReporter:
    def __init__(self, output_path: str = "reports/seo_audit.pdf"):
        Path("reports").mkdir(exist_ok=True)
        self.output_path = output_path

    def generate(self, fields: dict, score) -> str:

        fields = self._sanitize(fields)
        score = self._sanitize(score)

        doc = SimpleDocTemplate(
            self.output_path,
            pagesize=A4,
            leftMargin=2*cm,
            rightMargin=2*cm,
            topMargin=2.5*cm,
            bottomMargin=2*cm,
            title="SEO Audit Report",
            author="Agentic AI SEO Auditor"
        )

        styles = self._styles()
        story = []

        story += self._cover(fields, score, styles)
        story.append(PageBreak())

        story += self._summary(score, styles)
        story += self._categories(score, styles)

        story.append(PageBreak())

        story += self._recommendations(score, styles)
        story += self._issues_table(score, styles)

        story.append(PageBreak())

        story += self._reasoning(score, styles)
        story += self._metadata(fields, styles)

        doc.build(
            story,
            onFirstPage=self._header_footer,
            onLaterPages=self._header_footer
        )

        return self.output_path
        

    def _header_footer(self, canvas, doc):
        canvas.saveState()
        w, h = A4
        canvas.setFillColor(C_PRIMARY)
        canvas.rect(0, h-1.2*cm, w, 1.2*cm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont("Helvetica-Bold", 9)
        canvas.drawString(2*cm, h-0.8*cm, "On-Page SEO Audit Report")
        canvas.setFont("Helvetica", 8)
        canvas.drawRightString(w-2*cm, h-0.8*cm, datetime.now().strftime("%d %b %Y"))
        canvas.setFillColor(C_LIGHT)
        canvas.rect(0, 0, w, 0.9*cm, fill=1, stroke=0)
        canvas.setFillColor(colors.grey)
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(2*cm, 0.3*cm, "Agentic AI On-Page SEO Auditor — Module 1")
        canvas.drawRightString(w-2*cm, 0.3*cm, f"Page {doc.page}")
        canvas.restoreState()

    def _cover(self, fields, score, s):
        url = fields.get("url","Unknown")
        grade = score["grade"] if isinstance(score, dict) else score.grade
        total = score["total_score"] if isinstance(score, dict) else score.total_score
        gc = GRADE_COL.get(grade, C_WARNING)
        story = [Spacer(1, 1.2*cm),
                 Paragraph("On-Page SEO Audit Report", s["cover_title"]),
                 Spacer(1, 0.2*cm),
                 HRFlowable(width="100%", thickness=3, color=C_ACCENT),
                 Spacer(1, 0.3*cm),
                 Paragraph("Powered by Agentic AI · Module 1", s["cover_sub"]),
                 Spacer(1, 1.2*cm)]
        # Info table
        info = [[Paragraph("<b>Source</b>", s["th"]),Paragraph(clean_text(str(url))[:90], s["td"])],
                [Paragraph("<b>Date</b>",   s["th"]), Paragraph(datetime.now().strftime("%d %B %Y, %H:%M"), s["td"])],
                [Paragraph("<b>Words</b>",  s["th"]), Paragraph(str(fields.get("word_count","—")), s["td"])],
                [Paragraph("<b>Images</b>", s["th"]), Paragraph(str(len(fields.get("images",[]))), s["td"])]]
        t = Table(info, colWidths=[4*cm, 13*cm])
        t.setStyle(TableStyle([("BACKGROUND",(0,0),(0,-1),C_MID),("GRID",(0,0),(-1,-1),0.4,colors.lightgrey),
            ("ROWBACKGROUNDS",(0,0),(-1,-1),[colors.white,C_LIGHT]),("TOPPADDING",(0,0),(-1,-1),5),
            ("BOTTOMPADDING",(0,0),(-1,-1),5),("LEFTPADDING",(0,0),(-1,-1),8)]))
        story.append(t); story.append(Spacer(1, 0.6*cm))
        # Score display
        sd = [[Paragraph(f'<font size="48" color="{gc.hexval()}"><b>{total}</b></font><br/><font size="14" color="#64748B">/ 100</font>', s["center"]),
               Paragraph(f'<font size="36" color="{gc.hexval()}"><b>{grade}</b></font><br/><font size="11" color="#64748B">SEO Grade</font>', s["center"])]]
        st = Table(sd, colWidths=[8.5*cm, 8.5*cm])
        st = Table(sd, colWidths=[8.5*cm, 8.5*cm], rowHeights=[4*cm])
        st.setStyle(TableStyle([("ALIGN",(0,0),(-1,-1),"CENTER"),("VALIGN",(0,0),(-1,-1),"MIDDLE"),("BOX",(0,0),(-1,-1),2,gc),("BACKGROUND",(0,0),(-1,-1),C_LIGHT),("TOPPADDING",(0,0),(-1,-1),12),("BOTTOMPADDING",(0,0),(-1,-1),12)]))
        story.append(st)
        return story

    def _summary(self, score, s):
        if isinstance(score, dict):
            issues = score["issues"]; total = score["total_score"]; grade = score["grade"]
        else:
            issues = score.issues; total = score.total_score; grade = score.grade
        crit = sum(1 for i in issues if i["severity"]=="critical")
        warn = sum(1 for i in issues if i["severity"]=="warning")
        info = sum(1 for i in issues if i["severity"]=="info")
        story = [Paragraph("Executive Summary", s["section"]),
                 HRFlowable(width="100%", thickness=1.5, color=C_ACCENT), Spacer(1,0.4*cm)]
        rows = [["Metric","Value","Status"],
                ["Total Score", f"{total}/100", grade],
                ["Critical Issues", str(crit), "Immediate fix required" if crit else "None"],
                ["Warnings", str(warn), "Review recommended" if warn else "None"],
                ["Info Items", str(info), "Low priority"],
                ["Total Issues", str(len(issues)), ""]]
        t = Table(rows, colWidths=[6*cm,4*cm,7*cm])
        t.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),C_PRIMARY),("TEXTCOLOR",(0,0),(-1,0),colors.white),
            ("FONTNAME",(0,0),(-1,0),"Helvetica-Bold"),("FONTSIZE",(0,0),(-1,-1),9),
            ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,C_LIGHT]),("GRID",(0,0),(-1,-1),0.3,colors.lightgrey),
            ("TOPPADDING",(0,0),(-1,-1),5),("BOTTOMPADDING",(0,0),(-1,-1),5),("LEFTPADDING",(0,0),(-1,-1),8),
            ("TEXTCOLOR",(1,2),(2,2),C_CRITICAL if crit else C_SUCCESS),("FONTNAME",(2,1),(2,1),"Helvetica-Bold")]))
        story.append(t); story.append(Spacer(1,0.8*cm))
        return story

    def _categories(self, score, s):
        cats = score["category_scores"] if isinstance(score, dict) else score.category_scores
        story = [Paragraph("Category Score Breakdown", s["section"]),
                 HRFlowable(width="100%", thickness=1.5, color=C_ACCENT), Spacer(1,0.4*cm)]
        rows = [["Category","Max","Earned","Score%","Grade","Issues"]]
        for c in sorted(cats, key=lambda x: x["pct"] if isinstance(x,dict) else x.percentage):
            if isinstance(c, dict):
                rows.append([c["name"],str(int(c["max"])),str(round(c["earned"],1)),f'{c["pct"]:.1f}%',c["grade"],str(c["issue_count"])])
            else:
                rows.append([c.name,str(int(c.max_points)),str(round(c.earned_points,1)),f'{c.percentage:.1f}%',c.grade,str(len(c.issues))])
        t = Table(rows, colWidths=[5.5*cm,1.8*cm,2*cm,2.5*cm,1.8*cm,2.4*cm])
        style = [("BACKGROUND",(0,0),(-1,0),C_PRIMARY),("TEXTCOLOR",(0,0),(-1,0),colors.white),
                 ("FONTNAME",(0,0),(-1,0),"Helvetica-Bold"),("FONTSIZE",(0,0),(-1,-1),8.5),
                 ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,C_LIGHT]),("GRID",(0,0),(-1,-1),0.3,colors.lightgrey),
                 ("TOPPADDING",(0,0),(-1,-1),4),("BOTTOMPADDING",(0,0),(-1,-1),4),("LEFTPADDING",(0,0),(-1,-1),6),
                 ("ALIGN",(1,0),(-1,-1),"CENTER")]
        for i, c in enumerate(sorted(cats, key=lambda x: x["pct"] if isinstance(x,dict) else x.percentage), 1):
            g = c["grade"] if isinstance(c,dict) else c.grade
            gc = GRADE_COL.get(g, C_WARNING)
            style += [("TEXTCOLOR",(4,i),(4,i),gc),("FONTNAME",(4,i),(4,i),"Helvetica-Bold")]
        t.setStyle(TableStyle(style)); story.append(t); story.append(Spacer(1,0.8*cm))
        return story

    def _recommendations(self, score, s):
        recs = score["recommendations"] if isinstance(score, dict) else score.recommendations
        story = [Paragraph("Top Priority Recommendations", s["section"]),
                 HRFlowable(width="100%", thickness=1.5, color=C_ACCENT),
                 Spacer(1,0.3*cm),
                 Paragraph("Address these issues first for maximum SEO improvement.", s["normal"]),
                 Spacer(1,0.4*cm)]
        for rec in recs:
            sev = rec["severity"]; sc = SEV_COL.get(sev, C_INFO)
            bg = {"critical":"#FEF2F2","warning":"#FFFBEB","info":"#EFF6FF"}.get(sev,"#F8FAFC")
            block = [[Paragraph(f'<font color="{sc.hexval()}"><b>#{rec["priority"]} [{sev.upper()}] {clean_text(rec["description"])}</b></font>', s["rec_title"])],
                     [Paragraph(f'<b>Evidence:</b> {clean_text(rec["evidence"])}', s["small"])],
                     [Paragraph(f'<b>Recommendation:</b> {clean_text(rec["recommendation"])}', s["small"])],
                     [Paragraph(f'<b>SEO Impact:</b> {rec["seo_impact_score"]}/10  |  Category: {rec["category"]}', s["small"])]]
            bt = Table(block, colWidths=[17*cm])
            bt.setStyle(TableStyle([("BOX",(0,0),(-1,-1),1.5,sc),
                ("BACKGROUND",(0,0),(-1,0),colors.HexColor(bg)),("BACKGROUND",(0,1),(-1,-1),colors.white),
                ("TOPPADDING",(0,0),(-1,-1),5),("BOTTOMPADDING",(0,0),(-1,-1),5),("LEFTPADDING",(0,0),(-1,-1),8)]))
            story.append(KeepTogether([bt, Spacer(1,0.3*cm)]))
        return story

    def _issues_table(self, score, s):
        issues = score["issues"] if isinstance(score, dict) else score.issues
        story = [Spacer(1,0.5*cm), Paragraph("Complete Issue List", s["section"]),
                 HRFlowable(width="100%", thickness=1.5, color=C_ACCENT), Spacer(1,0.3*cm)]
        rows = [["ID","Category","Severity","Description","Impact"]]
        for iss in issues:
            rows.append([iss["issue_id"],clean_text(iss["category"]),iss["severity"].upper(),clean_text(iss["description"]),f'{iss["seo_impact_score"]}/10'])           
            t = Table(rows, colWidths=[1.2*cm,3.5*cm,2.2*cm,8.8*cm,1.8*cm])
        sty = [("BACKGROUND",(0,0),(-1,0),C_PRIMARY),("TEXTCOLOR",(0,0),(-1,0),colors.white),
               ("FONTNAME",(0,0),(-1,0),"Helvetica-Bold"),("FONTSIZE",(0,0),(-1,-1),8),
               ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,C_LIGHT]),("GRID",(0,0),(-1,-1),0.3,colors.lightgrey),
               ("TOPPADDING",(0,0),(-1,-1),4),("BOTTOMPADDING",(0,0),(-1,-1),4),("LEFTPADDING",(0,0),(-1,-1),5)]
        for i, iss in enumerate(issues, 1):
            c = SEV_COL.get(iss["severity"], C_INFO)
            sty += [("TEXTCOLOR",(2,i),(2,i),c),("FONTNAME",(2,i),(2,i),"Helvetica-Bold")]
        t.setStyle(TableStyle(sty)); story.append(t); story.append(Spacer(1,0.5*cm))
        return story

    def _reasoning(self, score, s):
        reasoning = score["validation_reasoning"] if isinstance(score, dict) else score.validation_reasoning
        story = [Paragraph("Scoring Validation & Reasoning", s["section"]),
                 HRFlowable(width="100%", thickness=1.5, color=C_ACCENT), Spacer(1,0.3*cm)]
        for line in reasoning.split("\n"):
            if line.strip():
                story.append(Paragraph(clean_text(line), s["mono"]))
            else:
                story.append(Spacer(1, 0.1*cm))
        return story

    def _metadata(self, fields, s):
        story = [Spacer(1,0.8*cm), Paragraph("Crawled Page Metadata", s["section"]),
                 HRFlowable(width="100%", thickness=1.5, color=C_ACCENT), Spacer(1,0.3*cm)]
        rows = []
        for key in ["title","meta_description","canonical_url","robots_meta","lang_attribute",
                    "viewport_meta","word_count","missing_alt_count","schema_markup","page_speed_hint"]:
            val = fields.get(key,"—")
            if isinstance(val, list): val = ", ".join(str(v) for v in val) or "None"
            rows.append([Paragraph(f"<b>{key.replace('_',' ').title()}</b>", s["small"]),
                        Paragraph(clean_text(str(val))[:200], s["small"])])
        t = Table(rows, colWidths=[5*cm,12*cm])
        t.setStyle(TableStyle([("BACKGROUND",(0,0),(0,-1),C_MID),
            ("ROWBACKGROUNDS",(1,0),(1,-1),[colors.white,C_LIGHT]),
            ("GRID",(0,0),(-1,-1),0.3,colors.lightgrey),
            ("TOPPADDING",(0,0),(-1,-1),4),("BOTTOMPADDING",(0,0),(-1,-1),4),("LEFTPADDING",(0,0),(-1,-1),6)]))
        story.append(t)
        return story

    def _styles(self):
        base = getSampleStyleSheet()
        def p(n, **kw): return ParagraphStyle(n, parent=base["Normal"], **kw)
        return {
            "cover_title": p("ct", fontSize=24, textColor=C_PRIMARY, fontName="Helvetica-Bold", alignment=TA_CENTER, spaceAfter=4),
            "cover_sub":   p("cs", fontSize=11, textColor=colors.grey, alignment=TA_CENTER),
            "section":     p("sec", fontSize=13, textColor=C_PRIMARY, fontName="Helvetica-Bold", spaceBefore=8, spaceAfter=4),
            "normal":      p("n", fontSize=9, leading=13),
            "small":       p("sm", fontSize=8, leading=12),
            "mono":        p("mo", fontSize=8, fontName="Courier", leading=11),
            "th":          p("th", fontSize=9, fontName="Helvetica-Bold", textColor=C_PRIMARY),
            "td":          p("td", fontSize=9),
            "rec_title":   p("rt", fontSize=9, fontName="Helvetica-Bold", leading=13),
            "center":      p("ce", fontSize=14, alignment=TA_CENTER, leading=22),
        }
        
    def _sanitize(self, obj):
        if isinstance(obj, str):
            return clean_text(obj)

        if isinstance(obj, dict):
            return {k: self._sanitize(v) for k, v in obj.items()}

        if isinstance(obj, list):
            return [self._sanitize(v) for v in obj]

        return obj