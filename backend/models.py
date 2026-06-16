from sqlalchemy import Table, Column, Integer, String, Text, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from backend.database.base import Base

# Junction table for many-to-many relationship between Problems and Patterns
problem_pattern_association = Table(
    'problem_pattern',
    Base.metadata,
    Column('problem_id', String(100), ForeignKey('problem.id', ondelete="CASCADE"), primary_key=True),
    Column('pattern_id', String(100), ForeignKey('pattern.id', ondelete="CASCADE"), primary_key=True)
)

class Problem(Base):
    __tablename__ = "problem"

    id = Column(String(100), primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    type = Column(String(50), nullable=False)  # 'dsa' or 'system_design'
    difficulty = Column(String(50), nullable=False)  # 'easy', 'medium', 'hard'
    solution_markdown = Column(Text, nullable=True)
    mermaid_code = Column(Text, nullable=True)
    excalidraw_json = Column(Text, nullable=True)  # Stringified Excalidraw JSON
    visited = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Many-to-many relationship to Pattern
    patterns = relationship("Pattern", secondary=problem_pattern_association, back_populates="problems")

class Pattern(Base):
    __tablename__ = "pattern"

    id = Column(String(100), primary_key=True, index=True)
    name = Column(String(255), nullable=False, unique=True)
    description = Column(Text, nullable=True)
    type = Column(String(50), nullable=False)  # 'dsa' or 'system_design'
    visited = Column(Boolean, default=False)

    # Many-to-many relationship back to Problem
    problems = relationship("Problem", secondary=problem_pattern_association, back_populates="patterns")

class Connection(Base):
    __tablename__ = "connection"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    source_id = Column(String(100), nullable=False)
    target_id = Column(String(100), nullable=False)
    type = Column(String(50), nullable=False)  # 'pattern-to-problem', 'problem-to-problem', 'pattern-to-pattern'
