"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import {
  ReactFlow,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType,
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Plus, Trash2, X } from "lucide-react";

// Custom Pattern Node Component
const CustomPatternNode = ({ data }: any) => {
  return (
    <div className={`pattern-node-custom ${data.visited ? "visited" : ""}`}>
      <Handle type="target" position={Position.Top} style={{ background: "#6366f1" }} />
      <div className="node-type-label">{data.category} pattern</div>
      <div className="node-title">{data.label}</div>
      <div className="node-desc">{data.description || "Conceptual core paradigm."}</div>
      <Handle type="source" position={Position.Bottom} style={{ background: "#6366f1" }} />
    </div>
  );
};

// Custom Problem Node Component
const CustomProblemNode = ({ data }: any) => {
  return (
    <div className={`problem-node-custom ${data.visited ? "visited" : ""}`}>
      <Handle type="target" position={Position.Top} style={{ background: "#06b6d4" }} />
      <div className="node-title" style={{ color: "#f8fafc", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {data.label}
      </div>
      <div className="node-footer">
        <span className={`difficulty-badge ${data.difficulty || "medium"}`} style={{ padding: "2px 6px", fontSize: "0.6rem" }}>
          {data.difficulty || "medium"}
        </span>
        <div 
          className="status-dot" 
          style={{ 
            backgroundColor: data.visited ? "#10b981" : "#64748b"
          }} 
        />
      </div>
      <Handle type="source" position={Position.Bottom} style={{ background: "#06b6d4" }} />
    </div>
  );
};

interface GraphNodeData {
  id: string;
  label: string;
  type: "pattern" | "problem";
  category: "dsa" | "system_design";
  difficulty?: "easy" | "medium" | "hard";
  visited: boolean;
}

interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  type: string;
}

interface InteractiveGraphProps {
  graphData: {
    nodes: GraphNodeData[];
    edges: GraphEdgeData[];
  };
  onSelectProblem: (id: string) => void;
  onAddProblem?: (title: string, type: string) => void;
  onAddPattern?: (id: string, name: string, description: string, type: string) => void;
  onDeleteNode?: (id: string, nodeType: "problem" | "pattern") => void;
  onAddEdge?: (sourceId: string, targetId: string, type: string) => void;
  onDeleteEdge?: (edgeId: string) => void;
}

// Context menu state type
interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  type: "node" | "edge" | null;
  targetId: string;
  targetNodeType?: "problem" | "pattern";
}

