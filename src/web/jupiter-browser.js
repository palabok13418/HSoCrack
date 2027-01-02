const LOGIN_URL = 'https://login.jupitered.com/login/';
const TRUSTED_HOST = /(^|\.)jupitered\.com$/i;

function isTrustedJupiterUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && TRUSTED_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

async function installJupiterRequestGuard(page) {
  if (typeof page.setRequestInterception !== 'function' || typeof page.on !== 'function') {
    throw new Error('JUPITER_BROWSER_REQUEST_GUARD_UNAVAILABLE');
  }
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    let allowed = false;
    try {
      allowed = isTrustedJupiterUrl(request.url());
    } catch {
      allowed = false;
    }
    const action = allowed ? 'continue' : 'abort';
    try {
      const pending = request[action]();
      pending?.catch?.(() => {});
    } catch {
      // A request may already have been handled during page shutdown.
    }
  });
}

function normalizedText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function letterFromText(value) {
  const match = String(value || '').match(/(?:letter\s+grade|grade)\s*[:\-]\s*(A\+?|A-|B\+?|B-|C\+?|C-|D\+?|D-|F)(?=$|[^A-Za-z])/i);
  return match ? match[1].toUpperCase() : '';
}

function percentageFromText(value) {
  const text = String(value || '');
  const labelled = text.match(/(?:current|overall|course|total)\s+(?:class\s+)?(?:grade|average|score)[^\d]{0,32}(100(?:\.0+)?|\d{1,2}(?:\.\d{1,2})?)\s*%?/i);
  const explicit = text.match(/\b(100(?:\.0+)?|\d{1,2}(?:\.\d{1,2})?)\s*%/);
  const fallback = text.match(/\b(?:grade|average|score)\b[^\d]{0,24}(100(?:\.0+)?|\d{1,2}(?:\.\d{1,2})?)(?!\d)/i);
  const raw = labelled?.[1] || explicit?.[1] || fallback?.[1] || '';
  const number = Number(raw);
  return raw && Number.isFinite(number) && number >= 0 && number <= 100 ? number : null;
}

export function parseJupiterCourseGrade(className, gradeText) {
  const name = normalizedText(className).slice(0, 80);
  const percentage = percentageFromText(gradeText);
  if (!name || percentage === null) return null;
  return { className: name, percentage: percentage + '%', letter: letterFromText(gradeText) };
}

