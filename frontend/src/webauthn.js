/**
 * Native browser WebAuthn helpers for device biometric verification
 * (Windows Hello, Touch ID, Face ID, Android Biometrics).
 * Biometric data never leaves the device — only signed public-key assertions are exchanged.
 */

export function isWebAuthnSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

function base64urlToUint8Array(base64url) {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function mapWebAuthnError(err) {
  if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
    return new Error('WebAuthn требует домен localhost или HTTPS. Откройте сайт по адресу http://localhost:3200.');
  }
  if (err?.name === 'NotAllowedError') {
    return new Error('Биометрическая проверка отменена или истекло время ожидания.');
  }
  if (err?.name === 'InvalidStateError') {
    return new Error('Это устройство уже зарегистрировано.');
  }
  if (err?.name === 'NotSupportedError') {
    return new Error('Браузер или устройство не поддерживает выбранный биометрический аутентификатор.');
  }
  if (err?.name === 'SecurityError') {
    return new Error('WebAuthn недоступен на этом домене. Используйте localhost или HTTPS.');
  }
  return new Error(err?.message || 'Ошибка биометрической проверки.');
}

export async function createBiometricPasskey(serverOptions) {
  if (!isWebAuthnSupported()) {
    throw new Error('Ваш браузер не поддерживает WebAuthn (биометрию).');
  }

  const publicKey = {
    ...serverOptions,
    challenge: base64urlToUint8Array(serverOptions.challenge),
    user: {
      ...serverOptions.user,
      id: base64urlToUint8Array(serverOptions.user.id),
    },
    excludeCredentials: (serverOptions.excludeCredentials || []).map((c) => ({
      ...c,
      id: base64urlToUint8Array(c.id),
    })),
  };

  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey });
  } catch (err) {
    throw mapWebAuthnError(err);
  }

  if (!cred) {
    throw new Error('Не удалось создать биометрический ключ.');
  }

  return {
    id: cred.id,
    rawId: arrayBufferToBase64url(cred.rawId),
    type: cred.type,
    response: {
      clientDataJSON: arrayBufferToBase64url(cred.response.clientDataJSON),
      attestationObject: arrayBufferToBase64url(cred.response.attestationObject),
      transports: typeof cred.response.getTransports === 'function' ? cred.response.getTransports() : [],
    },
    clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
  };
}

export async function verifyBiometricAssertion(serverOptions) {
  if (!isWebAuthnSupported()) {
    throw new Error('Ваш браузер не поддерживает WebAuthn (биометрию).');
  }

  const publicKey = {
    ...serverOptions,
    challenge: base64urlToUint8Array(serverOptions.challenge),
    allowCredentials: (serverOptions.allowCredentials || []).map((c) => ({
      ...c,
      id: base64urlToUint8Array(c.id),
    })),
  };

  let assertion;
  try {
    assertion = await navigator.credentials.get({ publicKey });
  } catch (err) {
    throw mapWebAuthnError(err);
  }

  if (!assertion) {
    throw new Error('Биометрическое подтверждение не получено.');
  }

  return {
    id: assertion.id,
    rawId: arrayBufferToBase64url(assertion.rawId),
    type: assertion.type,
    response: {
      clientDataJSON: arrayBufferToBase64url(assertion.response.clientDataJSON),
      authenticatorData: arrayBufferToBase64url(assertion.response.authenticatorData),
      signature: arrayBufferToBase64url(assertion.response.signature),
      userHandle: assertion.response.userHandle
        ? arrayBufferToBase64url(assertion.response.userHandle)
        : null,
    },
    clientExtensionResults: assertion.getClientExtensionResults ? assertion.getClientExtensionResults() : {},
  };
}
