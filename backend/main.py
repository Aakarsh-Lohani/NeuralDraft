import os
import uvicorn
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import Dict, Any, List

from backend.database.base import Base, engine, get_db
from backend.database.repository import get_repository, BaseRepository
from backend.models import Problem, Pattern, Connection
from backend.schemas import (
    GraphData, GraphNode, GraphEdge, SolveRequest, 
    ProblemDetail, VisitRequest, ChatRequest,
    ProblemUpdateRequest, CreatePatternRequest, CreateConnectionRequest,
    PatternBase, ConnectionBase
)
from backend.agent import GeminiAgent

# Initialize DB tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="NeuralDraft API", version="1.1.0")

# CORS middleware for Next.js frontend calls
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For local development ease, allow all
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

agent = GeminiAgent()

@app.get("/api/status")
def get_status():
    """Returns backend status and whether Gemini API key is configured."""
    has_key = bool(os.getenv("GEMINI_API_KEY", "").strip())
    return {
        "backend": "online",
        "gemini_api_key_configured": has_key,
        "mode": "live" if has_key else "demo"
    }

def seed_initial_library(repo: BaseRepository):
    """
    Helper to seed standard prebuilt DSA & System Design library if empty.
    """
    # Check if we already have patterns seeded
    if len(repo.get_all_patterns()) > 0:
        return
        
    # Standard patterns
    initial_patterns = [
        {"id": "two-pointers", "name": "Two Pointers", "description": "Processing arrays/lists using index boundaries.", "type": "dsa"},
        {"id": "sliding-window", "name": "Sliding Window", "description": "Tracking subsets of contiguous elements dynamically.", "type": "dsa"},
        {"id": "monotonic-stack", "name": "Monotonic Stack", "description": "Solving range queries and next-greater elements.", "type": "dsa"},
        {"id": "microservices", "name": "Microservices", "description": "Decoupling systems into domain-oriented, independent services.", "type": "system_design"},
        {"id": "caching", "name": "Caching & Replication", "description": "Optimizing reads using intermediate key-value engines.", "type": "system_design"},
        {"id": "load-balancing", "name": "Load Balancing", "description": "Distributing network compute across clusters.", "type": "system_design"}
    ]
    
    for pat in initial_patterns:
        repo.create_pattern(pat)

    # Solve some prebuilt questions to populate initial state
    prebuilt_problems = [
        ("Two Sum", "Find two numbers in an array that add up to a specific target.", "dsa"),
        ("Longest Substring Without Repeating Characters", "Find the length of the longest substring without repeating characters.", "dsa"),
        ("Design a Distributed Cache", "Design a cache system like Redis with high availability and invalidation strategies.", "system_design")
    ]
    
    for title, desc, p_type in prebuilt_problems:
        try:
            logger_info = f"Pre-seeding problem: {title}"
            solution = agent.solve_problem(title, desc, p_type)
            
            # Save patterns generated/suggested
            pattern_ids = []
            for pat in solution.get("patterns", []):
                repo.create_pattern({
                    "id": pat["id"],
                    "name": pat["name"],
                    "description": pat.get("description", ""),
                    "type": p_type
                })
                pattern_ids.append(pat["id"])
                
            # Save problem
            prob = repo.create_problem({
                "id": solution["problem_id"],
                "title": solution["title"],
                "description": desc,
                "type": p_type,
                "difficulty": solution.get("difficulty", "medium"),
                "solution_markdown": solution["solution_markdown"],
                "mermaid_code": solution.get("mermaid_code"),
                "excalidraw_json": json.dumps(solution.get("excalidraw_elements", [])),
                "pattern_ids": pattern_ids
            })
            
            # Link patterns to problem
            for p_id in pattern_ids:
                repo.create_connection(
                    source_id=p_id,
                    target_id=prob.id,
                    connection_type="pattern-to-problem"
                )
                
        except Exception as ex:
            print(f"Error seeding prebuilt '{title}': {str(ex)}")

import json

