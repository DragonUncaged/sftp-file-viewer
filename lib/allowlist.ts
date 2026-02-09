/**
 * Checks a host against a comma-separated allowlist of exact hostnames and
 * `*.example.com` suffixes. An empty or unset list allows every host.
 */
export function isHostAllowed(
  host: string,
  allowlist = process.env.SFTP_ALLOWED_HOSTS,
): boolean {
  const rules = (allowlist ?? '')
    .split(',')
    .map(rule => rule.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;

  const name = host.trim().toLowerCase().replace(/\.$/, '');
  return rules.some(rule =>
    rule.startsWith('*.') ? name.endsWith(rule.slice(1)) : name === rule,
  );
}
