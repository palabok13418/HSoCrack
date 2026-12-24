const form = document.getElementById('jupiter-connection-form');
const usernameInput = document.getElementById('jupiter-username');
const passwordInput = document.getElementById('jupiter-password');
const status = document.getElementById('jupiter-connection-status');
const disconnectButton = document.getElementById('jupiter-disconnect');
const saveButton = document.getElementById('jupiter-save');

function setStatus(message, state = '') {
  status.textContent = message;
  status.dataset.state = state;
}

function renderConnection(data) {
  if (!data.vaultConfigured) {
    form.hidden = true;
    disconnectButton.hidden = !data.connected;
    setStatus(data.connected
      ? 'A saved encrypted Jupiter login exists, but the vault key is unavailable. You can still disconnect and delete it.'
      : 'Secure credential storage is not configured on the server.', 'warning');
    return;
  }
  if (data.connected) {
    setStatus('Jupiter login is encrypted and linked to this HSoCrack account. Automatic checks are awaiting an approved Jupiter integration.', 'connected');
    disconnectButton.hidden = false;
  } else {
    setStatus('No Jupiter account is connected.', '');
    disconnectButton.hidden = true;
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
  setStatus('Encrypting and saving your Jupiter login…');
  try {
    const response = await fetch('/api/jupiter/connection', {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        username: usernameInput.value,
        password: passwordInput.value,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data.error === 'CREDENTIAL_VAULT_NOT_CONFIGURED'
        ? 'Secure credential storage is not configured on the server.'
        : data.error === 'RATE_LIMITED'
          ? 'Too many attempts. Please wait a minute and try again.'
          : 'The Jupiter login could not be saved. Check the fields and try again.';
      throw new Error(message);
    }
    passwordInput.value = '';
    renderConnection({ ...data, vaultConfigured: true });
  } catch (error) {
    setStatus(error.message || 'The Jupiter login could not be saved.', 'warning');
  } finally {
    saveButton.disabled = false;
  }
});

disconnectButton.addEventListener('click', async () => {
  if (!window.confirm('Disconnect Jupiter Ed and delete the saved encrypted login from your HSoCrack account?')) return;
  disconnectButton.disabled = true;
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
  }
});

loadConnection();
