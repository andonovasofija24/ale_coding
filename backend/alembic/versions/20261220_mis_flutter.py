"""Мобилни информациски системи (Dart, Flutter) in, Тимски проект out.

- The elective "Мобилни информациски системи" (3rd year, summer semester) is added for Dart and Flutter tasks. Only in
  a database that already has subjects: a new one gets it from app/data/subjects.py when it is first filled.
- "Тимски проект" (F23L3W021) is removed: a team project is not practised with tasks here. Its tasks, if any, move to
  the DevOps subject (the same languages) instead of losing their subject.

Revision ID: 20261220_mis_flutter
Revises: 20261219_focuslab
"""
import uuid

import sqlalchemy as sa
from alembic import op

revision = "20261220_mis_flutter"
down_revision = "20261219_focuslab"
branch_labels = None
depends_on = None


def upgrade():
    conn = op.get_bind()
    if conn.execute(sa.text("SELECT 1 FROM subjects LIMIT 1")).first() is None:
        return  # a new database: the seed adds every subject
    if conn.execute(sa.text("SELECT 1 FROM subjects WHERE code = 'MIS' OR name = 'Мобилни информациски системи'")).first() is None:
        pos = conn.execute(sa.text("SELECT COALESCE(MAX(position), 0) + 1 FROM subjects")).scalar()
        conn.execute(sa.text(
            "INSERT INTO subjects (id, code, name, name_en, semester, elective, languages, icon, color, description, position) "
            "VALUES (:id, 'MIS', 'Мобилни информациски системи', 'Mobile Information Systems', 6, true, "
            "CAST(:langs AS jsonb), 'tablet-smartphone', '#02569B', '', :pos)"),
            {"id": uuid.uuid4(), "langs": '["flutter", "dart"]', "pos": pos})
    team = conn.execute(sa.text("SELECT id FROM subjects WHERE finki_code = 'F23L3W021' OR name = 'Тимски проект'")).scalars().all()
    devops = conn.execute(sa.text("SELECT id FROM subjects WHERE finki_code = 'F23L3S118'")).scalar()
    for sid in team:
        if devops is not None:
            conn.execute(sa.text("UPDATE tasks SET subject_id = :to WHERE subject_id = :sid"), {"to": devops, "sid": sid})
        conn.execute(sa.text("DELETE FROM subjects WHERE id = :sid"), {"sid": sid})


def downgrade():
    # Тимски проект is not brought back (the admin can add it); the new subject stays if it has tasks.
    op.execute("DELETE FROM subjects WHERE code = 'MIS' AND NOT EXISTS (SELECT 1 FROM tasks WHERE tasks.subject_id = subjects.id)")
