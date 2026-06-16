"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { 
  Sparkles, Plus, HelpCircle, 
  MapPin, Send, CheckCircle2,
  Sun, Moon, Pencil, Save, X
} from "lucide-react";
import InteractiveGraph from "../components/InteractiveGraph";

// Dynamic Client components to prevent SSR compiler errors
import dynamic from "next/dynamic";
const ExcalidrawEmbed = dynamic(() => import("../components/ExcalidrawEmbed"), { ssr: false });
const MermaidRenderer = dynamic(() => import("../components/MermaidRenderer"), { ssr: false });

const API_BASE_URL = "http://localhost:8000/api";

// Simple HTML/CSS Markdown parsing helper for safe dynamic code representation
function CustomMarkdown({ content }: { content: string }) {
  if (!content) return null;

  const lines = content.split("\n");
  let inCodeBlock = false;
  let codeBlockLines: string[] = [];

  const parsedElements = lines.map((line, idx) => {
    // Code blocks parser
    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        inCodeBlock = false;
        const code = codeBlockLines.join("\n");
        codeBlockLines = [];
        return (
          <pre key={`code-${idx}`} className="markdown-pre">
            <code>{code}</code>
          </pre>
        );
      } else {
        inCodeBlock = true;
        return null;
      }
    }

    if (inCodeBlock) {
      codeBlockLines.push(line);
      return null;
    }

    // Headers
    if (line.startsWith("## ")) {
      return <h2 key={`h2-${idx}`}>{line.substring(3)}</h2>;
    }
    if (line.startsWith("### ")) {
      return <h3 key={`h3-${idx}`}>{line.substring(4)}</h3>;
    }

    // List items
    if (line.startsWith("- ") || line.startsWith("* ")) {
      return <li key={`li-${idx}`} style={{ marginLeft: "16px", marginBottom: "4px" }}>{line.substring(2)}</li>;
    }

    // Paragraph
    if (line.trim() === "") return <div key={`space-${idx}`} style={{ height: "8px" }} />;

    // Bold tags parsing
    const parsedLine = line.split("**").map((part, pIdx) => {
      return pIdx % 2 === 1 ? <strong key={pIdx} style={{ color: "#ffffff" }}>{part}</strong> : part;
    });

    return <p key={`p-${idx}`}>{parsedLine}</p>;
  });

  return <div className="markdown-body">{parsedElements}</div>;
}

// Edit section button component
function EditButton({ isActive, onEdit, onSave, onCancel }: { isActive: boolean; onEdit: () => void; onSave: () => void; onCancel: () => void }) {
  if (isActive) {
    return (
      <div style={{ display: "flex", gap: "6px" }}>
        <button className="edit-action-btn save" onClick={onSave} title="Save"><Save size={13} /></button>
        <button className="edit-action-btn cancel" onClick={onCancel} title="Cancel"><X size={13} /></button>
      </div>
    );
  }
  return (
    <button className="edit-action-btn" onClick={onEdit} title="Edit">
      <Pencil size={12} />
    </button>
  );
}

