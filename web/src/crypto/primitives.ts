/** The few operations of the Web Crypto API that the protocol uses. */

import { ml_kem768 as kem } from "@noble/post-quantum/ml-kem.js";

import { concat, fromBase64, random, toBase64, type Bytes } from "./bytes.ts";

const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;
const subtle = () => crypto.subtle;

/** An encrypted value with its nonce, in base64url. */
interface Locked {
  iv: string;
  ciphertext: string;
}

/** A message sealed to a public key. */
export interface Sealed extends Locked {
  version: 1;
  ephemeral_key: string;
  /** Only a message of protocol 2 has it. */
  kem_ciphertext?: string | null;
}

/** 1 seals with P-256. 2 seals with P-256 and ML-KEM-768 together. */
export type Protocol = 1 | 2;

/** What a message is bound to. Each protocol has its own text. */
export type Bound = (protocol: Protocol) => Bytes;

/** The public keys of a user or a team. Without a KEM key they belong to protocol 1. */
export interface PublicKeys {
  publicKey: string;
  kemPublicKey: string | null;
}

/** A P-256 key pair as the protocol stores it. */
export interface CurvePair {
  publicKey: string;
  /** PKCS #8 in base64url. */
  privateKey: string;
}

/** The key pairs of a user or a team. */
export interface KeyPair extends CurvePair, PublicKeys {
  /** The 64 bytes that the KEM key pair comes from. */
  kemSeed: string | null;
}

async function aesKey(raw: Bytes): Promise<CryptoKey> {
  return subtle().importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Encrypt with AES-256-GCM and a new nonce. Tests pass a known nonce. */
export async function lock(
  key: Bytes,
  plaintext: Bytes,
  bound: Bytes,
  iv: Bytes = random(12),
): Promise<Locked> {
  const algorithm = { name: "AES-GCM", iv, additionalData: bound };
  const sealed = await subtle().encrypt(algorithm, await aesKey(key), plaintext);
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(sealed)) };
}

/** Decrypt with AES-256-GCM. A wrong key or a changed context fails. */
export async function unlock(key: Bytes, locked: Locked, bound: Bytes): Promise<Bytes> {
  const algorithm = { name: "AES-GCM", iv: fromBase64(locked.iv), additionalData: bound };
  const opened = await subtle().decrypt(
    algorithm,
    await aesKey(key),
    fromBase64(locked.ciphertext),
  );
  return new Uint8Array(opened);
}

/** Derive 32 bytes with HKDF and SHA-256. */
export async function hkdf(secret: Bytes, salt: Bytes, info: Bytes): Promise<Bytes> {
  const key = await subtle().importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, 256),
  );
}

/** Hash with SHA-256. */
export async function sha256(value: Bytes): Promise<Bytes> {
  return new Uint8Array(await subtle().digest("SHA-256", value));
}

/** Authenticate with HMAC and SHA-256. */
export async function hmac(secret: Bytes, value: Bytes): Promise<Bytes> {
  const key = await subtle().importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return new Uint8Array(await subtle().sign("HMAC", key, value));
}

/** Check an ECDSA signature. */
export async function verify(publicKey: string, value: Bytes, signature: string): Promise<boolean> {
  const curve = { name: "ECDSA", namedCurve: "P-256" };
  const key = await subtle().importKey("raw", fromBase64(publicKey), curve, false, ["verify"]);
  return subtle().verify({ name: "ECDSA", hash: "SHA-256" }, key, fromBase64(signature), value);
}

/** Create a P-256 key pair. */
export async function newCurvePair(): Promise<CurvePair> {
  const pair = await subtle().generateKey(CURVE, true, ["deriveBits"]);
  const publicKey = new Uint8Array(await subtle().exportKey("raw", pair.publicKey));
  const privateKey = new Uint8Array(await subtle().exportKey("pkcs8", pair.privateKey));
  return { publicKey: toBase64(publicKey), privateKey: toBase64(privateKey) };
}

