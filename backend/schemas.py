from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime

class PatternBase(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    type: str  # 'dsa' or 'system_design'
    visited: bool = False

    class Config:
        from_attributes = True

class ProblemBase(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    type: str  # 'dsa' or 'system_design'
    difficulty: str  # 'easy', 'medium', 'hard'
    solution_markdown: Optional[str] = None
    mermaid_code: Optional[str] = None
    excalidraw_json: Optional[str] = None
    visited: bool = False
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class ProblemDetail(ProblemBase):
    patterns: List[PatternBase] = []

class ConnectionBase(BaseModel):
    id: int
    source_id: str
    target_id: str
    type: str

    class Config:
        from_attributes = True

class GraphNode(BaseModel):
    id: str
    label: str
    type: str  # 'pattern' or 'problem'
    category: str  # 'dsa' or 'system_design'
    difficulty: Optional[str] = None  # for problems
    visited: bool = False

class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    type: str  # 'pattern-to-problem', 'problem-to-problem', etc.

class GraphData(BaseModel):
    nodes: List[GraphNode]
    edges: List[GraphEdge]

class SolveRequest(BaseModel):
    problem_title: str
    problem_description: Optional[str] = None
    type: str = "dsa"  # 'dsa' or 'system_design'

class VisitRequest(BaseModel):
    visited: bool

class ChatRequest(BaseModel):
    problem_id: str
    message: str
    history: List[Dict[str, str]] = []

class ProblemUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    difficulty: Optional[str] = None
    solution_markdown: Optional[str] = None
    mermaid_code: Optional[str] = None
    excalidraw_json: Optional[str] = None

class CreatePatternRequest(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    type: str  # 'dsa' or 'system_design'

class CreateConnectionRequest(BaseModel):
    source_id: str
    target_id: str
    type: str  # 'pattern-to-problem', 'problem-to-problem', etc.