@app.on_event("startup")
def startup_event():
    # Seed DB inside a session block
    db = next(get_db())
    repo = get_repository(db)
    seed_initial_library(repo)
    db.close()

def get_repo(db: Session = Depends(get_db)) -> BaseRepository:
    return get_repository(db)

@app.get("/api/graph", response_model=GraphData)
def get_graph(repo: BaseRepository = Depends(get_repo)):
    """
    Retrieves nodes and edges mapping the library.
    """
    problems = repo.get_all_problems()
    patterns = repo.get_all_patterns()
    db_connections = repo.get_connections()

    nodes: List[GraphNode] = []
    edges: List[GraphEdge] = []

    # Map patterns as nodes
    for pattern in patterns:
        nodes.append(GraphNode(
            id=pattern.id,
            label=pattern.name,
            type="pattern",
            category=pattern.type,
            difficulty=None,
            visited=pattern.visited
        ))

    # Map problems as nodes
    for prob in problems:
        nodes.append(GraphNode(
            id=prob.id,
            label=prob.title,
            type="problem",
            category=prob.type,
            difficulty=prob.difficulty,
            visited=prob.visited
        ))

    # Map explicit connections from connections table
    for conn in db_connections:
        edge_id = f"edge-{conn.source_id}-{conn.target_id}"
        edges.append(GraphEdge(
            id=edge_id,
            source=conn.source_id,
            target=conn.target_id,
            type=conn.type
        ))

    # Fallback to make sure direct association relations have edges represented 
    # if not explicitly saved in connections
    for prob in problems:
        for pat in prob.patterns:
            edge_id = f"edge-{pat.id}-{prob.id}"
            # Check if edge already exists
            if not any(e.id == edge_id for e in edges):
                edges.append(GraphEdge(
                    id=edge_id,
                    source=pat.id,
                    target=prob.id,
                    type="pattern-to-problem"
                ))

    return GraphData(nodes=nodes, edges=edges)

@app.post("/api/solve", response_model=ProblemDetail)
def solve_question(req: SolveRequest, repo: BaseRepository = Depends(get_repo)):
    """
    Submit a custom question. Triggers Gemini solving, links concepts, and populates graph.
    """
    # 1. Ask Gemini to solve and analyze
    solution = agent.solve_problem(req.problem_title, req.problem_description, req.type)
    
    # 2. Add any newly found patterns to the DB
    pattern_ids = []
    for pat in solution.get("patterns", []):
        repo.create_pattern({
            "id": pat["id"],
            "name": pat["name"],
            "description": pat["description"],
            "type": req.type
        })
        pattern_ids.append(pat["id"])

    # 3. Create/Update problem details
    problem_data = {
        "id": solution["problem_id"],
        "title": solution["title"],
        "description": req.problem_description or f"Optimal solution details for {solution['title']}.",
        "type": req.type,
        "difficulty": solution.get("difficulty", "medium"),
        "solution_markdown": solution["solution_markdown"],
        "mermaid_code": solution.get("mermaid_code"),
        "excalidraw_json": json.dumps(solution.get("excalidraw_elements", [])),
        "pattern_ids": pattern_ids
    }
    
    db_problem = repo.create_problem(problem_data)

    # 4. Bind relations in connections table for visual rendering
    for pat_id in pattern_ids:
        repo.create_connection(
            source_id=pat_id,
            target_id=db_problem.id,
            connection_type="pattern-to-problem"
        )

    # 5. Connect suggestions to create a mesh network
    for sugg in solution.get("related_problem_suggestions", []):
        # Ensure suggested problem nodes exist in database placeholders
        s_id = sugg["id"]
        s_title = sugg["title"]
        s_type = sugg["type"]
        
        # Check if exists, else write placeholder
        existing = repo.get_problem(s_id)
        if not existing:
            repo.create_problem({
                "id": s_id,
                "title": s_title,
                "description": f"Placeholder suggested topic linked from '{db_problem.title}'. Click solve to expand.",
                "type": s_type,
                "difficulty": "medium",
                "visited": False
            })
        
        # Create an edge from our solved node to suggested node
        repo.create_connection(
            source_id=db_problem.id,
            target_id=s_id,
            connection_type="problem-to-problem"
        )

    return db_problem

