export function healthStatus() {
  return { status: "ok" };
}

export function healthHeaders() {
  return {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex, nofollow",
  };
}
