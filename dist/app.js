import { createDetector, frame, region } from './detector.js';

function element                       (id        )    {
  return document.getElementById(id)     ;
}

const video = element                  ('camera-video');
const still = element                   ('still');
const overlay = element                   ('overlay');
const viewfinder = element('viewfinder');
const placeholder = element('placeholder');
const button = element                   ('camera-toggle');
const buttonLabel = element('button-label');
const buttonIcon = document.getElementById('button-icon') ;
const pauseButton = element                   ('pause-toggle');
const pauseLabel = element('pause-label');
const pauseIcon = document.getElementById('pause-icon') ;
const importButton = element                   ('photo-import');
const photoFile = element                  ('photo-file');
const cameraStatus = element('camera-status');
const cameraStatusLabel = element('camera-status-label');
const errorMessage = element('camera-error');
const count = element                   ('count');
const countStatus = element('count-status');
const showOverlay = element                  ('show-overlay');
const sensitivity = element                  ('sensitivity');
const minimum = element                  ('minimum');
const maximum = element                  ('maximum');
const colourOnly = element                  ('colour-only');
const sensitivityValue = element                   ('sensitivity-value');
const minimumValue = element                   ('minimum-value');
const maximumValue = element                   ('maximum-value');
const reset = element                   ('reset');
const overlayContext = overlay.getContext('2d') ;
const stillContext = still.getContext('2d', { willReadFrequently: true }) ;
const liveDetector = createDetector(region.width, region.height);

const modeStatus = { idle: 'Camera off', live: 'Live', paused: 'Paused', photo: 'Imported photo' };
let mode                          = 'idle';
let stream                     = null;
let animationFrame = 0;
let lastFrameTime = -1;
let lastAnalysis = -Infinity;
let openingCamera = false;
let cameraGeneration = 0;
let photoGeneration = 0;
let analysisRegion = region;
let detect = liveDetector;
let pixels                   = null;
let latest                                   = null;

function updateText(target             , value        ) {
  if (target.textContent !== value) target.textContent = value;
}

function renderControls() {
  viewfinder.dataset.mode = mode;
  placeholder.hidden = mode !== 'idle';
  const isCamera = mode === 'live' || mode === 'paused';
  button.disabled = openingCamera;
  buttonLabel.textContent = isCamera ? 'Close camera' : openingCamera ? 'Opening…' : 'Open camera';
  buttonIcon.setAttribute('href', isCamera ? '#stop' : '#camera');
  pauseButton.hidden = !isCamera;
  pauseButton.disabled = openingCamera;
  pauseLabel.textContent = mode === 'paused' ? 'Resume' : 'Pause';
  pauseIcon.setAttribute('href', mode === 'paused' ? '#play' : '#pause');
  cameraStatus.dataset.live = String(mode === 'live');
  cameraStatusLabel.textContent = openingCamera ? 'Opening camera' : modeStatus[mode];
}

function setError(message = '') {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

function renderMarks() {
  overlayContext.clearRect(0, 0, frame.width, frame.height);
  if (!showOverlay.checked || !latest) return;
  overlayContext.font = 'bold 10px system-ui';
  overlayContext.textBaseline = 'middle';
  overlayContext.lineWidth = 1.25;

  latest.detections.forEach((box, i) => {
    const x = box.x + analysisRegion.x - 2;
    const y = box.y + analysisRegion.y - 2;
    const width = box.width + 4;
    const height = box.height + 4;
    const label = String(i + 1);
    const labelWidth = Math.max(13, overlayContext.measureText(label).width + 6);
    const labelX = Math.min(Math.max(0, x), frame.width - labelWidth);
    const labelY = y < 12 ? y + height : y - 12;
    overlayContext.strokeStyle = '#091b33';
    overlayContext.strokeRect(x - 1, y - 1, width + 2, height + 2);
    overlayContext.strokeStyle = '#75fff0';
    overlayContext.strokeRect(x, y, width, height);
    overlayContext.fillStyle = '#75fff0';
    overlayContext.fillRect(labelX, labelY, labelWidth, 12);
    overlayContext.fillStyle = '#091b33';
    overlayContext.fillText(label, labelX + 3, labelY + 6);
  });
}

function analyseStill() {
  if (!pixels) return;
  latest = detect(pixels.data, {
    sensitivity: sensitivity.valueAsNumber,
    minimum: minimum.valueAsNumber,
    maximum: maximum.valueAsNumber,
    colourOnly: colourOnly.checked,
  });
  updateText(count, String(latest.detections.length));
  const clipped = 'Use a plain background and keep objects away from the edges.';
  const scope = mode === 'photo' ? 'Detected in the photo' : 'Detected inside the guide';
  updateText(countStatus, latest.blocked ? clipped : scope);
  renderMarks();
}

function readStill() {
  const { x, y, width, height } = analysisRegion;
  pixels = stillContext.getImageData(x, y, width, height);
  analyseStill();
}

function captureCameraFrame() {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return;
  // Match the centred object-fit cover crop used by the live preview.
  const scale = Math.max(frame.width / video.videoWidth, frame.height / video.videoHeight);
  const cropWidth = frame.width / scale;
  const cropHeight = frame.height / scale;
  stillContext.drawImage(video, (video.videoWidth - cropWidth) / 2,
    (video.videoHeight - cropHeight) / 2, cropWidth, cropHeight, 0, 0, frame.width, frame.height);
  readStill();
}

function tick(now        ) {
  if (mode !== 'live') return;
  if (now - lastAnalysis >= 85 && lastFrameTime !== video.currentTime &&
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
    lastFrameTime = video.currentTime;
    lastAnalysis = now;
    captureCameraFrame();
  }
  animationFrame = requestAnimationFrame(tick);
}

function releaseCamera() {
  cameraGeneration++;
  openingCamera = false;
  const oldStream = stream;
  stream = null;
  cancelAnimationFrame(animationFrame);
  oldStream?.getTracks().forEach(track => track.stop());
  video.pause();
  video.srcObject = null;
  lastFrameTime = -1;
  lastAnalysis = -Infinity;
}

function clearReading(message        ) {
  pixels = null;
  latest = null;
  renderMarks();
  count.value = '–';
  countStatus.textContent = message;
}

function closeCamera(message = '') {
  releaseCamera();
  mode = 'idle';
  stillContext.clearRect(0, 0, frame.width, frame.height);
  clearReading('Waiting for a camera or photo');
  renderControls();
  setError(message);
}

function explainError(error         ) {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError': return 'Camera access was denied. Allow it in your browser’s site settings and try again.';
      case 'NotFoundError': return 'No camera was found. Connect a camera and try again.';
      case 'NotReadableError': return 'The camera is unavailable. Close any other apps using it and try again.';
    }
  }
  return 'Could not start the camera. Check that it is available and try again.';
}

