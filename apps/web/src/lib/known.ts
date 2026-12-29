const KEY = 'odo:known';

/** Whether somebody was signed in on this device before, who will want to sign in rather than sign up. */
export const wasHere = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    // A browser that keeps nothing.
    return false;
  }
};

export const rememberVisit = (): void => {
  try {
    localStorage.setItem(KEY, 'yes');
  } catch {
    // They start at the sign-up page next time, which leads to the other one.
  }
};

export const forgetVisit = (): void => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Then there was nothing to forget.
  }
};
