"""Добавить информацию о необходимости записи в центр."""

from alembic import op
import sqlalchemy as sa

revision = "ab432ed8c175"
down_revision = "d0dda823c38b"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("centers", sa.Column("appointment_required", sa.Boolean(), nullable=True))


def downgrade():
    op.drop_column("centers", "appointment_required")
