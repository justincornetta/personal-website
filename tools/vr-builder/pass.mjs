// Passes: how the front door (door/), which knows who you are, tells the server,
// which doesn't, that you may come in. Both hold the same key. A pass says what
// it's for and when it runs out, and can't be changed without that key.
import { createHmac, timingSafeEqual } from "node:crypto";

const sign = (key, text) => createHmac("sha256", key).update(text).digest();
const now = () => Math.floor(Date.now() / 1000);

export function pass(key, what, secs) {
  const text = `${what}.${now() + secs}`;
  return `${text}.${sign(key, text).toString("base64url")}`;
}
// When the pass runs out, or false if it isn't a good one
export function good(key, what, token) {
  const [a, b, c, more] = String(token || "").split(".");
  if (a !== what || !c || more !== undefined || !(Number(b) > now())) return false;
  const want = sign(key, `${a}.${b}`), got = Buffer.from(c, "base64url");
  return got.length === want.length && timingSafeEqual(got, want) && Number(b);
}
// Shows which key somebody has without giving it away
export const print = (key) => sign(key, "print").toString("base64url").slice(0, 16);
