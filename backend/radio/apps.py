from django.apps import AppConfig


class RadioConfig(AppConfig):
    name = 'radio'

    def ready(self):
        from . import signals
