import type { McpPrompt, McpResource, McpServerConfig, McpTool } from "@/types/mcp";

/**
 * 미리 등록해 둔 MCP 서버 프리셋.
 * - typescript-mcp-server: 기등록 커스텀 서버 (calculator, generate_image, geo/weather 등)
 * - filesystem / weather / open-meteo: 공개 샘플
 */
export const SAMPLE_SERVERS: McpServerConfig[] = [
  {
    id: "typescript-mcp-server",
    name: "typescript-mcp-server",
    transport: "streamable-http",
    url: "https://my-mcp-server261130.vercel.app/api/mcp",
    // Cloudflare 헤더는 Inspector/DB(.env)에서 설정. 리포에 토큰을 커밋하지 않음.
    headers: {},
  },
  {
    id: "filesystem",
    name: "filesystem",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "./"],
    env: {},
  },
  {
    id: "weather",
    name: "weather",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@mcp-monorepo/weather"],
    env: {},
  },
  {
    id: "open-meteo",
    name: "open-meteo",
    transport: "stdio",
    command: "npx",
    args: ["-y", "-p", "open-meteo-mcp-server", "open-meteo-mcp-server"],
    env: {},
  },
];

export const SAMPLE_TOOLS: McpTool[] = [
  {
    name: "list_files",
    description: "지정한 경로의 파일 목록을 반환합니다.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "조회할 디렉터리 경로" },
      },
      required: ["path"],
    },
  },
  {
    name: "read_file",
    description: "파일 내용을 읽습니다.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
      required: ["path"],
    },
  },
];

export const SAMPLE_RESOURCES: McpResource[] = [
  {
    uri: "file:///workspace/README.md",
    name: "README.md",
    description: "프로젝트 소개 문서",
    mimeType: "text/markdown",
  },
  {
    uri: "file:///workspace/package.json",
    name: "package.json",
    description: "패키지 메타데이터",
    mimeType: "application/json",
  },
];

export const SAMPLE_PROMPTS: McpPrompt[] = [
  {
    name: "summarize_repo",
    description: "저장소 구조를 요약하는 프롬프트",
    arguments: [
      { name: "focus", description: "집중할 영역", required: false },
    ],
  },
  {
    name: "debug_error",
    description: "에러 로그를 분석하는 프롬프트",
    arguments: [
      { name: "error", description: "에러 메시지", required: true },
    ],
  },
];
