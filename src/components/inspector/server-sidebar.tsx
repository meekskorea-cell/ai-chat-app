"use client";

import {
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "cn";
import type { McpConnectionStatus, McpServerConfig } from "@/types/mcp";

type ServerSidebarProps = {
  servers: McpServerConfig[];
  selectedId: string | null;
  statusById: Record<string, McpConnectionStatus>;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onEdit: (server: McpServerConfig) => void;
  onDelete: (id: string) => void;
  onImport: () => void;
  onExport: () => void;
};

const STATUS_LABEL: Record<McpConnectionStatus, string> = {
  disconnected: "Disconnected",
  connecting: "Connecting",
  connected: "Connected",
  error: "Error",
};

const STATUS_CLASS: Record<McpConnectionStatus, string> = {
  disconnected: "bg-muted text-muted-foreground",
  connecting: "bg-amber-100 text-amber-800",
  connected: "bg-emerald-100 text-emerald-800",
  error: "bg-destructive/15 text-destructive",
};

export function ServerSidebar({
  servers,
  selectedId,
  statusById,
  onSelect,
  onAdd,
  onEdit,
  onDelete,
  onImport,
  onExport,
}: ServerSidebarProps) {
  return (
    <aside className="flex w-full flex-col border-r border-border bg-background md:w-80">
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">MCP Servers</h2>
            <p className="text-xs text-muted-foreground">
              추가 · 연결 · JSON 가져오기/내보내기
            </p>
          </div>
          <Button size="icon-sm" onClick={onAdd} aria-label="서버 추가">
            <Plus />
          </Button>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={onImport}
          >
            <Upload />
            Import
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={onExport}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-1 p-2">
          {servers.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">
              등록된 서버가 없습니다.
            </p>
          ) : (
            servers.map((server) => {
              const status = statusById[server.id] ?? "disconnected";
              const selected = server.id === selectedId;
              return (
                <div
                  key={server.id}
                  className={cn(
                    "group rounded-xl border px-3 py-2 transition-colors",
                    selected
                      ? "border-border bg-muted"
                      : "border-transparent hover:bg-muted/60"
                  )}
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => onSelect(server.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {server.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {server.transport === "stdio"
                            ? `STDIO · ${server.command ?? "-"}`
                            : `HTTP · ${server.url ?? "-"}`}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className={cn("shrink-0", STATUS_CLASS[status])}
                      >
                        {STATUS_LABEL[status]}
                      </Badge>
                    </div>
                  </button>
                  <div className="mt-2 flex justify-end gap-1 opacity-80 md:opacity-0 md:group-hover:opacity-100">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onEdit(server)}
                      aria-label="수정"
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onDelete(server.id)}
                      aria-label="삭제"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </aside>
  );
}
