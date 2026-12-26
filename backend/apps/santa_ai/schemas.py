"""Pydantic schemas for strict AI input/output validation."""
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

GuidanceMode = Literal["normal", "extra", "beginner"]
DialogueType = Literal["title", "intro", "hint", "encouragement", "victory", "campaignVictory", "question"]
MoodType = Literal["warm", "worried", "encouraging", "thinking", "happy", "celebrating"]


class ProgressSnapshot(BaseModel):
    turn: int = Field(default=0, ge=0, le=100000)
    echo_count: int = Field(default=0, ge=0, le=50)
    melody_progress: int = Field(default=0, ge=0, le=10)
    attempts: int = Field(default=1, ge=1, le=1000)
    rewinds: int = Field(default=0, ge=0, le=1000)
    mistakes: int = Field(default=0, ge=0, le=1000)
    time_spent_seconds: int = Field(default=0, ge=0, le=86400)
    gates_open: dict[str, bool] = Field(default_factory=dict)
    plates_active: dict[str, bool] = Field(default_factory=dict)
    switches_latched: dict[str, bool] = Field(default_factory=dict)
    player_position: Optional[dict[str, int]] = None
    recent_moves: list[str] = Field(default_factory=list, max_length=20)
    recent_mistakes: list[str] = Field(default_factory=list, max_length=10)


class SantaDialogueRequest(BaseModel):
    session_id: Optional[str] = None
    level_id: str = Field(default="first-echo", max_length=64)
    type: DialogueType = "intro"
    progress_tag: str = Field(default="", max_length=64)
    question: str = Field(default="", max_length=400)
    guidance_mode: GuidanceMode = "normal"
    progress: ProgressSnapshot = Field(default_factory=ProgressSnapshot)

    @field_validator("question", mode="before")
    @classmethod
    def sanitize_question(cls, value):
        if value is None:
            return ""
        text = str(value).strip()
        return text[:400]


class ToolCallRecord(BaseModel):
    tool: str
    output: dict


class SantaDialogueResponse(BaseModel):
    text: str = Field(..., min_length=4, max_length=600)
    mood: MoodType = "warm"
    provider: str = "script-fallback"
    is_live_ai: bool = False
    cached: bool = False
    guidance_level: GuidanceMode = "normal"
    suggested_mode: Optional[GuidanceMode] = None
    tools_used: list[str] = Field(default_factory=list)
    voice_clip_key: str = ""
    disclaimer: str = "Santa can only read game state and suggest ideas."


class HintRequest(BaseModel):
    session_id: Optional[str] = None
    level_id: str = Field(default="first-echo", max_length=64)
    guidance_mode: GuidanceMode = "normal"
    progress: ProgressSnapshot = Field(default_factory=ProgressSnapshot)


class VoiceRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=400)
    clip_key: str = Field(default="", max_length=128)
    mood: MoodType = "warm"
