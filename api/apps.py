import atexit
import logging
import os
import sys

from django.apps import AppConfig
from django.conf import settings


logger = logging.getLogger(__name__)


class ApiConfig(AppConfig):
    name = 'api'
    scheduler = None
    scheduler_warning_emitted = False

    def ready(self):
        """Initialize the cleanup scheduler when the app is ready"""
        if ApiConfig.scheduler is not None:
            return

        if not getattr(settings, "ENABLE_CLEANUP_SCHEDULER", True):
            return

        if self._is_runserver_reloader_parent():
            return

        try:
            from apscheduler.schedulers.background import BackgroundScheduler
        except ModuleNotFoundError as exc:
            if exc.name != "apscheduler":
                raise
            self._log_scheduler_warning()
            return

        from api.views_rebuilt import cleanup_old_files

        scheduler = BackgroundScheduler()
        scheduler.add_job(
            cleanup_old_files,
            'interval',
            hours=getattr(settings, "CLEANUP_SCHEDULE_HOURS", 1),
            kwargs={"max_age_seconds": getattr(settings, "TEMP_FILE_MAX_AGE", 3600)},
            id='cleanup_temp_files',
            name='Cleanup old temporary files',
            replace_existing=True
        )
        scheduler.start()
        ApiConfig.scheduler = scheduler

        # Shutdown scheduler on exit
        atexit.register(self._shutdown_scheduler)

    @staticmethod
    def _is_runserver_reloader_parent():
        return "runserver" in sys.argv and os.environ.get("RUN_MAIN") != "true"

    @classmethod
    def _log_scheduler_warning(cls):
        if cls.scheduler_warning_emitted:
            return

        logger.warning(
            "APScheduler is not installed; periodic cleanup is disabled. "
            "Old temp files are still cleaned during uploads and via the cleanup_temp_files command."
        )
        cls.scheduler_warning_emitted = True

    @classmethod
    def _shutdown_scheduler(cls):
        if cls.scheduler and cls.scheduler.running:
            cls.scheduler.shutdown()
