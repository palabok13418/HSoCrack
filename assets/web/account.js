const trigger = document.getElementById('manage-account-trigger');
const avatarAccount = document.getElementById('dashboard-account');
const avatarTrigger = document.getElementById('dashboard-account-trigger');
const avatarMenu = document.getElementById('dashboard-account-details');
const overlay = document.getElementById('manage-account-overlay');
const modal = overlay?.querySelector('.account-modal');
const backdrop = overlay?.querySelector('.account-overlay-backdrop');
const closeButton = document.getElementById('account-overlay-close');
const tabs = [...document.querySelectorAll('[data-account-tab]')];
const panels = [...document.querySelectorAll('[data-account-panel]')];
const gradesCard = document.getElementById('dashboard-grades');
const dashboardShell = document.querySelector('.dashboard-shell');

let closeTimer = null;

function selectAccountSection(name, moveFocus = false) {
  for (const tab of tabs) {
    const selected = tab.dataset.accountTab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const panel of panels) panel.hidden = panel.dataset.accountPanel !== name;
  if (moveFocus) tabs.find((tab) => tab.dataset.accountTab === name)?.focus();
}

function setAvatarMenuOpen(open) {
  if (!avatarAccount || !avatarTrigger || !avatarMenu) return;
  avatarAccount.classList.toggle('is-open', open);
  avatarAccount.dataset.open = String(open);
  avatarTrigger.setAttribute('aria-expanded', String(open));
  avatarMenu.setAttribute('aria-hidden', String(!open));
}

function restoreDashboardAfterOverlay() {
  if (!overlay) return;
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  overlay.classList.remove('is-open', 'is-closing');
  document.documentElement.classList.remove('account-overlay-open');
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = false;
    dashboardShell.removeAttribute('aria-hidden');
  }
  trigger?.setAttribute('aria-expanded', 'false');
  closeTimer = null;
  avatarTrigger?.focus();
}

function openAccountOverlay() {
  if (!overlay || !trigger || !modal || overlay.classList.contains('is-open')) return;
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer);
    closeTimer = null;
  }

  // First freeze the page and reveal its soft blur. The glass panel enters after the blur begins.
  setAvatarMenuOpen(false);
  overlay.hidden = false;
  overlay.setAttribute('aria-hidden', 'false');
  overlay.classList.remove('is-closing', 'is-open');
  document.documentElement.classList.add('account-overlay-open');
  document.body.classList.add('account-overlay-open');
  trigger.setAttribute('aria-expanded', 'true');
  if (dashboardShell) {
    dashboardShell.inert = true;
    dashboardShell.setAttribute('aria-hidden', 'true');
  }
  selectAccountSection('details');

  const frame = window.requestAnimationFrame?.bind(window) || ((callback) => window.setTimeout(callback, 16));
  frame(() => frame(() => {
    if (!overlay.hidden && !overlay.classList.contains('is-closing')) {
      overlay.classList.add('is-open');
    }
  }));
  closeButton?.focus();
}

function closeAccountOverlay() {
  if (!overlay || overlay.hidden || overlay.classList.contains('is-closing')) return;
  overlay.classList.remove('is-open');
  overlay.classList.add('is-closing');
  trigger?.setAttribute('aria-expanded', 'false');

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  closeTimer = window.setTimeout(restoreDashboardAfterOverlay, reducedMotion ? 0 : 520);
}

trigger?.addEventListener('click', openAccountOverlay);
closeButton?.addEventListener('click', closeAccountOverlay);

avatarTrigger?.addEventListener('click', (event) => {
  event.stopPropagation();
  setAvatarMenuOpen(avatarAccount?.dataset.open !== 'true');
});

document.addEventListener('pointerdown', (event) => {
  if (avatarAccount && !avatarAccount.contains(event.target)) setAvatarMenuOpen(false);
});

overlay?.addEventListener('click', (event) => {
  if (event.target?.matches?.('[data-account-close]')) closeAccountOverlay();
});

for (const tab of tabs) {
  tab.addEventListener('click', () => selectAccountSection(tab.dataset.accountTab));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = tabs.indexOf(tab);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
    selectAccountSection(tabs[next].dataset.accountTab, true);
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (overlay && !overlay.hidden) {
      event.preventDefault();
      closeAccountOverlay();
    } else if (avatarAccount?.dataset.open === 'true') {
      event.preventDefault();
      setAvatarMenuOpen(false);
      avatarTrigger?.focus();
    }
    return;
  }
  if (!overlay || overlay.hidden || overlay.classList.contains('is-closing') || event.key !== 'Tab') return;
  const focusable = [...overlay.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]')]
    .filter((element) => !element.closest('[hidden]'));
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

window.addEventListener('hso:jupiter-connection', (event) => {
  if (!gradesCard) return;
  const connected = Boolean(event.detail?.connected);
  gradesCard.hidden = !connected;
  if (connected) window.dispatchEvent(new CustomEvent('hso:grades-connection-ready'));
});

window.addEventListener('pagehide', () => {
  if (closeTimer !== null) window.clearTimeout(closeTimer);
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = false;
    dashboardShell.removeAttribute('aria-hidden');
  }
  overlay?.classList.remove('is-open', 'is-closing');
  setAvatarMenuOpen(false);
}, { once: true });
