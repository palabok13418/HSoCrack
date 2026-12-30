const form = document.getElementById('jupiter-connection-form');
const usernameInput = document.getElementById('jupiter-username');
const passwordInput = document.getElementById('jupiter-password');
const schoolInput = document.getElementById('jupiter-school');
const cityInput = document.getElementById('jupiter-city');
const stateInput = document.getElementById('jupiter-state');
const status = document.getElementById('jupiter-connection-status');
const disconnectButton = document.getElementById('jupiter-disconnect');
const checkButton = document.getElementById('jupiter-check');
const saveButton = document.getElementById('jupiter-save');

if (!form || !usernameInput || !passwordInput || !schoolInput || !cityInput || !stateInput || !status || !disconnectButton || !checkButton || !saveButton) {
  console.warn('Jupiter connection controls are unavailable on this page.');
} else {

function setStatus(message, state = '') {
  status.textContent = message;
  status.dataset.state = state;
}

function statusMessage(code) {
  const messages = {
    needs_school_details: 'Complete your Jupiter school details and save the connection before checking grades.',
    UNAUTHORIZED: 'Your HSoCrack sign-in has expired or is no longer valid. Sign in again, then refresh this page before checking Jupiter.',
    browser_unavailable: 'The private Jupiter browser service is not available on this server. Your saved grades are unchanged.',
    browser_error: 'The private browser could not complete the check. Your saved grades are unchanged.',
    credentials_unavailable: 'The saved Jupiter login could not be decrypted. Save your Jupiter connection again to replace it.',
    login_failed: 'Jupiter did not accept those login details. Check the username, password, school, and region.',
    verification_required: 'Jupiter requires an additional verification step. The automated check stopped without bypassing it.',
    site_redirect_not_allowed: 'Jupiter redirected the private browser to an unexpected site, so the check was stopped.',
    no_courses_found: 'Jupiter opened, but no course list was found for this account.',
    no_grades_found: 'Jupiter opened, but no current course grades could be read.',
    insufficient_courses: 'Fewer than four readable course grades were found. Your previously saved grades were not replaced.',
    busy: 'Another private Jupiter check is already running. Please try again shortly.',
    timeout: 'The Jupiter check timed out. The private browser session was closed.',
    not_connected: 'Connect your Jupiter login before running a check.',
    RATE_LIMITED: 'Too many Jupiter checks were requested. Please wait five minutes.',
  };
  return messages[code] || 'The Jupiter check could not be completed. Your saved grades are unchanged.';
}

function renderConnection(data) {
  const connected = Boolean(data.connected);
  window.dispatchEvent(new CustomEvent('hso:jupiter-connection', { detail: { connected } }));
  if (!data.vaultConfigured) {
    form.hidden = true;
    checkButton.hidden = true;
    disconnectButton.hidden = !data.connected;
    setStatus(data.connected
      ? 'An encrypted Jupiter login exists, but the vault key is unavailable. You can still disconnect and delete it.'
      : 'Secure credential storage is not configured on the server.', 'warning');
    return;
  }

  form.hidden = false;
  disconnectButton.hidden = !connected;
  checkButton.hidden = !connected || !data.credentialsReady || !data.automationEnabled;
  if (!connected) {
    form.hidden = false;
    setStatus('No Jupiter account is connected. Add your school details to enable private browser checks.');
    return;
  }
  if (!data.credentialsReady) {
    setStatus('Jupiter is linked. Complete the school details and save the connection to enable checks.', 'warning');
  } else if (!data.automationEnabled) {
    setStatus('Your Jupiter login is encrypted and saved, but the private server-side browser service is not configured yet. Your saved grades are unchanged.', 'warning');
  } else if (data.lastCheckStatus === 'success' && data.lastCheckedAt) {
    setStatus('Jupiter is connected. Last successful check: ' + new Date(data.lastCheckedAt).toLocaleString() + '.', 'connected');
  } else if (data.lastCheckStatus) {
    setStatus('Jupiter is connected. Last check: ' + statusMessage(data.lastCheckStatus), 'warning');
  } else {
    setStatus('Jupiter is linked with encrypted credentials. Run a private browser check to update your grades.', 'connected');
  }
}

async function loadConnection() {
  try {
    const response = await fetch('/api/jupiter/connection', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('hso:jupiter-connection', { detail: { connected: false } }));
      setStatus('Sign in again to manage your Jupiter connection.', 'warning');
      return;
    }
    if (!response.ok) throw new Error('Connection status unavailable');
    renderConnection(await response.json());
  } catch {
    setStatus('Jupiter connection status is temporarily unavailable.', 'warning');
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  saveButton.disabled = true;
  setStatus('Encrypting and saving your Jupiter login details…');
  try {
    const response = await fetch('/api/jupiter/connection', {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        username: usernameInput.value,
        password: passwordInput.value,
        school: schoolInput.value,
        city: cityInput.value,
        state: stateInput.value,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data.error === 'CREDENTIAL_VAULT_NOT_CONFIGURED'
        ? 'Secure credential storage is not configured on the server.'
        : data.error === 'RATE_LIMITED'
          ? 'Too many attempts. Please wait a minute and try again.'
          : 'The Jupiter login details could not be saved. Check all fields and try again.';
      throw new Error(message);
    }
    passwordInput.value = '';
    await loadConnection();
  } catch (error) {
    setStatus(error.message || 'The Jupiter login could not be saved.', 'warning');
  } finally {
    saveButton.disabled = false;
  }
});

checkButton.addEventListener('click', async () => {
  checkButton.disabled = true;
  setStatus('Checking your grades in a private server-side browser…');
  try {
    const response = await fetch('/api/jupiter/check', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(statusMessage(data.error));
    window.dispatchEvent(new CustomEvent('hso:grades-updated', {
      detail: { grades: data.grades, checkedAt: data.checkedAt, letterGradesEstimated: data.letterGradesEstimated },
    }));
    setStatus('Jupiter grades updated. The private browser session has been closed.', 'connected');
  } catch (error) {
    setStatus(error.message || 'The Jupiter check failed. Your saved grades were not changed.', 'warning');
  } finally {
    checkButton.disabled = false;
  }
});

disconnectButton.addEventListener('click', async () => {
  if (!window.confirm('Disconnect Jupiter Ed and delete the saved encrypted login from your HSoCrack account?')) return;
  disconnectButton.disabled = true;
  checkButton.disabled = true;
  try {
    const response = await fetch('/api/jupiter/connection', {
      method: 'DELETE',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Disconnect failed');
    form.reset();
    renderConnection({ connected: false, vaultConfigured: true });
  } catch {
    setStatus('The Jupiter login could not be deleted. Please try again.', 'warning');
  } finally {
    disconnectButton.disabled = false;
    checkButton.disabled = false;
  }
});

if (document.body.dataset.hsoQrGenerator !== 'true') {
  loadConnection();
}
window.addEventListener('hso:session-role', (event) => {
  if (!event.detail?.moneyJarQrGenerator) return;
  if (form) form.hidden = true;
  if (checkButton) checkButton.hidden = true;
  if (disconnectButton) disconnectButton.hidden = true;
  setStatus('Jupiter Ed is not available for this account.', 'warning');
});
}
