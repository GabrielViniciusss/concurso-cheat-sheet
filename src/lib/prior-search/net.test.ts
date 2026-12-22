import { describe, expect, it } from "vitest";
import { ImportError } from "./errors";
import { checkTargetUrl, isPublicAddress } from "./net";

function codeOf(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    return error instanceof ImportError ? error.code : "other";
  }
  return null;
}

describe("isPublicAddress", () => {
  it.each([
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255",
    "192.168.0.1", "192.0.2.10", "198.18.0.1", "198.51.100.7", "203.0.113.9", "224.0.0.1", "255.255.255.255",
  ])("refuses IPv4 %s", (ip) => expect(isPublicAddress(ip)).toBe(false));

  it.each(["8.8.8.8", "200.152.38.155", "172.32.0.1", "100.128.0.1", "1.1.1.1"])("accepts IPv4 %s", (ip) =>
    expect(isPublicAddress(ip)).toBe(true),
  );

  it.each([
    "::", "::1", "fe80::1", "fe80::1%eth0", "fc00::1", "fd12:3456::1", "ff02::1", "2001:db8::1", "2001:0:1::1",
    "2002:c0a8:101::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "::127.0.0.1", "64:ff9b::a00:1",
  ])("refuses IPv6 %s", (ip) => expect(isPublicAddress(ip)).toBe(false));

  it.each(["2800:3f0:4001:80b::200e", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("accepts IPv6 %s", (ip) =>
    expect(isPublicAddress(ip)).toBe(true),
  );

  it("refuses what is not an address", () => {
    expect(isPublicAddress("example.com")).toBe(false);
    expect(isPublicAddress("")).toBe(false);
  });
});

describe("checkTargetUrl", () => {
  it("accepts a plain https link", () => {
    expect(checkTargetUrl("https://www.gov.br/arquivo.pdf").hostname).toBe("www.gov.br");
    expect(checkTargetUrl("https://www.gov.br:443/a.pdf").port).toBe("");
  });

  it("refuses other schemes, credentials and ports", () => {
    expect(codeOf(() => checkTargetUrl("http://www.gov.br/a.pdf"))).toBe("not_https");
    expect(codeOf(() => checkTargetUrl("ftp://www.gov.br/a.pdf"))).toBe("bad_url");
    expect(codeOf(() => checkTargetUrl("file:///etc/passwd"))).toBe("bad_url");
    expect(codeOf(() => checkTargetUrl("not a url"))).toBe("bad_url");
    expect(codeOf(() => checkTargetUrl("https://user:pass@www.gov.br/a.pdf"))).toBe("bad_url");
    expect(codeOf(() => checkTargetUrl("https://www.gov.br:8443/a.pdf"))).toBe("port");
  });

  it("refuses private IP literals and local names", () => {
    expect(codeOf(() => checkTargetUrl("https://127.0.0.1/a.pdf"))).toBe("private");
    expect(codeOf(() => checkTargetUrl("https://[::1]/a.pdf"))).toBe("private");
    expect(codeOf(() => checkTargetUrl("https://169.254.169.254/latest"))).toBe("private");
    expect(codeOf(() => checkTargetUrl("https://0x7f000001/a.pdf"))).toBe("private"); // WHATWG URL turns it into 127.0.0.1
    expect(codeOf(() => checkTargetUrl("https://localhost/a.pdf"))).toBe("private");
    expect(codeOf(() => checkTargetUrl("https://intranet/a.pdf"))).toBe("private");
    expect(codeOf(() => checkTargetUrl("https://db.internal/a.pdf"))).toBe("private");
    expect(checkTargetUrl("https://8.8.8.8/a.pdf").hostname).toBe("8.8.8.8");
  });
});
