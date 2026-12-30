(() => {
  'use strict';

  const apiOrigin = String(window.HSO_API_ORIGIN || window.location.origin).replace(/\/$/, '');
  const loginForm = document.getElementById('hso-login-form');
  const loginIdentifier = document.getElementById('hso-login-identifier');
  const loginPassword = document.getElementById('hso-login-password');
  const loginStatus = document.getElementById('hso-login-status');
  const passwordLoginButton = loginForm?.querySelector('button[type="submit"]');
  const passkeyLoginButton = document.getElementById('hso-passkey-login');
  const identifierLabel = document.getElementById('hso-login-identifier-label');
  const identifierLabelText = document.getElementById('hso-login-identifier-label-text');
  const identifierLabelError = document.getElementById('hso-login-identifier-error');
  const passwordLabel = document.getElementById('hso-login-password-label');
  const passwordLabelText = document.getElementById('hso-login-password-label-text');
  const passwordLabelError = document.getElementById('hso-login-password-error');
  const loginTotp = document.getElementById('hso-login-totp');
  const loginTotpCode = document.getElementById('hso-login-totp-code');
  const loginOverlay = document.getElementById('hso-login-overlay');
  const openLoginButton = document.getElementById('hso-open-login');
  const closeLoginButton = document.getElementById('hso-close-login');
  let pendingTotpChallenge = '';
  let loginOverlayCloseTimer = 0;

  function base64urlToBytes(value) {
    const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  function bytesToBase64url(value) {
    const bytes = new Uint8Array(value);
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  async function request(path, options = {}, authRoute = false) {
    const target = authRoute ? apiOrigin + path : path;
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const response = await fetch(target, {
      ...options,
      headers,
      cache: 'no-store',
      credentials: 'include',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(String(data.message || data.error || 'The security request could not be completed.'));
      error.status = response.status;
      error.code = String(data.error || '');
      throw error;
    }
    return data;
  }

  function setText(node, message) {
    if (node) node.textContent = String(message || '');
  }

  function redirectToXboxConnections() {
    window.location.assign('https://discord.com/settings/connections');
  }

  function setLoginMessage(message, state = '') {
    setText(loginStatus, message);
    if (loginStatus) loginStatus.dataset.state = state;
  }

  function prepareButtonLetters(node, reverse = false) {
    if (!node) return;
    const characters = Array.from(node.textContent || '');
    node.replaceChildren();
    characters.forEach((character, index) => {
      const letter = document.createElement('span');
      letter.className = 'hso-login-letter';
      letter.textContent = character === ' ' ? '\\u00a0' : character;
      const order = reverse ? characters.length - index - 1 : index;
      letter.style.setProperty('--letter-delay', (order * 27) + 'ms');
      node.append(letter);
    });
  }

  prepareButtonLetters(document.getElementById('hso-password-login-label'));
  prepareButtonLetters(document.getElementById('hso-passkey-login-label'), true);

  function setLoginButtonState(button, state = 'idle') {
    if (!button) return;
    button.classList.remove('is-loading', 'is-error');
    if (state === 'loading') {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.classList.add('is-loading');
    } else if (state === 'error') {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.classList.add('is-error');
    } else {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  function animateFieldErrorSuffix(node, value) {
    if (!node) return;
    node.replaceChildren();
    Array.from(value).forEach((character, index) => {
      const letter = document.createElement('span');
      letter.className = 'hso-login-field-error-letter';
      letter.textContent = character === ' ' ? '\\u00a0' : character;
      letter.style.setProperty('--letter-delay', (index * 18) + 'ms');
      node.append(letter);
    });
  }

  function showLoginFieldError(field) {
    if (field === 'identifier') {
      identifierLabel?.classList.add('is-invalid');
      loginIdentifier?.setAttribute('aria-invalid', 'true');
      setText(identifierLabelText, 'Discord username or verified email');
      animateFieldErrorSuffix(identifierLabelError, ' is incorrect');
      return;
    }
    passwordLabel?.classList.add('is-invalid');
    loginPassword?.setAttribute('aria-invalid', 'true');
    setText(passwordLabelText, 'Password');
    animateFieldErrorSuffix(passwordLabelError, ' is incorrect');
  }

  function clearLoginFieldErrors() {
    identifierLabel?.classList.remove('is-invalid');
    passwordLabel?.classList.remove('is-invalid');
    loginIdentifier?.removeAttribute('aria-invalid');
    loginPassword?.removeAttribute('aria-invalid');
    setText(identifierLabelText, 'Discord username or Email');
    setText(passwordLabelText, 'Password');
    identifierLabelError?.replaceChildren();
    passwordLabelError?.replaceChildren();
  }

  loginIdentifier?.addEventListener('input', () => {
    clearLoginFieldErrors();
    setLoginMessage('');
    setLoginButtonState(passwordLoginButton);
  });
  loginPassword?.addEventListener('input', () => {
    clearLoginFieldErrors();
    setLoginMessage('');
    setLoginButtonState(passwordLoginButton);
  });

  function openLoginOverlay() {
    if (!loginOverlay) return;
    window.clearTimeout(loginOverlayCloseTimer);
    loginOverlay.hidden = false;
    loginOverlay.setAttribute('aria-hidden', 'false');
    window.requestAnimationFrame(() => loginOverlay.classList.add('is-open'));
    closeLoginButton?.focus();
    document.addEventListener('keydown', onLoginOverlayKeydown);
  }

  function closeLoginOverlay() {
    if (!loginOverlay || loginOverlay.hidden) return;
    loginOverlay.classList.remove('is-open');
    loginOverlay.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', onLoginOverlayKeydown);
    loginOverlayCloseTimer = window.setTimeout(() => {
      loginOverlay.hidden = true;
      openLoginButton?.focus();
    }, 240);
  }

  function onLoginOverlayKeydown(event) {
    if (event.key === 'Escape') closeLoginOverlay();
  }

  openLoginButton?.addEventListener('click', openLoginOverlay);
  closeLoginButton?.addEventListener('click', closeLoginOverlay);
  loginOverlay?.querySelector('[data-hso-login-dismiss]')?.addEventListener('click', closeLoginOverlay);

  function showAccessBlocked() {
    const container = loginForm?.closest('.login-container');
    const message = document.createElement('p');
    message.className = 'login-unavailable';
    message.setAttribute('role', 'alert');
    message.textContent = 'Access from this browser or network has been blocked. You can close this site.';
    closeLoginOverlay();
    openLoginButton?.remove();
    loginOverlay?.remove();
    loginForm?.remove();
    document.querySelector('.discord-button')?.remove();
    if (container) container.append(message);
  }

  function completeLogin(data) {
    const redirect = String(data.redirect || 'dashboard.html');
    const destination = new URL(redirect, window.location.href);
    if (data.sessionToken) {
      destination.hash = new URLSearchParams({ hso_session: data.sessionToken }).toString();
    }
    window.location.replace(destination.href);
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = passwordLoginButton;
      clearLoginFieldErrors();
      setLoginButtonState(button, 'loading');
      setLoginMessage('Checking your account…');
      let navigating = false;
      try {
        const data = await request('/auth/password', {
          method: 'POST',
          body: JSON.stringify({ identifier: loginIdentifier?.value || '', password: loginPassword?.value || '' }),
        }, true);
        if (data.requiresTotp) {
          pendingTotpChallenge = String(data.challengeId || '');
          if (loginTotp) loginTotp.hidden = false;
          if (loginPassword) loginPassword.value = '';
          setLoginButtonState(button);
          setLoginMessage('Enter the current authenticator code or an unused recovery code.');
          loginTotpCode?.focus();
          return;
        }
        navigating = true;
        setLoginMessage('Signing you in…');
        completeLogin(data);
      } catch (error) {
        if (error.code === 'INVALID_IDENTIFIER') {
          showLoginFieldError('identifier');
          setLoginButtonState(button, 'error');
          setLoginMessage('');
        } else if (error.code === 'INVALID_PASSWORD') {
          showLoginFieldError('password');
          setLoginButtonState(button, 'error');
          setLoginMessage('');
        } else if (error.code === 'MINECRAFT_XBOX_LINK_REQUIRED') {
          redirectToXboxConnections();
        } else if (error.code === 'MINECRAFT_XBOX_CHECK_UNAVAILABLE') {
          setLoginMessage('Xbox account verification is temporarily unavailable. Please try again.', 'warning');
        } else if (error.code === 'ACCESS_BLOCKED') {
          showAccessBlocked();
        } else {
          setLoginMessage(error.code === 'SECURITY_FEATURES_NOT_READY'
            ? 'Password sign-in is being prepared. The account security database migration has not been applied yet.'
            : error.code === 'PASSWORD_SIGN_IN_UNAVAILABLE'
              ? 'Password sign-in is not available for this account yet. Sign in with Discord to set a password.'
              : error.code === 'RATE_LIMITED'
                ? 'Too many sign-in attempts. Please wait and try again.'
                : 'The username, email, or password could not be verified.', 'warning');
        }
      } finally {
        if (!navigating && !button?.classList.contains('is-error')) setLoginButtonState(button);
      }
    });
  }

  document.getElementById('hso-login-totp-submit')?.addEventListener('click', async () => {
    const button = document.getElementById('hso-login-totp-submit');
    if (button) button.disabled = true;
    setLoginMessage('Verifying authenticator code…');
    try {
      const data = await request('/auth/password/totp', {
        method: 'POST',
        body: JSON.stringify({ challengeId: pendingTotpChallenge, code: loginTotpCode?.value || '' }),
      }, true);
      pendingTotpChallenge = '';
      completeLogin(data);
    } catch (error) {
      if (error.code === 'MINECRAFT_XBOX_LINK_REQUIRED') redirectToXboxConnections();
      else if (error.code === 'MINECRAFT_XBOX_CHECK_UNAVAILABLE') {
        setLoginMessage('Xbox account verification is temporarily unavailable. Please try again.', 'warning');
      } else if (error.code === 'ACCESS_BLOCKED') showAccessBlocked();
      else {
        setLoginMessage('That authenticator or recovery code was not accepted. Try signing in again.', 'warning');
        if (loginTotpCode) loginTotpCode.value = '';
      }
    } finally {
      if (button && button.isConnected) button.disabled = false;
    }
  });

  passkeyLoginButton?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (!loginIdentifier?.value.trim()) {
      setLoginMessage('Enter your Discord username or Email first.');
      loginIdentifier?.focus();
      return;
    }
    if (!window.isSecureContext || !navigator.credentials?.get) {
      setLoginMessage('Passkeys require a supported browser and a secure HTTPS connection.', 'warning');
      return;
    }
    setLoginButtonState(button, 'loading');
    setLoginMessage('Looking for a passkey…');
    let navigating = false;
    try {
      const started = await request('/auth/passkey/options', {
        method: 'POST',
        body: JSON.stringify({ identifier: loginIdentifier.value }),
      }, true);
      const publicKey = { ...started.options, challenge: base64urlToBytes(started.options.challenge) };
      if (Array.isArray(publicKey.allowCredentials)) {
        publicKey.allowCredentials = publicKey.allowCredentials.map((item) => ({
          ...item, id: base64urlToBytes(item.id),
        }));
      }
      const credential = await navigator.credentials.get({ publicKey });
      if (!credential) throw new Error('PASSKEY_CANCELLED');
      const response = credential.response;
      const body = {
        challengeId: started.challengeId,
        response: {
          id: credential.id,
          rawId: bytesToBase64url(credential.rawId),
          type: credential.type,
          response: {
            clientDataJSON: bytesToBase64url(response.clientDataJSON),
            authenticatorData: bytesToBase64url(response.authenticatorData),
            signature: bytesToBase64url(response.signature),
            userHandle: response.userHandle ? bytesToBase64url(response.userHandle) : null,
          },
          clientExtensionResults: credential.getClientExtensionResults?.() || {},
          authenticatorAttachment: credential.authenticatorAttachment || undefined,
        },
      };
      const result = await request('/auth/passkey/verify', {
        method: 'POST', body: JSON.stringify(body),
      }, true);
      navigating = true;
      setLoginMessage('Signing you in…');
      completeLogin(result);
    } catch (error) {
      if (error.code === 'MINECRAFT_XBOX_LINK_REQUIRED') {
        redirectToXboxConnections();
      } else if (error.code === 'MINECRAFT_XBOX_CHECK_UNAVAILABLE') {
        setLoginMessage('Xbox account verification is temporarily unavailable. Please try again.', 'warning');
      } else if (error.code === 'ACCESS_BLOCKED') {
        showAccessBlocked();
      } else {
        setLoginMessage(error.code === 'SECURITY_FEATURES_NOT_READY'
          ? 'Passkey sign-in is being prepared. The account security database migration has not been applied yet.'
          : error.message === 'PASSKEY_CANCELLED'
            ? 'Passkey sign-in was cancelled.'
            : error.code === 'NO_PASSKEY' || error.code === 'PASSKEY_SIGN_IN_UNAVAILABLE'
              ? 'No passkey is available for that account.'
              : 'Passkey sign-in could not be verified. Try again or use Discord sign-in.', 'warning');
      }
    } finally {
      if (!navigating && button.isConnected) setLoginButtonState(button);
    }
  });

  const passwordForm = document.getElementById('hso-password-form');
  const passwordConfirmOverlay = document.getElementById('hso-password-confirm-overlay');
  const passwordConfirmStatus = document.getElementById('hso-password-confirm-status');
  let securityState = { passkeys: [], authenticatorEnabled: false, passwordEnabled: false };
  let pendingPasswordChange = null;

  function openPasswordConfirm() {
    if (!passwordConfirmOverlay || !pendingPasswordChange) return;
    const totpOption = document.getElementById('hso-password-confirm-totp-option');
    const totpInput = document.getElementById('hso-password-confirm-totp-code');
    const passkeyButton = document.getElementById('hso-password-confirm-passkey');
    const currentButton = document.getElementById('hso-password-confirm-current');
    const hasTotp = Boolean(securityState.authenticatorEnabled);
    const hasPasskey = Array.isArray(securityState.passkeys) && securityState.passkeys.length > 0;
    if (totpOption) totpOption.hidden = !hasTotp;
    if (totpInput) totpInput.value = '';
    if (passkeyButton) passkeyButton.hidden = !hasPasskey;
    if (currentButton) currentButton.hidden = hasTotp || hasPasskey;
    setText(passwordConfirmStatus, '');
    passwordConfirmOverlay.hidden = false;
    passwordConfirmOverlay.setAttribute('aria-hidden', 'false');
    window.requestAnimationFrame(() => passwordConfirmOverlay.classList.add('is-open'));
    if (hasTotp) totpInput?.focus();
    else if (hasPasskey) passkeyButton?.focus();
    else currentButton?.focus();
    document.addEventListener('keydown', onPasswordConfirmKeydown);
  }

  function closePasswordConfirm(discard = true) {
    if (!passwordConfirmOverlay || passwordConfirmOverlay.hidden) return;
    passwordConfirmOverlay.classList.remove('is-open');
    passwordConfirmOverlay.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', onPasswordConfirmKeydown);
    window.setTimeout(() => { passwordConfirmOverlay.hidden = true; }, 200);
    if (discard) pendingPasswordChange = null;
    const submit = passwordForm?.querySelector('button[type="submit"]');
    if (submit) submit.disabled = false;
    const code = document.getElementById('hso-password-confirm-totp-code');
    if (code) code.value = '';
  }

  function onPasswordConfirmKeydown(event) {
    if (event.key === 'Escape') closePasswordConfirm();
  }

  passwordConfirmOverlay?.querySelectorAll('[data-password-confirm-close]').forEach((button) => {
    button.addEventListener('click', () => closePasswordConfirm());
  });

  async function savePendingPassword(totpCode = '') {
    if (!pendingPasswordChange) return;
    const confirmButtons = passwordConfirmOverlay?.querySelectorAll('button:not([data-password-confirm-close])') || [];
    confirmButtons.forEach((button) => { button.disabled = true; });
    setText(passwordConfirmStatus, 'Updating your password securely…');
    try {
      const result = await request('/api/security/password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: pendingPasswordChange.currentPassword,
          password: pendingPasswordChange.password,
          totpCode,
        }),
      });
      passwordForm?.reset();
      const currentPassword = document.getElementById('hso-current-password');
      if (currentPassword?.parentElement) currentPassword.parentElement.hidden = !securityState.passwordEnabled;
      setText(document.getElementById('hso-password-status'),
        result.message || 'Password saved. You can now sign in with it.');
      const submit = passwordForm?.querySelector('button[type="submit"]');
      if (submit) submit.textContent = 'Update password';
      pendingPasswordChange = null;
      closePasswordConfirm(false);
      await refreshSecuritySummary().catch(() => {});
    } catch (error) {
      setText(passwordConfirmStatus, error.code === 'CURRENT_PASSWORD_INVALID'
        ? 'Your current password was not accepted. Close this window to correct it.'
        : error.code === 'TOTP_REQUIRED'
          ? 'That authenticator code was not accepted. Check it and try again.'
          : error.code === 'PASSKEY_REQUIRED'
            ? 'Verify with one of your registered passkeys to continue.'
            : error.code === 'RECENT_AUTH_REQUIRED'
              ? 'Sign in with Discord again, then try this change within 10 minutes.'
              : error.code === 'PASSWORD_POLICY'
                ? 'Use a password between 12 and 128 characters.'
                : 'The password could not be saved. Please try again.');
    } finally {
      confirmButtons.forEach((button) => { button.disabled = false; });
    }
  }

  document.getElementById('hso-password-confirm-totp')?.addEventListener('click', async () => {
    const code = document.getElementById('hso-password-confirm-totp-code')?.value.trim() || '';
    if (!/^\d{6}$/.test(code)) {
      setText(passwordConfirmStatus, 'Enter the six-digit code from your authenticator app.');
      return;
    }
    await savePendingPassword(code);
  });

  document.getElementById('hso-password-confirm-current')?.addEventListener('click', () => {
    void savePendingPassword('');
  });

  document.getElementById('hso-password-confirm-passkey')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (!window.isSecureContext || !navigator.credentials?.get) {
      setText(passwordConfirmStatus, 'Passkeys require a supported browser and a secure HTTPS connection.');
      return;
    }
    button.disabled = true;
    setText(passwordConfirmStatus, 'Waiting for passkey verification…');
    try {
      const started = await request('/api/security/password/passkey/options', {
        method: 'POST', body: JSON.stringify({}),
      });
      const publicKey = { ...started.options, challenge: base64urlToBytes(started.options.challenge) };
      if (Array.isArray(publicKey.allowCredentials)) {
        publicKey.allowCredentials = publicKey.allowCredentials.map((item) => ({
          ...item, id: base64urlToBytes(item.id),
        }));
      }
      const credential = await navigator.credentials.get({ publicKey });
      if (!credential) throw new Error('PASSKEY_CANCELLED');
      const response = credential.response;
      await request('/api/security/password/passkey/verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: started.challengeId,
          response: {
            id: credential.id,
            rawId: bytesToBase64url(credential.rawId),
            type: credential.type,
            response: {
              clientDataJSON: bytesToBase64url(response.clientDataJSON),
              authenticatorData: bytesToBase64url(response.authenticatorData),
              signature: bytesToBase64url(response.signature),
              userHandle: response.userHandle ? bytesToBase64url(response.userHandle) : null,
            },
            clientExtensionResults: credential.getClientExtensionResults?.() || {},
            authenticatorAttachment: credential.authenticatorAttachment || undefined,
          },
        }),
      });
      await savePendingPassword('');
    } catch (error) {
      setText(passwordConfirmStatus, error.message === 'PASSKEY_CANCELLED'
        ? 'Passkey verification was cancelled.'
        : error.code === 'PASSKEY_VERIFICATION_FAILED'
          ? 'The passkey could not be verified. Try again.'
          : 'Passkey verification could not be completed. Try again.');
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  });

  passwordForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const currentPassword = document.getElementById('hso-current-password');
    const password = document.getElementById('hso-new-password')?.value || '';
    const confirmation = document.getElementById('hso-confirm-password')?.value || '';
    const status = document.getElementById('hso-password-status');
    const button = passwordForm.querySelector('button[type="submit"]');
    const currentIsRequired = Boolean(currentPassword && !currentPassword.parentElement?.hidden);
    if (currentIsRequired && !currentPassword.value) {
      setText(status, 'Enter your current password.');
      currentPassword.focus();
      return;
    }
    if (password.length < 12 || password !== confirmation) {
      setText(status, password.length < 12 ? 'Use at least 12 characters.' : 'The new passwords do not match.');
      return;
    }
    pendingPasswordChange = {
      currentPassword: currentPassword?.value || '',
      password,
    };
    if (button) button.disabled = true;
    setText(status, 'Confirm the password change in the next window.');
    openPasswordConfirm();
  });

  async function refreshSecuritySummary() {
    const payload = await request('/api/session');
    const state = payload.security || {};
    securityState = {
      ...state,
      passkeys: Array.isArray(state.passkeys) ? state.passkeys : [],
      authenticatorEnabled: Boolean(state.authenticatorEnabled),
    };
    const list = document.getElementById('hso-passkey-list');
    const count = document.getElementById('hso-passkey-count');
    const hasPasskeys = securityState.passkeys.length > 0;
    if (count) {
      count.textContent = securityState.passkeys.length + ' of 5 registered';
      count.hidden = !hasPasskeys;
    }
    if (list) list.hidden = !hasPasskeys;
    const addButton = document.getElementById('hso-passkey-add');
    if (addButton) addButton.disabled = (state.passkeys?.length || 0) >= 5;
    if (list) {
      list.replaceChildren();
      for (const passkey of securityState.passkeys) {
        const item = document.createElement('li');
        const details = document.createElement('span');
        const name = document.createElement('strong');
        name.textContent = passkey.name || 'Passkey';
        const kind = document.createElement('small');
        kind.textContent = passkey.deviceType === 'multiDevice' ? 'Synced passkey' : 'Device passkey';
        details.append(name, kind);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'grades-button';
        remove.textContent = 'Remove';
        remove.dataset.removePasskey = passkey.id;
        item.append(details, remove);
        list.append(item);
      }

    }
    const totpEnabled = Boolean(securityState.authenticatorEnabled);
    const totpStart = document.getElementById('hso-totp-start');
    const totpDisable = document.getElementById('hso-totp-disable');
    if (totpStart) totpStart.hidden = totpEnabled;
    if (totpDisable) totpDisable.hidden = !totpEnabled;
    const currentPasswordInput = document.getElementById('hso-current-password');
    if (currentPasswordInput?.parentElement) {
      currentPasswordInput.parentElement.hidden = !state.passwordEnabled;
    }
    if (state.featuresReady === false) {
      const passwordButton = passwordForm?.querySelector('button[type="submit"]');
      const passkeyAdd = document.getElementById('hso-passkey-add');
      const totpSetup = document.getElementById('hso-totp-start');
      if (passwordButton) passwordButton.disabled = true;
      if (passkeyAdd) passkeyAdd.disabled = true;
      if (totpSetup) totpSetup.disabled = true;
      setText(document.getElementById('hso-password-status'),
        'Password, passkeys, and authenticator sign-in are waiting for the HSoCrack security database migration.');
      setText(document.getElementById('hso-passkey-status'),
        'Security database setup is required before passkeys can be enrolled.');
      setText(document.getElementById('hso-totp-message'),
        'Security database setup is required before authenticator enrollment.');
    }
  }

  document.getElementById('hso-passkey-add')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const status = document.getElementById('hso-passkey-status');
    if (!window.isSecureContext || !navigator.credentials?.create) {
      setText(status, 'Passkey registration needs a supported browser and HTTPS.');
      return;
    }
    button.disabled = true;
    setText(status, 'Preparing your passkey…');
    try {
      const name = 'This device';
      const started = await request('/api/security/passkeys/register/options', {
        method: 'POST', body: JSON.stringify({ name }),
      });
      const options = { ...started.options };
      options.challenge = base64urlToBytes(options.challenge);
      options.user = { ...options.user, id: base64urlToBytes(options.user.id) };
      if (Array.isArray(options.excludeCredentials)) {
        options.excludeCredentials = options.excludeCredentials.map((item) => ({ ...item, id: base64urlToBytes(item.id) }));
      }
      const credential = await navigator.credentials.create({ publicKey: options });
      if (!credential) throw new Error('PASSKEY_CANCELLED');
      const response = credential.response;
      const body = {
        challengeId: started.challengeId,
        name,
        response: {
          id: credential.id,
          rawId: bytesToBase64url(credential.rawId),
          type: credential.type,
          response: {
            clientDataJSON: bytesToBase64url(response.clientDataJSON),
            attestationObject: bytesToBase64url(response.attestationObject),
            transports: response.getTransports?.() || [],
          },
          clientExtensionResults: credential.getClientExtensionResults?.() || {},
          authenticatorAttachment: credential.authenticatorAttachment || undefined,
        },
      };
      await request('/api/security/passkeys/register/verify', { method: 'POST', body: JSON.stringify(body) });
      setText(status, 'Passkey added successfully.');
      await refreshSecuritySummary();
    } catch (error) {
      setText(status, error.code === 'PASSKEY_LIMIT_REACHED'
        ? 'You already have the maximum of five passkeys.'
        : error.message === 'PASSKEY_CANCELLED'
          ? 'Passkey registration was cancelled.'
          : error.code === 'RECENT_AUTH_REQUIRED'
            ? 'Sign in with Discord again, then add the passkey within 10 minutes.'
            : 'The passkey could not be registered. Please try again.');
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('hso-passkey-list')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-remove-passkey]');
    if (!button) return;
    button.disabled = true;
    const status = document.getElementById('hso-passkey-status');
    try {
      await request('/api/security/passkeys', {
        method: 'DELETE',
        body: JSON.stringify({ id: button.dataset.removePasskey }),
      });
      setText(status, 'Passkey removed.');
      await refreshSecuritySummary();
    } catch {
      setText(status, 'The passkey could not be removed.');
      button.disabled = false;
    }
  });

  document.getElementById('hso-totp-start')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const message = document.getElementById('hso-totp-message');
    button.disabled = true;
    setText(message, 'Preparing authenticator setup…');
    try {
      const result = await request('/api/security/totp/setup', { method: 'POST', body: '{}' });
      const setup = document.getElementById('hso-totp-setup');
      const qr = document.getElementById('hso-totp-qr');
      const secret = document.getElementById('hso-totp-secret');
      if (qr && result.qrDataUrl) {
        qr.src = result.qrDataUrl;
        qr.hidden = false;
      } else if (qr) {
        qr.hidden = true;
      }
      setText(secret, result.secret);
      if (setup) setup.hidden = false;
      setText(message, 'Scan the code, then enter the six-digit code from your authenticator app.');
      document.getElementById('hso-totp-confirm-code')?.focus();
    } catch (error) {
      setText(message, error.code === 'RECENT_AUTH_REQUIRED'
        ? 'Sign in with Discord or another security method again, then set this up within 10 minutes.'
        : 'Authenticator setup could not be started. Please try again.');
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('hso-totp-confirm-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const message = document.getElementById('hso-totp-message');
    if (button) button.disabled = true;
    try {
      const code = document.getElementById('hso-totp-confirm-code')?.value || '';
      const result = await request('/api/security/totp/confirm', {
        method: 'POST', body: JSON.stringify({ code }),
      });
      const recovery = document.getElementById('hso-totp-recovery');
      const codes = document.getElementById('hso-totp-recovery-codes');
      if (codes) codes.textContent = (result.recoveryCodes || []).join('\n');
      if (recovery) recovery.hidden = false;
      const setup = document.getElementById('hso-totp-setup');
      if (setup) setup.hidden = true;
      setText(message, 'Authenticator enabled. Save your recovery codes now; they will not be shown again.');
      await refreshSecuritySummary();
    } catch {
      setText(message, 'That code was not accepted. Check your authenticator and try again.');
    } finally {
      if (button) button.disabled = false;
    }
  });

  document.getElementById('hso-totp-disable')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const code = window.prompt('Enter a current authenticator code or an unused recovery code to disable the authenticator app.');
    if (!code) return;
    button.disabled = true;
    const message = document.getElementById('hso-totp-message');
    try {
      await request('/api/security/totp/disable', {
        method: 'POST', body: JSON.stringify({ code }),
      });
      setText(message, 'Authenticator app disabled.');
      const recovery = document.getElementById('hso-totp-recovery');
      if (recovery) recovery.hidden = true;
      await refreshSecuritySummary();
    } catch {
      setText(message, 'That code was not accepted. The authenticator is still enabled.');
    } finally {
      button.disabled = false;
    }
  });

  if (document.querySelector('.dashboard-shell') && document.getElementById('hso-passkey-count')) {
    refreshSecuritySummary().catch(() => {});
  }
})();
