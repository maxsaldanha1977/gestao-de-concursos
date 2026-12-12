export const environment = {
  apiUrl: ["localhost", "127.0.0.1"].includes(location.hostname)
    ? `${location.protocol}//${location.hostname}:3000/api/v1`
    : "/api/v1",
} as const;
