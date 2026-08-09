import type { AccountSession } from "./auth-session";

export type GenerateAuthGateInput = {
  authRequired: boolean;
  session: AccountSession | null;
};

export function canStartGenerate(input: GenerateAuthGateInput): boolean {
  if (!input.authRequired) {
    return true;
  }
  return input.session !== null;
}

export function shouldShowAuthGate(input: GenerateAuthGateInput): boolean {
  return input.authRequired && input.session === null;
}
