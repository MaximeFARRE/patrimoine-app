const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isTrustedLocalMutation(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;

  let originUrl: URL;
  let hostUrl: URL;
  try {
    originUrl = new URL(origin);
    hostUrl = new URL(`http://${host}`);
  } catch {
    return false;
  }

  return (
    LOOPBACK_HOSTS.has(originUrl.hostname) &&
    LOOPBACK_HOSTS.has(hostUrl.hostname) &&
    originUrl.host === hostUrl.host
  );
}
