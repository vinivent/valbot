import { AsyncLocalStorage } from "node:async_hooks";

export type Viewer = { userId: string; owner: boolean; puuid: string | null; scope: string[] | null };

const storage = new AsyncLocalStorage<Viewer>();

export const currentViewer = (): Viewer | null => storage.getStore() ?? null;
export const runAs = <T>(viewer: Viewer | null, fn: () => T): T => (viewer ? storage.run(viewer, fn) : fn());
export const canSee = (viewer: Viewer, puuid: string): boolean => viewer.scope === null || viewer.scope.includes(puuid);
