"""Enforce append-only inventory_movements ledger via PostgreSQL trigger.

Revision ID: 0002_inventory_movements_trigger
Revises: 0001_initial_schema
Create Date: 2026-12-20 00:05:00.000000
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002_inventory_movements_trigger"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("""
        CREATE OR REPLACE FUNCTION prevent_inventory_movements_mutation()
        RETURNS TRIGGER AS $$
        BEGIN
            RAISE EXCEPTION 'inventory_movements is an append-only ledger: % is forbidden', TG_OP
                USING ERRCODE = '55000';
        END;
        $$ LANGUAGE plpgsql;
        """)
    op.execute("""
        CREATE TRIGGER trg_inventory_movements_append_only
        BEFORE UPDATE OR DELETE ON inventory_movements
        FOR EACH ROW
        EXECUTE FUNCTION prevent_inventory_movements_mutation();
        """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_inventory_movements_append_only ON inventory_movements;")
    op.execute("DROP FUNCTION IF EXISTS prevent_inventory_movements_mutation();")
