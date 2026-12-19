document.addEventListener('DOMContentLoaded', () => {
  const roomInput = document.getElementById('roomInput');
  const serverInput = document.getElementById('serverInput');
  const tokenInput = document.getElementById('tokenInput');
  const connectBtn = document.getElementById('connectBtn');
  const disconnectBtn = document.getElementById('disconnectBtn');
  const statusBadge = document.getElementById('statusBadge');
  const statusText = document.getElementById('statusText');

  // Prefill room/server from local storage. The saved token is never
  // displayed back; leaving the field blank reuses it.
  chrome.storage.local.get('cogetherSyncConfig', (result) => {
    const cfg = result.cogetherSyncConfig || {};
    if (cfg.roomCode) roomInput.value = cfg.roomCode;
    if (cfg.serverUrl) serverInput.value = cfg.serverUrl;
    if (cfg.extensionToken || cfg.accessToken) tokenInput.placeholder = 'Saved token (leave blank to reuse)';
  });

  chrome.runtime.sendMessage({ action: 'GET_STATUS' }, (response) => {
    if (response && response.isConnected) {
      setConnectedUI(response.roomCode);
    } else {
      setDisconnectedUI();
    }
  });

  function setConnectedUI(roomCode) {
    statusBadge.classList.add('connected');
    statusText.textContent = `Synced (${roomCode})`;
    if (roomCode) roomInput.value = roomCode;
    roomInput.disabled = true;
    serverInput.disabled = true;
    tokenInput.disabled = true;
    connectBtn.style.display = 'none';
    disconnectBtn.style.display = 'block';
  }

  function setDisconnectedUI(detail) {
    statusBadge.classList.remove('connected');
    statusText.textContent = detail ? 'Error' : 'Offline';
    statusText.title = detail || '';
    roomInput.disabled = false;
    serverInput.disabled = false;
    tokenInput.disabled = false;
    connectBtn.style.display = 'block';
    disconnectBtn.style.display = 'none';
  }

  connectBtn.addEventListener('click', () => {
    const code = roomInput.value.trim();
    if (!code) {
      roomInput.focus();
      return;
    }
    chrome.runtime.sendMessage({
      action: 'JOIN_ROOM',
      roomCode: code,
      serverUrl: serverInput.value.trim(),
      extensionToken: tokenInput.value.trim()
    }, (response) => {
      if (response && response.success) {
        tokenInput.value = '';
        setConnectedUI(code);
      } else {
        setDisconnectedUI('Room code, https server URL, and extension token are required');
      }
    });
  });

  disconnectBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'LEAVE_ROOM' }, () => {
      setDisconnectedUI();
    });
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.from === 'background') {
      if (msg.status === 'connected') {
        setConnectedUI(msg.room);
      } else if (msg.status === 'disconnected') {
        setDisconnectedUI();
      } else if (msg.status === 'error') {
        setDisconnectedUI(msg.detail);
      }
    }
  });
});
