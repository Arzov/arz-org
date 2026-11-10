import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * What identifies the person's graphical login (their screen, its access file, their runtime folder and session bus), nothing
 * about any tool or language. A program that opens a window needs it, and so does anything that talks to the desktop.
 */
const SESSION = ['DISPLAY', 'XAUTHORITY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR', 'XDG_SESSION_TYPE', 'XDG_CURRENT_DESKTOP', 'DBUS_SESSION_BUS_ADDRESS'] as const;

/**
 * The desktop session variables an approved action on this computer inherits, as if the person had started it from a terminal
 * in their own desktop. Only paths and names are passed (never the contents of any access file), and only to host actions.
 * Under `sudo` most of them are dropped by the system: what is missing is found where the desktop puts it for that person.
 */
export function desktopSession(options: { env: NodeJS.ProcessEnv; user: { uid: number; home?: string } | null; platform?: NodeJS.Platform;
  exists?: (path: string) => boolean; list?: (path: string) => string[] }): NodeJS.ProcessEnv {
  const platform = options.platform ?? process.platform;
  if (platform === 'win32' || platform === 'darwin') return {};
  const exists = options.exists ?? existsSync;
  const list = options.list ?? ((path: string) => { try { return readdirSync(path); } catch { return []; } });
  const found: NodeJS.ProcessEnv = {};
  for (const name of SESSION) if (options.env[name]) found[name] = options.env[name];
  if (!options.user) return found;
  const runtime = found.XDG_RUNTIME_DIR ?? `/run/user/${options.user.uid}`;
  if (!found.XDG_RUNTIME_DIR && exists(runtime)) found.XDG_RUNTIME_DIR = runtime;
  if (!found.XDG_RUNTIME_DIR) return found;
  if (!found.DBUS_SESSION_BUS_ADDRESS && exists(join(runtime, 'bus'))) found.DBUS_SESSION_BUS_ADDRESS = `unix:path=${join(runtime, 'bus')}`;
  if (!found.WAYLAND_DISPLAY) { const socket = list(runtime).find(name => /^wayland-\d+$/.test(name)); if (socket) found.WAYLAND_DISPLAY = socket; }
  if (!found.DISPLAY) { const screen = list('/tmp/.X11-unix').find(name => /^X\d+$/.test(name)); if (screen) found.DISPLAY = `:${screen.slice(1)}`; }
  if (found.DISPLAY && !found.XAUTHORITY) {
    const candidates = [...list(runtime).filter(name => /^\.mutter-Xwaylandauth\./.test(name)).map(name => join(runtime, name)), join(runtime, 'gdm', 'Xauthority'),
      ...options.user.home ? [join(options.user.home, '.Xauthority')] : []];
    const access = candidates.find(exists);
    if (access) found.XAUTHORITY = access;
  }
  return found;
}
