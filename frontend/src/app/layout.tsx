import type { Metadata } from "next";
import "./globals.scss";

export const metadata: Metadata = {
  title: "NeuralDraft | AI-Driven DSA & System Design Space",
  description: "An interactive, dynamic full-stack workspace mapping software patterns, solving algorithm challenges, and drawing interactive flowcharts with Excalidraw.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <div className="cosmic-bg" />
        {children}
      </body>
    </html>
  );
}
