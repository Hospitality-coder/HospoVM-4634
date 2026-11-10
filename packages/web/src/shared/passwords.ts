/** Admin-set passwords can be short and simple; this is the floor everywhere. */
export const MIN_PASSWORD = 6;

export type PasswordPolicy = {
  /** Password pre-filled for every new account (admins can still type another). Null = generate one. */
  defaultPassword: string | null;
  /** Ask people to replace an admin-set password the first time they sign in. */
  requireChange: boolean;
};

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = { defaultPassword: null, requireChange: false };
