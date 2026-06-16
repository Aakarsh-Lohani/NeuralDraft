"use client";

import React, { useEffect, useRef, useState } from "react";
import mermaid from "mermaid";

interface MermaidRendererProps {
  chartCode: string;
}

// Generate unique IDs for Mermaid elements to prevent styling leaks
let currentId = 0;

export default function MermaidRenderer({ chartCode }: MermaidRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgContent, setSvgContent] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [elementId, setElementId] = useState<string>("");

  useEffect(() => {
    setElementId(`mermaid-chart-${currentId++}`);
  }, []);

  useEffect(() => {
    if (!chartCode || !elementId) return;

    // Initialize Mermaid Configuration
    mermaid.initialize({
      startOnLoad: false,
      theme: "dark",
      themeVariables: {
        background: "#0d0b1a",
        primaryColor: "#6366f1",
        primaryTextColor: "#f8fafc",
        lineColor: "#818cf8",
        actorBorder: "#3b82f6",
        signalColor: "#06b6d4",
      },
      securityLevel: "loose",
    });

    const renderChart = async () => {
      try {
        setError("");
        // Clean out any formatting markers
        let cleanCode = chartCode.trim();
        if (cleanCode.startsWith("```mermaid")) {
          cleanCode = cleanCode.substring(10);
        }
        if (cleanCode.endsWith("```")) {
          cleanCode = cleanCode.substring(0, cleanCode.length - 3);
        }
        cleanCode = cleanCode.trim();

        const { svg } = await mermaid.render(elementId, cleanCode);
        setSvgContent(svg);
      } catch (err: any) {
        console.error("Mermaid Render Error:", err);
        setError("Failed to compile syntax-correct Mermaid flow chart.");
        // Reset mermaid internal state to prevent lockups on bad syntax
        mermaid.initialize({ securityLevel: "loose" });
      }
    };

    renderChart();
  }, [chartCode, elementId]);

  if (error) {
    return (
      <div className="glass-card" style={{ padding: "16px", borderColor: "#f43f5e", color: "#f43f5e" }}>
        <p style={{ fontWeight: 600, fontSize: "0.85rem" }}>{error}</p>
        <pre style={{ fontSize: "0.75rem", marginTop: "8px", overflowX: "auto" }}>{chartCode}</pre>
      </div>
    );
  }

  return (
    <div 
      className="glass-card" 
      style={{ 
        display: "flex", 
        justifyContent: "center", 
        padding: "24px", 
        background: "#0d0b1a",
        overflowX: "auto",
        minHeight: "200px" 
      }}
    >
      <div 
        ref={containerRef} 
        style={{ width: "100%", maxWidth: "100%" }}
        dangerouslySetInnerHTML={{ __html: svgContent || `<div class="loader-wrapper"><div class="spinner"></div></div>` }}
      />
    </div>
  );
}
