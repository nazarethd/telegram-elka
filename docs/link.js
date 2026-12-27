// Короткая ссылка на ёлку: ?канал=код. В коде упакованы ракурс и номера постов, хранить ничего не нужно.
const ABC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const clamp = (x, max) => Math.max(0, Math.min(max, Math.round(x)));
const size = (x) => Math.max(1, x.toString(2).length);

export function encode(ids, [theta, phi, zoom]) {
  let n = 1n; // единица впереди сохраняет ведущие нули
  const put = (x, bits) => { n = (n << BigInt(bits)) | BigInt(x); };
  const s = [...ids].sort((a, b) => a - b), steps = s.slice(1).map((x, i) => x - s[i]), w = size(Math.max(1, ...steps));
  put(clamp((((theta % 360) + 360) % 360) / 3, 120) % 120, 7); put(clamp((phi - 5) / 3, 31), 5); put(clamp((zoom - 0.2) / 0.04, 31), 5);
  put(s.length, 4); put(size(s[0]), 6); put(s[0], size(s[0])); put(w, 6);
  for (const x of steps) put(x, w);
  let out = "";
  for (; n; n /= 62n) out = ABC[Number(n % 62n)] + out;
  return out;
}
export function decode(code) {
  if (!/^[0-9A-Za-z]{5,120}$/.test(code)) return null;
  let n = 0n;
  for (const c of code) n = n * 62n + BigInt(ABC.indexOf(c));
  const bits = n.toString(2).slice(1);
  let at = 0;
  const get = (k) => { const x = parseInt(bits.slice(at, at + k), 2); at += k; return x; };
  const view = [get(7) * 3, 5 + get(5) * 3, +(0.2 + get(5) * 0.04).toFixed(2)], count = get(4), ids = [get(get(6))], w = get(6);
  for (let i = 1; i < count; i++) ids.push(ids[i - 1] + get(w));
  return count >= 1 && count <= 12 && at === bits.length && ids.every((x) => Number.isSafeInteger(x) && x > 0) ? { ids, view } : null;
}
