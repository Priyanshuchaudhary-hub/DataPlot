import json
import logging
from datetime import datetime, timezone
from app.workers.celery_app import celery_app
from app.core.database import SyncSessionLocal
from app.models.models import Job, Dataset, DatasetVersion, Report
from app.data_engine.storage import get_storage_provider
from app.data_engine.ingestion import IngestionPipeline
from app.data_engine.profiling import ProfileEngine
from app.data_engine.cleaning import CleaningPipeline
from app.ml.forecasting import Forecaster
from app.ml.anomaly import AnomalyDetector
from app.reports.generator import ReportGenerator

logger = logging.getLogger("datapilot.tasks")

@celery_app.task(bind=True, name="datapilot.process_dataset_upload")
def process_dataset_upload(self, job_id: str, dataset_id: str, version_id: str, original_filename: str, sheet_name: str = None):
    with SyncSessionLocal() as session:
        job = session.query(Job).filter(Job.id == job_id).first()
        if not job:
            return
        try:
            job.status = "running"
            session.commit()

            version = session.query(DatasetVersion).filter(DatasetVersion.id == version_id).first()
            if not version:
                raise ValueError(f"Version {version_id} not found")

            storage = get_storage_provider()
            file_bytes = storage.download_bytes(version.source_file_key)

            df, issues = IngestionPipeline.ingest_from_bytes(file_bytes, original_filename, sheet_name=sheet_name)
            parquet_key = f"datasets/{dataset_id}/v{version.version_number}.parquet"
            storage.save_df_as_parquet(df, parquet_key)

            profile = ProfileEngine.generate_profile(df, name=original_filename)

            version.parquet_file_key = parquet_key
            version.row_count = len(df)
            version.column_count = len(df.columns)
            version.schema_json = {col: str(dtype) for col, dtype in df.dtypes.items()}
            version.profile_json = profile
            version.status = "ready"

            dataset = session.query(Dataset).filter(Dataset.id == dataset_id).first()
            if dataset:
                dataset.current_version_id = version.id

            job.status = "succeeded"
            job.result_json = {"status": "ready", "rows": len(df), "columns": len(df.columns)}
            session.commit()
        except Exception as exc:
            logger.exception("Error in process_dataset_upload")
            job.status = "failed"
            job.error_message = str(exc)
            session.commit()
            raise exc

@celery_app.task(bind=True, name="datapilot.apply_cleaning_operations")
def apply_cleaning_operations(self, job_id: str, dataset_id: str, target_version_id: str, operations: list):
    with SyncSessionLocal() as session:
        job = session.query(Job).filter(Job.id == job_id).first()
        if not job:
            return
        try:
            job.status = "running"
            session.commit()

            target_version = session.query(DatasetVersion).filter(DatasetVersion.id == target_version_id).first()
            if not target_version:
                raise ValueError("Target version not found")

            # Load previous version
            source_version = session.query(DatasetVersion).filter(
                DatasetVersion.dataset_id == dataset_id,
                DatasetVersion.version_number == target_version.version_number - 1
            ).first()

            storage = get_storage_provider()
            df = storage.load_parquet_as_df(source_version.parquet_file_key)
            cleaned_df, report = CleaningPipeline.apply_cleaning(df, operations)

            parquet_key = f"datasets/{dataset_id}/v{target_version.version_number}.parquet"
            storage.save_df_as_parquet(cleaned_df, parquet_key)

            profile = ProfileEngine.generate_profile(cleaned_df, name=f"v{target_version.version_number}")

            target_version.parquet_file_key = parquet_key
            target_version.row_count = len(cleaned_df)
            target_version.column_count = len(cleaned_df.columns)
            target_version.schema_json = {col: str(dtype) for col, dtype in cleaned_df.dtypes.items()}
            target_version.profile_json = profile
            target_version.status = "ready"

            dataset = session.query(Dataset).filter(Dataset.id == dataset_id).first()
            if dataset:
                dataset.current_version_id = target_version.id

            job.status = "succeeded"
            job.result_json = {"report": report, "rows": len(cleaned_df), "columns": len(cleaned_df.columns)}
            session.commit()
        except Exception as exc:
            logger.exception("Error in apply_cleaning_operations")
            job.status = "failed"
            job.error_message = str(exc)
            session.commit()
            raise exc

@celery_app.task(bind=True, name="datapilot.run_forecasting_task")
def run_forecasting_task(self, job_id: str, dataset_id: str, version_id: str, time_col: str, target_col: str, horizon: int, model_type: str = "auto"):
    with SyncSessionLocal() as session:
        job = session.query(Job).filter(Job.id == job_id).first()
        if not job:
            return
        try:
            job.status = "running"
            session.commit()

            version = session.query(DatasetVersion).filter(DatasetVersion.id == version_id).first()
            storage = get_storage_provider()
            df = storage.load_parquet_as_df(version.parquet_file_key)

            forecaster = Forecaster(df=df, time_col=time_col, target_col=target_col)
            result = forecaster.forecast(horizon=horizon, model_type=model_type)

            job.status = "succeeded"
            job.result_json = result
            session.commit()
        except Exception as exc:
            logger.exception("Error in run_forecasting_task")
            job.status = "failed"
            job.error_message = str(exc)
            session.commit()
            raise exc

@celery_app.task(bind=True, name="datapilot.run_anomaly_detection_task")
def run_anomaly_detection_task(self, job_id: str, dataset_id: str, version_id: str, method: str, columns: list, contamination: float = 0.05):
    with SyncSessionLocal() as session:
        job = session.query(Job).filter(Job.id == job_id).first()
        if not job:
            return
        try:
            job.status = "running"
            session.commit()

            version = session.query(DatasetVersion).filter(DatasetVersion.id == version_id).first()
            storage = get_storage_provider()
            df = storage.load_parquet_as_df(version.parquet_file_key)

            detector = AnomalyDetector(df=df, columns=columns)
            result = detector.detect(method=method, contamination=contamination)

            job.status = "succeeded"
            job.result_json = result
            session.commit()
        except Exception as exc:
            logger.exception("Error in run_anomaly_detection_task")
            job.status = "failed"
            job.error_message = str(exc)
            session.commit()
            raise exc

@celery_app.task(bind=True, name="datapilot.generate_report_task")
def generate_report_task(self, job_id: str, report_id: str, dataset_id: str, version_id: str, report_format: str, title: str):
    with SyncSessionLocal() as session:
        job = session.query(Job).filter(Job.id == job_id).first()
        if not job:
            return
        try:
            job.status = "running"
            session.commit()

            report = session.query(Report).filter(Report.id == report_id).first()
            version = session.query(DatasetVersion).filter(DatasetVersion.id == version_id).first()
            storage = get_storage_provider()
            df = storage.load_parquet_as_df(version.parquet_file_key)

            storage_key = f"reports/{report_id}.{report_format}"
            if report_format == "pdf":
                pdf_bytes = ReportGenerator.generate_pdf(df, title=title, profile=version.profile_json)
                storage.save_bytes(pdf_bytes, storage_key)
            elif report_format == "csv":
                csv_bytes = ReportGenerator.generate_csv(df)
                storage.save_bytes(csv_bytes, storage_key)
            else:
                raise ValueError(f"Unsupported report format: {report_format}")

            report.file_key = storage_key
            report.status = "ready"
            job.status = "succeeded"
            job.result_json = {"file_key": storage_key, "format": report_format}
            session.commit()
        except Exception as exc:
            logger.exception("Error in generate_report_task")
            job.status = "failed"
            job.error_message = str(exc)
            session.commit()
            raise exc
