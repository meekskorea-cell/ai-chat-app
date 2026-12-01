"use client";

import { useMemo, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import type {
  McpConnectionStatus,
  McpPrompt,
  McpResource,
  McpServerConfig,
  McpTool,
} from "@/types/mcp";

type CapabilityWorkspaceProps = {
  server: McpServerConfig | null;
  status: McpConnectionStatus;
  tools: McpTool[];
  resources: McpResource[];
  prompts: McpPrompt[];
  busy?: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => void;
  onRunTool: (
    toolName: string,
    args: Record<string, unknown>
  ) => Promise<unknown>;
  onReadResource: (uri: string) => Promise<unknown>;
  onGetPrompt: (
    promptName: string,
    args: Record<string, string>
  ) => Promise<unknown>;
};

export function CapabilityWorkspace({
  server,
  status,
  tools,
  resources,
  prompts,
  busy = false,
  onConnect,
  onDisconnect,
  onRefresh,
  onRunTool,
  onReadResource,
  onGetPrompt,
}: CapabilityWorkspaceProps) {
  const [selectedTool, setSelectedTool] = useState<string | null>(null);
  const [selectedResource, setSelectedResource] = useState<string | null>(null);
  const [selectedPrompt, setSelectedPrompt] = useState<string | null>(null);
  const [toolArgs, setToolArgs] = useState('{\n  "path": "."\n}');
  const [promptArgs, setPromptArgs] = useState(
    '{\n  "focus": "architecture"\n}'
  );
  const [result, setResult] = useState<string>(
    "// Connect 후 Tools / Resources / Prompts를 테스트하세요."
  );
  const [running, setRunning] = useState(false);

  const tool = useMemo(
    () => tools.find((item) => item.name === selectedTool) ?? null,
    [tools, selectedTool]
  );
  const resource = useMemo(
    () => resources.find((item) => item.uri === selectedResource) ?? null,
    [resources, selectedResource]
  );
  const prompt = useMemo(
    () => prompts.find((item) => item.name === selectedPrompt) ?? null,
    [prompts, selectedPrompt]
  );

  if (!server) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        왼쪽에서 MCP 서버를 선택하거나 추가하세요.
      </div>
    );
  }

  const connected = status === "connected";

  const runSafe = async (action: () => Promise<unknown>) => {
    setRunning(true);
    try {
      const value = await action();
      setResult(JSON.stringify(value, null, 2));
    } catch (error) {
      setResult(
        JSON.stringify(
          {
            error: error instanceof Error ? error.message : String(error),
          },
          null,
          2
        )
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold">{server.name}</h2>
            <Badge variant="secondary">
              {server.transport === "stdio" ? "STDIO" : "Streamable HTTP"}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {server.transport === "stdio"
              ? `${server.command ?? ""} ${(server.args ?? []).join(" ")}`
              : server.url}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={!connected || busy || running}
          >
            <RefreshCw />
            Refresh
          </Button>
          {connected ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onDisconnect}
              disabled={busy || running}
            >
              Disconnect
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={onConnect}
              disabled={status === "connecting" || busy || running}
            >
              {status === "connecting" ? "Connecting…" : "Connect"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="min-h-0 border-b border-border lg:border-r lg:border-b-0">
          <Tabs defaultValue="tools" className="flex h-full flex-col gap-0">
            <div className="border-b border-border px-4 py-2">
              <TabsList className="w-full">
                <TabsTrigger value="tools">Tools ({tools.length})</TabsTrigger>
                <TabsTrigger value="resources">
                  Resources ({resources.length})
                </TabsTrigger>
                <TabsTrigger value="prompts">
                  Prompts ({prompts.length})
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="tools" className="min-h-0 flex-1 p-0">
              <CapabilityList
                emptyLabel={
                  connected
                    ? "등록된 툴이 없습니다."
                    : "연결 후 툴 목록이 표시됩니다."
                }
                items={tools.map((item) => ({
                  id: item.name,
                  title: item.name,
                  description: item.description,
                }))}
                selectedId={selectedTool}
                onSelect={(id) => {
                  setSelectedTool(id);
                  setSelectedResource(null);
                  setSelectedPrompt(null);
                }}
              />
            </TabsContent>

            <TabsContent value="resources" className="min-h-0 flex-1 p-0">
              <CapabilityList
                emptyLabel={
                  connected
                    ? "등록된 리소스가 없습니다."
                    : "연결 후 리소스 목록이 표시됩니다."
                }
                items={resources.map((item) => ({
                  id: item.uri,
                  title: item.name,
                  description: item.uri,
                }))}
                selectedId={selectedResource}
                onSelect={(id) => {
                  setSelectedResource(id);
                  setSelectedTool(null);
                  setSelectedPrompt(null);
                }}
              />
            </TabsContent>

            <TabsContent value="prompts" className="min-h-0 flex-1 p-0">
              <CapabilityList
                emptyLabel={
                  connected
                    ? "등록된 프롬프트가 없습니다."
                    : "연결 후 프롬프트 목록이 표시됩니다."
                }
                items={prompts.map((item) => ({
                  id: item.name,
                  title: item.name,
                  description: item.description,
                }))}
                selectedId={selectedPrompt}
                onSelect={(id) => {
                  setSelectedPrompt(id);
                  setSelectedTool(null);
                  setSelectedResource(null);
                }}
              />
            </TabsContent>
          </Tabs>
        </div>

        <div className="flex min-h-0 flex-col gap-3 p-4">
          <Card className="shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Inspector Test</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {tool ? (
                <>
                  <div>
                    <p className="text-sm font-medium">{tool.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {tool.description}
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="tool-args">Arguments (JSON)</Label>
                    <Textarea
                      id="tool-args"
                      value={toolArgs}
                      onChange={(event) => setToolArgs(event.target.value)}
                      className="min-h-28 font-mono text-xs"
                    />
                  </div>
                  <Button
                    className="w-full"
                    disabled={!connected || running}
                    onClick={() =>
                      runSafe(async () => {
                        const args = parseObject(toolArgs);
                        return onRunTool(tool.name, args);
                      })
                    }
                  >
                    <Play />
                    Run Tool
                  </Button>
                </>
              ) : resource ? (
                <>
                  <div>
                    <p className="text-sm font-medium">{resource.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {resource.uri}
                    </p>
                  </div>
                  <Button
                    className="w-full"
                    disabled={!connected || running}
                    onClick={() =>
                      runSafe(async () => onReadResource(resource.uri))
                    }
                  >
                    <Play />
                    Read Resource
                  </Button>
                </>
              ) : prompt ? (
                <>
                  <div>
                    <p className="text-sm font-medium">{prompt.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {prompt.description}
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="prompt-args">Arguments (JSON)</Label>
                    <Textarea
                      id="prompt-args"
                      value={promptArgs}
                      onChange={(event) => setPromptArgs(event.target.value)}
                      className="min-h-28 font-mono text-xs"
                    />
                  </div>
                  <Button
                    className="w-full"
                    disabled={!connected || running}
                    onClick={() =>
                      runSafe(async () => {
                        const args = parseStringRecord(promptArgs);
                        return onGetPrompt(prompt.name, args);
                      })
                    }
                  >
                    <Play />
                    Get Prompt
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  왼쪽에서 Tool / Resource / Prompt를 선택하세요.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="min-h-0 flex-1 shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Result</CardTitle>
            </CardHeader>
            <CardContent className="min-h-0">
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-6 whitespace-pre-wrap">
                {result}
              </pre>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function parseObject(value: string): Record<string, unknown> {
  const parsed = JSON.parse(value) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Arguments must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

function parseStringRecord(value: string): Record<string, string> {
  const parsed = parseObject(value);
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(parsed)) {
    result[key] = String(entry);
  }
  return result;
}

type CapabilityListProps = {
  items: Array<{ id: string; title: string; description?: string }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  emptyLabel: string;
};

function CapabilityList({
  items,
  selectedId,
  onSelect,
  emptyLabel,
}: CapabilityListProps) {
  if (items.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </p>
    );
  }

  return (
    <ScrollArea className="h-full max-h-[420px] lg:max-h-none">
      <div className="flex flex-col gap-1 p-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={cn(
              "rounded-xl border px-3 py-2 text-left transition-colors",
              selectedId === item.id
                ? "border-border bg-muted"
                : "border-transparent hover:bg-muted/60"
            )}
          >
            <p className="text-sm font-medium">{item.title}</p>
            {item.description ? (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                {item.description}
              </p>
            ) : null}
          </button>
        ))}
      </div>
    </ScrollArea>
  );
}
