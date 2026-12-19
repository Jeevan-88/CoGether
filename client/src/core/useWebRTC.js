import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { getAccessToken, getLegacyGuestToken, setLegacyGuestToken, clearLegacyGuestToken } from './tokenStore.js';
import { acquireMedia, applyBitrateCap, createSpatialAudio } from '../modules/coplay/camera/togetherMedia.js';
import { assignSeats } from '../modules/coplay/camera/togetherLayout.js';

const DEFAULT_ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};

export function useWebRTC(roomId, username, signalingUrl, options = { autoStartMedia: true }) {
  const autoStart = options?.autoStartMedia !== false;
  // Opt-in: route remote audio through a StereoPanner at the partner's
  // canonical seat. Caller MUST mute the element playing the same
  // stream, or the voice plays twice (see togetherMedia.js).
  const spatialAudio = options?.spatialAudio === true;
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({}); // id -> { stream, username, micEnabled, cameraEnabled }
  const [peerConnectionStates, setPeerConnectionStates] = useState({}); // id -> 'NEW' | 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED' | 'FAILED'
  const [micEnabled, setMicEnabled] = useState(autoStart);
  const [cameraEnabled, setCameraEnabled] = useState(autoStart);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [mediaError, setMediaError] = useState(null);
  // 'idle' (not requested yet, e.g. solo) | 'starting' | 'live' | 'error'
  const [mediaState, setMediaState] = useState(autoStart ? 'starting' : 'idle');
  const [peerReady, setPeerReady] = useState(false);
  const [challengeCountdown, setChallengeCountdown] = useState(null);
  const [peerScore, setPeerScore] = useState(null);
  const [peerBoards, setPeerBoards] = useState({});
  const [peerEliminated, setPeerEliminated] = useState({});
  const [peerWon, setPeerWon] = useState(null);
  const [videoSyncPayload, setVideoSyncPayload] = useState(null);
  const [incomingReaction, setIncomingReaction] = useState(null);
  const [systemToast, setSystemToast] = useState(null);

  const socketRef = useRef(null);
  const peersRef = useRef({}); // id -> RTCPeerConnection
  const sendersRef = useRef({}); // id -> { videoSender, audioSender }
  const localStreamRef = useRef(null);
  const screenTrackRef = useRef(null);
  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const spatialRef = useRef({}); // id -> { setSeat, close }

  // Helper to send structured client WebRTC lifecycle telemetry to backend
  const sendTelemetry = useCallback((eventType, details = {}) => {
    if (!signalingUrl) return;
    fetch(`${signalingUrl}/api/v1/telemetry/webrtc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType,
        roomId,
        details: typeof details === 'string' ? details : JSON.stringify(details)
      })
    }).catch(() => {});
  }, [signalingUrl, roomId]);

  // Helper to evaluate and update peer connection status
  const updatePeerState = useCallback((remoteId, pc) => {
    let state = 'NEW';
    const connState = pc.connectionState;
    const iceState = pc.iceConnectionState;

    if (connState === 'connected' || iceState === 'connected' || iceState === 'completed') {
      state = 'CONNECTED';
    } else if (connState === 'connecting' || iceState === 'checking') {
      state = 'CONNECTING';
    } else if (connState === 'failed' || iceState === 'failed') {
      state = 'FAILED';
    } else if (connState === 'disconnected' || iceState === 'disconnected') {
      state = 'DISCONNECTED';
    }

    setPeerConnectionStates((prev) => {
      if (prev[remoteId] === state) return prev;
      return { ...prev, [remoteId]: state };
    });

    if (state === 'CONNECTED') {
      sendTelemetry('webrtc_connected', { remoteId, iceState, connState });
    } else if (state === 'FAILED') {
      sendTelemetry('webrtc_failed', { remoteId, iceState, connState });
    }
  }, [sendTelemetry]);

  // Helper to create RTCPeerConnection for a remote peer
  const createPeerConnection = useCallback((remoteId, remoteUsername, initialMic = true, initialCam = true) => {
    if (peersRef.current[remoteId]) {
      return peersRef.current[remoteId];
    }

    const pc = new RTCPeerConnection(iceServersRef.current);
    sendersRef.current[remoteId] = {};
    sendTelemetry('webrtc_peer_connection_created', { remoteId });

    // Add local tracks to PC
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, localStreamRef.current);
        applyBitrateCap(sender, track.kind);
        if (track.kind === 'video') {
          sendersRef.current[remoteId].videoSender = sender;
        } else if (track.kind === 'audio') {
          sendersRef.current[remoteId].audioSender = sender;
        }
      });
    }

    // ICE Candidate handler
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('ice-candidate', { to: remoteId, candidate: event.candidate });
      }
    };

    pc.onicecandidateerror = (err) => {
      sendTelemetry('ice_gathering_failed', { remoteId, code: err.errorCode, text: err.errorText });
    };

    // Remote Track handler
    pc.ontrack = (event) => {
      const incomingStream = event.streams[0];
      if (spatialAudio && incomingStream) {
        const seat = assignSeats([username, remoteUsername || 'Participant'])[remoteUsername || 'Participant'];
        if (spatialRef.current[remoteId]) spatialRef.current[remoteId].setSeat(seat);
        else {
          const spatial = createSpatialAudio(incomingStream, seat);
          if (spatial) spatialRef.current[remoteId] = spatial;
        }
      }
      setRemoteStreams((prev) => ({
        ...prev,
        [remoteId]: {
          stream: incomingStream,
          username: remoteUsername || prev[remoteId]?.username || 'Participant',
          micEnabled: prev[remoteId]?.micEnabled ?? initialMic,
          cameraEnabled: prev[remoteId]?.cameraEnabled ?? initialCam
        }
      }));
    };

    // Connection state listeners
    pc.onconnectionstatechange = () => updatePeerState(remoteId, pc);
    pc.oniceconnectionstatechange = () => updatePeerState(remoteId, pc);

    peersRef.current[remoteId] = pc;
    updatePeerState(remoteId, pc);
    return pc;
  }, [sendTelemetry, updatePeerState, spatialAudio, username]);

  useEffect(() => {
    if (!roomId || !signalingUrl) return undefined;
    let cancelled = false;

    async function initMediaAndSocket() {
      // 1. Resolve Dynamic ICE Servers
      try {
        const iceRes = await fetch(`${signalingUrl}/api/v1/webrtc/ice-servers`);
        if (iceRes.ok) {
          const iceData = await iceRes.json();
          if (iceData.iceServers && iceData.iceServers.length > 0) {
            iceServersRef.current = iceData;
          }
        }
      } catch (e) {
        console.warn('Could not fetch dynamic ICE servers, using defaults');
      }

      // 2. Initialize Local Camera / Microphone
      let stream = null;
      if (autoStart) {
        const got = await acquireMedia(
          navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices),
          { video: true, audio: true }
        );
        stream = got.stream;
        setCameraEnabled(got.video);
        setMicEnabled(got.audio);
        if (stream) {
          setMediaState('live');
          setMediaError(null);
        } else {
          setMediaState('error');
          setMediaError(got.error);
          sendTelemetry('camera_permission_denied', { error: got.error });
        }
      }

      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (stream) {
        localStreamRef.current = stream;
        setLocalStream(stream);
      }

      // 3. Ensure Authenticated JWT Token Exists (prefer verified member token)
      let authToken = getAccessToken() || getLegacyGuestToken();
      if (!authToken) {
        try {
          const authRes = await fetch(`${signalingUrl}/api/v1/auth/guest`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ displayName: username || 'Guest' })
          });
          if (authRes.ok) {
            const authData = await authRes.json();
            authToken = authData.token;
            setLegacyGuestToken(authToken);
          }
        } catch (e) {
          console.warn('Could not obtain guest session token:', e);
        }
      }

      // 4. Initialize Authenticated Socket Connection
      const socket = io(signalingUrl, {
        auth: { token: authToken },
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        timeout: 10000
      });
      socketRef.current = socket;

      socket.on('connect_error', async (err) => {
        if (err.message && err.message.includes('AUTHENTICATION')) {
          console.warn('Socket auth expired or invalid, refreshing token...');
          clearLegacyGuestToken();
          try {
            const authRes = await fetch(`${signalingUrl}/api/v1/auth/guest`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ displayName: username || 'Guest' })
            });
            if (authRes.ok) {
              const authData = await authRes.json();
              socket.auth = { token: authData.token };
              setLegacyGuestToken(authData.token);
              socket.connect();
            }
          } catch (e) {}
        }
      });

      socket.on('connect', () => {
        setConnected(true);
        const liveStream = localStreamRef.current || stream;
        socket.emit('join-room', {
          roomId,
          username,
          micEnabled: Boolean(liveStream?.getAudioTracks().some((t) => t.enabled)),
          cameraEnabled: Boolean(liveStream?.getVideoTracks().some((t) => t.enabled))
        });

        // Trigger ICE restart for any existing peer connections recovering from reconnect
        Object.entries(peersRef.current).forEach(async ([peerId, pc]) => {
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            try {
              const offer = await pc.createOffer({ iceRestart: true });
              await pc.setLocalDescription(offer);
              socket.emit('offer', { to: peerId, offer });
            } catch (e) {}
          }
        });
      });

      socket.on('disconnect', () => {
        setConnected(false);
      });

      socket.on('error', (errPayload) => {
        if (errPayload?.code === 'INVALID_ROOM_ID') {
          setMediaError(errPayload.message || 'Invalid Room ID');
        }
      });

      // Handle list of users already in the room
      socket.on('existing-users', async (users) => {
        setRemoteStreams((prev) => {
          const next = { ...prev };
          for (const user of users) {
            if (!next[user.id]) {
              next[user.id] = {
                stream: null,
                username: user.username,
                micEnabled: user.micEnabled,
                cameraEnabled: user.cameraEnabled
              };
            }
          }
          return next;
        });
        for (const user of users) {
          const pc = createPeerConnection(user.id, user.username, user.micEnabled, user.cameraEnabled);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket.emit('offer', { to: user.id, offer });
          } catch (err) {
            console.error('Error creating offer:', err);
          }
        }
      });

      // Handle incoming offer from a peer
      socket.on('offer', async ({ from, offer, username: peerUsername }) => {
        const pc = createPeerConnection(from, peerUsername);
        try {
          if (pc.signalingState !== 'stable') {
            await Promise.all([
              pc.setLocalDescription({ type: 'rollback' }).catch(() => {}),
              pc.setRemoteDescription(new RTCSessionDescription(offer))
            ]);
          } else {
            await pc.setRemoteDescription(new RTCSessionDescription(offer));
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('answer', { to: from, answer });
        } catch (err) {
          console.error('Error handling offer:', err);
        }
      });

      // Handle incoming answer from a peer
      socket.on('answer', async ({ from, answer }) => {
        const pc = peersRef.current[from];
        if (pc && pc.signalingState !== 'stable') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(answer));
          } catch (err) {
            console.error('Error setting remote description:', err);
          }
        }
      });

      // Handle ICE Candidate
      socket.on('ice-candidate', async ({ from, candidate }) => {
        const pc = peersRef.current[from];
        if (pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (err) {
            console.error('Failed to add ICE candidate', err);
          }
        }
      });

      // Remote peer updated mic/camera state
      socket.on('user-media-changed', ({ id, micEnabled: remoteMic, cameraEnabled: remoteCam }) => {
        setRemoteStreams((prev) => {
          if (!prev[id]) return prev;
          return {
            ...prev,
            [id]: {
              ...prev[id],
              micEnabled: remoteMic,
              cameraEnabled: remoteCam
            }
          };
        });
      });

      // Incoming Chat Message
      socket.on('chat-message', (messagePayload) => {
        setChatMessages((prev) => (
          prev.some((m) => m.id === messagePayload.id) ? prev : [...prev, messagePayload]
        ));
      });

      // Recent room chat for late joiners (server in-memory history).
      socket.on('chat-history', (history) => {
        if (!Array.isArray(history)) return;
        setChatMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const fresh = history.filter((m) => m && !seen.has(m.id));
          return [...fresh, ...prev].sort(
            (a, b) => new Date(a.sentAt || 0) - new Date(b.sentAt || 0)
          );
        });
      });

      // CoGether Challenge Sync Events
      socket.on('challenge-peer-ready', ({ ready }) => {
        setPeerReady(ready);
      });

      socket.on('challenge-countdown-start', ({ countdownSeconds }) => {
        setChallengeCountdown(countdownSeconds);
      });

      socket.on('challenge-peer-score', ({ score, finalResult }) => {
        setPeerScore({ score, finalResult });
      });

      socket.on('challenge-peer-board-sync', (payload) => {
        setPeerBoards((prev) => ({
          ...prev,
          [payload.peerId]: {
            ...prev[payload.peerId],
            ...payload
          }
        }));
      });

      socket.on('challenge-peer-eliminated', (payload) => {
        setPeerEliminated((prev) => ({
          ...prev,
          [payload.peerId]: payload
        }));
      });

      socket.on('challenge-peer-won', (payload) => {
        setPeerWon(payload);
      });

      // Co-Watch Synchronized Video Stream Sync
      socket.on('video-sync', (payload) => {
        setVideoSyncPayload(payload);
      });

      // Co-Watch Real-Time Floating Reactions
      socket.on('video-reaction', (payload) => {
        setIncomingReaction(payload);
      });

      // Someone new joined after us
      socket.on('user-joined', ({ id, username: newUsername, micEnabled: newMic, cameraEnabled: newCam }) => {
        setRemoteStreams((prev) => ({
          ...prev,
          [id]: {
            stream: null,
            username: newUsername,
            micEnabled: newMic,
            cameraEnabled: newCam
          }
        }));
        setSystemToast({
          id: Math.random().toString(36).substring(2, 9),
          text: `${newUsername || 'A friend'} joined the room`,
          type: 'join',
          time: Date.now()
        });
      });

      // User Left
      socket.on('user-left', (id) => {
        const leavingName = remoteStreams[id]?.username || 'A friend';
        if (peersRef.current[id]) {
          peersRef.current[id].close();
          delete peersRef.current[id];
        }
        delete sendersRef.current[id];
        spatialRef.current[id]?.close();
        delete spatialRef.current[id];
        setPeerConnectionStates((prev) => {
          const updated = { ...prev };
          delete updated[id];
          return updated;
        });
        setRemoteStreams((prev) => {
          const updated = { ...prev };
          delete updated[id];
          return updated;
        });
        setSystemToast({
          id: Math.random().toString(36).substring(2, 9),
          text: `${leavingName} left the room`,
          type: 'leave',
          time: Date.now()
        });
      });
    }

    initMediaAndSocket();

    return () => {
      cancelled = true;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenTrackRef.current?.stop();
      Object.values(spatialRef.current).forEach((sp) => sp.close());
      spatialRef.current = {};
      Object.values(peersRef.current).forEach((pc) => pc.close());
      peersRef.current = {};
      sendersRef.current = {};
      socketRef.current?.disconnect();
    };
  }, [roomId, username, signalingUrl, autoStart, createPeerConnection, sendTelemetry]);

  // Acquire (or top up) local media on explicit user action — this is
  // what makes the camera work in solo mode, where autoStart is off.
  // Returns true when a stream with the requested kind is live.
  const startMedia = useCallback(async ({ video = true, audio = true } = {}) => {
    const existing = localStreamRef.current;
    const haveVideo = existing?.getVideoTracks().length > 0;
    const haveAudio = existing?.getAudioTracks().length > 0;
    if (existing && (!video || haveVideo) && (!audio || haveAudio)) {
      if (video) { existing.getVideoTracks().forEach((t) => { t.enabled = true; }); setCameraEnabled(true); }
      if (audio) { existing.getAudioTracks().forEach((t) => { t.enabled = true; }); setMicEnabled(true); }
      setMediaState('live');
      return true;
    }
    setMediaState('starting');
    const got = await acquireMedia(
      navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices),
      { video: video && !haveVideo, audio: audio && !haveAudio }
    );
    if (!got.stream) {
      setMediaState('error');
      setMediaError(got.error);
      sendTelemetry('camera_permission_denied', { error: got.error });
      return false;
    }
    // Merge into one stream so preview + peers see a single localStream.
    const merged = existing || new MediaStream();
    got.stream.getTracks().forEach((t) => merged.addTrack(t));
    localStreamRef.current = merged;
    setLocalStream(merged);
    if (got.video) setCameraEnabled(true);
    if (got.audio) setMicEnabled(true);
    setMediaState('live');
    setMediaError(null);

    // Attach new tracks to existing peers + renegotiate once per peer.
    for (const [remoteId, pc] of Object.entries(peersRef.current)) {
      let added = false;
      got.stream.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, merged);
        applyBitrateCap(sender, track.kind);
        sendersRef.current[remoteId] = sendersRef.current[remoteId] || {};
        if (track.kind === 'video') sendersRef.current[remoteId].videoSender = sender;
        if (track.kind === 'audio') sendersRef.current[remoteId].audioSender = sender;
        added = true;
      });
      if (added) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketRef.current?.emit('offer', { to: remoteId, offer });
        } catch (e) { console.warn('Renegotiation after media start failed:', e); }
      }
    }
    socketRef.current?.emit('toggle-media', {
      micEnabled: merged.getAudioTracks().some((t) => t.enabled),
      cameraEnabled: merged.getVideoTracks().some((t) => t.enabled),
    });
    return true;
  }, [sendTelemetry]);

  // Toggle Microphone
  const toggleMic = async () => {
    if (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0) {
      return startMedia({ video: cameraEnabled, audio: true });
    }
    const nextMic = !micEnabled;
    localStreamRef.current.getAudioTracks().forEach((track) => { track.enabled = nextMic; });
    setMicEnabled(nextMic);
    socketRef.current?.emit('toggle-media', { micEnabled: nextMic, cameraEnabled });
    return true;
  };

  // Toggle Camera
  const toggleCamera = async () => {
    if (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0) {
      return startMedia({ video: true, audio: micEnabled });
    }
    const nextCam = !cameraEnabled;
    localStreamRef.current.getVideoTracks().forEach((track) => { track.enabled = nextCam; });
    setCameraEnabled(nextCam);
    socketRef.current?.emit('toggle-media', { micEnabled, cameraEnabled: nextCam });
    return true;
  };

  // Toggle Screen Sharing
  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
        screenTrackRef.current = null;
      }
      const cameraTrack = localStreamRef.current?.getVideoTracks()[0];
      if (cameraTrack) {
        Object.values(sendersRef.current).forEach(({ videoSender }) => {
          if (videoSender) { videoSender.replaceTrack(cameraTrack); applyBitrateCap(videoSender, 'video'); }
        });
      }
      setIsScreenSharing(false);
      socketRef.current?.emit('screen-share-status', { isSharing: false });
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = screenStream.getVideoTracks()[0];
        screenTrackRef.current = screenTrack;

        Object.values(sendersRef.current).forEach(({ videoSender }) => {
          if (videoSender) { videoSender.replaceTrack(screenTrack); applyBitrateCap(videoSender, 'video', { screen: true }); }
        });

        setIsScreenSharing(true);
        socketRef.current?.emit('screen-share-status', { isSharing: true });

        screenTrack.onended = () => {
          const camTrack = localStreamRef.current?.getVideoTracks()[0];
          if (camTrack) {
            Object.values(sendersRef.current).forEach(({ videoSender }) => {
              if (videoSender) { videoSender.replaceTrack(camTrack); applyBitrateCap(videoSender, 'video'); }
            });
          }
          setIsScreenSharing(false);
          socketRef.current?.emit('screen-share-status', { isSharing: false });
        };
      } catch (err) {
        console.error('Error starting screen share:', err);
      }
    }
  };

  const sendChatMessage = (text, clientMsgId = null) => {
    if (socketRef.current && text.trim()) {
      socketRef.current.emit('send-chat-message', { text, clientMsgId });
    }
  };

  const sendChallengeReady = (ready) => {
    socketRef.current?.emit('challenge-ready', { ready });
  };

  const sendChallengeStart = (countdownSeconds = 3) => {
    socketRef.current?.emit('challenge-start', { countdownSeconds });
  };

  const sendChallengeScore = (score, finalResult = false) => {
    socketRef.current?.emit('challenge-score', { score, finalResult });
  };

  const sendChallengeBoardSync = (payload) => {
    socketRef.current?.emit('challenge-board-sync', payload);
  };

  const sendPlayerEliminated = (score) => {
    socketRef.current?.emit('challenge-player-eliminated', { score });
  };

  const sendPlayerWon = (score) => {
    socketRef.current?.emit('challenge-player-won', { score });
  };

  const sendVideoSync = (actionPayload) => {
    socketRef.current?.emit('video-sync', actionPayload);
  };

  const sendVideoReaction = (emoji) => {
    socketRef.current?.emit('video-reaction', { emoji });
  };

  // Derive composite connection state:
  // ONLY reported as CONNECTED when an active peer's RTCPeerConnection is actually connected.
  const remotePeerIds = Object.keys(remoteStreams);
  let overallConnectionState = 'DISCONNECTED';
  if (connected) {
    if (remotePeerIds.length === 0) {
      overallConnectionState = 'NEW';
    } else {
      const states = Object.values(peerConnectionStates);
      if (states.includes('CONNECTED')) {
        overallConnectionState = 'CONNECTED';
      } else if (states.includes('CONNECTING')) {
        overallConnectionState = 'CONNECTING';
      } else if (states.includes('FAILED')) {
        overallConnectionState = 'FAILED';
      } else if (states.includes('DISCONNECTED')) {
        overallConnectionState = 'DISCONNECTED';
      } else {
        overallConnectionState = 'CONNECTING';
      }
    }
  }

  return {
    localStream,
    remoteStreams,
    micEnabled,
    cameraEnabled,
    isScreenSharing,
    connected,
    connectionState: overallConnectionState,
    peerConnectionStates,
    chatMessages,
    mediaError,
    mediaState,
    startMedia,
    peerReady,
    challengeCountdown,
    peerScore,
    peerBoards,
    peerEliminated,
    peerWon,
    videoSyncPayload,
    incomingReaction,
    systemToast,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    sendChatMessage,
    sendChallengeReady,
    sendChallengeStart,
    sendChallengeScore,
    sendChallengeBoardSync,
    sendPlayerEliminated,
    sendPlayerWon,
    sendVideoSync,
    sendVideoReaction,
    socket: socketRef.current,
    socketRef
  };
}
