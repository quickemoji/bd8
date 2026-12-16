from rest_framework import serializers

from ..models import Genre, Program, ProgramEpisode, RadioStation


REPORT_REQUEST_STATUSES = (
    "в обработке",
    "выполнена",
    "отменена",
    "отклонена",
)


class ReportDateRangeSerializer(serializers.Serializer):
    start_date = serializers.DateField(input_formats=["%Y-%m-%d"])
    end_date = serializers.DateField(input_formats=["%Y-%m-%d"])

    def validate(self, attrs):
        if attrs["start_date"] > attrs["end_date"]:
            raise serializers.ValidationError(
                {"end_date": "Конечная дата не может быть раньше начальной."}
            )
        return attrs


class ProgramDateRangeSerializer(ReportDateRangeSerializer):
    program_id = serializers.IntegerField(min_value=1)

    def validate_program_id(self, value):
        if not Program.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Программа не найдена.")
        return value


class RequestsByStatusParamsSerializer(ProgramDateRangeSerializer):
    status = serializers.ChoiceField(choices=REPORT_REQUEST_STATUSES)


class ProgramTracksParamsSerializer(ProgramDateRangeSerializer):
    pass


class TracksByGenreParamsSerializer(serializers.Serializer):
    genre_id = serializers.IntegerField(min_value=1)

    def validate_genre_id(self, value):
        if not Genre.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Жанр не найден.")
        return value


class EpisodeHostsParamsSerializer(serializers.Serializer):
    episode_id = serializers.IntegerField(min_value=1)

    def validate_episode_id(self, value):
        if not ProgramEpisode.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Выпуск не найден.")
        return value


class StationProgramsParamsSerializer(serializers.Serializer):
    radio_station_id = serializers.IntegerField(min_value=1)

    def validate_radio_station_id(self, value):
        if not RadioStation.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Радиостанция не найдена.")
        return value
