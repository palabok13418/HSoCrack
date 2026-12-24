const trigger = document.getElementById('manage-account-trigger');
const avatarAccount = document.getElementById('dashboard-account');
const avatarTrigger = document.getElementById('dashboard-account-trigger');
const avatarMenu = document.getElementById('dashboard-account-details');
const overlay = document.getElementById('manage-account-overlay');
const closeButton = document.getElementById('account-overlay-close');
const tabs = [...document.querySelectorAll('[data-account-tab]')];
const panels = [...document.querySelectorAll('[data-account-panel]')];
const gradesCard = document.getElementById('dashboard-grades');
const dashboardShell = document.querySelector('.dashboard-shell');

function selectAccountSection(name, moveFocus = false) {
  for (const tab of tabs) {
    const selected = tab.dataset.accountTab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const panel of panels) panel.hidden = panel.dataset.accountPanel !== name;
  if (moveFocus) tabs.find((tab) => tab.dataset.accountTab === name)?.focus();
}

function openAccountOverlay() {
  if (!overlay || !trigger) return;
  setAvatarMenuOpen(false);
  overlay.hidden = false;
  overlay.setAttribute('aria-hidden', 'false');
  trigger.setAttribute('aria-expanded', 'true');
  document.body.classList.add('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = true;
    dashboardShell.setAttribute('aria-hidden', 'true');
  }
  selectAccountSection('details');
  closeButton?.focus();
}

function closeAccountOverlay() {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  trigger?.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = false;
    dashboardShell.removeAttribute('aria-hidden');
  }
  avatarTrigger?.focus();
}

trigger?.addEventListener('click', openAccountOverlay);
closeButton?.addEventListener('click', closeAccountOverlay);

function setAvatarMenuOpen(open) {
  if (!avatarAccount || !avatarTrigger || !avatarMenu) return;
  avatarAccount.classList.toggle('is-open', open);
  avatarAccount.dataset.open = String(open);
  avatarTrigger.setAttribute('aria-expanded', String(open));
  avatarMenu.setAttribute('aria-hidden', String(!open));
}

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
  if (!overlay || overlay.hidden || event.key !== 'Tab') return;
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
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) dashboardShell.inert = false;
  setAvatarMenuOpen(false);
}, { once: true });
