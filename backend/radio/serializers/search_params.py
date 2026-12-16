from rest_framework import serializers


class TrackSearchParamsSerializer(serializers.Serializer):
    q = serializers.CharField(
        required=False,
        allow_blank=True,
        min_length=2,
        max_length=100,
        trim_whitespace=True,
    )
    genre_id = serializers.IntegerField(required=False, min_value=1)
    artist_id = serializers.IntegerField(required=False, min_value=1)
    program_id = serializers.IntegerField(required=False, min_value=1)
    station_id = serializers.IntegerField(required=False, min_value=1)
    date_from = serializers.DateField(required=False, input_formats=["%Y-%m-%d"])
    date_to = serializers.DateField(required=False, input_formats=["%Y-%m-%d"])
    page = serializers.IntegerField(required=False, min_value=1)

    def to_internal_value(self, data):
        unknown = set(data.keys()) - set(self.fields)
        if unknown:
            raise serializers.ValidationError(
                {"query": f"Неизвестные параметры: {', '.join(sorted(unknown))}."}
            )
        return super().to_internal_value(data)

    def validate(self, attrs):
        start_date = attrs.get("date_from")
        end_date = attrs.get("date_to")
        if start_date and end_date and start_date > end_date:
            raise serializers.ValidationError(
                {"date_to": "Конечная дата не может быть раньше начальной."}
            )
        search_fields = {
            "q",
            "genre_id",
            "artist_id",
            "program_id",
            "station_id",
            "date_from",
            "date_to",
        }
        if not any(attrs.get(field) not in (None, "") for field in search_fields):
            raise serializers.ValidationError(
                {"query": "Укажите поисковый запрос или хотя бы один фильтр."}
            )
        return attrs
