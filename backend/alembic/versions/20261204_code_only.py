"""Only code tasks: every task is solved in the editor with automatic tests (code, SQL, web, DevOps files, diagrams).

The other kinds (document, project, on-site) belonged to the courses — handed in and graded by staff — which were
removed in 20261204_practice. Their tasks are deleted (with any sessions on them), and with them the teachers'
reference files (task_files) and the grading criteria (tasks.rubric).

Revision ID: 20261204_codeonly
Revises: 20261204_practice
"""
from alembic import op

revision = "20261204_codeonly"
down_revision = "20261204_practice"
branch_labels = None
depends_on = None

_GONE = "SELECT id FROM tasks WHERE kind <> 'code'"
_SESSIONS = f"SELECT id FROM sessions WHERE task_id IN ({_GONE})"


def upgrade():
    # first the reference files: they point at the tasks deleted below
    op.execute("DROP TABLE IF EXISTS task_files CASCADE")
    op.execute(f"DELETE FROM step_attempts WHERE session_id IN ({_SESSIONS})")
    op.execute(f"DELETE FROM session_steps WHERE session_id IN ({_SESSIONS})")
    op.execute(f"DELETE FROM sessions WHERE task_id IN ({_GONE})")
    op.execute(f"DELETE FROM test_cases WHERE task_id IN ({_GONE})")
    op.execute("DELETE FROM tasks WHERE kind <> 'code'")   # visualizations and diagram uploads go with them (cascade)
    op.execute("ALTER TABLE tasks DROP COLUMN IF EXISTS rubric")


def downgrade():
    raise RuntimeError("20261204_codeonly removes data and cannot be undone; restore the backup instead")