async function startCamera() {
  photoGeneration++;
  if (!navigator.mediaDevices?.getUserMedia) {
    setError('Camera access is unavailable. Open this page over HTTPS or localhost in a browser that supports camera access.');
    return;
  }
  const attempt = ++cameraGeneration;
  setError();
  openingCamera = true;
  renderControls();
  try {
    const input = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }
    });
    if (attempt !== cameraGeneration) {
      input.getTracks().forEach(track => track.stop());
      return;
    }

    stream = input;
    input.getVideoTracks().forEach(track => {
      track.addEventListener('ended', () => {
        if (stream !== input) return;
        const message = 'The camera disconnected. Open it again to continue.';
        if (mode === 'live') closeCamera(message);
        else {
          releaseCamera();
          renderControls();
          setError(message);
        }
      }, { once: true });
    });
    video.srcObject = input;
    await video.play();
    if (attempt !== cameraGeneration) return;

    analysisRegion = region;
    detect = liveDetector;
    clearReading('Waiting for a camera frame');
    mode = 'live';
    openingCamera = false;
    renderControls();
    animationFrame = requestAnimationFrame(tick);
  } catch (error) {
    if (attempt !== cameraGeneration) return;
    releaseCamera();
    renderControls();
    setError(explainError(error));
  }
}

function togglePause() {
  if (mode === 'paused') {
    void startCamera();
    return;
  }
  if (mode !== 'live') return;
  photoGeneration++;
  captureCameraFrame();
  if (!pixels) return;
  releaseCamera();
  mode = 'paused';
  still.setAttribute('aria-label', 'Paused camera frame');
  renderControls();
  setError();
}

async function importPhoto(file      ) {
  const attempt = ++photoGeneration;
  const url = URL.createObjectURL(file);
  const photo = new Image();
  setError();
  try {
    photo.src = url;
    await photo.decode();
    if (attempt !== photoGeneration) return;
    const { naturalWidth, naturalHeight } = photo;
    const scale = Math.min(frame.width / naturalWidth, frame.height / naturalHeight);
    const width = Math.round(naturalWidth * scale);
    const height = Math.round(naturalHeight * scale);
    if (Math.min(width, height, naturalWidth, naturalHeight) < 7) {
      setError('This photo is too small or narrow. Choose another photo.');
      return;
    }

    releaseCamera();
    mode = 'photo';
    const x = Math.floor((frame.width - width) / 2);
    const y = Math.floor((frame.height - height) / 2);
    analysisRegion = { x, y, width, height };
    detect = createDetector(width, height);
    stillContext.clearRect(0, 0, frame.width, frame.height);
    stillContext.fillStyle = '#fff';
    stillContext.fillRect(x, y, width, height);
    stillContext.drawImage(photo, x, y, width, height);
    still.setAttribute('aria-label', 'Imported photo');
    setError();
    readStill();
    renderControls();
  } catch {
    if (attempt === photoGeneration) setError('Could not open this photo. Try a supported format such as JPEG or PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function syncSettings() {
  sensitivityValue.value = sensitivity.value;
  minimumValue.value = minimum.value + ' px';
  maximumValue.value = maximum.value + ' px';
  analyseStill();
}

button.addEventListener('click', () => {
  if (mode === 'live' || mode === 'paused') {
    photoGeneration++;
    closeCamera();
  } else void startCamera();
});
pauseButton.addEventListener('click', togglePause);
importButton.addEventListener('click', () => photoFile.click());
photoFile.addEventListener('change', () => {
  const file = photoFile.files?.[0];
  photoFile.value = '';
  if (file) void importPhoto(file);
});
showOverlay.addEventListener('change', renderMarks);
sensitivity.addEventListener('input', syncSettings);
minimum.addEventListener('input', () => {
  if (maximum.valueAsNumber < minimum.valueAsNumber) maximum.value = minimum.value;
  syncSettings();
});
maximum.addEventListener('input', () => {
  if (minimum.valueAsNumber > maximum.valueAsNumber) minimum.value = maximum.value;
  syncSettings();
});
colourOnly.addEventListener('change', syncSettings);
reset.addEventListener('click', () => {
  sensitivity.value = sensitivity.defaultValue;
  minimum.value = minimum.defaultValue;
  maximum.value = maximum.defaultValue;
  colourOnly.checked = colourOnly.defaultChecked;
  syncSettings();
});
window.addEventListener('pagehide', () => {
  photoGeneration++;
  closeCamera();
});
syncSettings();
