import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { getXForwardedRequest } from "x-forwarded-fetch";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Replaces the host of the request with the value of the x-forwarded-host
 * header, if present (needed for tunnels/proxies, e.g. `fedify tunnel`).
 */
export const replaceHost =
  (handler: (request: Request) => unknown) => (request: Request) =>
    getXForwardedRequest(request).then(handler);
