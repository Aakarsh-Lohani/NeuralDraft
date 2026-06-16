"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType,
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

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
}

export default function InteractiveGraph({ graphData, onSelectProblem }: InteractiveGraphProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<any>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>([]);

  // Register our custom custom nodes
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

  // Handle single node click inside mapping graph
  const onNodeClick = (_: any, node: any) => {
    if (node.type === "problem") {
      onSelectProblem(node.id);
    }
  };

  return (
    <div style={{ width: "100%", height: "100%", background: "#06050e" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={1.5}
      >
        <Controls showInteractive={false} style={{ background: "rgba(13, 11, 26, 0.8)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "8px", fill: "#f8fafc" }} />
        <Background color="#1e1b4b" gap={24} size={1} />
      </ReactFlow>
    </div>
  );
}
