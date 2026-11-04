/** Device providers are a registry, not technology branches in the policy. */
export interface DeviceProviderDefinition {
  id: 'android' | 'ios';
  tools: readonly string[];
  platforms: readonly NodeJS.Platform[];
}

export const DEVICE_PROVIDERS: readonly DeviceProviderDefinition[] = [
  { id: 'android', tools: ['adb', 'emulator', 'flutter'], platforms: ['darwin', 'linux', 'win32'] },
  { id: 'ios', tools: ['xcrun', 'flutter'], platforms: ['darwin'] },
];

export const deviceTools = new Set(DEVICE_PROVIDERS.flatMap(provider => provider.tools));
export const deviceProviderForTool = (tool: string) => DEVICE_PROVIDERS.find(provider => provider.tools.includes(tool));
export const isDeviceTool = (tool: string) => deviceTools.has(tool);