@app.get("/api/problems/{problem_id}", response_model=ProblemDetail)
def get_problem_details(problem_id: str, repo: BaseRepository = Depends(get_repo)):
    """
    Get full detailed code, excalidraw schema, and markdown for a problem.
    """
    problem = repo.get_problem(problem_id)
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")
    return problem

@app.post("/api/problems/{problem_id}/visit", response_model=Dict[str, bool])
def mark_problem_visited(
    problem_id: str, 
    req: VisitRequest, 
    repo: BaseRepository = Depends(get_repo)
):
    """
    Set solved status (visited = True) which turns nodes green in the 2D mapping graph.
    """
    success = repo.mark_visited(problem_id, "problem", req.visited)
    if not success:
        raise HTTPException(status_code=404, detail="Problem not found")
    return {"success": True}

@app.post("/api/chat", response_model=Dict[str, str])
def chat_with_agent(req: ChatRequest, repo: BaseRepository = Depends(get_repo)):
    """
    Provide interactive follow-up Q&A within the problem domain context.
    """
    problem = repo.get_problem(req.problem_id)
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")
    
    response_text = agent.generate_chat_response(
        problem_title=problem.title,
        query=req.message,
        history=req.history
    )
    return {"response": response_text}

@app.put("/api/problems/{problem_id}", response_model=ProblemDetail)
def update_problem(
    problem_id: str,
    req: ProblemUpdateRequest,
    repo: BaseRepository = Depends(get_repo)
):
    """
    Partially update a problem's editable fields (title, description, solution, mermaid, excalidraw).
    """
    updates = req.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    updated = repo.update_problem(problem_id, updates)
    if not updated:
        raise HTTPException(status_code=404, detail="Problem not found")
    return updated

@app.post("/api/patterns", response_model=PatternBase)
def create_pattern(
    req: CreatePatternRequest,
    repo: BaseRepository = Depends(get_repo)
):
    """
    Create a new pattern node directly on the knowledge graph.
    """
    pattern = repo.create_pattern({
        "id": req.id,
        "name": req.name,
        "description": req.description or "",
        "type": req.type
    })
    return pattern

@app.delete("/api/problems/{problem_id}")
def delete_problem(problem_id: str, repo: BaseRepository = Depends(get_repo)):
    """
    Delete a problem and cascade-remove all its connections and pattern associations.
    """
    success = repo.delete_problem(problem_id)
    if not success:
        raise HTTPException(status_code=404, detail="Problem not found")
    return {"success": True}

@app.delete("/api/patterns/{pattern_id}")
def delete_pattern(pattern_id: str, repo: BaseRepository = Depends(get_repo)):
    """
    Delete a pattern and cascade-remove all its connections and problem associations.
    """
    success = repo.delete_pattern(pattern_id)
    if not success:
        raise HTTPException(status_code=404, detail="Pattern not found")
    return {"success": True}

@app.post("/api/connections", response_model=ConnectionBase)
def create_connection(
    req: CreateConnectionRequest,
    repo: BaseRepository = Depends(get_repo)
):
    """
    Create a new edge (connection) between any two nodes on the graph.
    """
    conn = repo.create_connection(
        source_id=req.source_id,
        target_id=req.target_id,
        connection_type=req.type
    )
    return conn

@app.delete("/api/connections/{connection_id}")
def delete_connection(connection_id: int, repo: BaseRepository = Depends(get_repo)):
    """
    Delete a specific edge/connection from the knowledge graph.
    """
    success = repo.delete_connection(connection_id)
    if not success:
        raise HTTPException(status_code=404, detail="Connection not found")
    return {"success": True}


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("backend.main:app", host="0.0.0.0", port=port, reload=True)
