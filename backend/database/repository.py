from abc import ABC, abstractmethod
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from backend.models import Problem, Pattern, Connection

class BaseRepository(ABC):
    @abstractmethod
    def get_problem(self, problem_id: str) -> Optional[Any]:
        pass

    @abstractmethod
    def get_all_problems(self) -> List[Any]:
        pass

    @abstractmethod
    def create_problem(self, problem_data: Dict[str, Any]) -> Any:
        pass

    @abstractmethod
    def update_problem(self, problem_id: str, updates: Dict[str, Any]) -> Optional[Any]:
        pass

    @abstractmethod
    def get_pattern(self, pattern_id: str) -> Optional[Any]:
        pass

    @abstractmethod
    def get_all_patterns(self) -> List[Any]:
        pass

    @abstractmethod
    def create_pattern(self, pattern_data: Dict[str, Any]) -> Any:
        pass

    @abstractmethod
    def add_problem_to_pattern(self, problem_id: str, pattern_id: str) -> bool:
        pass

    @abstractmethod
    def get_connections(self) -> List[Any]:
        pass

    @abstractmethod
    def create_connection(self, source_id: str, target_id: str, connection_type: str) -> Any:
        pass

    @abstractmethod
    def delete_problem(self, problem_id: str) -> bool:
        pass

    @abstractmethod
    def delete_pattern(self, pattern_id: str) -> bool:
        pass

    @abstractmethod
    def delete_connection(self, connection_id: int) -> bool:
        pass

    @abstractmethod
    def update_pattern(self, pattern_id: str, updates: Dict[str, Any]) -> Optional[Any]:
        pass

    @abstractmethod
    def mark_visited(self, node_id: str, node_type: str, visited: bool) -> bool:
        pass


class SQLAlchemyRepository(BaseRepository):
    def __init__(self, db: Session):
        self.db = db

    def get_problem(self, problem_id: str) -> Optional[Problem]:
        return self.db.query(Problem).filter(Problem.id == problem_id).first()

    def get_all_problems(self) -> List[Problem]:
        return self.db.query(Problem).all()

    def create_problem(self, problem_data: Dict[str, Any]) -> Problem:
        pattern_ids = problem_data.pop("pattern_ids", [])
        
        # Check if already exists to prevent duplicate insertion error
        existing = self.get_problem(problem_data["id"])
        if existing:
            # Update standard fields
            for key, val in problem_data.items():
                setattr(existing, key, val)
            db_problem = existing
        else:
            db_problem = Problem(**problem_data)
            self.db.add(db_problem)
        
        # Attach patterns
        if pattern_ids:
            patterns = self.db.query(Pattern).filter(Pattern.id.in_(pattern_ids)).all()
            db_problem.patterns = patterns
            
        self.db.commit()
        self.db.refresh(db_problem)
        return db_problem

    def update_problem(self, problem_id: str, updates: Dict[str, Any]) -> Optional[Problem]:
        db_problem = self.get_problem(problem_id)
        if not db_problem:
            return None
        
        pattern_ids = updates.pop("pattern_ids", None)
        for key, value in updates.items():
            setattr(db_problem, key, value)
            
        if pattern_ids is not None:
            patterns = self.db.query(Pattern).filter(Pattern.id.in_(pattern_ids)).all()
            db_problem.patterns = patterns
            
        self.db.commit()
        self.db.refresh(db_problem)
        return db_problem

    def get_pattern(self, pattern_id: str) -> Optional[Pattern]:
        return self.db.query(Pattern).filter(Pattern.id == pattern_id).first()

    def get_all_patterns(self) -> List[Pattern]:
        return self.db.query(Pattern).all()

    def create_pattern(self, pattern_data: Dict[str, Any]) -> Pattern:
        existing = self.get_pattern(pattern_data["id"])
        if existing:
            for key, val in pattern_data.items():
                setattr(existing, key, val)
            db_pattern = existing
        else:
            db_pattern = Pattern(**pattern_data)
            self.db.add(db_pattern)
        
        self.db.commit()
        self.db.refresh(db_pattern)
        return db_pattern

    def add_problem_to_pattern(self, problem_id: str, pattern_id: str) -> bool:
        db_problem = self.get_problem(problem_id)
        db_pattern = self.get_pattern(pattern_id)
        if db_problem and db_pattern:
            if db_pattern not in db_problem.patterns:
                db_problem.patterns.append(db_pattern)
                self.db.commit()
            return True
        return False

    def get_connections(self) -> List[Connection]:
        return self.db.query(Connection).all()

    def create_connection(self, source_id: str, target_id: str, connection_type: str) -> Connection:
        # Prevent exact duplicates
        existing = self.db.query(Connection).filter(
            Connection.source_id == source_id,
            Connection.target_id == target_id,
            Connection.type == connection_type
        ).first()
        if existing:
            return existing
            
        db_conn = Connection(source_id=source_id, target_id=target_id, type=connection_type)
        self.db.add(db_conn)
        self.db.commit()
        self.db.refresh(db_conn)
        return db_conn

    def mark_visited(self, node_id: str, node_type: str, visited: bool) -> bool:
        if node_type == "problem":
            db_problem = self.get_problem(node_id)
            if db_problem:
                db_problem.visited = visited
                self.db.commit()
                
                # Automatically mark patterns as visited if they only contain visited problems, or update accordingly
                # For premium feel: pattern is marked completed (green bounds) if at least one problem inside is completed
                for pattern in db_problem.patterns:
                    pattern.visited = any(p.visited for p in pattern.problems)
                self.db.commit()
                return True
        elif node_type == "pattern":
            db_pattern = self.get_pattern(node_id)
            if db_pattern:
                db_pattern.visited = visited
                self.db.commit()
                return True
        return False

    def delete_problem(self, problem_id: str) -> bool:
        db_problem = self.get_problem(problem_id)
        if not db_problem:
            return False
        # Remove from junction table by clearing relationship
        db_problem.patterns = []
        # Delete associated connections
        self.db.query(Connection).filter(
            (Connection.source_id == problem_id) | (Connection.target_id == problem_id)
        ).delete(synchronize_session="fetch")
        self.db.delete(db_problem)
        self.db.commit()
        return True

    def delete_pattern(self, pattern_id: str) -> bool:
        db_pattern = self.get_pattern(pattern_id)
        if not db_pattern:
            return False
        # Remove from junction table by clearing relationship
        db_pattern.problems = []
        # Delete associated connections
        self.db.query(Connection).filter(
            (Connection.source_id == pattern_id) | (Connection.target_id == pattern_id)
        ).delete(synchronize_session="fetch")
        self.db.delete(db_pattern)
        self.db.commit()
        return True

    def delete_connection(self, connection_id: int) -> bool:
        db_conn = self.db.query(Connection).filter(Connection.id == connection_id).first()
        if not db_conn:
            return False
        self.db.delete(db_conn)
        self.db.commit()
        return True

    def update_pattern(self, pattern_id: str, updates: Dict[str, Any]) -> Optional[Pattern]:
        db_pattern = self.get_pattern(pattern_id)
        if not db_pattern:
            return None
        for key, value in updates.items():
            setattr(db_pattern, key, value)
        self.db.commit()
        self.db.refresh(db_pattern)
        return db_pattern


def get_repository(db: Session = None) -> BaseRepository:
    """
    Dependency injection factory. 
    To swap DB systems later (e.g. MongoDB), we can create a MongoRepository(BaseRepository) 
    and swap it here.
    """
    if db is None:
        from backend.database.base import SessionLocal
        db = SessionLocal()
    return SQLAlchemyRepository(db)
