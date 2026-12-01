"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import type { McpServerConfig, McpTransport } from "@/types/mcp";

type ServerEditorDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: McpServerConfig | null;
  onSave: (server: McpServerConfig) => void;
};

function emptyServer(): McpServerConfig {
  return {
    id: "",
    name: "",
    transport: "stdio",
    command: "npx",
    args: [],
    env: {},
    url: "",
    headers: {},
  };
}

export function ServerEditorDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: ServerEditorDialogProps) {
  const [draft, setDraft] = useState<McpServerConfig>(emptyServer());
  const [argsText, setArgsText] = useState("");
  const [envText, setEnvText] = useState("");
  const [headersText, setHeadersText] = useState("");

  useEffect(() => {
    if (!open) return;
    const next = initial ?? emptyServer();
    setDraft(next);
    setArgsText((next.args ?? []).join(" "));
    setEnvText(
      Object.entries(next.env ?? {})
        .map(([key, value]) => `${key}=${value}`)
        .join("\n")
    );
    setHeadersText(
      Object.entries(next.headers ?? {})
        .map(([key, value]) => `${key}: ${value}`)
        .join("\n")
    );
  }, [open, initial]);

  const setTransport = (transport: McpTransport) => {
    setDraft((prev) => ({ ...prev, transport }));
  };

  const handleSave = () => {
    const name = draft.name.trim();
    if (!name) return;

    const env: Record<string, string> = {};
    for (const line of envText.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const idx = trimmed.indexOf("=");
      if (idx === -1) continue;
      env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
    }

    const headers: Record<string, string> = {};
    for (const line of headersText.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const idx = trimmed.indexOf(":");
      if (idx === -1) continue;
      headers[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
    }

    onSave({
      ...draft,
      id: draft.id || crypto.randomUUID(),
      name,
      args: argsText
        .split(" ")
        .map((part) => part.trim())
        .filter(Boolean),
      env,
      headers,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" showCloseButton>
        <DialogHeader>
          <DialogTitle>
            {initial ? "MCP 서버 수정" : "MCP 서버 추가"}
          </DialogTitle>
          <DialogDescription>
            STDIO 또는 Streamable HTTP 설정을 입력하세요. (UI 미리보기)
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="server-name">서버 이름</Label>
            <Input
              id="server-name"
              value={draft.name}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, name: event.target.value }))
              }
              placeholder="filesystem"
            />
          </div>

          <div className="grid gap-2">
            <Label>Transport</Label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["stdio", "STDIO"],
                  ["streamable-http", "Streamable HTTP"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTransport(value)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm transition-colors",
                    draft.transport === value
                      ? "border-foreground bg-foreground text-background"
                      : "border-border hover:bg-muted"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {draft.transport === "stdio" ? (
            <>
              <div className="grid gap-2">
                <Label htmlFor="command">Command</Label>
                <Input
                  id="command"
                  value={draft.command ?? ""}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      command: event.target.value,
                    }))
                  }
                  placeholder="npx"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="args">Args (공백 구분)</Label>
                <Input
                  id="args"
                  value={argsText}
                  onChange={(event) => setArgsText(event.target.value)}
                  placeholder="-y @modelcontextprotocol/server-filesystem ./"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="env">Env (KEY=VALUE, 줄바꿈)</Label>
                <Textarea
                  id="env"
                  value={envText}
                  onChange={(event) => setEnvText(event.target.value)}
                  placeholder={"API_KEY=...\nDEBUG=1"}
                  className="min-h-24"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="url">URL</Label>
                <Input
                  id="url"
                  value={draft.url ?? ""}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, url: event.target.value }))
                  }
                  placeholder="https://api.example.com/mcp"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="headers">Headers (Key: Value, 줄바꿈)</Label>
                <Textarea
                  id="headers"
                  value={headersText}
                  onChange={(event) => setHeadersText(event.target.value)}
                  placeholder={"Authorization: Bearer ***\nX-Tenant: acme"}
                  className="min-h-24"
                />
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            취소
          </Button>
          <Button onClick={handleSave} disabled={!draft.name.trim()}>
            저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
