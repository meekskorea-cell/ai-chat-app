"use client";

import Link from "next/link";
import { Server } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { McpServerConfig } from "@/types/mcp";

type McpServerPickerProps = {
  servers: McpServerConfig[];
  enabledIds: string[];
  onToggle: (serverId: string) => void;
  disabled?: boolean;
};

export function McpServerPicker({
  servers,
  enabledIds,
  onToggle,
  disabled = false,
}: McpServerPickerProps) {
  const enabledSet = new Set(enabledIds);

  return (
    <div className="border-t border-border px-4 pt-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Server className="size-3.5" />
          <span>채팅에서 사용할 MCP Server</span>
          {enabledIds.length > 0 ? (
            <Badge variant="secondary">{enabledIds.length}개 활성</Badge>
          ) : null}
        </div>
        <Link
          href="/inspector"
          className="text-xs text-muted-foreground underline-offset-2 hover:underline"
        >
          서버 관리
        </Link>
      </div>
      {servers.length === 0 ? (
        <p className="pb-2 text-xs text-muted-foreground">
          등록된 MCP 서버가 없습니다. Inspector에서 추가하세요.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5 pb-2">
          {servers.map((server) => {
            const active = enabledSet.has(server.id);
            return (
              <Button
                key={server.id}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                className="h-7 rounded-full px-3 text-xs"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onToggle(server.id)}
              >
                {server.name}
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
