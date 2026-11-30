/*
 * "Remember me": the server sends a signed token after such a login (kept by the app's
 * `loginToken` handler). While it is kept, the login form shows the password as remembered
 * and logs in with the token instead.
 */

const TOKEN_KEY = "loginToken";
const REMEMBER_KEY = "rememberMe";

export const getRememberMe = () => localStorage.getItem(REMEMBER_KEY) === "true";
export const setRememberMe = (remember: boolean) => {
  localStorage.setItem(REMEMBER_KEY, `${remember}`);
  if (!remember) forgetLoginToken();
};

export const getLoginToken = () => localStorage.getItem(TOKEN_KEY);
export const rememberLoginToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);
export const forgetLoginToken = () => localStorage.removeItem(TOKEN_KEY);

/**
 * The email a token was signed for (its first part, base64url), or null if it can't be read. Only
 * a token for the email typed may stand in for the password: the server logs in whoever it names.
 */
export function readLoginTokenEmail(token: string | null) {
  const encoded = token?.split(".")[0];
  if (!encoded) return null;
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}
