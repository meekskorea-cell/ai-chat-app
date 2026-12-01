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
import { Textarea } from "@/components/ui/textarea";
import type { McpCatalogExport, McpServerConfig } from "@/types/mcp";

type ImportExportDialogProps = {
  mode: "import" | "export";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  servers: McpServerConfig[];
  onImport: (servers: McpServerConfig[]) => void;
};

function toCatalog(servers: McpServerConfig[]): McpCatalogExport {
  const mcpServers: McpCatalogExport["mcpServers"] = {};

  for (const server of servers) {
    if (server.transport === "stdio") {
      mcpServers[server.name] = {
        command: server.command,
        args: server.args,
        env: server.env,
      };
    } else {
      mcpServers[server.name] = {
        type: "http",
        url: server.url,
        headers: server.headers,
      };
    }
  }

  return { mcpServers };
}

function fromCatalog(catalog: McpCatalogExport): McpServerConfig[] {
  return Object.entries(catalog.mcpServers).map(([name, config]) => {
    if (config.type === "http" || config.url) {
      return {
        id: crypto.randomUUID(),
        name,
        transport: "streamable-http" as const,
        url: config.url ?? "",
        headers: config.headers ?? {},
      };
    }

    return {
      id: crypto.randomUUID(),
      name,
      transport: "stdio" as const,
      command: config.command ?? "",
      args: config.args ?? [],
      env: config.env ?? {},
    };
  });
}

export function ImportExportDialog({
  mode,
  open,
  onOpenChange,
  servers,
  onImport,
}: ImportExportDialogProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === "export") {
      setText(JSON.stringify(toCatalog(servers), null, 2));
    } else {
      setText(`{
  "mcpServers": {
    "example": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "./"]
    }
  }
}`);
    }
  }, [open, mode, servers]);

  const handleImport = () => {
    try {
      const parsed = JSON.parse(text) as McpCatalogExport;
      if (!parsed?.mcpServers || typeof parsed.mcpServers !== "object") {
        throw new Error("mcpServers 객체가 필요합니다.");
      }
      onImport(fromCatalog(parsed));
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "JSON 파싱에 실패했습니다.");
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" showCloseButton>
        <DialogHeader>
          <DialogTitle>
            {mode === "import" ? "JSON 가져오기" : "JSON 내보내기"}
          </DialogTitle>
          <DialogDescription>
            Cursor/Claude Desktop 형식의 `mcpServers` JSON을 지원합니다.
          </DialogDescription>
        </DialogHeader>

        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          readOnly={mode === "export"}
          className="min-h-64 font-mono text-xs"
        />
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            닫기
          </Button>
          {mode === "export" ? (
            <Button onClick={handleCopy}>클립보드 복사</Button>
          ) : (
            <Button onClick={handleImport}>가져오기</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
