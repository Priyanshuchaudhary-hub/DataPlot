import pytest
from app.ai.chart_recommender import recommend_chart

def test_recommends_line_chart_for_timeseries():
    columns = ["date", "daily_revenue"]
    rows = [
        {"date": "2024-01-01", "daily_revenue": 100.0},
        {"date": "2024-01-02", "daily_revenue": 150.0},
    ]
    spec = recommend_chart(columns, rows)
    assert spec is not None
    assert spec.type == "line"
    assert spec.x == "date"
    assert spec.y == "daily_revenue"

def test_recommends_bar_chart_for_categories():
    columns = ["product_category", "revenue"]
    rows = [
        {"product_category": "Electronics", "revenue": 5000.0},
        {"product_category": "Furniture", "revenue": 3200.0},
    ]
    spec = recommend_chart(columns, rows)
    assert spec is not None
    assert spec.type == "bar"

def test_recommends_pie_chart_only_when_small_categories():
    columns = ["region", "revenue"]
    rows = [
        {"region": "North", "revenue": 100},
        {"region": "South", "revenue": 200},
        {"region": "East", "revenue": 150},
    ]
    spec = recommend_chart(columns, rows, question="What is the revenue breakdown share by region?")
    assert spec is not None
    assert spec.type == "pie"

def test_recommends_scatter_for_two_numeric():
    columns = ["unit_price", "total_amount"]
    rows = [
        {"unit_price": 50.0, "total_amount": 100.0},
        {"unit_price": 75.0, "total_amount": 150.0},
    ]
    spec = recommend_chart(columns, rows)
    assert spec is not None
    assert spec.type == "scatter"
