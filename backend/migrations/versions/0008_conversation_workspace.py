"""Add conversation organization and indexed full-text search."""

from alembic import op
import sqlalchemy as sa

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("conversations", sa.Column("pinned", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("conversations", sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True))
    activity = ["owner_id", "updated_at", "id"]
    op.create_index("ix_conversations_owner_activity", "conversations", activity)
    op.create_index("ix_conversations_owner_active_pinned", "conversations",
                    ["owner_id", "pinned", "updated_at", "id"],
                    postgresql_where=sa.text("archived_at IS NULL"))
    op.create_index("ix_conversations_owner_archived", "conversations", activity,
                    postgresql_where=sa.text("archived_at IS NOT NULL"))
    op.create_index("ix_conversations_title_search", "conversations",
                    [sa.text("to_tsvector('simple'::regconfig, title)")], postgresql_using="gin")
    op.create_index("ix_messages_content_search", "messages",
                    [sa.text("to_tsvector('simple'::regconfig, content)")], postgresql_using="gin")


def downgrade():
    op.drop_index("ix_messages_content_search", table_name="messages")
    for name in ("title_search", "owner_archived", "owner_active_pinned", "owner_activity"):
        op.drop_index("ix_conversations_" + name, table_name="conversations")
    op.drop_column("conversations", "archived_at")
    op.drop_column("conversations", "pinned")
