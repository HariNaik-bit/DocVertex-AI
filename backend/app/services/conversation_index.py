"""Owner-scoped history queries shared by the workspace views."""

from datetime import datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, literal_column, select, tuple_

from app.models import Conversation, Message


def cursor_values(cursor):
    try:
        stamp, identifier = cursor.split("~", 1)
        timestamp = datetime.fromisoformat(stamp)
        if timestamp.tzinfo is None:
            raise ValueError
        return timestamp, UUID(identifier)
    except (ValueError, OverflowError):
        raise HTTPException(422, "Invalid chat history cursor.") from None


def matching_conversations(owner, query, dialect):
    if dialect == "postgresql":
        config = literal_column("'simple'::regconfig")
        phrase = func.plainto_tsquery(config, query)
        title = func.to_tsvector(config, Conversation.title).bool_op("@@")(phrase)
        message = func.to_tsvector(config, Message.content).bool_op("@@")(phrase)
    else:
        title = Conversation.title.icontains(query, autoescape=True)
        message = Message.content.icontains(query, autoescape=True)
    return select(Conversation.id).where(Conversation.owner_id == owner, title).union(
        select(Message.conversation_id).join(Conversation, Conversation.id == Message.conversation_id)
        .where(Conversation.owner_id == owner, message)
    )


def conversation_page(db, owner, view, query, limit, cursor):
    statement = select(Conversation).where(Conversation.owner_id == owner)
    statement = statement.where(Conversation.archived_at.is_not(None) if view == "archived"
                                else Conversation.archived_at.is_(None))
    if view in {"recent", "pinned"}:
        statement = statement.where(Conversation.pinned.is_(view == "pinned"))
    if query.strip():
        statement = statement.where(Conversation.id.in_(matching_conversations(
            owner, query.strip(), db.get_bind().dialect.name)))
    if cursor:
        stamp, identifier = cursor_values(cursor)
        statement = statement.where(tuple_(Conversation.updated_at, Conversation.id) < (stamp, identifier))
    rows = db.scalars(statement.order_by(Conversation.updated_at.desc(), Conversation.id.desc()).limit(limit + 1)).all()
    items = rows[:limit]
    return {
        "items": items,
        "next_cursor": (f"{items[-1].updated_at.isoformat()}~{items[-1].id}" if len(rows) > limit else None),
    }
