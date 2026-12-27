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
  let jsQrDecoder = null;
  let jsQrPromise = null;
  let scanTimer = null;
  let scanningFrame = false;
  const scanCanvas = document.createElement('canvas');
  const scanCanvasContext = scanCanvas.getContext('2d', { willReadFrequently: true });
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

  function loadJsQR() {
    if (typeof window.jsQR === 'function') return Promise.resolve(window.jsQR);
    if (jsQrPromise) return jsQrPromise;
    jsQrPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (typeof window.jsQR === 'function') resolve(window.jsQR);
        else reject(new Error('QR_DECODER_UNAVAILABLE'));
      };
      script.onerror = () => reject(new Error('QR_DECODER_UNAVAILABLE'));
      document.head.append(script);
    }).catch((error) => {
      jsQrPromise = null;
      throw error;
    });
    return jsQrPromise;
  }

  cameraStart?.addEventListener('click', async () => {
    if (role !== 'contributor') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('Camera access is unavailable in this browser. Enter the one-time code instead.', 'error');
      return;
    }
    try {
      barcodeDetector = null;
      if ('BarcodeDetector' in window) {
        try {
          barcodeDetector = new BarcodeDetector({ formats: ['qr_code'] });
        } catch {
          barcodeDetector = null;
        }
      }
      if (!barcodeDetector) jsQrDecoder = await loadJsQR();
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
      setStatus(
        barcodeDetector
          ? 'Camera scanner active. Hold the QR code inside the frame.'
          : 'Camera scanner active in compatibility mode. Hold the QR code inside the frame.',
        'info'
      );
    } catch (error) {
      stopCamera();
      setStatus(error?.message === 'QR_DECODER_UNAVAILABLE'
        ? 'The QR scanner could not load. Enter the one-time code manually.'
        : 'Could not open the camera. Check browser permission or enter the code manually.', 'error');
    }
  });

  async function scanFrame() {
    if ((!barcodeDetector && !jsQrDecoder) ||
        camera.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
        pendingToken || scanningFrame) return;
    scanningFrame = true;
    try {
      let code = '';
      if (barcodeDetector) {
        const codes = await barcodeDetector.detect(camera);
        code = codes?.[0]?.rawValue || '';
      } else if (jsQrDecoder && scanCanvasContext) {
        const width = camera.videoWidth;
        const height = camera.videoHeight;
        if (width > 0 && height > 0) {
          if (scanCanvas.width !== width) scanCanvas.width = width;
          if (scanCanvas.height !== height) scanCanvas.height = height;
          scanCanvasContext.drawImage(camera, 0, 0, width, height);
          const frame = scanCanvasContext.getImageData(0, 0, width, height);
          const decoded = jsQrDecoder(frame.data, width, height, { inversionAttempts: 'attemptBoth' });
          code = decoded?.data || '';
        }
      }
      if (code) {
        stopCamera();
        codeInput.value = code;
        await reviewCode(code);
      }
    } catch {
      // A blurred or partially obscured frame is normal while the camera moves.
    } finally {
      scanningFrame = false;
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
    jsQrDecoder = null;
  }

  cameraStop?.addEventListener('click', stopCamera);
  window.addEventListener('pagehide', () => {
    stopCamera();
    if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
  });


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
