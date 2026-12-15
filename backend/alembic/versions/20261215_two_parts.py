"""The semester in two parts, one per колоквиум: weeks 1–6 and 7–12, each with its own first and last day (the
колоквиумска недела between them is not a week of the plan, and its dates move from year to year).

subjects.start_date stays the first day of part 1; new: part1_end, part2_start, part2_end. Subjects that had a start
date get the usual calendar: part 1 = 6 weeks, a week of колоквиуми, part 2 = 6 weeks (week 1 starting on the
Monday of the start date's week, or the next Monday when the start is a Wednesday-Sunday).

Revision ID: 20261215_twoparts
Revises: 20261207_testviznote
"""
import sqlalchemy as sa
from alembic import op

revision = "20261215_twoparts"
down_revision = "20261207_testviznote"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("subjects", sa.Column("part1_end", sa.Date(), nullable=True))
    op.add_column("subjects", sa.Column("part2_start", sa.Date(), nullable=True))
    op.add_column("subjects", sa.Column("part2_end", sa.Date(), nullable=True))
    anchor = ("(CASE WHEN extract(isodow FROM start_date) <= 2 THEN start_date - (extract(isodow FROM start_date)::int - 1)"
              " ELSE start_date + (8 - extract(isodow FROM start_date)::int) END)")
    op.execute(f"UPDATE subjects SET part1_end = {anchor} + 39, part2_start = {anchor} + 49, part2_end = {anchor} + 88 "
               "WHERE start_date IS NOT NULL")


def downgrade():
    op.drop_column("subjects", "part2_end")
    op.drop_column("subjects", "part2_start")
    op.drop_column("subjects", "part1_end")
