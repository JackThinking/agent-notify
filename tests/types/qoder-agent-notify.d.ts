interface QoderAdapterConfig {
  serverUrl: string;
  token: string;
  timeoutMs: number;
  debugLogPath?: string;
}

interface QoderAdapterModule {
  shouldForwardEvent(raw: unknown): boolean;
  parseConfig(raw: Record<string, unknown>): QoderAdapterConfig;
  sendEvent(
    serverUrl: string,
    token: string,
    timeoutMs: number,
    raw: unknown,
    fetchImpl?: typeof fetch,
  ): Promise<boolean>;
  handleEvent(
    config: QoderAdapterConfig,
    raw: unknown,
    fetchImpl?: typeof fetch,
  ): Promise<{ forwarded: boolean; sent: boolean }>;
}

declare module "*qoder/qoder-agent-notify.mjs" {
  const adapter: QoderAdapterModule;
  export = adapter;
}

declare module "*qoderwork/qoderwork-agent-notify.mjs" {
  const adapter: QoderAdapterModule;
  export = adapter;
}
