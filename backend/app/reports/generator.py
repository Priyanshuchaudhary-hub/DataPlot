import os
import io
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors

def generate_pdf_report(
    title: str,
    dataset_name: str,
    version: int,
    provenance: Dict[str, Any],
    profile_summary: Dict[str, Any],
    query_results: List[Dict[str, Any]],
    forecast_summary: Optional[Dict[str, Any]] = None,
    output_path: Optional[str] = None
) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        output_path or buffer,
        pagesize=letter,
        rightMargin=40,
        leftMargin=40,
        topMargin=40,
        bottomMargin=40
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("TitleStyle", parent=styles["Heading1"], fontSize=22, textColor=colors.HexColor("#065f46"), spaceAfter=10)
    h2_style = ParagraphStyle("H2Style", parent=styles["Heading2"], fontSize=14, textColor=colors.HexColor("#1e293b"), spaceBefore=15, spaceAfter=8)
    body_style = ParagraphStyle("BodyStyle", parent=styles["Normal"], fontSize=9, leading=13, textColor=colors.HexColor("#334155"))
    meta_style = ParagraphStyle("MetaStyle", parent=styles["Italic"], fontSize=8, textColor=colors.HexColor("#64748b"))

    elements = []

    # Title & Header
    elements.append(Paragraph(title, title_style))
    elements.append(Paragraph(f"Dataset: {dataset_name} (v{version}) • Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}", meta_style))
    elements.append(Spacer(1, 15))

    # 1. Data Provenance & Cleaning Log
    elements.append(Paragraph("1. Data Provenance & Lineage", h2_style))
    provenance_data = [
        ["Original File", provenance.get("original_filename", "N/A")],
        ["Current Rows", f"{provenance.get('row_count', 0):,}"],
        ["Cleaning Actions", str(provenance.get("transform_summary", "Original version (untouched)"))]
    ]
    t_prov = Table(provenance_data, colWidths=[130, 400])
    t_prov.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#1e293b")),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("PADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(t_prov)
    elements.append(Spacer(1, 15))

    # 2. Quality & Completeness
    elements.append(Paragraph("2. Data Quality Summary", h2_style))
    q_data = [
        ["Completeness Score", f"{profile_summary.get('completeness_score', 100)}%"],
        ["Duplicate Rows", str(profile_summary.get("duplicate_rows", 0))],
        ["Total Columns", str(profile_summary.get("column_count", 0))]
    ]
    t_q = Table(q_data, colWidths=[130, 400])
    t_q.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("PADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(t_q)
    elements.append(Spacer(1, 15))

    # 3. Key Analytical Queries
    if query_results:
        elements.append(Paragraph("3. Verified Query Results & Insights", h2_style))
        for i, q in enumerate(query_results[:3]):
            elements.append(Paragraph(f"<b>Query {i+1}: {q.get('question', 'Custom Query')}</b>", body_style))
            elements.append(Paragraph(f"<code>{q.get('sql', '')}</code>", meta_style))
            if q.get("explanation"):
                elements.append(Paragraph(f"Insight: {q['explanation']}", body_style))
            elements.append(Spacer(1, 8))

    # 4. Forecast Summary
    if forecast_summary:
        elements.append(Paragraph("4. Time Series Forecast & Model Limitations", h2_style))
        elements.append(Paragraph(f"Target: {forecast_summary.get('target_column')} • Best Model: {forecast_summary.get('best_model')}", body_style))
        for lim in forecast_summary.get("limitations", []):
            elements.append(Paragraph(f"• Limitation: {lim}", meta_style))
        elements.append(Spacer(1, 10))

    # Footer Disclaimer
    elements.append(Spacer(1, 25))
    elements.append(Paragraph(
        "Disclaimer: This report was automatically compiled by DataPilot AI. All metrics derive from verified DuckDB AST-validated queries. Anomaly and forecast scores represent statistical indicators and not guaranteed projections.",
        meta_style
    ))

    doc.build(elements)
    if output_path:
        with open(output_path, "rb") as f:
            return f.read()
    buffer.seek(0)
    return buffer.getvalue()
