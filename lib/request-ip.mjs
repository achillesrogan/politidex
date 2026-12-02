// Platform client IP only. x-forwarded-for is not read.

export function trustedIpFromHeaders(headers) {
  const value = typeof headers?.get === "function" ? headers.get("x-real-ip") : headers?.["x-real-ip"];
  if (typeof value !== "string") return null;
  const ip = value.trim();
  if (!ip || ip.includes(",") || ip.length > 80) return null;
  return ip;
}

export async function trustedRequestIp(headers) {
  return trustedIpFromHeaders(headers);
}
