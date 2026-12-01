export function msToIso(ms: number): string {
  return new Date(ms).toISOString();
}

export function isoToMs(iso: string): number {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? Date.now() : value;
}
