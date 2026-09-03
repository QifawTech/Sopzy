const ROOT_DOMAIN = import.meta.env.VITE_ROOT_DOMAIN || "localhost:5173";
const APP_DOMAIN = import.meta.env.VITE_APP_DOMAIN || "localhost:5173";

function isLocalhost(): boolean {
  return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
}

export function isRootDomain(): boolean {
  if (isLocalhost()) return true;
  const host = window.location.hostname;
  return host === ROOT_DOMAIN || host === `www.${ROOT_DOMAIN}`;
}

export function isAppDomain(): boolean {
  if (isLocalhost()) return true;
  return window.location.hostname === APP_DOMAIN;
}

function getProtocol(): string {
  return isLocalhost() ? "http" : "https";
}

export function rootUrl(path: string = "/"): string {
  if (isLocalhost()) return path;
  return `${getProtocol()}://${ROOT_DOMAIN}${path}`;
}

export function appUrl(path: string = "/"): string {
  if (isLocalhost()) return path;
  return `${getProtocol()}://${APP_DOMAIN}${path}`;
}
