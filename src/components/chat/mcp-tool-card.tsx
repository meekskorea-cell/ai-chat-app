"use client";

import { CheckCircle2, LoaderCircle, XCircle, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { McpToolInvocation } from "@/types/chat";

type McpToolCardProps = {
  invocation: McpToolInvocation;
};

function truncateJson(value: unknown, max = 2400): string {
  try {
    const text = JSON.stringify(value, null, 2);
    if (text.length <= max) return text;
    return `${text.slice(0, max)}\n…`;
  } catch {
    return String(value);
  }
}

function StatusBadge({ status }: { status: McpToolInvocation["status"] }) {
  if (status === "running") {
    return (
      <Badge variant="secondary" className="gap-1">
        <LoaderCircle className="size-3 animate-spin" />
        실행 중
      </Badge>
    );
  }
  if (status === "error") {
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="size-3" />
        실패
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1">
      <CheckCircle2 className="size-3" />
      완료
    </Badge>
  );
}

export function McpToolCard({ invocation }: McpToolCardProps) {
  return (
    <Card size="sm" className="bg-background/80">
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-foreground/5">
              <Wrench className="size-3.5" />
            </span>
            <div className="min-w-0">
              <CardTitle className="truncate font-mono text-sm">
                {invocation.toolName}
              </CardTitle>
              <CardDescription className="truncate">
                {invocation.serverName}
              </CardDescription>
            </div>
          </div>
          <StatusBadge status={invocation.status} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">
            매개변수
          </p>
          <pre className="overflow-x-auto rounded-lg bg-muted/60 p-2 font-mono text-[11px] leading-relaxed">
            {truncateJson(invocation.arguments)}
          </pre>
        </div>
        {invocation.status === "error" && invocation.error ? (
          <div>
            <p className="mb-1 text-xs font-medium text-destructive">오류</p>
            <pre className="overflow-x-auto rounded-lg bg-destructive/10 p-2 font-mono text-[11px] text-destructive">
              {invocation.error}
            </pre>
          </div>
        ) : null}
        {invocation.status === "done" && invocation.result !== undefined ? (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              결과
            </p>
            <pre className="max-h-56 overflow-auto rounded-lg bg-muted/60 p-2 font-mono text-[11px] leading-relaxed">
              {truncateJson(invocation.result)}
            </pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
