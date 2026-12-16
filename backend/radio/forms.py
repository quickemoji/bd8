from django import forms
from django.contrib.auth.forms import UserCreationForm


class RegistrationForm(UserCreationForm):
    first_name = forms.CharField(
        label="Имя пользователя",
        max_length=150,
        required=True,
    )

    class Meta(UserCreationForm.Meta):
        fields = ("username", "first_name")
