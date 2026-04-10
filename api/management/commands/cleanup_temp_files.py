from django.core.management.base import BaseCommand
from api.views_rebuilt import cleanup_old_files


class Command(BaseCommand):
    help = 'Remove temporary files older than specified age'

    def add_arguments(self, parser):
        parser.add_argument(
            '--max-age',
            type=int,
            default=3600,
            help='Maximum age in seconds (default: 3600 = 1 hour)'
        )

    def handle(self, *args, **options):
        max_age = options['max_age']
        removed = cleanup_old_files(max_age_seconds=max_age)
        self.stdout.write(
            self.style.SUCCESS(f'Removed {removed} old temporary files')
        )