export const SEED_BYTES = 64;

/** A KEM key pair, as its seed and its public key. */
type KemPair = { kemSeed: string; kemPublicKey: string };

/** Derive the KEM public key of a seed. */
export function kemPairOf(seed: Bytes): KemPair {
  return { kemSeed: toBase64(seed), kemPublicKey: toBase64(kem.keygen(seed).publicKey) };
}

/** Create a KEM key pair. */
export const newKemPair = (): KemPair => kemPairOf(random(SEED_BYTES));

/** Create the key pairs of protocol 2. */
export async function newKeyPair(): Promise<KeyPair & KemPair> {
  return { ...(await newCurvePair()), ...newKemPair() };
}

/** The bytes of a PKCS #8 key that come before the private scalar of a P-256 key without a public key. */
const BARE_HEAD = Uint8Array.from([
  0x30, 0x41, 0x02, 0x01, 0x00, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
  0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x04, 0x27, 0x30, 0x25, 0x02, 0x01,
  0x01, 0x04, 0x20,
]);
const SCALAR_BYTES = 32;

/** Read the length of a DER element, and the number of bytes that hold it. */
function lengthAt(bytes: Bytes, at: number): { length: number; size: number } {
  const first = bytes[at] ?? 0;
  const size = first < 0x80 ? 0 : first & 0x7f;
  if (size > 2) {
    throw new Error("not a private key");
  }
  const digits = Array.from(bytes.slice(at + 1, at + 1 + size));
  return { length: size === 0 ? first : digits.reduce((sum, digit) => sum * 256 + digit, 0), size };
}

/** Read one DER element at `at`: its tag, and where its content starts and ends. */
function element(bytes: Bytes, at: number): { tag: number; start: number; end: number } {
  const { length, size } = lengthAt(bytes, at + 1);
  const start = at + 2 + size;
  if (at + 1 >= bytes.length || start + length > bytes.length) {
    throw new Error("not a private key");
  }
  return { tag: bytes[at] ?? 0, start, end: start + length };
}

/** Return the private scalar of a PKCS #8 key. The public key that may follow it is never read. */
function scalarOf(privateKey: Bytes): Bytes {
  const info = element(privateKey, 0);
  const version = element(privateKey, info.start);
  const algorithm = element(privateKey, version.end);
  const wrapped = element(privateKey, algorithm.end);
  const inner = element(privateKey, wrapped.start);
  const innerVersion = element(privateKey, inner.start);
  const scalar = element(privateKey, innerVersion.end);
  const shape = [info.tag, wrapped.tag, inner.tag, scalar.tag].join();
  if (shape !== "48,4,48,4" || scalar.end - scalar.start !== SCALAR_BYTES) {
    throw new Error("not a P-256 private key");
  }
  return privateKey.slice(scalar.start, scalar.end);
}

/** Rewrite a private key without its public key, so that the platform derives the public key. */
function bare(privateKey: string): Bytes {
  return concat(BARE_HEAD, scalarOf(fromBase64(privateKey)));
}

async function agree(privateKey: string, publicKey: string): Promise<Bytes> {
  const own = await subtle().importKey("pkcs8", bare(privateKey), CURVE, false, ["deriveBits"]);
  const other = await subtle().importKey("raw", fromBase64(publicKey), CURVE, false, []);
  return new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: other }, own, 256));
}

/** Derive the public key of a private key. The public key stored in the file is not trusted. */
export async function publicKeyOf(privateKey: string): Promise<string> {
  const own = await subtle().importKey("pkcs8", bare(privateKey), CURVE, true, ["deriveBits"]);
  const { x, y } = await subtle().exportKey("jwk", own);
  if (!x || !y) {
    throw new Error("not a P-256 private key");
  }
  return toBase64(concat(Uint8Array.of(4), fromBase64(x), fromBase64(y)));
}

