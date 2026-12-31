/** A package.json version or range as major.minor: "^7.3.3" is "7.3". */
export function majorMinor(range: string): string {
  const m = range.match(/^[\^~]?(\d+)\.(\d+)/);
  if (!m) throw new Error(`no major.minor in "${range}"`);
  return `${m[1]}.${m[2]}`;
}
