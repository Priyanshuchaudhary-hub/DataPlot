import io
import zipfile
import pytest
from app.data_engine.ingestion import validate_and_parse_file
from app.core.errors import ValidationError

def test_rejects_empty_file():
    with pytest.raises(ValidationError, match="empty"):
        validate_and_parse_file("empty.csv", b"")

def test_rejects_fake_extension_xlsx_in_csv():
    # File with .csv extension but containing a ZIP header PK\x03\x04
    fake_csv = b"PK\x03\x04" + b"\x00" * 20
    with pytest.raises(ValidationError, match="ZIP/Excel"):
        validate_and_parse_file("data.csv", fake_csv)

def test_rejects_invalid_extension():
    with pytest.raises(ValidationError, match="Only .csv and .xlsx"):
        validate_and_parse_file("script.py", b"print('hello')")

def test_rejects_macro_enabled_workbook():
    # Construct in-memory zip archive with vbaProject.bin
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("xl/vbaProject.bin", b"evil macro code")
        z.writestr("[Content_Types].xml", b"<xml></xml>")
    with pytest.raises(ValidationError, match="Macro-enabled"):
        validate_and_parse_file("malicious.xlsx", buf.getvalue())

def test_normalizes_dirty_headers():
    csv_bytes = b"Order ID,Customer & Name,2024 Revenue\nORD-1,Alice,100\n"
    df, schema = validate_and_parse_file("test.csv", csv_bytes)
    assert "order_id" in df.columns
    assert "customer_name" in df.columns
    assert "col_2024_revenue" in df.columns