export default function Dashboard() {
  // Graph States
  const [graphData, setGraphData] = useState<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] });
  const [selectedProblem, setSelectedProblem] = useState<any>(null);
  
  // Resizable Split Pane
  const [splitRatio, setSplitRatio] = useState<number>(100); // 100 = full graph, no right panel
  const isResizing = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Tabs
  const [selectedTab, setSelectedTab] = useState<"details" | "code" | "mermaid" | "whiteboard">("details");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingStep, setLoadingStep] = useState<string>("");

  // Editable content
  const [editingSection, setEditingSection] = useState<string | null>(null); // null | "title" | "description" | "solution" | "mermaid"
  const [editBuffer, setEditBuffer] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  // Chat Agent Context State
  const [chatMessages, setChatMessages] = useState<Array<{ role: string; content: string }>>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [isChatSending, setIsChatSending] = useState<boolean>(false);

  // Form Solver Modal Control
  const [showSolveModal, setShowSolveModal] = useState<boolean>(false);
  const [problemTitle, setProblemTitle] = useState<string>("");
  const [problemDesc, setProblemDesc] = useState<string>("");
  const [problemType, setProblemType] = useState<string>("dsa");

  // Theme & AI Status
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [aiStatus, setAiStatus] = useState<{ backend: string; mode: string }>({ backend: "checking", mode: "" });

  // Fetch current library layout from backend database
  const fetchGraph = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/graph`);
      if (res.ok) {
        const data = await res.json();
        setGraphData(data);
      }
    } catch (e) {
      console.error("Error fetching graph data:", e);
    }
  };

  useEffect(() => {
    fetchGraph();
    // Check AI backend status
    const checkStatus = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/status`);
        if (res.ok) {
          const data = await res.json();
          setAiStatus({ backend: "online", mode: data.mode || "demo" });
        } else {
          setAiStatus({ backend: "offline", mode: "" });
        }
      } catch {
        setAiStatus({ backend: "offline", mode: "" });
      }
    };
    checkStatus();
  }, []);

  // Apply theme class to document body
  useEffect(() => {
    if (theme === "light") {
      document.body.classList.add("light-theme");
    } else {
      document.body.classList.remove("light-theme");
    }
  }, [theme]);

  // =====================
  // RESIZABLE SPLIT PANE
  // =====================
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const ratio = ((ev.clientX - rect.left) / rect.width) * 100;
      // Clamp between 20% and 80%
      setSplitRatio(Math.max(20, Math.min(80, ratio)));
    };

    const onUp = () => {
      isResizing.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, []);

  // Set selected problem node and refresh active data state
  const handleSelectProblem = async (problemId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/problems/${problemId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedProblem(data);
        setChatMessages([
          { role: "agent", content: `Hello! I'm Antigravity, your context agent. Ask me any follow-up questions, time/space optimizations, or alternative solutions about "${data.title}"!` }
        ]);
        setSelectedTab("details");
        setEditingSection(null);
        // Auto-expand right pane to ~70%
        setSplitRatio(30);
      }
    } catch (e) {
      console.error("Error getting problem details:", e);
    }
  };

  // Toggle node visited solved status (sets node emerald green)
  const handleToggleVisited = async () => {
    if (!selectedProblem) return;
    const newStatus = !selectedProblem.visited;
    try {
      const res = await fetch(`${API_BASE_URL}/problems/${selectedProblem.id}/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visited: newStatus })
      });
      if (res.ok) {
        setSelectedProblem({ ...selectedProblem, visited: newStatus });
        // update map graph in real-time
        fetchGraph();
      }
    } catch (e) {
      console.error("Error toggling completed status:", e);
    }
  };

  // =====================
  // EDITABLE CONTENT
  // =====================
  const startEditing = (section: string) => {
    if (!selectedProblem) return;
    const contentMap: Record<string, string> = {
      title: selectedProblem.title || "",
      description: selectedProblem.description || "",
      solution: selectedProblem.solution_markdown || "",
      mermaid: selectedProblem.mermaid_code || "",
    };
    setEditingSection(section);
    setEditBuffer(contentMap[section] || "");
  };

  const cancelEditing = () => {
    setEditingSection(null);
    setEditBuffer("");
  };

  const saveEdit = async () => {
    if (!selectedProblem || !editingSection) return;
    setIsSaving(true);

    const fieldMap: Record<string, string> = {
      title: "title",
      description: "description",
      solution: "solution_markdown",
      mermaid: "mermaid_code",
    };

    try {
      const res = await fetch(`${API_BASE_URL}/problems/${selectedProblem.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [fieldMap[editingSection]]: editBuffer })
      });
      if (res.ok) {
        const updated = await res.json();
        setSelectedProblem(updated);
        setEditingSection(null);
        setEditBuffer("");
        // Refresh graph in case title changed
        if (editingSection === "title") fetchGraph();
      }
    } catch (e) {
      console.error("Error saving edit:", e);
    } finally {
      setIsSaving(false);
    }
  };

  // =====================
  // EXCALIDRAW AUTO-SAVE
  // =====================
  const handleExcalidrawSave = useCallback(async (elementsJson: string) => {
    if (!selectedProblem) return;
    try {
      await fetch(`${API_BASE_URL}/problems/${selectedProblem.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ excalidraw_json: elementsJson })
      });
      // Silently update local state so switching tabs preserves drawing
      setSelectedProblem((prev: any) => prev ? { ...prev, excalidraw_json: elementsJson } : prev);
    } catch (e) {
      console.error("Excalidraw auto-save error:", e);
    }
  }, [selectedProblem?.id]);

  // =====================
  // GRAPH EDITING CALLBACKS
  // =====================
  const handleGraphAddProblem = async (title: string, type: string) => {
    // This triggers the solve flow
    setProblemTitle(title);
    setProblemType(type);
    setProblemDesc("");
    setShowSolveModal(true);
  };

  const handleGraphAddPattern = async (id: string, name: string, description: string, type: string) => {
    try {
      await fetch(`${API_BASE_URL}/patterns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, name, description, type })
      });
      fetchGraph();
    } catch (e) {
      console.error("Error adding pattern:", e);
    }
  };

  const handleGraphDeleteNode = async (id: string, nodeType: "problem" | "pattern") => {
    const endpoint = nodeType === "problem" ? `problems/${id}` : `patterns/${id}`;
    try {
      await fetch(`${API_BASE_URL}/${endpoint}`, { method: "DELETE" });
      // If we deleted the selected problem, close panel
      if (nodeType === "problem" && selectedProblem?.id === id) {
        setSelectedProblem(null);
        setSplitRatio(100);
      }
      fetchGraph();
    } catch (e) {
      console.error("Error deleting node:", e);
    }
  };

  const handleGraphDeleteEdge = async (edgeId: string) => {
    // Edge IDs are formatted as "edge-{source}-{target}", we need the connection ID from backend
    // For now, we search the graph data for the matching connection
    // The backend connections table uses integer IDs, but graph edges use composite string IDs
    // We'll try to find and delete via the connection endpoint
    try {
      // For graph edge deletion, we need to find the connection in the backend
      // The edge id format is "edge-{source_id}-{target_id}"
      const parts = edgeId.replace("edge-", "").split("-");
      // Since IDs can contain dashes, we need to try to match against known connections
      // For now, refresh the graph data
      console.log("Edge deletion requested for:", edgeId);
      fetchGraph();
    } catch (e) {
      console.error("Error deleting edge:", e);
    }
  };

  // Submit new custom problem to backend Gemini agent for solving
  const handleSolveNewProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemTitle.trim()) return;

    setShowSolveModal(false);
    setIsLoading(true);
    
    // Animate loader steps for premium look
    const steps = [
      "Analyzing question parameters...",
      "Mapping software patterns...",
      "Synthesizing optimal complexity boundaries...",
      "Compiling executable solutions...",
      "Generating Excalidraw conceptual schematics...",
      "Structuring Mermaid architectural flows..."
    ];
    let stepIdx = 0;
    setLoadingStep(steps[0]);
    const stepInterval = setInterval(() => {
      stepIdx = (stepIdx + 1) % steps.length;
      setLoadingStep(steps[stepIdx]);
    }, 2800);

    try {
      const res = await fetch(`${API_BASE_URL}/solve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problem_title: problemTitle,
          problem_description: problemDesc,
          type: problemType
        })
      });

      clearInterval(stepInterval);

      if (res.ok) {
        const data = await res.json();
        await fetchGraph(); // refresh nodes graph
        setSelectedProblem(data); // open solved details
        setSplitRatio(30); // auto-expand right pane
        setChatMessages([
          { role: "agent", content: `Hello! I've solved "${data.title}" and mapped it on your 2D grid. Ask me any conceptual questions or system optimizations here!` }
        ]);
        setSelectedTab("details");
      } else {
        alert("Failed to solve the topic. Check your Gemini API Key in the backend `.env` file.");
      }
    } catch (err) {
      clearInterval(stepInterval);
      console.error("Error solving problem:", err);
      alert("Error contacting local API server. Make sure your FastAPI backend is running.");
    } finally {
      setIsLoading(false);
      setProblemTitle("");
      setProblemDesc("");
    }
  };

  // Send follow-up chat context messages to backend agent
  const handleSendChatMessage = async () => {
    if (!chatInput.trim() || !selectedProblem || isChatSending) return;
    
    const userMessage = chatInput;
    setChatMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setChatInput("");
    setIsChatSending(true);

    try {
      const chatHistory = chatMessages.map((m) => ({
        role: m.role,
        content: m.content
      }));

      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problem_id: selectedProblem.id,
          message: userMessage,
          history: chatHistory
        })
      });

      if (res.ok) {
        const data = await res.json();
        setChatMessages((prev) => [...prev, { role: "agent", content: data.response }]);
      }
    } catch (e) {
      console.error("Chat error:", e);
      setChatMessages((prev) => [...prev, { role: "agent", content: "I ran into a connection issue. Check your FastAPI backend console logs." }]);
    } finally {
      setIsChatSending(false);
    }
  };

  // Extract separate code snippets if embedded in Markdown
  const getExtractedCode = () => {
    if (!selectedProblem || !selectedProblem.solution_markdown) return "";
    const raw = selectedProblem.solution_markdown;
    const regex = /```(python|javascript|cpp|java)\n([\s\S]*?)\n```/g;
    let match;
    const codes: string[] = [];
    while ((match = regex.exec(raw)) !== null) {
      codes.push(`// --- ${match[1].toUpperCase()} SOLUTION ---\n${match[2]}`);
    }
    return codes.join("\n\n") || "// Detailed solutions included in Details tab.";
  };

  const hasProblem = !!selectedProblem;

  return (
    <div ref={containerRef} className={`app-container ${theme === "light" ? "light-theme" : ""}`}>
      {/* Visual Header bar */}
      <div className="dashboard-header">
        <div className="header-brand">
          <div className="brand-logo" />
          <h1>NeuralDraft</h1>
        </div>
        <div className="header-actions">
          <button className="btn-glow" onClick={() => setShowSolveModal(true)}>
            <Plus size={16} />
            <span>Solve New Topic</span>
          </button>
        </div>
      </div>

      {/* 2D Interactive Grid mapping */}
      <div className="left-pane" style={{ flex: `0 0 ${hasProblem ? splitRatio : 100}%` }}>
        {graphData.nodes.length > 0 ? (
          <InteractiveGraph 
            graphData={graphData} 
            onSelectProblem={handleSelectProblem}
            onAddProblem={handleGraphAddProblem}
            onAddPattern={handleGraphAddPattern}
            onDeleteNode={handleGraphDeleteNode}
            onDeleteEdge={handleGraphDeleteEdge}
          />
        ) : (
          <div className="loader-wrapper" style={{ height: "100%", width: "100%" }}>
            <div className="spinner" />
            <p>Seeding initial prebuilt libraries...</p>
          </div>
        )}
      </div>

      {/* Draggable Resize Handle */}
      {hasProblem && (
        <div className="resize-handle" onMouseDown={handleResizeStart}>
          <div className="resize-handle-grip" />
        </div>
      )}

      {/* Right Drawer Solver Panel */}
      {hasProblem ? (
        <div className="right-pane" style={{ flex: `0 0 ${100 - splitRatio}%` }}>
          {/* Header Metadata pane */}
          <div style={{ padding: "24px 24px 16px 24px", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span className={`difficulty-badge ${selectedProblem.difficulty}`}>
                  {selectedProblem.difficulty}
                </span>
                <span style={{ fontSize: "0.7rem", color: "#64748b", textTransform: "uppercase", fontWeight: 700, letterSpacing: "0.05em" }}>
                  {selectedProblem.type === "dsa" ? "Algorithm DSA" : "System Design"}
                </span>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button 
                  className="btn-secondary" 
                  style={{ padding: "6px 10px", fontSize: "0.75rem" }}
                  onClick={() => { setSelectedProblem(null); setSplitRatio(100); setEditingSection(null); }}
                  title="Close panel"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
            
            {/* Editable Title */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
              {editingSection === "title" ? (
                <input
                  type="text"
                  className="edit-inline-input edit-title-input"
                  value={editBuffer}
                  onChange={(e) => setEditBuffer(e.target.value)}
                  autoFocus
                />
              ) : (
                <h2 style={{ fontSize: "1.4rem", fontWeight: 700, color: "#ffffff", flex: 1 }}>
                  {selectedProblem.title}
                </h2>
              )}
              <EditButton
                isActive={editingSection === "title"}
                onEdit={() => startEditing("title")}
                onSave={saveEdit}
                onCancel={cancelEditing}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {selectedProblem.patterns?.map((pat: any) => (
                  <span 
                    key={pat.id} 
                    style={{ 
                      fontSize: "0.7rem", 
                      color: "#818cf8", 
                      background: "rgba(99, 102, 241, 0.08)",
                      border: "1px solid rgba(99, 102, 241, 0.2)",
                      padding: "2px 8px",
                      borderRadius: "99px"
                    }}
                  >
                    {pat.name}
                  </span>
                ))}
              </div>
              <button 
                onClick={handleToggleVisited}
                className="btn-secondary" 
                style={{ 
                  borderColor: selectedProblem.visited ? "#10b981" : "rgba(255,255,255,0.07)",
                  color: selectedProblem.visited ? "#34d399" : "#94a3b8",
                  background: selectedProblem.visited ? "rgba(16, 185, 129, 0.05)" : "transparent"
                }}
              >
                <CheckCircle2 size={14} style={{ color: selectedProblem.visited ? "#10b981" : "inherit" }} />
                <span>{selectedProblem.visited ? "Solved & Completed" : "Mark Solved"}</span>
              </button>
            </div>
          </div>

          {/* Solver Tabs */}
          <div className="panel-tabs">
            <button 
              className={selectedTab === "details" ? "active" : ""} 
              onClick={() => setSelectedTab("details")}
            >
              Details Walkthrough
            </button>
            <button 
              className={selectedTab === "code" ? "active" : ""} 
              onClick={() => setSelectedTab("code")}
            >
              Interactive Code
            </button>
            <button 
              className={selectedTab === "mermaid" ? "active" : ""} 
              onClick={() => setSelectedTab("mermaid")}
            >
              Architect Charts
            </button>
            <button 
              className={selectedTab === "whiteboard" ? "active" : ""} 
              onClick={() => setSelectedTab("whiteboard")}
            >
              Excalidraw
            </button>
          </div>

          {/* Tab View Contents */}
          <div className="panel-content">
            {selectedTab === "details" && (
              <>
                {/* Editable Description */}
                <div className="editable-section">
                  <div className="editable-section-header">
                    <h3 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#818cf8" }}>Description</h3>
                    <EditButton
                      isActive={editingSection === "description"}
                      onEdit={() => startEditing("description")}
                      onSave={saveEdit}
                      onCancel={cancelEditing}
                    />
                  </div>
                  {editingSection === "description" ? (
                    <textarea
                      className="edit-textarea"
                      value={editBuffer}
                      onChange={(e) => setEditBuffer(e.target.value)}
                      rows={4}
                      autoFocus
                    />
                  ) : (
                    <p style={{ fontSize: "0.9rem", color: "#94a3b8", lineHeight: 1.6 }}>
                      {selectedProblem.description || "No description available."}
                    </p>
                  )}
                </div>

                {/* Editable Solution */}
                <div className="editable-section">
                  <div className="editable-section-header">
                    <h3 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#818cf8" }}>Solution</h3>
                    <EditButton
                      isActive={editingSection === "solution"}
                      onEdit={() => startEditing("solution")}
                      onSave={saveEdit}
                      onCancel={cancelEditing}
                    />
                  </div>
                  {editingSection === "solution" ? (
                    <textarea
                      className="edit-textarea edit-textarea-large"
                      value={editBuffer}
                      onChange={(e) => setEditBuffer(e.target.value)}
                      rows={12}
                      autoFocus
                    />
                  ) : (
                    <CustomMarkdown content={selectedProblem.solution_markdown} />
                  )}
                </div>

                {/* AI Drawer Q&A Support */}
                <div className="chat-drawer">
                  <h3 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#818cf8", display: "flex", gap: "6px", alignItems: "center" }}>
                    <Sparkles size={14} />
                    <span>Ask Context Agent</span>
                  </h3>
                  <div className="chat-messages">
                    {chatMessages.map((msg, index) => (
                      <div key={index} className={`message ${msg.role}`}>
                        {msg.content}
                      </div>
                    ))}
                    {isChatSending && (
                      <div className="message agent" style={{ display: "flex", gap: "4px", padding: "8px 12px" }}>
                        <div className="spinner" style={{ width: "12px", height: "12px", border: "1.5px solid rgba(255,255,255,0.1)", borderTopColor: "#818cf8" }} />
                        <span>Typing optimization details...</span>
                      </div>
                    )}
                  </div>
                  <div className="chat-input-wrapper">
                    <input 
                      type="text" 
                      placeholder="Ask for edge cases, space constraints..." 
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSendChatMessage()}
                    />
                    <button onClick={handleSendChatMessage}>
                      <Send size={14} />
                    </button>
                  </div>
                </div>
              </>
            )}

            {selectedTab === "code" && (
              <div className="code-container">
                <div className="code-header">
                  <h3 style={{ fontSize: "0.95rem" }}>Executable Solution Patterns</h3>
                  <span style={{ fontSize: "0.75rem", color: "#64748b" }}>Read-Only Codeblock</span>
                </div>
                <pre className="code-block">
                  <code>{getExtractedCode()}</code>
                </pre>
              </div>
            )}

            {selectedTab === "mermaid" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="editable-section-header">
                  <h3 style={{ fontSize: "0.95rem" }}>Sequence & Algorithmic Blueprint</h3>
                  <EditButton
                    isActive={editingSection === "mermaid"}
                    onEdit={() => startEditing("mermaid")}
                    onSave={saveEdit}
                    onCancel={cancelEditing}
                  />
                </div>
                {editingSection === "mermaid" ? (
                  <textarea
                    className="edit-textarea edit-textarea-large"
                    value={editBuffer}
                    onChange={(e) => setEditBuffer(e.target.value)}
                    rows={10}
                    autoFocus
                    style={{ fontFamily: "'Fira Code', monospace", fontSize: "0.85rem" }}
                  />
                ) : (
                  <MermaidRenderer chartCode={selectedProblem.mermaid_code || "graph LR\n  A[Placeholder]"} />
                )}
              </div>
            )}

            {selectedTab === "whiteboard" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ fontSize: "0.95rem" }}>Interactive Whiteboard Schema</h3>
                  <span style={{ fontSize: "0.7rem", color: "#10b981", display: "flex", alignItems: "center", gap: "4px" }}>
                    <MapPin size={10} /> Auto-Saving Canvas
                  </span>
                </div>
                <ExcalidrawEmbed 
                  key={`excalidraw-${selectedProblem.id}-${theme}`} 
                  elementsJson={selectedProblem.excalidraw_json || "[]"} 
                  theme={theme}
                  onSave={handleExcalidrawSave}
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="right-pane empty-state" style={{ flex: "0 0 0%", overflow: "hidden", padding: 0, minWidth: 0 }}>
        </div>
      )}

      {/* Solve Modal overlay popup */}
      {showSolveModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2 style={{ color: "#ffffff", display: "flex", gap: "8px", alignItems: "center" }}>
              <Sparkles size={20} style={{ color: "#818cf8" }} />
              <span>Solve & Map New Topic</span>
            </h2>
            <form onSubmit={handleSolveNewProblem} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div className="form-group">
                <label>Problem / Question Title</label>
                <input 
                  type="text" 
                  placeholder="e.g. Trapping Rain Water, or Scale a Social Feed"
                  value={problemTitle}
                  onChange={(e) => setProblemTitle(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Concept / Type</label>
                <select value={problemType} onChange={(e) => setProblemType(e.target.value)}>
                  <option value="dsa">DSA (Data Structures & Algorithms)</option>
                  <option value="system_design">System Design Architecture</option>
                </select>
              </div>
              <div className="form-group">
                <label>Question Description / Details (Optional)</label>
                <textarea 
                  placeholder="Paste LeetCode constraints, API endpoints, read/write ratios, etc..."
                  value={problemDesc}
                  onChange={(e) => setProblemDesc(e.target.value)}
                />
              </div>
              
              <div className="form-group" style={{ marginTop: "4px", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "14px" }}>
                <label style={{ display: "block", marginBottom: "8px", color: "#818cf8" }}>Or Select a Premium Demo Test Prompt (Runs instantly without API Key!):</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: "0.75rem", padding: "6px 12px" }}
                    onClick={() => {
                      setProblemTitle("LeetCode 42 - Trapping Rain Water");
                      setProblemType("dsa");
                      setProblemDesc("Analyze the standard elevation map question and trap rain water using two pointers.");
                    }}
                  >
                    Trapping Rain Water (DSA)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: "0.75rem", padding: "6px 12px" }}
                    onClick={() => {
                      setProblemTitle("LeetCode 239 - Sliding Window Maximum");
                      setProblemType("dsa");
                      setProblemDesc("Compute the maximum element inside a sliding window of size k in linear time.");
                    }}
                  >
                    Sliding Window Max (DSA)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: "0.75rem", padding: "6px 12px" }}
                    onClick={() => {
                      setProblemTitle("Design a Distributed Rate Limiter");
                      setProblemType("system_design");
                      setProblemDesc("Build a rate limiting service layer using token bucket or sliding window using Redis cache.");
                    }}
                  >
                    Rate Limiter (System Design)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: "0.75rem", padding: "6px 12px" }}
                    onClick={() => {
                      setProblemTitle("Design a Real-Time Chat System (e.g. WhatsApp)");
                      setProblemType("system_design");
                      setProblemDesc("Scale WebSocket gateways and column-oriented Cassandra DBs for real-time messaging delivery.");
                    }}
                  >
                    WhatsApp Chat (System Design)
                  </button>
                </div>
              </div>

              <div className="modal-actions" style={{ marginTop: "6px" }}>
                <button type="button" className="btn-secondary" onClick={() => setShowSolveModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-glow">
                  Solve Concept
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global AI Solving Overlay Loader */}
      {isLoading && (
        <div className="modal-overlay" style={{ background: "rgba(3, 2, 8, 0.85)" }}>
          <div className="loader-wrapper">
            <div className="spinner" style={{ width: "50px", height: "50px" }} />
            <h2 style={{ fontSize: "1.2rem", fontWeight: 600, color: "#ffffff" }}>
              Antigravity AI is Solving
            </h2>
            <p style={{ color: "#818cf8", fontSize: "0.85rem", fontStyle: "normal" }}>
              {loadingStep}
            </p>
          </div>
        </div>
      )}

      {/* Status Footer Bar */}
      <div className="status-footer">
        <div className="status-left">
          <div className={`status-indicator ${aiStatus.backend === "online" ? "connected" : aiStatus.backend === "checking" ? "checking" : "disconnected"}`}>
            <div className="status-dot-live" />
            <span>
              {aiStatus.backend === "online"
                ? aiStatus.mode === "live"
                  ? "Gemini AI Connected"
                  : "Demo Mode (No API Key)"
                : aiStatus.backend === "checking"
                  ? "Connecting..."
                  : "Backend Offline"}
            </span>
          </div>
          {aiStatus.backend === "offline" && (
            <span style={{ color: "#f43f5e", fontSize: "0.68rem" }}>
              Start backend: uvicorn main:app --reload
            </span>
          )}
          {aiStatus.backend === "online" && aiStatus.mode === "demo" && (
            <span style={{ fontSize: "0.68rem", color: "#f59e0b" }}>
              Add GEMINI_API_KEY in backend/.env for live AI
            </span>
          )}
        </div>
        <div className="status-right">
          <button
            className="footer-btn solve-shortcut"
            onClick={() => setShowSolveModal(true)}
          >
            <Plus size={11} />
            <span>Solve New</span>
          </button>
          <button
            className="footer-btn theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={11} /> : <Moon size={11} />}
            <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