export default function InteractiveGraph({ 
  graphData, onSelectProblem, onAddProblem, onAddPattern, 
  onDeleteNode, onAddEdge, onDeleteEdge 
}: InteractiveGraphProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<any>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>([]);
  
  // Toolbar & forms
  const [showAddProblemForm, setShowAddProblemForm] = useState(false);
  const [showAddPatternForm, setShowAddPatternForm] = useState(false);
  const [newProblemTitle, setNewProblemTitle] = useState("");
  const [newProblemType, setNewProblemType] = useState("dsa");
  const [newPatternName, setNewPatternName] = useState("");
  const [newPatternDesc, setNewPatternDesc] = useState("");
  const [newPatternType, setNewPatternType] = useState("dsa");
  
  // Context menu
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false, x: 0, y: 0, type: null, targetId: ""
  });

  // Register our custom nodes
  const nodeTypes = useMemo(
    () => ({
      pattern: CustomPatternNode,
      problem: CustomProblemNode,
    }),
    []
  );

  useEffect(() => {
    if (!graphData.nodes || graphData.nodes.length === 0) return;

    // Orbit Layout Logic:
    // 1. Position Pattern nodes in a line or grid.
    // 2. Position connected Problem nodes in concentric orbits around their respective Patterns.
    const patterns = graphData.nodes.filter((n) => n.type === "pattern");
    const problems = graphData.nodes.filter((n) => n.type === "problem");

    const layoutNodes: any[] = [];
    const patternPos: Record<string, { x: number; y: number }> = {};

    // Position Patterns
    patterns.forEach((pat, index) => {
      const x = 300 + (index % 3) * 350;
      const y = 150 + Math.floor(index / 3) * 450;
      patternPos[pat.id] = { x, y };

      layoutNodes.push({
        id: pat.id,
        type: "pattern",
        position: { x, y },
        data: {
          label: pat.label,
          category: pat.category,
          visited: pat.visited,
          description: pat.category === "dsa" 
            ? "Dynamic core algorithm pattern."
            : "Structural modular architect pattern."
        },
      });
    });

    // Match problems to parents
    const problemMap: Record<string, string[]> = {};
    graphData.edges.forEach((edge) => {
      if (edge.type === "pattern-to-problem") {
        if (!problemMap[edge.source]) {
          problemMap[edge.source] = [];
        }
        if (!problemMap[edge.source].includes(edge.target)) {
          problemMap[edge.source].push(edge.target);
        }
      }
    });

    // Problems placed in orbit rings
    const placedProblems = new Set<string>();

    patterns.forEach((pat) => {
      const children = problemMap[pat.id] || [];
      const parentPos = patternPos[pat.id];
      const radius = 180;

      children.forEach((probId, cIdx) => {
        const prob = problems.find((p) => p.id === probId);
        if (!prob) return;

        placedProblems.add(probId);

        // Distribute angles evenly
        const angle = (cIdx * (2 * Math.PI)) / Math.max(children.length, 1);
        const x = parentPos.x + radius * Math.cos(angle) + 20;
        const y = parentPos.y + radius * Math.sin(angle) + 10;

        layoutNodes.push({
          id: prob.id,
          type: "problem",
          position: { x, y },
          data: {
            label: prob.label,
            difficulty: prob.difficulty,
            visited: prob.visited,
          },
        });
      });
    });

    // Handle any orphaned problems
    const orphans = problems.filter((p) => !placedProblems.has(p.id));
    orphans.forEach((prob, index) => {
      const x = 100;
      const y = 100 + index * 120;
      layoutNodes.push({
        id: prob.id,
        type: "problem",
        position: { x, y },
        data: {
          label: prob.label,
          difficulty: prob.difficulty,
          visited: prob.visited,
        },
      });
    });

    // Make edges interactive and animate them
    const layoutEdges = graphData.edges.map((edge) => {
      const isSolvedEdge = graphData.nodes.find((n) => n.id === edge.target)?.visited;
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        animated: true,
        style: {
          stroke: isSolvedEdge ? "#10b981" : edge.type === "problem-to-problem" ? "#06b6d4" : "#6366f1",
          strokeWidth: isSolvedEdge ? 2 : 1.5,
          opacity: 0.7,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isSolvedEdge ? "#10b981" : edge.type === "problem-to-problem" ? "#06b6d4" : "#6366f1",
          width: 15,
          height: 15,
        },
      };
    });

    setNodes(layoutNodes);
    setEdges(layoutEdges);
  }, [graphData, setNodes, setEdges]);

  // Handle single node click inside mapping graph — both problem AND pattern
  const onNodeClick = (_: any, node: any) => {
    if (node.type === "problem") {
      onSelectProblem(node.id);
    }
    // Pattern nodes could also trigger selection in the future
  };

  // Right-click context menu for nodes
  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: any) => {
      event.preventDefault();
      setContextMenu({
        visible: true,
        x: event.clientX,
        y: event.clientY,
        type: "node",
        targetId: node.id,
        targetNodeType: node.type as "problem" | "pattern",
      });
    },
    []
  );

  // Right-click context menu for edges
  const onEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: any) => {
      event.preventDefault();
      setContextMenu({
        visible: true,
        x: event.clientX,
        y: event.clientY,
        type: "edge",
        targetId: edge.id,
      });
    },
    []
  );

  // Close context menu on click anywhere
  const onPaneClick = useCallback(() => {
    setContextMenu((prev) => ({ ...prev, visible: false }));
  }, []);

  // Handle context menu delete
  const handleContextDelete = () => {
    if (contextMenu.type === "node" && onDeleteNode && contextMenu.targetNodeType) {
      onDeleteNode(contextMenu.targetId, contextMenu.targetNodeType);
    } else if (contextMenu.type === "edge" && onDeleteEdge) {
      onDeleteEdge(contextMenu.targetId);
    }
    setContextMenu((prev) => ({ ...prev, visible: false }));
  };

  // Add problem handler
  const handleAddProblem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProblemTitle.trim() || !onAddProblem) return;
    onAddProblem(newProblemTitle.trim(), newProblemType);
    setNewProblemTitle("");
    setShowAddProblemForm(false);
  };

  // Add pattern handler
  const handleAddPattern = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatternName.trim() || !onAddPattern) return;
    const id = newPatternName.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    onAddPattern(id, newPatternName.trim(), newPatternDesc, newPatternType);
    setNewPatternName("");
    setNewPatternDesc("");
    setShowAddPatternForm(false);
  };

  return (
    <div style={{ width: "100%", height: "100%", background: "#06050e", position: "relative" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onNodeContextMenu={onNodeContextMenu}
        onEdgeContextMenu={onEdgeContextMenu}
        onPaneClick={onPaneClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={1.5}
      >
        <Controls showInteractive={false} style={{ background: "rgba(13, 11, 26, 0.8)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "8px", fill: "#f8fafc" }} />
        <Background color="#1e1b4b" gap={24} size={1} />
      </ReactFlow>

      {/* Floating Toolbar */}
      <div className="graph-toolbar">
        <button
          className="graph-toolbar-btn"
          title="Add Problem"
          onClick={() => { setShowAddProblemForm(!showAddProblemForm); setShowAddPatternForm(false); }}
        >
          <Plus size={13} />
          <span>Problem</span>
        </button>
        <button
          className="graph-toolbar-btn"
          title="Add Pattern"
          onClick={() => { setShowAddPatternForm(!showAddPatternForm); setShowAddProblemForm(false); }}
        >
          <Plus size={13} />
          <span>Pattern</span>
        </button>
      </div>

      {/* Add Problem Mini Form */}
      {showAddProblemForm && (
        <div className="graph-mini-form">
          <div className="graph-mini-form-header">
            <span>Add Problem Node</span>
            <button onClick={() => setShowAddProblemForm(false)}><X size={12} /></button>
          </div>
          <form onSubmit={handleAddProblem}>
            <input
              type="text"
              placeholder="Problem title..."
              value={newProblemTitle}
              onChange={(e) => setNewProblemTitle(e.target.value)}
              autoFocus
            />
            <select value={newProblemType} onChange={(e) => setNewProblemType(e.target.value)}>
              <option value="dsa">DSA</option>
              <option value="system_design">System Design</option>
            </select>
            <button type="submit" className="graph-mini-form-submit">Add & Solve</button>
          </form>
        </div>
      )}

      {/* Add Pattern Mini Form */}
      {showAddPatternForm && (
        <div className="graph-mini-form">
          <div className="graph-mini-form-header">
            <span>Add Pattern Node</span>
            <button onClick={() => setShowAddPatternForm(false)}><X size={12} /></button>
          </div>
          <form onSubmit={handleAddPattern}>
            <input
              type="text"
              placeholder="Pattern name..."
              value={newPatternName}
              onChange={(e) => setNewPatternName(e.target.value)}
              autoFocus
            />
            <input
              type="text"
              placeholder="Description (optional)..."
              value={newPatternDesc}
              onChange={(e) => setNewPatternDesc(e.target.value)}
            />
            <select value={newPatternType} onChange={(e) => setNewPatternType(e.target.value)}>
              <option value="dsa">DSA</option>
              <option value="system_design">System Design</option>
            </select>
            <button type="submit" className="graph-mini-form-submit">Add Pattern</button>
          </form>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu.visible && (
        <div
          className="graph-context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
        >
          <button onClick={handleContextDelete}>
            <Trash2 size={12} />
            <span>Delete {contextMenu.type === "node" ? (contextMenu.targetNodeType === "pattern" ? "Pattern" : "Problem") : "Connection"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
