"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Play, Square, Trash2, Send, Loader2 } from "lucide-react";

interface Props {
  projectId: string;
  onOutput?: (output: string) => void;
}

interface OutputLine {
  type: "stdout" | "stderr" | "command" | "system";
  content: string;
  timestamp: Date;
}

export function Terminal({ projectId, onOutput }: Props) {
  const [command, setCommand] = useState("");
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<OutputLine[]>([]);
  const [containerStatus, setContainerStatus] = useState<"unknown" | "running" | "stopped" | "starting">("unknown");
  const outputRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Scroll to bottom when output changes
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  // Check container status on mount
  useEffect(() => {
    checkContainerStatus();
  }, [projectId]);

  const checkContainerStatus = async () => {
    try {
      const response = await fetch(`/api/containers?projectId=${projectId}`);
      const data = await response.json();

      if (data.container) {
        setContainerStatus(data.container.status);
      } else {
        setContainerStatus("stopped");
      }
    } catch {
      setContainerStatus("unknown");
    }
  };

  const startContainer = async () => {
    setContainerStatus("starting");
    addOutput("system", "Starting container...");

    try {
      const response = await fetch("/api/containers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });

      const data = await response.json();

      if (!response.ok) {
        addOutput("stderr", `Error: ${data.error}`);
        setContainerStatus("stopped");
        return;
      }

      setContainerStatus("running");
      addOutput("system", "Container started successfully");
    } catch (error) {
      addOutput("stderr", "Failed to start container");
      setContainerStatus("stopped");
    }
  };

  const stopContainer = async () => {
    addOutput("system", "Stopping container...");

    try {
      await fetch(`/api/containers?projectId=${projectId}`, {
        method: "DELETE",
      });

      setContainerStatus("stopped");
      addOutput("system", "Container stopped");
    } catch {
      addOutput("stderr", "Failed to stop container");
    }
  };

  const executeCommand = async () => {
    if (!command.trim() || running) return;

    const cmd = command.trim();
    setCommand("");
    setRunning(true);

    addOutput("command", `$ ${cmd}`);

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch("/api/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          command: cmd,
          stream: true,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const data = await response.json();
        addOutput("stderr", data.error || "Command failed");
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        addOutput("stderr", "No response stream");
        return;
      }

      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === "stdout") {
                addOutput("stdout", data.data);
                onOutput?.(data.data);
              } else if (data.type === "stderr") {
                addOutput("stderr", data.data);
              } else if (data.type === "exit") {
                if (data.data !== 0) {
                  addOutput("system", `Exit code: ${data.data}`);
                }
              }
            } catch {
              // Skip invalid JSON
            }
          }
        }
      }
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        addOutput("system", "Command cancelled");
      } else {
        addOutput("stderr", "Command execution failed");
      }
    } finally {
      setRunning(false);
      abortControllerRef.current = null;
    }
  };

  const cancelCommand = () => {
    abortControllerRef.current?.abort();
  };

  const addOutput = (type: OutputLine["type"], content: string) => {
    setOutput((prev) => [...prev, { type, content, timestamp: new Date() }]);
  };

  const clearOutput = () => {
    setOutput([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      executeCommand();
    }
  };

  const getOutputColor = (type: OutputLine["type"]) => {
    switch (type) {
      case "stdout":
        return "text-green-400";
      case "stderr":
        return "text-red-400";
      case "command":
        return "text-blue-400";
      case "system":
        return "text-yellow-400";
      default:
        return "text-gray-400";
    }
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="py-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm">Terminal</CardTitle>
          <div className="flex items-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                containerStatus === "running"
                  ? "bg-green-500"
                  : containerStatus === "starting"
                  ? "bg-yellow-500 animate-pulse"
                  : "bg-gray-400"
              }`}
            />
            <span className="text-xs text-muted-foreground">
              {containerStatus === "running"
                ? "Running"
                : containerStatus === "starting"
                ? "Starting..."
                : "Stopped"}
            </span>
            {containerStatus === "stopped" || containerStatus === "unknown" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={startContainer}
              >
                <Play className="h-3 w-3 mr-1" />
                Start
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={stopContainer}
                disabled={containerStatus === "starting"}
              >
                <Square className="h-3 w-3 mr-1" />
                Stop
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={clearOutput}>
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
        {/* Output area */}
        <div
          ref={outputRef}
          className="flex-1 overflow-y-auto bg-gray-900 p-3 font-mono text-sm"
        >
          {output.length === 0 ? (
            <div className="text-gray-500">
              {containerStatus === "running"
                ? "Ready. Type a command below."
                : "Start the container to run commands."}
            </div>
          ) : (
            output.map((line, i) => (
              <div key={i} className={`whitespace-pre-wrap ${getOutputColor(line.type)}`}>
                {line.content}
              </div>
            ))
          )}
          {running && (
            <div className="flex items-center gap-2 text-gray-400">
              <Loader2 className="h-3 w-3 animate-spin" />
              Running...
            </div>
          )}
        </div>

        {/* Input area */}
        <div className="flex-shrink-0 border-t bg-gray-800 p-2">
          <div className="flex gap-2">
            <span className="text-green-400 font-mono self-center">$</span>
            <Input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                containerStatus === "running"
                  ? "Enter command..."
                  : "Start container first"
              }
              disabled={containerStatus !== "running" || running}
              className="flex-1 bg-transparent border-none text-white font-mono focus-visible:ring-0"
            />
            {running ? (
              <Button
                variant="destructive"
                size="sm"
                onClick={cancelCommand}
              >
                Cancel
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={executeCommand}
                disabled={containerStatus !== "running" || !command.trim()}
              >
                <Send className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
