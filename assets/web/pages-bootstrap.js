// Runtime identity binding for the static GitHub Pages frontend.
(() => {
  const getApiOrigin = () => String(window.HSO_API_ORIGIN || '').replace(/\/$/, '');
  if (!getApiOrigin()) return;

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

  function updateAvatarStack(avatarId, avatarUrl, decorationUrl, displayName) {
    const placeholder = document.getElementById(avatarId);
    const stack = placeholder?.closest('.discord-avatar-stack');
    if (!placeholder || !stack) return;
    const initial = String(displayName || 'Member').slice(0, 1).toUpperCase();
    let avatar = placeholder;
    if (avatarUrl) {
      if (avatar.tagName !== 'IMG') {
        const image = document.createElement('img');
        image.id = avatarId;
        image.className = 'discord-avatar-image dashboard-account-avatar';
        image.alt = '';
        image.draggable = false;
        image.src = avatarUrl;
        avatar.replaceWith(image);
        avatar = image;
      } else if (avatar.src !== avatarUrl) {
        avatar.src = avatarUrl;
      }
    } else if (avatar.tagName === 'IMG') {
      const fallback = document.createElement('span');
      fallback.id = avatarId;
      fallback.className = 'discord-avatar-image dashboard-account-avatar dashboard-account-avatar-fallback';
      fallback.textContent = initial;
      avatar.replaceWith(fallback);
      avatar = fallback;
    } else {
      avatar.classList.add('dashboard-account-avatar-fallback');
      avatar.textContent = initial;
    }
    let decoration = stack.querySelector('.discord-avatar-decoration');
    if (decorationUrl) {
      if (!decoration) {
        decoration = document.createElement('img');
        decoration.className = 'discord-avatar-decoration';
        decoration.alt = '';
        decoration.setAttribute('aria-hidden', 'true');
        decoration.draggable = false;
        stack.append(decoration);
      }
      if (decoration.src !== decorationUrl) decoration.src = decorationUrl;
    } else if (decoration) {
      decoration.remove();
    }
  }

  async function loadBackendImage(path) {
    try {
      const resourcePath = String(path || '');
      if (!resourcePath.startsWith('/') || resourcePath.startsWith('//')) return '';
      const backendPath = pagesBasePath && resourcePath.startsWith(pagesBasePath + '/')
        ? resourcePath.slice(pagesBasePath.length)
        : resourcePath;
      const response = await fetch(getApiOrigin() + backendPath, {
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
    if (loginButton) {
      // Keep Discord sign-in as a real link. GitHub Pages must be able to
      // navigate even if the cross-origin health probe is slow or blocked.
      // The href starts at Vercel and is upgraded to the verified backup when
      // the probe finishes; clicking never waits on a promise or fetch.
      loginButton.href = getApiOrigin() + '/auth/discord';
      Promise.resolve(window.HSO_API_VERSION_READY || true).then((ready) => {
        if (ready) loginButton.href = getApiOrigin() + '/auth/discord';
      }).catch(() => {});
    }

    // Bind both sign-out forms before asynchronous session/profile work. The
    // Pages build rewrites their actions to absolute API URLs, while direct-host
    // pages retain relative paths, so resolve each action by pathname.
    for (const form of document.querySelectorAll('form.dashboard-logout-form')) {
      if (form.dataset.hsoLogoutBound === 'true') continue;
      let logoutPath = '';
      try {
        const actionUrl = new URL(form.action || form.getAttribute('action') || '', window.location.href);
        if (actionUrl.pathname === '/auth/logout' || actionUrl.pathname === '/auth/logout-all') {
          logoutPath = actionUrl.pathname;
        }
      } catch {}
      if (!logoutPath) continue;

      form.dataset.hsoLogoutBound = 'true';
      const endpoint = () => getApiOrigin() + logoutPath;
      form.action = endpoint();
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]');
        if (button) button.disabled = true;
        try {
          const response = await fetch(endpoint(), {
            method: 'POST',
            cache: 'no-store',
            credentials: 'include',
            redirect: 'manual',
          });
          if (response.status >= 400) {
            if (button) button.disabled = false;
            showDashboardStatus(logoutPath === '/auth/logout-all'
              ? 'All web sessions could not be revoked. Please try again.'
              : 'Sign out was rejected by the account service. Please try again.');
            return;
          }
        } catch {
          if (button) button.disabled = false;
          showDashboardStatus('The account service could not be reached. Please try signing out again.');
          return;
        }
        window.location.replace(new URL('index.html', window.location.href).href);
      });
    }

    // Do not contact an older backend even if it still returns HTTP 200.
    // The bridge verifies that a host serves the exact commit used by this page.
    let currentBuildAvailable = true;
    try { currentBuildAvailable = await (window.HSO_API_VERSION_READY || Promise.resolve(true)); } catch {
      currentBuildAvailable = false;
    }
    if (!currentBuildAvailable) {
      const message = 'The account service could not be verified. Sign-in will still try the primary service.';
      if (isDashboard) showDashboardStatus(message);
      else showLoginStatus(message);
    }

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
      else if (response.status === 403) {
        showLoginBlockedStatus();
      } else if (response.status !== 401) {
        showLoginStatus('The HSoCrack account service is temporarily unavailable.');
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
    if (payload.minecraftWhitelistNotification) {
      showMinecraftWhitelistNotification();
    }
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

    const avatarUrl = user.avatarUrl ? await loadBackendImage(user.avatarUrl) : '';
    const avatarDecorationUrl = String(user.avatarDecorationUrl || '');
    updateAvatarStack('dashboard-account-avatar', avatarUrl, avatarDecorationUrl, displayName);
    updateAvatarStack('hso-account-discord-avatar', avatarUrl, avatarDecorationUrl, displayName);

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

  function showLoginBlockedStatus() {
    document.getElementById('hso-open-login')?.remove();
    document.getElementById('hso-login-overlay')?.remove();
    document.querySelector('.discord-button')?.remove();
    document.getElementById('hso-login-form')?.remove();
    let status = document.querySelector('.login-unavailable');
    if (!status) {
      status = document.createElement('p');
      status.className = 'login-unavailable';
      status.setAttribute('role', 'alert');
      document.querySelector('.login-container')?.append(status);
    }
    if (status) status.textContent =
      'Access from this browser or network has been blocked. You can close this site.';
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

  function showMinecraftWhitelistNotification() {

    if (!document.getElementById('hso-minecraft-whitelist-notice-styles')) {
      const styles = document.createElement('style');
      styles.id = 'hso-minecraft-whitelist-notice-styles';
      styles.textContent = [
        '.hso-minecraft-whitelist-notice{position:fixed;top:auto;right:clamp(16px,3vw,28px);bottom:calc(clamp(16px,3vh,28px) + env(safe-area-inset-bottom,0px));z-index:9999;width:min(430px,calc(100vw - 32px));display:flex;align-items:center;gap:13px;padding:16px 17px;border:1px solid var(--hso-theme-border,rgba(197,226,255,.42));border-radius:var(--hso-theme-radius,19px);background:var(--hso-theme-elevated,linear-gradient(145deg,rgba(236,247,255,.22),rgba(13,27,49,.9) 48%,rgba(8,19,37,.94)));color:var(--hso-theme-text,#f7fbff);box-shadow:var(--hso-theme-shadow,0 18px 54px rgba(0,0,0,.36));backdrop-filter:blur(22px) saturate(175%);-webkit-backdrop-filter:blur(22px) saturate(175%);font:650 13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;opacity:0;transform:translate3d(0,10px,0) scale(.985);transition:opacity .24s ease,transform .32s cubic-bezier(.2,.8,.2,1)}',
        '.hso-minecraft-whitelist-notice.is-visible{opacity:1;transform:translate3d(0,0,0) scale(1)}',
        '.hso-minecraft-whitelist-notice__icon{width:27px;height:27px;flex:0 0 27px;display:grid;place-items:center;border:1px solid var(--hso-theme-accent-strong,rgba(196,236,255,.48));border-radius:50%;background:var(--hso-theme-accent,#75c7ff);color:var(--hso-theme-on-accent,#07344e);font-size:15px;font-weight:850}',
        '.hso-minecraft-whitelist-notice__message{min-width:0;flex:1}',
        '.hso-minecraft-whitelist-notice__close{width:30px;height:30px;flex:0 0 30px;display:grid;place-items:center;border:1px solid var(--hso-theme-border,rgba(235,245,255,.2));border-radius:var(--hso-theme-control-radius,10px);background:var(--hso-theme-control-bg,rgba(255,255,255,.08));color:var(--hso-theme-control-text,#f7fbff);font:400 18px/1 system-ui,sans-serif;cursor:pointer;transition:background-color .2s ease,color .2s ease,border-color .2s ease}',
        '.hso-minecraft-whitelist-notice__close:hover{border-color:var(--hso-theme-accent,rgba(235,245,255,.5));background:var(--hso-theme-accent,rgba(255,255,255,.16));color:var(--hso-theme-on-accent,#f7fbff)}',
        '@media(prefers-reduced-motion:reduce){.hso-minecraft-whitelist-notice{transition:none}}'
      ].join('');
      document.head.append(styles);
    }

    const notice = document.createElement('aside');
    notice.className = 'hso-minecraft-whitelist-notice';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    const icon = document.createElement('span');
    icon.className = 'hso-minecraft-whitelist-notice__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '✓';
    const message = document.createElement('span');
    message.className = 'hso-minecraft-whitelist-notice__message';
    message.textContent = 'You have been whitelisted onto the HSoCrack Minecraft server';
    const close = document.createElement('button');
    close.className = 'hso-minecraft-whitelist-notice__close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.textContent = '×';
    notice.append(icon, message, close);
    document.body.append(notice);

    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      notice.classList.remove('is-visible');
      window.setTimeout(() => notice.remove(), 260);
    };
    close.addEventListener('click', dismiss);
    window.requestAnimationFrame(() => notice.classList.add('is-visible'));
    window.setTimeout(dismiss, 5000);
  }

  void loadSession();
})();
