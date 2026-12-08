import type { LoginState } from "./app.ts";
import { AuthExpiredError } from "./riot/auth.ts";

export type Disconnected = { connected: false; login: LoginState };
export type Connected<T> = T & { connected: true };

export async function whenConnected<T extends object>(login: () => LoginState, load: () => Promise<T>): Promise<Connected<T> | Disconnected> {
  try {
    return { ...(await load()), connected: true };
  } catch (error) {
    if (error instanceof AuthExpiredError) return { connected: false, login: login() };
    throw error;
  }
}
