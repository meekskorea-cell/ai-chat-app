"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, MessagesSquare, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CapabilityWorkspace } from "@/components/inspector/capability-workspace";
import { ImportExportDialog } from "@/components/inspector/import-export-dialog";
import { SAMPLE_SERVERS } from "@/components/inspector/mock-data";
import { ServerEditorDialog } from "@/components/inspector/server-editor-dialog";
import { ServerSidebar } from "@/components/inspector/server-sidebar";
import {
  callMcpToolApi,
  connectMcp,
  disconnectMcp,
  getMcpPromptApi,
  readMcpResourceApi,
  refreshMcpCapabilities,
} from "@/lib/mcp/client-api";
import { loadMcpServers, saveMcpServers } from "@/lib/mcp/server-storage";
import type {
  McpConnectionStatus,
  McpPrompt,
  McpResource,
  McpServerConfig,
  McpTool,
} from "@/types/mcp";

export function InspectorApp() {
  const [hydrated, setHydrated] = useState(false);
  const [servers, setServers] = useState<McpServerConfig[]>(SAMPLE_SERVERS);
  const [selectedId, setSelectedId] = useState<string | null>(
    SAMPLE_SERVERS[0]?.id ?? null
  );
  const [statusById, setStatusById] = useState<
    Record<string, McpConnectionStatus>
  >({});
  const [toolsById, setToolsById] = useState<Record<string, McpTool[]>>({});
  const [resourcesById, setResourcesById] = useState<
    Record<string, McpResource[]>
  >({});
  const [promptsById, setPromptsById] = useState<Record<string, McpPrompt[]>>(
    {}
  );
  const [busy, setBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingServer, setEditingServer] = useState<McpServerConfig | null>(
    null
  );
  const [ioOpen, setIoOpen] = useState(false);
  const [ioMode, setIoMode] = useState<"import" | "export">("import");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await loadMcpServers();
        if (cancelled) return;
        setServers(loaded);
        setSelectedId(loaded[0]?.id ?? null);
      } catch (error) {
        if (cancelled) return;
        setBannerError(
          error instanceof Error
            ? error.message
            : "MCP 서버 목록을 Supabase에서 불러오지 못했습니다."
        );
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void saveMcpServers(servers).catch((error: unknown) => {
      setBannerError(
        error instanceof Error
          ? error.message
          : "MCP 서버 저장에 실패했습니다."
      );
    });
  }, [servers, hydrated]);

  const selectedServer = useMemo(
    () => servers.find((server) => server.id === selectedId) ?? null,
    [servers, selectedId]
  );

  const status = selectedId
    ? (statusById[selectedId] ?? "disconnected")
    : "disconnected";

  const applyCapabilities = (
    serverId: string,
    capabilities: {
      tools: McpTool[];
      resources: McpResource[];
      prompts: McpPrompt[];
    }
  ) => {
    setToolsById((prev) => ({ ...prev, [serverId]: capabilities.tools }));
    setResourcesById((prev) => ({
      ...prev,
      [serverId]: capabilities.resources,
    }));
    setPromptsById((prev) => ({ ...prev, [serverId]: capabilities.prompts }));
  };

  const clearCapabilities = (serverId: string) => {
    setToolsById((prev) => ({ ...prev, [serverId]: [] }));
    setResourcesById((prev) => ({ ...prev, [serverId]: [] }));
    setPromptsById((prev) => ({ ...prev, [serverId]: [] }));
  };

  const handleSaveServer = (server: McpServerConfig) => {
    setServers((prev) => {
      const exists = prev.some((item) => item.id === server.id);
      if (exists) {
        return prev.map((item) => (item.id === server.id ? server : item));
      }
      return [server, ...prev];
    });
    setSelectedId(server.id);
  };

  const handleDeleteServer = async (id: string) => {
    if (statusById[id] === "connected") {
      try {
        await disconnectMcp(id);
      } catch {
        // ignore disconnect errors while deleting
      }
    }

    setServers((prev) => {
      const remaining = prev.filter((server) => server.id !== id);
      setSelectedId((current) =>
        current === id ? (remaining[0]?.id ?? null) : current
      );
      return remaining;
    });
    setStatusById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    clearCapabilities(id);
  };

  const handleConnect = async () => {
    if (!selectedServer) return;
    setBannerError(null);
    setBusy(true);
    setStatusById((prev) => ({ ...prev, [selectedServer.id]: "connecting" }));

    try {
      const capabilities = await connectMcp(selectedServer);
      setStatusById((prev) => ({
        ...prev,
        [selectedServer.id]: "connected",
      }));
      applyCapabilities(selectedServer.id, capabilities);
    } catch (error) {
      setStatusById((prev) => ({ ...prev, [selectedServer.id]: "error" }));
      clearCapabilities(selectedServer.id);
      setBannerError(
        error instanceof Error ? error.message : "연결에 실패했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (!selectedId) return;
    setBannerError(null);
    setBusy(true);
    try {
      await disconnectMcp(selectedId);
      setStatusById((prev) => ({ ...prev, [selectedId]: "disconnected" }));
      clearCapabilities(selectedId);
    } catch (error) {
      setBannerError(
        error instanceof Error ? error.message : "연결 해제에 실패했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!selectedId || status !== "connected") return;
    setBannerError(null);
    setBusy(true);
    try {
      const capabilities = await refreshMcpCapabilities(selectedId);
      applyCapabilities(selectedId, capabilities);
    } catch (error) {
      setBannerError(
        error instanceof Error ? error.message : "목록 새로고침에 실패했습니다."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <Link href="/">
            <Button variant="ghost" size="icon" aria-label="채팅으로 돌아가기">
              <ArrowLeft />
            </Button>
          </Link>
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-foreground text-background">
              <MessagesSquare className="size-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight">
                MCP Inspector
              </h1>
              <p className="text-xs text-muted-foreground">
                Live client · STDIO / Streamable HTTP
              </p>
            </div>
          </div>
        </div>
        <Link href="/">
          <Button variant="outline" size="sm">
            채팅으로
          </Button>
        </Link>
      </header>

      <div className="space-y-2 border-b border-border px-4 py-3">
        <Alert className="border-amber-200 bg-amber-50 text-amber-950">
          <ShieldAlert />
          <AlertTitle>보안 안내</AlertTitle>
          <AlertDescription>
            공용/공유 PC에서는 MCP 서버 설정(토큰, env 등) 저장에 주의하세요.
            서버 설정은 Supabase에 저장되며, 실제 연결은 Next.js 서버에서
            수행됩니다.
          </AlertDescription>
        </Alert>
        {bannerError ? (
          <Alert variant="destructive">
            <AlertTitle>오류</AlertTitle>
            <AlertDescription>{bannerError}</AlertDescription>
          </Alert>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <ServerSidebar
          servers={servers}
          selectedId={selectedId}
          statusById={statusById}
          onSelect={setSelectedId}
          onAdd={() => {
            setEditingServer(null);
            setEditorOpen(true);
          }}
          onEdit={(server) => {
            setEditingServer(server);
            setEditorOpen(true);
          }}
          onDelete={(id) => {
            void handleDeleteServer(id);
          }}
          onImport={() => {
            setIoMode("import");
            setIoOpen(true);
          }}
          onExport={() => {
            setIoMode("export");
            setIoOpen(true);
          }}
        />

        <CapabilityWorkspace
          server={selectedServer}
          status={status}
          busy={busy}
          tools={selectedId ? (toolsById[selectedId] ?? []) : []}
          resources={selectedId ? (resourcesById[selectedId] ?? []) : []}
          prompts={selectedId ? (promptsById[selectedId] ?? []) : []}
          onConnect={() => {
            void handleConnect();
          }}
          onDisconnect={() => {
            void handleDisconnect();
          }}
          onRefresh={() => {
            void handleRefresh();
          }}
          onRunTool={async (toolName, args) => {
            if (!selectedId) throw new Error("No server selected");
            const data = await callMcpToolApi(selectedId, toolName, args);
            return data.result;
          }}
          onReadResource={async (uri) => {
            if (!selectedId) throw new Error("No server selected");
            const data = await readMcpResourceApi(selectedId, uri);
            return data.result;
          }}
          onGetPrompt={async (promptName, args) => {
            if (!selectedId) throw new Error("No server selected");
            const data = await getMcpPromptApi(selectedId, promptName, args);
            return data.result;
          }}
        />
      </div>

      <ServerEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        initial={editingServer}
        onSave={handleSaveServer}
      />

      <ImportExportDialog
        mode={ioMode}
        open={ioOpen}
        onOpenChange={setIoOpen}
        servers={servers}
        onImport={(imported) => {
          setServers(imported);
          setSelectedId(imported[0]?.id ?? null);
          setStatusById({});
          setToolsById({});
          setResourcesById({});
          setPromptsById({});
        }}
      />
    </div>
  );
}
