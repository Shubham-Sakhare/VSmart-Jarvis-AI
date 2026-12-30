/**
 * Shared SSRF & private-network hostname protection helpers used by web tools.
 */
export function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '').trim();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower === '::'
  ) {
    return true;
  }
  // Block IPv6 private/ULA/link-local and IPv4-mapped loopback/private addresses
  if (
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80:') ||
    lower.startsWith('::ffff:')
  ) {
    const mappedV4 = lower.startsWith('::ffff:') ? lower.slice(7) : '';
    if (!mappedV4) return true;
    return isPrivateOrLocalHostname(mappedV4);
  }
  // Block single-integer decimal (e.g. 2130706433) or hex (e.g. 0x7f000001) IP obfuscations
  if (/^\d+$/.test(lower) || /^0x[0-9a-f]+$/i.test(lower)) {
    return true;
  }
  // Block octal-style dotted IPv4 components (e.g. 0177.0.0.1)
  if (/^0\d+\./.test(lower) || /\.0\d+/.test(lower)) {
    return true;
  }
  if (
    lower.startsWith('10.') ||
    lower.startsWith('127.') ||
    lower.startsWith('192.168.') ||
    lower.startsWith('169.254.') ||
    lower.startsWith('0.')
  ) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(lower);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  const match100 = /^100\.(\d+)\./.exec(lower);
  if (match100) {
    const second = Number(match100[1]);
    if (second >= 64 && second <= 127) return true;
  }
  return false;
}
