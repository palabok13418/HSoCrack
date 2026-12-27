// Runtime identity binding for the static GitHub Pages frontend.
(() => {
  const apiOrigin = window.HSO_API_ORIGIN;
  if (!apiOrigin) return;

  // GitHub Pages is deployed below /HSoCrack, so the build rewrites local
  // asset URLs with that prefix. Backend endpoints live at the Vercel root;
  // discover the actual Pages prefix from this script's URL and remove it
  // only when a generated asset path is sent back to the backend.
  const pagesBasePath = (() => {
    const source = document.currentScript?.src;
    if (!source) return '';
    try {
      const scriptPath = new URL(source, window.location.href).pathname;
      const scriptSuffix = String.fromCharCode(47) + ['assets', 'web', 'pages-bootstrap.js'].join('/');
      return scriptPath.endsWith(scriptSuffix)
        ? scriptPath.slice(0, -scriptSuffix.length)
        : '';
    } catch {
      return '';
    }
  })();

  const apiFetch = (path) => fetch(path, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    credentials: 'include',
  });

  async function loadBackendImage(path) {
    try {
      const resourcePath = String(path || '');
      if (!resourcePath.startsWith('/') || resourcePath.startsWith('//')) return '';
      const backendPath = pagesBasePath && resourcePath.startsWith(pagesBasePath + '/')
        ? resourcePath.slice(pagesBasePath.length)
        : resourcePath;
      const response = await fetch(apiOrigin + backendPath, {
        headers: { accept: 'image/avif,image/webp,image/png,image/gif,image/jpeg' },
        cache: 'no-store',
        credentials: 'include',
      });
      if (!response.ok) return '';
      return URL.createObjectURL(await response.blob());
    } catch {
      return '';
    }
  }

  async function loadSession() {
    const isDashboard = Boolean(document.querySelector('.dashboard-shell'));
    const isLogin = Boolean(document.querySelector('.login-container'));
    if (!isDashboard && !isLogin) return;

    const loginButton = document.querySelector('.discord-button');
    if (loginButton) loginButton.href = apiOrigin + '/auth/discord';

    // Do not check the session until the OAuth handoff has been exchanged.
    // The bridge also keeps a request-scoped in-memory bearer fallback when a
    // browser declines partitioned cookies.
    try { await (window.HSO_API_SESSION_READY || Promise.resolve(true)); } catch {}

    let response;
    try {
      response = await apiFetch('/api/session');
    } catch {
      showLoginStatus('The HSoCrack account service could not be reached. Please try again.');
      return;
    }

    if (isLogin) {
      if (response.ok) window.location.replace(new URL('dashboard.html', window.location.href).href);
      else if (response.status !== 401) {
        showLoginStatus(response.status === 403
          ? 'This browser or network is not approved for HSoCrack.'
          : 'The HSoCrack account service is temporarily unavailable.');
      }
      return;
    }

    if (response.status === 401) {
      window.location.replace(new URL('index.html', window.location.href).href);
      return;
    }
    if (!response.ok) {
      showDashboardStatus(response.status === 403
        ? 'Access to this HSoCrack account is blocked.'
        : 'Your dashboard could not connect to the account service.');
      return;
    }

    const payload = await response.json();
    const user = payload.user || {};
    const qrGenerator = Boolean(user.moneyJarQrGenerator);
    if (qrGenerator) {
      document.body.dataset.hsoQrGenerator = 'true';
      document.querySelector('[data-account-tab="connections"]')?.remove();
      document.getElementById('account-panel-connections')?.remove();
      const gradeCard = document.getElementById('dashboard-grades');
      if (gradeCard) gradeCard.hidden = true;
    }
    window.dispatchEvent(new CustomEvent('hso:session-role', {
      detail: { moneyJarQrGenerator: qrGenerator },
    }));
    const displayName = String(user.globalName || user.username || 'Member');
    const username = String(user.username || '');
    setText('dashboard-account-name', displayName);
    setText('dashboard-account-username', '@' + username);
    setText('hso-account-discord-name', displayName);
    setText('hso-account-discord-username', '@' + username);

    const avatar = document.getElementById('dashboard-account-avatar');
    const avatarUrl = user.avatarUrl ? await loadBackendImage(user.avatarUrl) : '';
    if (avatar && avatarUrl) {
      const image = document.createElement('img');
      image.id = 'dashboard-account-avatar';
      image.className = 'dashboard-account-avatar';
      image.alt = '';
      image.src = avatarUrl;
      avatar.replaceWith(image);
    } else if (avatar) {
      avatar.textContent = displayName.slice(0, 1).toUpperCase();
    }

    const email = String(user.email || '');
    setText('hso-account-email', email || 'No email available from Discord');
    setText('hso-account-email-note', email
      ? 'Email address associated with this account.'
      : 'Discord did not return an email address for this account.');
    const verified = document.getElementById('hso-account-email-verified');
    if (verified) {
      const isVerified = Boolean(user.emailVerified && email);
      verified.hidden = !isVerified;
      if (isVerified && !verified.textContent.includes('Verified by Discord')) {
        verified.append(document.createTextNode('Verified by Discord'));
      }
    }

    const appIcon = document.getElementById('dashboard-app-icon');
    const appIconUrl = payload.appIconUrl ? await loadBackendImage(payload.appIconUrl) : '';
    if (appIcon && appIconUrl) {
      const image = document.createElement('img');
      image.src = appIconUrl;
      image.alt = 'HSoCrack app icon';
      appIcon.replaceChildren(image);
    }

    const jupiterIcon = document.getElementById('jupiter-brand-icon');
    const jupiterIconUrl = jupiterIcon ? await loadBackendImage('/assets/web/jupiter-icon') : '';
    if (jupiterIcon && jupiterIconUrl) jupiterIcon.src = jupiterIconUrl;

    const greeting = document.getElementById('dashboard-greeting');
    if (greeting) greeting.dataset.name = String(payload.approvedName || user.globalName || user.username || 'Member');

    const connected = !qrGenerator && Boolean(payload.jupiterStatus?.connected);
    const grades = document.getElementById('dashboard-grades');
    if (grades) grades.hidden = !connected;
    window.dispatchEvent(new CustomEvent('hso:jupiter-connection', { detail: { connected } }));

    for (const form of document.querySelectorAll('form[action="/auth/logout"]')) {
      form.action = apiOrigin + '/auth/logout';
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
          await fetch(form.action, {
            method: 'POST',
            cache: 'no-store',
            credentials: 'include',
            redirect: 'manual',
          });
        } catch {
          // Return to the login page even if the logout request cannot be reached.
        }
        window.location.replace(new URL('index.html', window.location.href).href);
      }, { once: true });
    }
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function showLoginStatus(message) {
    let status = document.querySelector('.login-status');
    if (!status) {
      status = document.createElement('p');
      status.className = 'login-status';
      status.setAttribute('role', 'status');
      document.querySelector('.login-container')?.prepend(status);
    }
    if (status) status.textContent = message;
  }

  function showDashboardStatus(message) {
    const heading = document.querySelector('.dashboard-heading');
    if (!heading) return;
    let status = document.getElementById('hso-pages-api-status');
    if (!status) {
      status = document.createElement('p');
      status.id = 'hso-pages-api-status';
      status.setAttribute('role', 'status');
      status.style.cssText = 'margin:12px 0;color:#f2c6c6;font-size:13px;line-height:1.5';
      heading.append(status);
    }
    status.textContent = message;
  }

  void loadSession();
})();
