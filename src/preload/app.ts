import { contextBridge, ipcRenderer } from 'electron';
import { APP_IPC, type KitHello, type KitHomeWorld, type KitUpdate, type ZanarisKitBridge } from '../shared/app';

/**
 * The Zanaris window's bridge: what the app (zanaris.rs/play) can ask of the
 * kit that a browser cannot give it. Narrow, like the shell's: named calls,
 * no channel names, no raw ipcRenderer.
 *
 * It exists only on the app. The preload asks main first, and main answers
 * only for the window's own top frame on the app's origin (`isAppCall`), so
 * the offline page, or anything else that ever loaded here, finds no bridge
 * at all. Main checks every call again the same way.
 */
const hello = ipcRenderer.sendSync(APP_IPC.hello) as KitHello | null;

if (hello) {
    const bridge: ZanarisKitBridge = {
        version: hello.version,
        platform: hello.platform,
        homeWorld: {
            get: () => ipcRenderer.invoke(APP_IPC.homeWorldGet),
            start: () => ipcRenderer.invoke(APP_IPC.homeWorldStart),
            stop: () => ipcRenderer.invoke(APP_IPC.homeWorldStop),
            download: () => ipcRenderer.invoke(APP_IPC.homeWorldDownload),
            onChange: cb => {
                const handler = (_event: unknown, world: KitHomeWorld): void => cb(world);
                ipcRenderer.on(APP_IPC.homeWorldChanged, handler);
                return () => {
                    ipcRenderer.off(APP_IPC.homeWorldChanged, handler);
                };
            }
        },
        openHomeServer: () => ipcRenderer.invoke(APP_IPC.openHomeServer),
        update: {
            get: () => ipcRenderer.invoke(APP_IPC.updateGet),
            press: () => ipcRenderer.invoke(APP_IPC.updatePress),
            onChange: cb => {
                const handler = (_event: unknown, update: KitUpdate | null): void => cb(update);
                ipcRenderer.on(APP_IPC.updateChanged, handler);
                return () => {
                    ipcRenderer.off(APP_IPC.updateChanged, handler);
                };
            }
        }
    };
    contextBridge.exposeInMainWorld('zanarisKit', bridge);
}
