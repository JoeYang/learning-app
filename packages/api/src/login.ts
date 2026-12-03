const address = /^[0-9A-Fa-f:.]{2,45}$/;

/**
 * The viewer's address as CloudFront gives it: its own header (address:port, IPv6
 * too), or else the last address in X-Forwarded-For, which is the one CloudFront adds
 * and a viewer cannot set. Anything that is not an address is "unknown", so that it
 * shares one count and cannot make a count of its own.
 */
export function addressOf(headers: Readonly<Record<string, string>>): string {
  const viewer = headers["cloudfront-viewer-address"];
  if (viewer?.includes(":") === true) {
    const cut = viewer.lastIndexOf(":");
    const host = viewer.slice(0, cut).replace(/^\[|\]$/g, "");
    if (address.test(host)) {
      return host;
    }
  }
  const last = headers["x-forwarded-for"]?.split(",").at(-1)?.trim() ?? "";
  return address.test(last) ? last : "unknown";
}
