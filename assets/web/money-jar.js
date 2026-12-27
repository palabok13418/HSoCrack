(() => {
  const card = document.getElementById('dashboard-money-jar');
  if (!card) return;

  const balance = document.getElementById('money-jar-balance');
  const count = document.getElementById('money-jar-count');
  const ledger = document.getElementById('money-jar-ledger');
  const status = document.getElementById('money-jar-status');
  const generatorPanel = document.getElementById('money-jar-generator');
  const verifierPanel = document.getElementById('money-jar-verifier');
  const generateForm = document.getElementById('money-jar-generate-form');
  const amountInput = document.getElementById('money-jar-amount');
  const generateButton = document.getElementById('money-jar-generate');
  const qrPanel = document.getElementById('money-jar-qr-panel');
  const qrImage = document.getElementById('money-jar-qr');
  const qrAmount = document.getElementById('money-jar-qr-amount');
  const qrExpiry = document.getElementById('money-jar-qr-expiry');
  const copyButton = document.getElementById('money-jar-copy-code');
  const camera = document.getElementById('money-jar-camera');
  const cameraStart = document.getElementById('money-jar-camera-start');
  const cameraStop = document.getElementById('money-jar-camera-stop');
  const codeForm = document.getElementById('money-jar-code-form');
  const codeInput = document.getElementById('money-jar-code');
  const reviewButton = document.getElementById('money-jar-review');
  const previewPanel = document.getElementById('money-jar-preview');
  const previewAmount = document.getElementById('money-jar-preview-amount');
  const previewGenerator = document.getElementById('money-jar-preview-generator');
  const confirmButton = document.getElementById('money-jar-confirm');

  let role = '';
  let pendingToken = '';
  let currentManualCode = '';
  let qrObjectUrl = '';
  let cameraStream = null;
  let barcodeDetector = null;
  let scanTimer = null;
  let expiresAtMs = 0;

  const money = (cents) => new Intl.NumberFormat(undefined, {
    style: 'currency', currency: 'USD',
  }).format(Number(cents || 0) / 100);

  function setStatus(message, state = 'info') {
    status.textContent = message;
    status.dataset.state = state;
  }

  async function post(path, payload) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cache: 'no-store',
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || 'MONEY_JAR_REQUEST_FAILED');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  let refreshPending = false;
  async function refresh() {
    if (refreshPending) return;
    refreshPending = true;
    try {
    const response = await fetch('/api/money-jar', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'include',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      if (response.status === 401 || response.status === 403) return;
      setStatus(response.status === 503
        ? 'Money Jar storage is being prepared. Try again after the service update.'
        : 'The shared Money Jar could not be loaded. Please try again.', 'error');
      return;
    }
    role = data.role;
    generatorPanel.hidden = role !== 'qr-generator';
    verifierPanel.hidden = role !== 'contributor';
    card.hidden = false;
    renderSummary(data.summary || {});
    if (role !== 'contributor') stopCamera();
    } finally {
      refreshPending = false;
    }
  }

  function renderSummary(summary) {
    balance.textContent = money(summary.balanceCents);
    const entryCount = Number(summary.entryCount || 0);
    count.textContent = entryCount + (entryCount === 1 ? ' confirmed contribution' : ' confirmed contributions');
    const entries = Array.isArray(summary.entries) ? summary.entries : [];
    ledger.replaceChildren();
    if (!entries.length) {
      const item = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'money-jar-note';
      text.textContent = 'No contributions have been confirmed yet.';
      item.append(text);
      ledger.append(item);
      return;
    }
    for (const entry of entries) {
      const item = document.createElement('li');
      const detail = document.createElement('span');
      const title = document.createElement('strong');
      const meta = document.createElement('small');
      const amount = document.createElement('span');
      const by = entry.verifiedByDisplayName || entry.verifiedByUsername || 'Approved member';
      const preparedBy = entry.generatorDisplayName || entry.generatorUsername || 'QR generator';
      const date = Number(entry.createdAtMs) > 0
        ? new Date(Number(entry.createdAtMs)).toLocaleString()
        : 'Date unavailable';
      title.textContent = 'Verified by ' + by;
      meta.textContent = 'QR prepared by ' + preparedBy + ' · ' + date;
      amount.className = 'money-jar-entry-amount';
      amount.textContent = money(entry.amountCents);
      detail.append(title, meta);
      item.append(detail, amount);
      ledger.append(item);
    }
  }

  generateForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (role !== 'qr-generator') return;
    const amount = String(amountInput.value || '').trim();
    const parsed = Number(amount);
    const cents = Math.round(parsed * 100);
    if (!/^(?:0|[1-9]\d{0,13})(?:\.\d{1,2})?$/.test(amount) ||
        !Number.isSafeInteger(cents) || cents < 1) {
      setStatus('Enter a valid amount greater than $0.00, with up to two decimal places.', 'error');
      return;
    }
    generateButton.disabled = true;
    try {
      const result = await post('/api/money-jar/qr', { amount });
      currentManualCode = result.manualCode;
      expiresAtMs = Number(result.expiresAtMs);
      qrAmount.textContent = money(result.amountCents);
      if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
      qrObjectUrl = URL.createObjectURL(new Blob([result.qrSvg], { type: 'image/svg+xml' }));
      qrImage.src = qrObjectUrl;
      qrPanel.hidden = false;
      amountInput.value = '';
      setStatus('QR code created. An approved member must scan and confirm the cash.', 'success');
      updateExpiry();
    } catch (error) {
      setStatus(error.message === 'QR_RENDERER_UNAVAILABLE'
        ? 'QR generation is unavailable on the server. Check the QR code package deployment.'
        : 'Could not generate the QR code. Please try again.', 'error');
    } finally {
      generateButton.disabled = false;
    }
  });

  function updateExpiry() {
    if (!expiresAtMs || qrPanel.hidden) return;
    const remaining = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
    if (remaining <= 0) {
      qrExpiry.textContent = 'This QR code has expired. Generate a new one.';
      qrImage.style.opacity = '.35';
      return;
    }
    qrImage.style.opacity = '1';
    qrExpiry.textContent = 'Expires in ' + Math.floor(remaining / 60) + ':' +
      String(remaining % 60).padStart(2, '0');
    window.setTimeout(updateExpiry, 1000);
  }

  copyButton?.addEventListener('click', async () => {
    if (!currentManualCode) return;
    try {
      await navigator.clipboard.writeText(currentManualCode);
      setStatus('One-time code copied. Keep it private and use it before it expires.', 'success');
    } catch {
      setStatus('Clipboard access was unavailable. The code is visible in the QR code only.', 'error');
    }
  });

  async function reviewCode(rawCode) {
    if (role !== 'contributor') return;
    const code = String(rawCode || '').trim();
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(code)) {
      setStatus('That does not look like a valid Money Jar QR code.', 'error');
      return;
    }
    reviewButton.disabled = true;
    try {
      const result = await post('/api/money-jar/preview', { token: code });
      pendingToken = code;
      previewAmount.textContent = money(result.preview.amountCents);
      previewGenerator.textContent = 'QR prepared by ' +
        (result.preview.generatorDisplayName || result.preview.generatorUsername || 'the QR generator') +
        '. Verify the cash is physically with you before confirming.';
      previewPanel.hidden = false;
      setStatus('Review the amount. Confirmation records it in the shared jar.', 'info');
    } catch {
      pendingToken = '';
      previewPanel.hidden = true;
      setStatus('This QR code is invalid, already used, or expired.', 'error');
    } finally {
      reviewButton.disabled = false;
    }
  }

  codeForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    void reviewCode(codeInput.value);
  });

  confirmButton?.addEventListener('click', async () => {
    if (!pendingToken || role !== 'contributor') return;
    confirmButton.disabled = true;
    try {
      const result = await post('/api/money-jar/approve', { token: pendingToken });
      pendingToken = '';
      codeInput.value = '';
      previewPanel.hidden = true;
      setStatus('Contribution confirmed and added to the shared Money Jar.', 'success');
      renderSummary(result.summary || {});
    } catch (error) {
      setStatus(error.message === 'MONEY_JAR_CODE_EXPIRED_OR_INVALID'
        ? 'This QR code has expired or was already confirmed.'
        : 'The contribution could not be confirmed. Please review the code again.', 'error');
      pendingToken = '';
      previewPanel.hidden = true;
    } finally {
      confirmButton.disabled = false;
    }
  });

  cameraStart?.addEventListener('click', async () => {
    if (role !== 'contributor') return;
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      setStatus('Camera QR scanning is not supported in this browser. Enter the manual code instead.', 'error');
      return;
    }
    try {
      barcodeDetector = new BarcodeDetector({ formats: ['qr_code'] });
      cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      camera.srcObject = cameraStream;
      camera.hidden = false;
      cameraStart.hidden = true;
      cameraStop.hidden = false;
      await camera.play();
      scanTimer = window.setInterval(scanFrame, 250);
      setStatus('Camera is active. Hold the QR code inside the frame.', 'info');
    } catch {
      stopCamera();
      setStatus('Could not open the camera. Check browser permission or enter the code manually.', 'error');
    }
  });

  async function scanFrame() {
    if (!barcodeDetector || camera.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || pendingToken) return;
    try {
      const codes = await barcodeDetector.detect(camera);
      const code = codes?.[0]?.rawValue;
      if (code) {
        stopCamera();
        codeInput.value = code;
        await reviewCode(code);
      }
    } catch {
      // A blurred frame is normal while the camera is moving.
    }
  }

  function stopCamera() {
    if (scanTimer !== null) {
      window.clearInterval(scanTimer);
      scanTimer = null;
    }
    if (cameraStream) {
      for (const track of cameraStream.getTracks()) track.stop();
      cameraStream = null;
    }
    if (camera) {
      camera.pause();
      camera.srcObject = null;
      camera.hidden = true;
    }
    if (cameraStart) cameraStart.hidden = false;
    if (cameraStop) cameraStop.hidden = true;
    barcodeDetector = null;
  }

  cameraStop?.addEventListener('click', stopCamera);
  window.addEventListener('pagehide', () => {
    stopCamera();
    if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
  });


  // A light, decorative Three.js point sphere. If WebGL or the CDN is unavailable,
  // the jar balance and confirmation workflow continue to work normally.
  async function initializeDotSphere() {
    const canvas = document.getElementById('money-jar-sphere');
    if (!canvas || !('WebGLRenderingContext' in window)) return;
    let renderer;
    let frame = 0;
    try {
      const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 10);
      camera.position.z = 3.35;
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(104, 104, false);
      const count = 720;
      const positions = new Float32Array(count * 3);
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < count; i += 1) {
        const y = 1 - (i / (count - 1)) * 2;
        const ring = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * i;
        positions[i * 3] = Math.cos(theta) * ring * 0.94;
        positions[i * 3 + 1] = y * 0.94;
        positions[i * 3 + 2] = Math.sin(theta) * ring * 0.94;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({
        color: 0xb8d9ff,
        size: 0.023,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      });
      const sphere = new THREE.Points(geometry, material);
      scene.add(sphere);
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const draw = () => {
        sphere.rotation.y += reducedMotion ? 0 : 0.0018;
        sphere.rotation.x = Math.sin(Date.now() / 4800) * (reducedMotion ? 0 : 0.055);
        renderer.render(scene, camera);
        if (!reducedMotion) frame = window.requestAnimationFrame(draw);
      };
      draw();
      window.addEventListener('pagehide', () => {
        if (frame) window.cancelAnimationFrame(frame);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
      }, { once: true });
    } catch {
      renderer?.dispose();
      canvas.classList.add('money-jar-sphere-fallback');
    }
  }

  void initializeDotSphere();
  void refresh().catch(() => setStatus('The shared Money Jar could not be loaded. Please try again.', 'error'));
  const syncTimer = window.setInterval(() => {
    if (!document.hidden) void refresh().catch(() => {});
  }, 15000);
  window.addEventListener('focus', () => void refresh().catch(() => {}));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refresh().catch(() => {});
  });
  window.addEventListener('pagehide', () => window.clearInterval(syncTimer), { once: true });
})();
