from django.contrib import admin

from .models import DialogueCache, SantaConversation

admin.site.register(SantaConversation)
admin.site.register(DialogueCache)