async function setInput(page, selector, value) {
  const element = await page.$(selector);
  if (!element) throw new Error('JUPITER_LOGIN_FORM_CHANGED');
  await page.$eval(selector, (node, nextValue) => {
    node.focus();
    node.value = String(nextValue);
    node.dispatchEvent(new Event('input', { bubbles: true }));
    node.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function getBodyText(page) {
  return page.evaluate(() => document.body?.innerText || document.body?.textContent || '');
}

async function collectCourseNames(page) {
  try { await page.click('#touchnavbtn'); } catch {}
  return page.$$eval('.navrow', (rows) => {
    const names = rows.map((row) => {
      const node = row.querySelector('.classnav');
      if (!node) return '';
      return (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
    return [...new Set(names)];
  });
}

async function readCourseGrade(page, courseName) {
  const previousText = await page.$eval('.printmargin', (node) => node.innerText || node.textContent || '').catch(() => '');
  const clicked = await page.evaluate((name) => {
    const rows = [...document.querySelectorAll('.navrow')];
    const row = rows.find((item) => {
      const node = item.querySelector('.classnav');
      return node && (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim() === name;
    });
    const target = row?.querySelector('.classnav') || row;
    if (!target) return false;
    target.click();
    return true;
  }, courseName);
  if (!clicked) return null;

  await page.waitForFunction((previous) => {
    const node = document.querySelector('.printmargin');
    const current = (node?.innerText || node?.textContent || '').trim();
    return Boolean(current && current !== previous);
  }, { timeout: 9_000 }, previousText).catch(() => null);

  const gradeText = await page.$eval('.printmargin', (root) => {
    const panel = root.querySelector('.whitebox.wide') || root;
    return panel.innerText || panel.textContent || '';
  }).catch(() => '');
  return parseJupiterCourseGrade(courseName, gradeText);
}

export async function loadJupiterBrowserRuntime(env = process.env) {
  let puppeteerModule;
  try {
    puppeteerModule = await import('puppeteer-core');
  } catch {
    throw new Error('JUPITER_BROWSER_RUNTIME_UNAVAILABLE');
  }

  const puppeteer = puppeteerModule.default || puppeteerModule;
  if (typeof puppeteer.launch !== 'function' || typeof puppeteer.connect !== 'function') {
    throw new Error('JUPITER_BROWSER_RUNTIME_UNAVAILABLE');
  }

  // Cloudflare Browser Run provides managed Chromium over the Chrome DevTools Protocol.
  // The API token remains server-side and is never passed to the member's browser.
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  if (accountId || apiToken) {
    if (!/^[a-f0-9]{32}$/i.test(accountId) || !apiToken || apiToken.length > 1024) {
      throw new Error('JUPITER_BROWSER_RUNTIME_UNAVAILABLE');
    }
    return {
      puppeteer,
      browserWSEndpoint: 'wss://api.cloudflare.com/client/v4/accounts/' + accountId +
        '/browser-run/devtools/browser?keep_alive=120000',
      headers: { Authorization: 'Bearer ' + apiToken },
    };
  }

  // Optional local Chromium remains available for isolated development and tests.
  const executablePath = String(env.PUPPETEER_EXECUTABLE_PATH || '').trim();
  if (executablePath) return { puppeteer, executablePath };

  throw new Error('JUPITER_BROWSER_RUNTIME_UNAVAILABLE');
}

export function createJupiterBrowserAdapter({ env = process.env, loadBrowserRuntime = () => loadJupiterBrowserRuntime(env) } = {}) {
  return async ({ credentials, signal }) => {
    if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
    const runtime = await loadBrowserRuntime();
    let server;
    let browser;
    let context;
    let page;
    let browserOwned = false;
    let closing;
    const close = async () => {
      if (closing) await closing;
      const resources = { page, context, browser, server, browserOwned };
      page = null;
      context = null;
      browser = null;
      server = null;
      browserOwned = false;
      const cleanup = (async () => {
        try { await resources.page?.close(); } catch {}
        try { await resources.context?.close(); } catch {}
        try {
          if (resources.browserOwned) await resources.browser?.close();
          else resources.browser?.disconnect();
        } catch {}
        try { await resources.server?.close(); } catch {}
      })();
      closing = cleanup;
      try {
        await cleanup;
      } finally {
        if (closing === cleanup) closing = null;
      }
    };
    const onAbort = () => { if (browser || server) void close(); };
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      if (runtime.browserWSEndpoint) {
        browserOwned = true;
        browser = await runtime.puppeteer.connect({
          browserWSEndpoint: runtime.browserWSEndpoint,
          headers: runtime.headers,
        });
      } else if (runtime.executablePath) {
        browserOwned = true;
        browser = await runtime.puppeteer.launch({
          executablePath: runtime.executablePath,
          headless: true,
          // Keep Chromium's OS sandbox enabled; production containers must run as an unprivileged user.
          args: ['--disable-dev-shm-usage', '--disable-gpu'],
        });
      } else {
        server = await runtime.CDPServer.launch();
        browser = await runtime.puppeteer.connect({ browserWSEndpoint: server.wsEndpoint });
      }
      if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
      context = await browser.createBrowserContext();
      if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
      page = await context.newPage();
      if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
      await installJupiterRequestGuard(page);
      if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
      page.setDefaultTimeout?.(10_000);
      page.setDefaultNavigationTimeout?.(15_000);

      await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      if (!isTrustedJupiterUrl(page.url())) return { status: 'site_redirect_not_allowed' };
      await page.waitForSelector('#text_studid1', { timeout: 12_000 });
      const formAction = await page.$eval('#text_studid1', (input) => input.form?.action || window.location.href).catch(() => '');
      if (!isTrustedJupiterUrl(formAction)) return { status: 'site_redirect_not_allowed' };

      await setInput(page, '#text_studid1', credentials.username);
      await setInput(page, '#text_password1', credentials.password);
      await setInput(page, '#text_school1', credentials.school);
      await setInput(page, '#text_city1', credentials.city);
      await setInput(page, 'input[name="region1"]', credentials.state);

      const navigation = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15_000 }).catch(() => null);
      await page.click('#loginbtn');
      await navigation;
      if (!isTrustedJupiterUrl(page.url())) return { status: 'site_redirect_not_allowed' };

      const bodyText = await getBodyText(page);
      if (/captcha|two[- ]factor|verification code|security code|one[- ]time passcode/i.test(bodyText)) {
        return { status: 'verification_required' };
      }
      const alertText = await page.$eval('#alert', (node) => (node.innerText || node.textContent || '').trim()).catch(() => '');
      if (alertText || await page.$('#text_studid1')) return { status: 'login_failed' };

      const courseNames = await collectCourseNames(page);
      if (!courseNames.length) return { status: 'no_courses_found' };

      const grades = [];
      for (const courseName of courseNames.slice(0, 8)) {
        if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
        const grade = await readCourseGrade(page, courseName);
        if (grade) grades.push(grade);
        if (grades.length >= 4) break;
      }
      return grades.length ? { status: 'success', grades } : { status: 'no_grades_found' };
    } finally {
      signal?.removeEventListener('abort', onAbort);
      await close();
    }
  };
}
