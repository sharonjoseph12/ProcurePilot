export type ActionState =
  | { ok: true }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

export const IDLE: ActionState = { ok: true };

export function actionError(
  error: string,
  fieldErrors: Record<string, string> = {},
): Extract<ActionState, { ok: false }> {
  return { ok: false, error, fieldErrors };
}
