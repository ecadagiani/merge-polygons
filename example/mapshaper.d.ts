// mapshaper has no types: only what example.mts uses
declare module 'mapshaper' {
  const mapshaper: { applyCommands(commands: string): Promise<Record<string, Buffer>> };
  export default mapshaper;
}
