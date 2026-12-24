import * as nodeCrypto from 'node:crypto';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';

const FORMAT = 'hsocrack-post-quantum-web-store-v2';
const ALGORITHM = 'ML-KEM-768+HKDF-SHA512+AES-256-GCM';
const KDF_INFO = Buffer.from('hsocrack:web-store:ml-kem-768:aes-256-gcm:v2', 'utf8');
const AAD = Buffer.from('hsocrack:post-quantum-web-store:v2:ML-KEM-768:HKDF-SHA512:AES-256-GCM', 'utf8');
const KEM_CIPHERTEXT_BYTES = 1088;

function decodeSeed(value) {
  const raw = String(value || '').trim();
  if (!/^[a-f0-9]{128}$/i.test(raw)) {
    throw new Error('WEB_POST_QUANTUM_ENCRYPTION_SEED must be 64 random bytes encoded as 128 hexadecimal characters.');
  }
  return Buffer.from(raw, 'hex');
}

function decodeBase64(value, expectedLength, label) {
  const raw = String(value || '');
  const decoded = Buffer.from(raw, 'base64');
  if (decoded.toString('base64') !== raw ||
      (expectedLength != null && decoded.length !== expectedLength)) {
    throw new Error('POST_QUANTUM_WEB_STORE_INVALID_' + label);
  }
  return decoded;
}

function nativeSeedImportSupported() {
  const [major, minor] = String(process.versions.node || '0.0').split('.').map(Number);
  return (major > 24 || (major === 24 && minor >= 15)) &&
    typeof nodeCrypto.createPrivateKey === 'function' &&
    typeof nodeCrypto.createPublicKey === 'function' &&
    typeof nodeCrypto.encapsulate === 'function' &&
    typeof nodeCrypto.decapsulate === 'function';
}

/**
 * ML-KEM-768 keys are deterministically derived from a private 64-byte seed.
 * Node 24.15+ uses OpenSSL through node:crypto. Node 22 and earlier 24.x
 * versions use the pinned Noble compatibility implementation.
 */
export class PostQuantumVault {
  constructor(seed) {
    this.seed = decodeSeed(seed);
    this.backend = 'noble-js-compatibility';
    this.nativePrivateKey = null;
    this.nativePublicKey = null;
    this.nobleKeys = null;

    if (nativeSeedImportSupported()) {
      try {
        this.nativePrivateKey = nodeCrypto.createPrivateKey({
          key: this.seed,
          format: 'raw-seed',
          asymmetricKeyType: 'ml-kem-768',
        });
        this.nativePublicKey = nodeCrypto.createPublicKey(this.nativePrivateKey);
        this.backend = 'node-native-openssl-ml-kem-768';
      } catch {
        this.nativePrivateKey = null;
        this.nativePublicKey = null;
      }
    }

    if (!this.nativePrivateKey) this.nobleKeys = ml_kem768.keygen(this.seed);
    this.seed.fill(0);
  }

  encapsulate() {
    if (this.nativePublicKey) {
      const result = nodeCrypto.encapsulate(this.nativePublicKey);
      return {
        ciphertext: Buffer.from(result.ciphertext),
        sharedSecret: Buffer.from(result.sharedKey),
      };
    }
    const result = ml_kem768.encapsulate(this.nobleKeys.publicKey);
    return {
      ciphertext: Buffer.from(result.cipherText),
      sharedSecret: Buffer.from(result.sharedSecret),
    };
  }

  decapsulate(ciphertext) {
    if (this.nativePrivateKey) {
      return Buffer.from(nodeCrypto.decapsulate(this.nativePrivateKey, ciphertext));
    }
    return Buffer.from(ml_kem768.decapsulate(ciphertext, this.nobleKeys.secretKey));
  }

  seal(plaintext) {
    const payload = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(plaintext);
    const { ciphertext: kemCiphertext, sharedSecret } = this.encapsulate();
    const salt = nodeCrypto.randomBytes(32);
    const iv = nodeCrypto.randomBytes(12);
    const wrappingKey = Buffer.from(nodeCrypto.hkdfSync('sha512', sharedSecret, salt, KDF_INFO, 32));
    try {
      const cipher = nodeCrypto.createCipheriv('aes-256-gcm', wrappingKey, iv);
      cipher.setAAD(AAD);
      const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
      return {
        format: FORMAT,
        algorithm: ALGORITHM,
        kemCiphertext: kemCiphertext.toString('base64'),
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        ciphertext: encrypted.toString('base64'),
      };
    } finally {
      sharedSecret.fill(0);
      wrappingKey.fill(0);
    }
  }

  open(envelope) {
    if (!envelope || envelope.format !== FORMAT || envelope.algorithm !== ALGORITHM) {
      throw new Error('POST_QUANTUM_WEB_STORE_UNSUPPORTED_FORMAT');
    }

    let sharedSecret;
    let wrappingKey;
    try {
      const kemCiphertext = decodeBase64(envelope.kemCiphertext, KEM_CIPHERTEXT_BYTES, 'KEM_CIPHERTEXT');
      const salt = decodeBase64(envelope.salt, 32, 'SALT');
      const iv = decodeBase64(envelope.iv, 12, 'IV');
      const tag = decodeBase64(envelope.tag, 16, 'TAG');
      const ciphertext = decodeBase64(envelope.ciphertext, null, 'CIPHERTEXT');
      if (!ciphertext.length) throw new Error('POST_QUANTUM_WEB_STORE_EMPTY_CIPHERTEXT');

      sharedSecret = this.decapsulate(kemCiphertext);
      wrappingKey = Buffer.from(nodeCrypto.hkdfSync('sha512', sharedSecret, salt, KDF_INFO, 32));
      const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', wrappingKey, iv);
      decipher.setAAD(AAD);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      throw new Error('POST_QUANTUM_WEB_STORE_CANNOT_BE_DECRYPTED');
    } finally {
      sharedSecret?.fill(0);
      wrappingKey?.fill(0);
    }
  }

  destroy() {
    this.seed?.fill(0);
    this.nobleKeys?.secretKey?.fill(0);
    this.nobleKeys = null;
    this.nativePrivateKey = null;
    this.nativePublicKey = null;
  }
}
