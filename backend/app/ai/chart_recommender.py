from typing import List, Dict, Any, Optional
from app.schemas.analytics import ChartSpec

def recommend_chart(
    columns: List[str],
    rows: List[Dict[str, Any]],
    question: Optional[str] = None
) -> Optional[ChartSpec]:
    """
    Infers the optimal chart type (bar, line, pie, scatter, histogram, table)
    from query column types and row cardinality.
    """
    if not rows or len(columns) < 2:
        return None

    row_count = len(rows)
    q_lower = (question or "").lower()

    # Detect date / time columns
    date_cols = [c for c in columns if any(k in c.lower() for k in ["date", "time", "day", "month", "year"])]
    # Detect numeric values
    sample_row = rows[0]
    num_cols = [c for c in columns if isinstance(sample_row.get(c), (int, float))]
    cat_cols = [c for c in columns if c not in num_cols and c not in date_cols]

    # Rule 1: Time series -> Line Chart
    if date_cols and num_cols:
        return ChartSpec(
            type="line",
            x=date_cols[0],
            y=num_cols[0],
            title=f"{num_cols[0].replace('_', ' ').title()} Over Time"
        )

    # Rule 2: Low-cardinality categorical breakdown with sum -> Pie Chart (only <= 6 categories)
    if cat_cols and num_cols and row_count <= 6 and ("share" in q_lower or "percentage" in q_lower or "breakdown" in q_lower):
        return ChartSpec(
            type="pie",
            x=cat_cols[0],
            y=num_cols[0],
            title=f"{num_cols[0].replace('_', ' ').title()} by {cat_cols[0].replace('_', ' ').title()}"
        )

    # Rule 3: Two numeric columns without categorical -> Scatter Plot
    if len(num_cols) >= 2 and not cat_cols:
        return ChartSpec(
            type="scatter",
            x=num_cols[0],
            y=num_cols[1],
            title=f"{num_cols[1].replace('_', ' ').title()} vs {num_cols[0].replace('_', ' ').title()}"
        )

    # Rule 4: Categorical vs Numeric -> Bar Chart
    if cat_cols and num_cols:
        x_col = cat_cols[0]
        y_col = num_cols[0]
        return ChartSpec(
            type="bar",
            x=x_col,
            y=y_col,
            title=f"{y_col.replace('_', ' ').title()} by {x_col.replace('_', ' ').title()}"
        )

    # Fallback: if more than 2 columns and at least 1 numeric
    if len(columns) >= 2 and num_cols:
        x_col = columns[0]
        y_col = num_cols[0] if num_cols[0] != x_col else (num_cols[1] if len(num_cols) > 1 else num_cols[0])
        return ChartSpec(
            type="bar",
            x=x_col,
            y=y_col,
            title=f"{y_col.replace('_', ' ').title()} by {x_col.replace('_', ' ').title()}"
        )

    return None
