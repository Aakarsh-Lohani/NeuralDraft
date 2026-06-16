"use client";

import React, { useMemo } from "react";
import dynamic from "next/dynamic";

// Excalidraw v0.18+ requires explicit CSS import
import "@excalidraw/excalidraw/index.css";

// Excalidraw is browser-only and heavy, so we import it dynamically with SSR disabled
const Excalidraw = dynamic(
  async () => {
    const mod = await import("@excalidraw/excalidraw");
    return mod.Excalidraw;
  },
  { ssr: false }
);

interface ExcalidrawEmbedProps {
  elementsJson: string; // stringified JSON array of elements from backend
  theme?: "dark" | "light";
}

export default function ExcalidrawEmbed({ elementsJson, theme = "dark" }: ExcalidrawEmbedProps) {
  // useMemo ensures elements are parsed BEFORE the first render,
  // so Excalidraw's initialData receives the correct elements immediately on mount.
  // (useEffect runs AFTER render, which caused Excalidraw to initialize with [] )
  const parsedElements = useMemo(() => {
    try {
      if (!elementsJson || elementsJson === "[]") return [];
      const raw = JSON.parse(elementsJson);
      return raw.map((el: any, idx: number) => ({
        ...el,
        id: el.id || `el-${idx}`,
        seed: el.seed || Math.floor(Math.random() * 100000),
        version: el.version || 1,
        isDeleted: false,
        fillStyle: el.fillStyle || "solid",
        strokeWidth: el.strokeWidth || 1.5,
        strokeStyle: el.strokeStyle || "solid",
        roughness: el.roughness || 1,
        opacity: el.opacity || 100,
        strokeColor: el.strokeColor || (theme === "dark" ? "#818cf8" : "#4338ca"),
        backgroundColor: el.backgroundColor || "transparent",
      }));
    } catch (e) {
      console.error("Error parsing Excalidraw JSON:", e);
      return [];
    }
  }, [elementsJson, theme]);

  return (
    <div className="glass-card" style={{ width: "100%", height: "420px", overflow: "hidden", position: "relative" }}>
      <Excalidraw
        theme={theme}
        initialData={{
          elements: parsedElements,
          appState: {
            viewBackgroundColor: theme === "dark" ? "#090815" : "#f8f9fc",
            gridSize: 20,
          },
        }}
        UIOptions={{
          canvasActions: {
            changeViewBackgroundColor: false,
            clearCanvas: true,
            loadScene: false,
            saveToActiveFile: false,
          },
        }}
      />
    </div>
  );
}
