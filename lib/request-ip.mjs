// Platform client IP only. x-forwarded-for is not read.

export function trustedIpFromHeaders(headers) {
  const value = typeof headers?.get === "function" ? headers.get("x-real-ip") : headers?.["x-real-ip"];
  if (typeof value !== "string") return null;
  const ip = value.trim();
  if (!ip || ip.includes(",") || ip.length > 80) return null;
  return ip;
}

export async function trustedRequestIp(headers) {
  try {
    const mod = await import("@vercel/functions/headers");
    const platform = typeof mod.ipAddress === "function" ? mod.ipAddress(headers) : null;
    if (typeof platform === "string" && platform.trim() && !platform.includes(",") && platform.length <= 80) return platform.trim();
  } catch {
    // Local runs have no platform IP. x-real-ip is the fallback.
  }
  return trustedIpFromHeaders(headers);
}
