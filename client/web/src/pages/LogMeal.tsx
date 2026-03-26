import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createAnalysisSocket, type ServerMessage } from "../lib/api";

interface Message {
  role: "user" | "agent";
  text: string;
  photo?: string;
}

interface ToolStatus {
  name: string;
  status: "started" | "completed";
}

export default function LogMeal() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingText, setStreamingText] = useState("");
  const [thinking, setThinking] = useState<string | null>(null);
  const [tools, setTools] = useState<ToolStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState("");
  const [done, setDone] = useState(false);
  const socketRef = useRef<ReturnType<typeof createAnalysisSocket> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  const handleServerMessage = useCallback((msg: ServerMessage) => {
    switch (msg.type) {
      case "text_delta":
        setStreamingText((prev) => prev + msg.content);
        setThinking(null);
        scrollToBottom();
        break;
      case "thinking":
        setThinking(msg.status);
        break;
      case "tool_use":
        setTools((prev) => {
          const existing = prev.findIndex((t) => t.name === msg.name);
          if (existing >= 0) {
            const updated = [...prev];
            updated[existing] = { name: msg.name, status: msg.status };
            return updated;
          }
          return [...prev, { name: msg.name, status: msg.status }];
        });
        break;
      case "text_done":
        setStreamingText("");
        setThinking(null);
        setTools([]);
        setMessages((prev) => [...prev, { role: "agent", text: msg.content }]);
        setLoading(false);
        if (msg.content.toLowerCase().includes("logged") || msg.content.toLowerCase().includes("remaining")) {
          setDone(true);
        }
        scrollToBottom();
        break;
      case "error":
        setStreamingText("");
        setThinking(null);
        setLoading(false);
        setMessages((prev) => [...prev, { role: "agent", text: `Error: ${msg.message}` }]);
        scrollToBottom();
        break;
    }
  }, []);

  const handlePhoto = useCallback(async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1];

      setMessages([{ role: "user", text: "Sent a meal photo", photo: dataUrl }]);
      setLoading(true);
      setStreamingText("");
      setTools([]);
      scrollToBottom();

      const socket = createAnalysisSocket(handleServerMessage, () => {
        setLoading(false);
      });
      socketRef.current = socket;

      try {
        await socket.ready;
        socket.analyze(base64);
      } catch {
        setMessages((prev) => [...prev, { role: "agent", text: "Failed to connect. Please try again." }]);
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  }, [handleServerMessage]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: userMsg }]);
    setLoading(true);
    setStreamingText("");
    setTools([]);
    scrollToBottom();

    if (socketRef.current) {
      socketRef.current.send(userMsg);
    } else {
      const socket = createAnalysisSocket(handleServerMessage, () => setLoading(false));
      socketRef.current = socket;
      try {
        await socket.ready;
        socket.send(userMsg);
      } catch {
        setMessages((prev) => [...prev, { role: "agent", text: "Connection failed." }]);
        setLoading(false);
      }
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith("image/")) handlePhoto(file);
  }, [handlePhoto]);

  const toolLabel = (name: string) => {
    const labels: Record<string, string> = {
      nutrition_lookup: "Looking up nutrition",
      log_meal: "Logging meal",
      my_meals: "Checking memory",
      daily_summary: "Getting daily totals",
    };
    return labels[name] || name;
  };

  return (
    <div className="flex flex-col h-screen max-w-lg mx-auto">
      <div className="p-4 border-b border-slate-700 flex items-center gap-3">
        <button onClick={() => { socketRef.current?.close(); navigate("/"); }} className="text-slate-400 hover:text-slate-200">&larr;</button>
        <h1 className="text-lg font-semibold text-slate-100">Log Meal</h1>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="border-2 border-dashed border-slate-600 rounded-xl p-8 text-center cursor-pointer hover:border-[#FF5A2D] transition-colors mt-8"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mx-auto mb-3 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <p className="text-slate-300 mb-2">Take a photo or drag & drop</p>
            <p className="text-slate-500 text-sm mb-4">Snap your meal for instant analysis</p>
            <label className="inline-block bg-[#FF5A2D] text-white px-6 py-2.5 rounded-lg cursor-pointer font-medium hover:bg-[#FF7A4D] transition-colors">
              Choose Photo
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && handlePhoto(e.target.files[0])} />
            </label>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-xl px-4 py-3 ${msg.role === "user" ? "bg-[#FF5A2D] text-white" : "bg-slate-800 text-slate-200 border border-slate-700"}`}>
              {msg.photo && <img src={msg.photo} alt="Meal" className="w-full max-h-48 object-cover rounded-lg mb-2" />}
              <div className="text-sm whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: formatMarkdown(msg.text) }} />
            </div>
          </div>
        ))}

        {/* Streaming text (appears in real-time) */}
        {streamingText && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-xl px-4 py-3 bg-slate-800 text-slate-200 border border-slate-700">
              <div className="text-sm whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: formatMarkdown(streamingText) }} />
              <span className="inline-block w-1.5 h-4 bg-[#FF5A2D] animate-pulse ml-0.5" />
            </div>
          </div>
        )}

        {/* Tool status pills */}
        {tools.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tools.map((t) => (
              <div key={t.name} className={`text-xs px-3 py-1 rounded-full ${t.status === "completed" ? "bg-green-900/30 text-green-400 border border-green-800" : "bg-slate-800 text-slate-400 border border-slate-700 animate-pulse"}`}>
                {t.status === "completed" ? "✓" : "⟳"} {toolLabel(t.name)}
              </div>
            ))}
          </div>
        )}

        {/* Thinking indicator */}
        {thinking && !streamingText && (
          <div className="flex justify-start">
            <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 text-slate-400 text-sm">
                <span className="inline-block w-2 h-2 bg-[#FF5A2D] rounded-full animate-pulse" />
                {thinking}
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {messages.length > 0 && !done && (
        <div className="p-4 border-t border-slate-700">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder="Reply to the agent..."
              disabled={loading}
              className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-[#FF5A2D]"
            />
            <button
              onClick={handleSend}
              disabled={loading || !input.trim()}
              className="bg-[#FF5A2D] text-white px-4 py-2 rounded-lg font-medium hover:bg-[#FF7A4D] disabled:opacity-40 transition-colors text-sm"
            >
              Send
            </button>
          </div>
        </div>
      )}

      {done && (
        <div className="p-4 border-t border-slate-700">
          <button
            onClick={() => { socketRef.current?.close(); navigate("/"); }}
            className="w-full bg-[#22C55E] text-white py-3 rounded-xl font-medium text-lg hover:bg-[#16A34A] transition-colors"
          >
            Back to Dashboard
          </button>
        </div>
      )}
    </div>
  );
}

function formatMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/^### (.*)/gm, '<div class="font-semibold text-base mt-2 mb-1">$1</div>')
    .replace(/^> (.*)/gm, '<div class="border-l-2 border-slate-600 pl-2 text-slate-400 text-xs mt-1">$1</div>')
    .replace(/^- (.*)/gm, '<div class="ml-2">&#8226; $1</div>')
    .replace(/\n/g, "<br />");
}
