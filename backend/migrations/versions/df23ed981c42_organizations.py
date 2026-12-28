"""Организации и владельцы акций."""
from alembic import op
import sqlalchemy as sa

revision = "df23ed981c42"
down_revision = "ab432ed8c175"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("city", sa.String(100)),
        sa.Column("address", sa.String(500)),
        sa.Column("description", sa.Text),
        sa.Column("website_url", sa.String(500)),
        sa.Column("key_hash", sa.String(64), unique=True),
    )
    with op.batch_alter_table("events") as events:
        events.add_column(sa.Column("organization_id", sa.Integer))
        events.create_foreign_key("fk_events_organization", "organizations", ["organization_id"], ["id"])
        events.create_index("ix_events_organization_id", ["organization_id"])


def downgrade():
    with op.batch_alter_table("events") as events:
        events.drop_index("ix_events_organization_id")
        events.drop_constraint("fk_events_organization", type_="foreignkey")
        events.drop_column("organization_id")
    op.drop_table("organizations")
