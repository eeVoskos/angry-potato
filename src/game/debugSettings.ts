let easyKilling = false;

export function easyKillingEnabled(): boolean {
  return import.meta.env?.DEV === true && easyKilling;
}

export function setEasyKilling(enabled: boolean): void {
  if (import.meta.env?.DEV) easyKilling = enabled;
}
