import test from 'node:test';
import assert from 'node:assert/strict';
import { createJupiterBrowserAdapter, loadJupiterBrowserRuntime, parseJupiterCourseGrade } from '../src/web/jupiter-browser.js';
import { CredentialVault, JupiterAutomationService } from '../src/web/credential-vault.js';

const KEY = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
const DISCORD_ID = '45678901234567890';

test('Jupiter grade parser reads percentage and explicit letter grade', () => {
  assert.deepEqual(parseJupiterCourseGrade('  English   10 ', 'Current Grade: 94.5%\nLetter Grade: A'), {
    className: 'English 10',
    percentage: '94.5%',
    letter: 'A',
  });
});

test('Jupiter grade parser accepts a labelled numeric grade without a percent sign', () => {
  assert.deepEqual(parseJupiterCourseGrade('Biology', 'Overall Grade: 87.25'), {
    className: 'Biology',
    percentage: '87.25%',
    letter: '',
  });
});

test('Jupiter grade parser rejects rows without a readable percentage', () => {
  assert.equal(parseJupiterCourseGrade('Algebra II', 'Missing assignments: 3'), null);
  assert.equal(parseJupiterCourseGrade('', 'Current Grade: 99%'), null);
});

function makeService(adapter) {
  const vault = new CredentialVault(KEY);
  const user = {
    discordId: DISCORD_ID,
    jupiterCredentials: vault.encrypt(DISCORD_ID, {
      username: 'student',
      password: 'private-password',
      school: 'Sample High School',
      city: 'Stockton',
      state: 'us_ca',
    }),
  };
  const store = {
    getUser: (id) => id === DISCORD_ID ? user : null,
    saveUser: (update) => Object.assign(user, update),
  };
  return { service: new JupiterAutomationService({ store, vault, adapter, timeoutMs: 5_000 }), vault, user };
}

test('Jupiter check stores four grades and identifies estimated letter grades', async () => {
  const data = makeService(async ({ credentials, signal }) => {
    assert.equal(credentials.school, 'Sample High School');
    assert.equal(credentials.city, 'Stockton');
    assert.equal(signal.aborted, false);
    return {
      status: 'success',
      grades: [
        { className: 'English 10', percentage: '95%' },
        { className: 'Biology', percentage: '88%', letter: 'B+' },
        { className: 'Algebra II', percentage: '91.5%' },
        { className: 'World History', percentage: '85%' },
      ],
    };
  });
  try {
    const result = await data.service.check(DISCORD_ID);
    assert.equal(result.ok, true);
    assert.equal(result.grades.length, 4);
    assert.equal(result.letterGradesEstimated, true);
    assert.equal(data.user.jupiterLastCheckStatus, 'success');
    assert.equal(data.user.grades[0].letter, 'A');
    assert.equal(data.user.grades[1].letter, 'B+');
  } finally {
    data.vault.destroy();
  }
});

test('Jupiter check serializes browser use and reports another active check', async () => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  let started;
  const hasStarted = new Promise((resolve) => { started = resolve; });
  const data = makeService(async () => {
    started();
    await pending;
    return {
      status: 'success',
      grades: [
        { className: 'English', percentage: '95%' },
        { className: 'Biology', percentage: '88%' },
        { className: 'Math', percentage: '91%' },
        { className: 'History', percentage: '85%' },
      ],
    };
  });
  try {
    const first = data.service.check(DISCORD_ID);
    await hasStarted;
    assert.deepEqual(await data.service.check(DISCORD_ID), { ok: false, status: 'busy' });
    release();
    assert.equal((await first).ok, true);
  } finally {
    data.vault.destroy();
  }
});

test('Cloudflare Browser Run connects over CDP and closes its session after a Jupiter check', async () => {
  let connectOptions;
  let browserClosed = false;
  let requestHandler;
  let interceptionEnabled = false;
  let studentInputLookups = 0;
  const inputNode = {
    focus() {},
    dispatchEvent() {},
    set value(next) { this.currentValue = next; },
  };
  const page = {
    async setRequestInterception(enabled) { interceptionEnabled = enabled; },
    on(event, handler) { if (event === 'request') requestHandler = handler; },
    setDefaultTimeout() {},
    setDefaultNavigationTimeout() {},
    async goto() {},
    url: () => 'https://login.jupitered.com/login/',
    async waitForSelector() {},
    async $(selector) {
      if (selector === '#text_studid1') {
        studentInputLookups += 1;
        return studentInputLookups === 1 ? {} : null;
      }
      return {};
    },
    async $eval(selector, callback, ...args) {
      if (selector === '#text_studid1') return 'https://login.jupitered.com/login/';
      if (selector === '#alert') return '';
      return callback(inputNode, ...args);
    },
    async evaluate() { return ''; },
    async click() {},
    async waitForNavigation() {},
    async $$eval() { return []; },
    async close() {},
  };
  const context = {
    async newPage() { return page; },
    async close() {},
  };
  const browser = {
    async createBrowserContext() { return context; },
    async close() { browserClosed = true; },
  };
  const adapter = createJupiterBrowserAdapter({
    loadBrowserRuntime: async () => ({
      browserWSEndpoint: 'wss://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32) + '/browser-run/devtools/browser?keep_alive=120000',
      headers: { Authorization: 'Bearer test-cloudflare-token' },
      puppeteer: {
        async connect(options) {
          connectOptions = options;
          return browser;
        },
      },
    }),
  });

  const result = await adapter({
    credentials: {
      username: 'student',
      password: 'private-password',
      school: 'Sample High School',
      city: 'Stockton',
      state: 'us_ca',
    },
    signal: new AbortController().signal,
  });

  assert.deepEqual(result, { status: 'no_courses_found' });
  assert.equal(connectOptions.browserWSEndpoint, 'wss://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32) + '/browser-run/devtools/browser?keep_alive=120000');
  assert.equal(connectOptions.headers.Authorization, 'Bearer test-cloudflare-token');
  assert.equal(browserClosed, true);
  assert.equal(interceptionEnabled, true);
  assert.equal(typeof requestHandler, 'function');
  const requestResult = (url) => {
    const calls = [];
    requestHandler({ url: () => url, continue: () => calls.push('continue'), abort: () => calls.push('abort') });
    return calls;
  };
  assert.deepEqual(requestResult('https://login.jupitered.com/login/'), ['continue']);
  assert.deepEqual(requestResult('https://cdn.jupitered.com/site.css'), ['continue']);
  assert.deepEqual(requestResult('https://example.com/collect?secret=1'), ['abort']);
  assert.deepEqual(requestResult('http://login.jupitered.com/login/'), ['abort']);
});


test('Cloudflare Browser Run runtime uses the account API token and managed CDP endpoint', async () => {
  const runtime = await loadJupiterBrowserRuntime({
    CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
    CLOUDFLARE_API_TOKEN: 'cloudflare-browser-run-test-token',
  });
  assert.equal(
    runtime.browserWSEndpoint,
    'wss://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32) + '/browser-run/devtools/browser?keep_alive=120000',
  );
  assert.equal(runtime.headers.Authorization, 'Bearer cloudflare-browser-run-test-token');
  assert.equal(typeof runtime.puppeteer.connect, 'function');
});

test('Cloudflare Browser Run refuses incomplete credentials instead of falling back to a local browser', async () => {
  await assert.rejects(
    loadJupiterBrowserRuntime({ CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32) }),
    { message: 'JUPITER_BROWSER_RUNTIME_UNAVAILABLE' },
  );
});
