/**
 * @file x1-validator-harvest-earnings/src/lib/address.js
 * @description
 * Checks an address on the X1 network, such as a vote account's or a
 * wallet's. An address is 32 bytes, written in base58, as `solana address`
 * prints it: 32 to 44 characters from an alphabet that leaves out 0, O, I
 * and l, which look alike. The schema checks the characters and the
 * length, and only decoding tells whether they stand for exactly 32
 * bytes, as an address must. A typo can still make another text of 32
 * bytes, which no check of the text can catch.
 */

/**
 * The digits of base58, in order of their value: 1 to 9, then the
 * letters, without I, O and l. Each run ends where a letter is left out.
 */
const BASE58_ALPHABET =
  "123456789" +
  "ABCDEFGH" +
  "JKLMN" +
  "PQRSTUVWXYZ" +
  "abcdefghijk" +
  "mnopqrstuvwxyz";

/** The bytes in an address. */
const ADDRESS_BYTES = 32;

/**
 * Counts the bytes a base58 text stands for.
 * @param {string} text  The text.
 * @returns {number} The count, or -1 when a character isn't a base58
 *   digit.
 */
export function base58ByteCount(text) {
  let value = 0n;
  for (const character of text) {
    const digit = BASE58_ALPHABET.indexOf(character);
    if (digit === -1) {
      return -1;
    }
    value = value * 58n + BigInt(digit);
  }
  // Each leading 1, base58's zero, stands for a zero byte.
  const zeroBytes = text.length - text.replace(/^1+/, "").length;
  const otherBytes =
    value === 0n ? 0 : Math.ceil(value.toString(16).length / 2);
  return zeroBytes + otherBytes;
}

/**
 * Tells whether a text is an address: base58 for exactly 32 bytes.
 * @param {string} text  The text.
 * @returns {boolean}
 */
export function isAddress(text) {
  return base58ByteCount(text) === ADDRESS_BYTES;
}
