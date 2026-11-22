import io
import os
import re
import zipfile
from typing import Tuple, Dict, Any, List, Optional
import pandas as pd
from app.core.config import settings
from app.core.errors import ValidationError

def normalize_column_name(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", str(name)).strip("_").lower()
    if not cleaned or cleaned[0].isdigit():
        cleaned = f"col_{cleaned}"
    return cleaned

def detect_csv_encoding_and_delimiter(raw_bytes: bytes) -> Tuple[str, str]:
    sample = raw_bytes[:65536]
    encodings = ["utf-8", "utf-8-sig", "latin1", "cp1252", "iso-8859-1"]
    decoded_text = None
    detected_encoding = "utf-8"

    for enc in encodings:
        try:
            decoded_text = sample.decode(enc)
            detected_encoding = enc
            break
        except UnicodeDecodeError:
            continue

    if not decoded_text:
        raise ValidationError("Unsupported file encoding. Could not decode CSV.")

    first_line = decoded_text.splitlines()[0] if decoded_text.splitlines() else ""
    delimiters = [",", "\t", ";", "|"]
    counts = {d: first_line.count(d) for d in delimiters}
    detected_delimiter = max(counts, key=counts.get)
    if counts[detected_delimiter] == 0:
        detected_delimiter = ","

    return detected_encoding, detected_delimiter

def validate_and_parse_file(
    filename: str,
    raw_bytes: bytes,
    sheet_name: Optional[str] = None
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    # Size check
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise ValidationError(f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_MB} MB.")

    if len(raw_bytes) == 0:
        raise ValidationError("Uploaded file is empty.")

    ext = os.path.splitext(filename)[1].lower()
    if ext not in [".csv", ".xlsx"]:
        raise ValidationError("Invalid file type. Only .csv and .xlsx files are supported.")

    df: Optional[pd.DataFrame] = None

    if ext == ".csv":
        # Check magic bytes for fake xlsx or zip
        if raw_bytes.startswith(b"PK\x03\x04"):
            raise ValidationError("File has .csv extension but contains a ZIP/Excel archive.")

        encoding, delimiter = detect_csv_encoding_and_delimiter(raw_bytes)
        try:
            df = pd.read_csv(
                io.BytesIO(raw_bytes),
                encoding=encoding,
                sep=delimiter,
                nrows=settings.MAX_ROWS + 1
            )
        except Exception as e:
            raise ValidationError(f"Failed to parse CSV file: {str(e)}")

    elif ext == ".xlsx":
        # Magic bytes check for ZIP (Office Open XML format)
        if not raw_bytes.startswith(b"PK\x03\x04"):
            raise ValidationError("Invalid Excel file: missing ZIP header signature.")

        # Zip bomb prevention: check decompressed total size
        try:
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as z:
                total_uncompressed = sum(info.file_size for info in z.infolist())
                if total_uncompressed > 200 * 1024 * 1024: # 200MB threshold
                    raise ValidationError("Potential decompression bomb detected in XLSX file.")
                # Check for macro sheets (.xlsm disguised as .xlsx)
                for name in z.namelist():
                    if "vbaproject.bin" in name.lower() or name.lower().endswith(".vba"):
                        raise ValidationError("Macro-enabled Excel workbooks (.xlsm) are not permitted.")
        except zipfile.BadZipFile:
            raise ValidationError("Malformed Excel archive.")

        try:
            # openpyxl with data_only=True ensures formulas are never executed, only cached results read
            excel_file = pd.ExcelFile(io.BytesIO(raw_bytes), engine="openpyxl")
            sheets = excel_file.sheet_names
            target_sheet = sheet_name if (sheet_name and sheet_name in sheets) else sheets[0]
            df = pd.read_excel(
                excel_file,
                sheet_name=target_sheet,
                nrows=settings.MAX_ROWS + 1,
                engine="openpyxl"
            )
        except Exception as e:
            raise ValidationError(f"Failed to parse Excel workbook: {str(e)}")

    if df is None or df.empty:
        raise ValidationError("The spreadsheet contains no data rows.")

    if len(df) > settings.MAX_ROWS:
        raise ValidationError(f"Dataset exceeds row limit of {settings.MAX_ROWS:,} rows.")

    if len(df.columns) > settings.MAX_COLUMNS:
        raise ValidationError(f"Dataset exceeds column limit of {settings.MAX_COLUMNS} columns.")

    # Header validation: check duplicates and normalize
    raw_columns = list(df.columns)
    normalized_columns = []
    col_mapping = {}
    seen = set()

    for col in raw_columns:
        norm = normalize_column_name(str(col))
        if norm in seen:
            # Suffix if collision
            i = 1
            while f"{norm}_{i}" in seen:
                i += 1
            norm = f"{norm}_{i}"
        seen.add(norm)
        normalized_columns.append(norm)
        col_mapping[str(col)] = norm

    df.columns = normalized_columns

    schema_json = {
        "columns": normalized_columns,
        "original_names": raw_columns,
        "mapping": col_mapping,
        "dtypes": {col: str(df[col].dtype) for col in df.columns}
    }

    return df, schema_json
