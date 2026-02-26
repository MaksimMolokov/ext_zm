/**
 * Popup Launcher
 * Beautiful popup with microphone setup and help
 */

console.log('[POPUP LAUNCHER] Script loaded');

// UI Elements
const statusDot = document.getElementById('statusDot');
const statusTextEl = document.getElementById('statusText');
const enableMicBtn = document.getElementById('enableMicBtn');
const openControlBtn = document.getElementById('openControlBtn');
const quickStopBtn = document.getElementById('quickStopBtn');
const helpBtn = document.getElementById('helpBtn');
const recordingInfoEl = document.getElementById('recordingInfo');
const durationEl = document.getElementById('duration');
const sourceEl = document.getElementById('source');

let controlTabId = null;
let statusCheckInterval = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  console.log('[POPUP LAUNCHER] DOM ready, checking status...');
  checkControlCenterStatus();
});

// Check if control center is open and recording status
async function checkControlCenterStatus() {
  try {
    // Find control center tab
    const tabs = await chrome.tabs.query({});
    const controlTab = tabs.find(tab => tab.url && tab.url.includes('recording-control.html'));

    if (controlTab) {
      controlTabId = controlTab.id;
      console.log('[POPUP LAUNCHER] Found control center tab:', controlTabId);

      // Get status from control center
      chrome.tabs.sendMessage(controlTabId, { action: 'getControlStatus' }, (response) => {
        if (chrome.runtime.lastError) {
          console.log('[POPUP LAUNCHER] Could not get status from control center');
          updateUI(false, false);
        } else if (response) {
          console.log('[POPUP LAUNCHER] Control center status:', response);
          updateUI(true, response.isRecording, response);
        }
      });

      // Start periodic status updates
      startStatusUpdates();
    } else {
      // Check storage for recording state
      chrome.storage.local.get(['isRecording', 'recordingData'], (result) => {
        if (result.isRecording) {
          // Recording in progress but control center closed
          console.log('[POPUP LAUNCHER] Found orphaned recording session');
          updateUI(false, true, result.recordingData);
        } else {
          updateUI(false, false);
        }
      });
    }
  } catch (error) {
    console.error('[POPUP LAUNCHER] Error checking status:', error);
    updateUI(false, false);
  }
}

// Update UI based on state
function updateUI(controlCenterOpen, isRecording, recordingData) {
  if (isRecording) {
    // Recording in progress
    statusDot.className = 'status-dot recording';
    statusTextEl.textContent = 'Recording';
    openControlBtn.style.display = 'none';
    quickStopBtn.style.display = 'flex';
    recordingInfoEl.classList.add('active');

    if (recordingData) {
      if (recordingData.duration) {
        durationEl.textContent = recordingData.duration;
      }
      if (recordingData.audioSource) {
        const sourceText = recordingData.audioSource === 'microphone' ? 'Microphone' :
                          recordingData.audioSource === 'system' ? 'System Audio' :
                          'Both';
        sourceEl.textContent = sourceText;
      }
    }

    if (!controlCenterOpen) {
      statusTextEl.textContent = 'Recording (Control Center Closed)';
    }
  } else {
    // Not recording
    statusDot.className = 'status-dot ready';
    statusTextEl.textContent = 'Ready';
    openControlBtn.style.display = 'flex';
    quickStopBtn.style.display = 'none';
    recordingInfoEl.classList.remove('active');
  }
}

// Start periodic status updates
function startStatusUpdates() {
  statusCheckInterval = setInterval(() => {
    if (controlTabId) {
      chrome.tabs.get(controlTabId, (tab) => {
        if (chrome.runtime.lastError || !tab) {
          // Control center closed
          clearInterval(statusCheckInterval);
          checkControlCenterStatus();
        } else {
          // Get updated status
          chrome.tabs.sendMessage(controlTabId, { action: 'getControlStatus' }, (response) => {
            if (response) {
              updateUI(true, response.isRecording, response);
            }
          });
        }
      });
    }
  }, 1000);
}

