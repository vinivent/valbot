import { AppError, type Problem } from "../errors.ts";
import { RiotHttpError } from "../riot/api.ts";
import { AuthExpiredError } from "../riot/auth.ts";

const STATUS: Record<Problem, number> = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  too_many: 429,
  unavailable: 503,
};

export type ErrorResponse = { status: number; message: string };

export function toErrorResponse(error: unknown, bot = false): ErrorResponse {
  if (error instanceof AppError) return { status: STATUS[error.problem], message: error.message };
  if (error instanceof AuthExpiredError)
    return { status: 503, message: `${error.message}. ${bot ? "Peça /login no chat pra reconectar sua conta da Riot." : "Entre de novo com a sua conta da Riot."}` };
  if (error instanceof RiotHttpError) return { status: 502, message: `A Riot respondeu com erro: ${error.message}` };
  return { status: 500, message: error instanceof Error ? error.message : String(error) };
}
