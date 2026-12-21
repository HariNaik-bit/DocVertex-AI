from datetime import datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StringConstraints, field_serializer, model_validator

from app.schemas.workspace import Citation, DocumentInfo


class ConversationInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    created_at: datetime
    updated_at: datetime
    pinned: bool = False
    archived_at: datetime | None = None

    @field_serializer("created_at", "updated_at", "archived_at", when_used="json")
    def utc_timestamp(self, value: datetime | None):
        if value is None:
            return None
        return value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)


class ConversationPage(BaseModel):
    items: list[ConversationInfo]
    next_cursor: str | None = None


class UpdateConversation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)] | None = None
    pinned: StrictBool | None = None
    archived: StrictBool | None = None

    @model_validator(mode="after")
    def require_changes(self):
        if not self.model_fields_set or any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Provide at least one non-null conversation change.")
        return self


class SavedMessage(BaseModel):
    id: UUID
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime
    response_ms: float | None
    document_ids: list[UUID]
    citations: list[Citation] = Field(default_factory=list)
    assessment: dict = Field(default_factory=dict)


class Dashboard(BaseModel):
    document_count: int
    conversation_count: int
    question_count: int
    chunk_count: int
    recent_documents: list[DocumentInfo]
    recent_conversations: list[ConversationInfo]