// Enable Microphone button - test microphone access
enableMicBtn.addEventListener('click', async () => {
  console.log('[POPUP LAUNCHER] Enable microphone clicked');

  try {
    enableMicBtn.disabled = true;
    enableMicBtn.textContent = 'Testing...';

    // Request microphone access
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    console.log('[POPUP LAUNCHER] Microphone access granted!');

    // Test audio level
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    const microphone = audioContext.createMediaStreamSource(stream);
    microphone.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    setTimeout(() => {
      analyser.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
      console.log('[POPUP LAUNCHER] Audio level:', average);

      if (average > 0) {
        alert('✅ Microphone is working!\n\nAudio level: ' + average.toFixed(1) + '\n\nYou can now start recording.');
      } else {
        alert('⚠️ Microphone permission granted, but no audio detected.\n\nMake sure:\n• Your microphone is not muted\n• The correct microphone is selected in system settings');
      }

      // Cleanup
      stream.getTracks().forEach(track => track.stop());
      audioContext.close();

      enableMicBtn.disabled = false;
      enableMicBtn.textContent = '✅ Microphone OK';
      setTimeout(() => {
        enableMicBtn.innerHTML = '<span>🎤</span> Enable Microphone';
      }, 2000);
    }, 500);

  } catch (error) {
    console.error('[POPUP LAUNCHER] Microphone error:', error);

    let message = 'Microphone access failed!';
    if (error.name === 'NotAllowedError') {
      message = '❌ Permission denied!\n\nPlease:\n1. Click the 🔒 icon in address bar\n2. Allow microphone access\n3. Try again';
    } else if (error.name === 'NotFoundError') {
      message = '❌ No microphone found!\n\nPlease:\n1. Connect a microphone\n2. Check system sound settings\n3. Try again';
    }

    alert(message);
    enableMicBtn.disabled = false;
    enableMicBtn.innerHTML = '<span>🎤</span> Enable Microphone';
  }
});

// Open control center button
openControlBtn.addEventListener('click', async () => {
  console.log('[POPUP LAUNCHER] Opening control center...');

  // Check if already open
  if (controlTabId) {
    // Focus existing tab
    chrome.tabs.update(controlTabId, { active: true });
  } else {
    // Open new control center
    const controlUrl = chrome.runtime.getURL('recording-control.html');
    const tab = await chrome.tabs.create({
      url: controlUrl,
      active: true
    });
    controlTabId = tab.id;

    // Close popup after launching
    setTimeout(() => window.close(), 100);
  }
});

// Quick stop button
quickStopBtn.addEventListener('click', () => {
  console.log('[POPUP LAUNCHER] Quick stop clicked');

  if (controlTabId) {
    // Send stop message to control center
    chrome.tabs.sendMessage(controlTabId, { action: 'stopRecording' }, (response) => {
      console.log('[POPUP LAUNCHER] Stop response:', response);
      updateUI(true, false);
    });
  } else {
    // Control center not open, clear recording state
    chrome.storage.local.remove(['isRecording', 'recordingData', 'activeRecordingSource']);
    chrome.runtime.sendMessage({ action: 'stopRecording' });
    updateUI(false, false);
  }
});

// Help button - show instructions
helpBtn.addEventListener('click', () => {
  console.log('[POPUP LAUNCHER] Help button clicked');

  const helpText = `
📖 HOW TO USE ZOOM AUDIO RECORDER

1️⃣ SETUP MICROPHONE
   • Click "Enable Microphone" to test your mic
   • Grant permission when browser asks
   • Make sure audio level is detected

2️⃣ START RECORDING
   • Open Zoom meeting in browser (zoom.us)
   • Click "Start Recording"
   • Choose audio source:
     - Microphone Only: Your voice
     - System Audio Only: All meeting audio
     - Both: Your voice + meeting audio
   • For System Audio, select the Zoom tab and check "Share tab audio"

3️⃣ DURING RECORDING
   • Control Center window opens
   • You can minimize it - recording continues
   • Monitor audio levels in visualizer
   • Recording saves automatically

4️⃣ STOP RECORDING
   • Click "Stop Recording" in Control Center
   • Or use "Stop Recording" in this popup
   • File saves to Downloads folder automatically
   • Filename: zoom-recording-[date-time].webm

💡 TIPS
   • Use Chrome browser (not Firefox/Safari)
   • Join Zoom meetings via browser, not desktop app
   • Check "Share tab audio" when prompted
   • WebM format works in VLC, Chrome, most players

⚙️ FORMAT
   • Format: WebM (Opus codec)
   • Quality: 128 kbps
   • Compatible with most media players
  `.trim();

  alert(helpText);
});

// Clean up on popup close
window.addEventListener('unload', () => {
  if (statusCheckInterval) {
    clearInterval(statusCheckInterval);
  }
});
