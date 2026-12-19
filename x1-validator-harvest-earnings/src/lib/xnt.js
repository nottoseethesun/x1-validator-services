/**
 * @file x1-validator-harvest-earnings/src/lib/xnt.js
 * @description
 * Converts between amounts of XNT, the X1 network's coin, as people write
 * them, such as 12.5, and lamports, the whole units the network counts
 * in: one XNT is 1,000,000,000 lamports. The tool keeps every amount in
 * lamports, as a BigInt, so it never rounds one, as a JavaScript number
 * would round a large balance.
 */

/** The lamports in one XNT. */
export const LAMPORTS_PER_XNT = 1_000_000_000n;

/** The places after the point that an amount of XNT can have. */
const XNT_DECIMALS = 9;

/** An amount's whole XNT: one digit or more. */
const WHOLE_PATTERN = /^\d+$/;

/** An amount's part after its point: one digit to nine. */
const FRACTION_PATTERN = /^\d{1,9}$/;

/**
 * Writes lamports as XNT, without zeros after the last digit that
 * counts.
 * @param {bigint} lamports  The lamports, 0 or more.
 * @returns {string} Such as "13.034138163", "0.0197612" or "5".
 */
export function formatXnt(lamports) {
  const whole = lamports / LAMPORTS_PER_XNT;
  const fraction = (lamports % LAMPORTS_PER_XNT)
    .toString()
    .padStart(XNT_DECIMALS, "0")
    .replace(/0+$/, "");
  return fraction === "" ? `${whole}` : `${whole}.${fraction}`;
}

/**
 * Reads an amount of XNT as lamports. An amount is written as the solana
 * CLI takes it: digits, and maybe a point and up to nine digits more.
 * @param {string} text  The amount, such as "12.5".
 * @returns {bigint} Its lamports, or -1n when the text isn't an amount of
 *   XNT.
 */
export function parseXnt(text) {
  const [whole, fraction, rest] = text.split(".");
  const fits =
    WHOLE_PATTERN.test(whole) &&
    (fraction === undefined || FRACTION_PATTERN.test(fraction)) &&
    rest === undefined;
  if (!fits) {
    return -1n;
  }
  return (
    BigInt(whole) * LAMPORTS_PER_XNT +
    BigInt((fraction ?? "").padEnd(XNT_DECIMALS, "0"))
  );
}