function same(left: Bytes, right: Bytes): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

/** Whether a private key belongs to a public key: the derived point is the listed one, and a fresh pair agrees. */
export async function holds(privateKey: string, publicKey: string): Promise<boolean> {
  try {
    if (!same(fromBase64(await publicKeyOf(privateKey)), fromBase64(publicKey))) {
      return false;
    }
    const fresh = await newCurvePair();
    return same(await agree(privateKey, fresh.publicKey), await agree(fresh.privateKey, publicKey));
  } catch {
    return false;
  }
}

/** Known values for a test. Real messages use none of them twice. */
interface Once {
  pair: CurvePair;
  iv: Bytes;
  kemRandom?: Bytes;
}

/** The part of protocol 2 in a message: the shared secret, and what the hash covers besides P-256. */
interface KemPart {
  secret: Bytes;
  salt: Bytes;
}

const NO_KEM: KemPart = { secret: new Uint8Array(0), salt: new Uint8Array(0) };

/** Derive the key of a message. In protocol 2 whoever wants it has to break both secrets. */
async function messageKey(
  shared: Bytes,
  keys: { ephemeral: string; receiver: string },
  part: KemPart,
  bound: Bytes,
): Promise<Bytes> {
  const salt = concat(fromBase64(keys.ephemeral), fromBase64(keys.receiver), part.salt);
  return hkdf(concat(part.secret, shared), salt, bound);
}

/** Seal a message so that only the owner of the public keys can read it. */
export async function seal(
  receiver: PublicKeys,
  plaintext: Bytes,
  bound: Bound,
  once?: Once,
): Promise<Sealed> {
  const own = once?.pair ?? (await newCurvePair());
  const { publicKey, kemPublicKey } = receiver;
  const shared = await agree(own.privateKey, publicKey);
  const keys = { ephemeral: own.publicKey, receiver: publicKey };
  if (kemPublicKey === null) {
    const about = bound(1);
    const locked = await lock(
      await messageKey(shared, keys, NO_KEM, about),
      plaintext,
      about,
      once?.iv,
    );
    return { version: 1, ephemeral_key: own.publicKey, ...locked };
  }
  const kemKey = fromBase64(kemPublicKey);
  const { cipherText, sharedSecret } = kem.encapsulate(kemKey, once?.kemRandom);
  const part = { secret: sharedSecret, salt: concat(cipherText, kemKey) };
  const about = bound(2);
  const locked = await lock(
    await messageKey(shared, keys, part, about),
    plaintext,
    about,
    once?.iv,
  );
  return {
    version: 1,
    ephemeral_key: own.publicKey,
    kem_ciphertext: toBase64(cipherText),
    ...locked,
  };
}

/** Find the secret of protocol 2. A wrong ciphertext gives another secret and no error. */
function openKem(own: KeyPair, ciphertext: string): KemPart {
  if (own.kemSeed === null) {
    throw new Error("the message needs a key of protocol 2");
  }
  const { publicKey, secretKey } = kem.keygen(fromBase64(own.kemSeed));
  const cipherText = fromBase64(ciphertext);
  return {
    secret: kem.decapsulate(cipherText, secretKey),
    salt: concat(cipherText, publicKey),
  };
}

/** Open a message that was sealed to the own public keys. */
export async function unseal(own: KeyPair, message: Sealed, bound: Bound): Promise<Bytes> {
  if (message.version !== 1) {
    throw new Error("unknown version of a sealed message");
  }
  const hybrid = Boolean(message.kem_ciphertext);
  const part = message.kem_ciphertext ? openKem(own, message.kem_ciphertext) : NO_KEM;
  const about = bound(hybrid ? 2 : 1);
  const keys = { ephemeral: message.ephemeral_key, receiver: own.publicKey };
  const shared = await agree(own.privateKey, message.ephemeral_key);
  return unlock(await messageKey(shared, keys, part, about), message, about);
}
