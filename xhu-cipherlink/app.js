import {
  base64UrlToBytes,
  bytesToBase64Url,
  createEphemeralIdentity,
  decodeSignal,
  deriveSession,
  encodeSignal,
  encryptEnvelope,
  decryptEnvelope
} from './crypto.js';

const $ = selector => document.querySelector(selector);
const views = ['#landingView', '#setupView', '#verifyView', '#chatView'];
const elements = {
  createButton: $('#createButton'), joinButton: $('#joinButton'), stunToggle: $('#stunToggle'),
  setupBack: $('#setupBack'), setupTitle: $('#setupTitle'), setupDescription: $('#setupDescription'), stepKicker: $('#stepKicker'),
  createFlow: $('#createFlow'), joinFlow: $('#joinFlow'), offerOutput: $('#offerOutput'), offerInput: $('#offerInput'),
  answerInput: $('#answerInput'), answerOutput: $('#answerOutput'), answerArea: $('#answerArea'),
  copyOffer: $('#copyOffer'), shareInvite: $('#shareInvite'), endButton: $('#endButton'), copyAnswer: $('#copyAnswer'), makeAnswer: $('#makeAnswer'), applyAnswer: $('#applyAnswer'),
  createWaiting: $('#createWaiting'), joinWaiting: $('#joinWaiting'),
  setupError: $('#setupError'), securityCode: $('#securityCode'), confirmCode: $('#confirmCode'), peerVerifyStatus: $('#peerVerifyStatus'),
  cancelVerify: $('#cancelVerify'), messages: $('#messages'), messageForm: $('#messageForm'), messageInput: $('#messageInput'),
  sendButton: $('#sendButton'), disconnectButton: $('#disconnectButton'), infoButton: $('#infoButton'), infoDialog: $('#infoDialog'),
  closeInfo: $('#closeInfo'), toast: $('#toast'), protectedInputToggle: $('#protectedInputToggle')
};

const MAX_CHAT_LENGTH = 4000;
const SIGNAL_API = 'https://cipherlink-p2p.joachim-kantola.chatgpt.site/api/signal/rooms';
const SIGNAL_POLL_MS = 750;
let state = freshState();
let toastTimer;
const pageTitle = document.title;
let unread = 0;

// Bara antalet visas, aldrig vem som skrev eller vad.
function showUnread(count) {
  unread = count;
  document.title = count ? `(${count}) ${pageTitle}` : pageTitle;
}

function freshState() {
  return {
    peer: null,
    channel: null,
    identity: null,
    session: null,
    role: null,
    sendSequence: 0,
    receiveSequence: 0,
    localVerified: false,
    remoteVerified: false,
    pendingReceipts: new Map(),
    roomCode: null,
    ownerToken: null,
    signalAbort: null,
    closingIntentionally: false
  };
}

function showView(selector) {
  for (const view of views) $(view).classList.toggle('hidden', view !== selector);
  $('.topbar').classList.toggle('hidden', selector === '#chatView');
}

function showError(message) {
  elements.setupError.textContent = message;
  elements.setupError.classList.remove('hidden');
}

function clearError() {
  elements.setupError.textContent = '';
  elements.setupError.classList.add('hidden');
}

function toast(message, duration = 2200) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  toastTimer = setTimeout(() => elements.toast.classList.remove('show'), duration);
}

async function getIceConfiguration() {
  if (!elements.stunToggle.checked) return { iceServers: [], iceCandidatePoolSize: 0 };
  try {
    const response = await fetch('https://cipherlink-p2p.joachim-kantola.chatgpt.site/api/ice', { cache: 'no-store' });
    const configuration = await response.json();
    if (!response.ok || !Array.isArray(configuration.iceServers)) throw new Error('invalid ICE configuration');
    return { iceServers: configuration.iceServers, iceCandidatePoolSize: 4 };
  } catch {
    return { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }], iceCandidatePoolSize: 4 };
  }
}

async function createPeerConnection() {
  const peer = new RTCPeerConnection(await getIceConfiguration());
  // Events from an already closed session must never affect the current one.
  peer.addEventListener('connectionstatechange', () => { if (state.peer === peer) handleConnectionState(); });
  peer.addEventListener('iceconnectionstatechange', () => {
    if (state.peer === peer && peer.iceConnectionState === 'failed') failClosed('Direktanslutningen misslyckades. Nätverket kan kräva en TURN-reläserver.');
  });
  return peer;
}

function attachChannel(channel) {
  state.channel = channel;
  channel.binaryType = 'arraybuffer';
  channel.addEventListener('open', () => { if (state.channel === channel) handleChannelOpen(); });
  channel.addEventListener('message', event => { if (state.channel === channel) void handleEncryptedMessage(event.data); });
  channel.addEventListener('close', () => {
    if (state.channel === channel && !state.closingIntentionally) failClosed('Den andra personen lämnade sessionen.');
  });
  channel.addEventListener('error', event => {
    // SCTP cause 12 means that the other side closed on purpose, which is not a fault.
    const left = event.error?.sctpCauseCode === 12;
    if (state.channel === channel) failClosed(left ? 'Den andra personen lämnade sessionen.' : 'Ett fel uppstod i den säkra datakanalen.');
  });
}

async function waitForIceGathering(peer, timeoutMs = 12_000) {
  if (peer.iceGatheringState === 'complete') return;
  await new Promise(resolve => {
    const timeout = setTimeout(done, timeoutMs);
    function done() {
      clearTimeout(timeout);
      peer.removeEventListener('icegatheringstatechange', check);
      resolve();
    }
    function check() { if (peer.iceGatheringState === 'complete') done(); }
    peer.addEventListener('icegatheringstatechange', check);
  });
}

async function startCreateFlow() {
  resetSession(false);
  showView('#setupView');
  elements.createFlow.classList.remove('hidden');
  elements.joinFlow.classList.add('hidden');
  elements.setupTitle.textContent = 'Skapa en inbjudan';
  elements.setupDescription.textContent = 'Dela den korta engångskoden. WebRTC-svaret hämtas automatiskt när den andra personen ansluter.';
  elements.stepKicker.textContent = 'ENGÅNGSKOD • GILTIG I 5 MINUTER';
  elements.offerOutput.value = 'SKAPAR…';
  elements.createWaiting.classList.add('hidden');
  try {
    state.role = 'initiator';
    state.identity = await createEphemeralIdentity();
    state.peer = await createPeerConnection();
    attachChannel(state.peer.createDataChannel('cipherlink-secure-v1', { ordered: true }));
    const offer = await state.peer.createOffer();
    await state.peer.setLocalDescription(offer);
    await waitForIceGathering(state.peer);
    const offerSignal = encodeSignal({
      app: 'CipherLink', v: 1, type: 'offer', sdp: state.peer.localDescription.sdp,
      pub: bytesToBase64Url(state.identity.publicKey), createdAt: new Date().toISOString()
    });
    const room = await signalRequest(SIGNAL_API, {
      method: 'POST',
      body: JSON.stringify({ offer: offerSignal })
    });
    state.roomCode = room.code;
    state.ownerToken = room.ownerToken;
    state.signalAbort = new AbortController();
    elements.offerOutput.value = room.code;
    elements.createWaiting.classList.remove('hidden');
    elements.shareInvite.classList.remove('hidden');
    void pollForAnswer(room.code, room.ownerToken, state.signalAbort.signal);
  } catch (error) {
    showError(normalizeError(error));
  }
}

function startJoinFlow() {
  resetSession(false);
  showView('#setupView');
  elements.createFlow.classList.add('hidden');
  elements.joinFlow.classList.remove('hidden');
  elements.answerArea.classList.add('hidden');
  elements.setupTitle.textContent = 'Anslut till privat chatt';
  elements.setupDescription.textContent = 'Skriv den korta engångskoden. Svaret skickas automatiskt utan att du behöver lämna Safari.';
  elements.stepKicker.textContent = 'ENGÅNGSKOD';
  elements.joinWaiting.classList.add('hidden');
  elements.offerInput.focus();
}

async function makeAnswer() {
  clearError();
  elements.makeAnswer.disabled = true;
  elements.makeAnswer.textContent = 'Hämtar inbjudan…';
  elements.joinWaiting.classList.remove('hidden');
  try {
    const roomCode = normalizeRoomCode(elements.offerInput.value);
    const room = await signalRequest(`${SIGNAL_API}?mode=offer&code=${encodeURIComponent(roomCode)}`);
    const offer = decodeSignal(room.offer, 'offer');
    state.role = 'responder';
    state.identity = await createEphemeralIdentity();
    state.peer = await createPeerConnection();
    state.peer.addEventListener('datachannel', event => attachChannel(event.channel), { once: true });
    await state.peer.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
    state.session = await deriveSession(state.identity, offer.publicKey, state.role);
    const answer = await state.peer.createAnswer();
    await state.peer.setLocalDescription(answer);
    await waitForIceGathering(state.peer);
    const answerSignal = encodeSignal({
      app: 'CipherLink', v: 1, type: 'answer', sdp: state.peer.localDescription.sdp,
      pub: bytesToBase64Url(state.identity.publicKey), createdAt: new Date().toISOString()
    });
    await signalRequest(SIGNAL_API, {
      method: 'POST',
      body: JSON.stringify({ action: 'answer', code: roomCode, joinToken: room.joinToken, answer: answerSignal })
    });
    failIfNotConnected(state.peer);
    elements.stepKicker.textContent = 'SVARET SKICKAT AUTOMATISKT';
    elements.setupTitle.textContent = 'Ansluter direkt…';
    elements.setupDescription.textContent = 'Stanna på den här sidan. Den andra enheten hämtar svaret automatiskt.';
  } catch (error) {
    showError(normalizeError(error));
    safelyClosePeer();
  } finally {
    elements.makeAnswer.textContent = 'Anslut säkert';
    elements.makeAnswer.disabled = !elements.offerInput.value.trim();
  }
}

async function pollForAnswer(roomCode, ownerToken, signal) {
  try {
    while (!signal.aborted) {
      const result = await signalRequest(`${SIGNAL_API}?mode=answer&code=${encodeURIComponent(roomCode)}`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
        signal
      });
      if (result.status === 'answered') {
        if (!state.peer || !state.identity || state.role !== 'initiator') throw new Error('Inbjudan är inte längre aktiv.');
        const answer = decodeSignal(result.answer, 'answer');
        state.session = await deriveSession(state.identity, answer.publicKey, state.role);
        await state.peer.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
        failIfNotConnected(state.peer);
        await fetch(`${SIGNAL_API}?code=${encodeURIComponent(roomCode)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${ownerToken}` }
        }).catch(() => {});
        if (state.roomCode === roomCode && state.ownerToken === ownerToken) {
          state.roomCode = null;
          state.ownerToken = null;
        }
        elements.setupTitle.textContent = 'Svar mottaget';
        elements.setupDescription.textContent = 'Den direkta krypterade kanalen öppnas nu…';
        elements.createWaiting.classList.add('hidden');
        return;
      }
      await abortableDelay(SIGNAL_POLL_MS, signal);
    }
  } catch (error) {
    if (signal.aborted) return;
    showError(normalizeError(error));
    safelyClosePeer();
  }
}

async function signalRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Signaltjänsten svarade inte.');
  return body;
}

function normalizeRoomCode(value) {
  const compact = String(value).toUpperCase().replace(/[^A-Z0-9]/gu, '');
  if (compact.length !== 10) throw new Error('Engångskoden ska innehålla 10 tecken.');
  return `${compact.slice(0, 5)}-${compact.slice(5)}`;
}

function formatRoomCodeInput(value) {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/gu, '').slice(0, 10);
  return compact.length > 5 ? `${compact.slice(0, 5)}-${compact.slice(5)}` : compact;
}

function abortableDelay(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(resolve, milliseconds);
    signal.addEventListener('abort', () => {
      clearTimeout(timeout);
      reject(new DOMException('Avbruten', 'AbortError'));
    }, { once: true });
  });
}

async function applyAnswer() {
  clearError();
  elements.applyAnswer.disabled = true;
  elements.applyAnswer.textContent = 'Ansluter…';
  try {
    if (!state.peer || !state.identity) throw new Error('Inbjudan är inte längre aktiv. Börja om och skapa en ny.');
    const answer = decodeSignal(elements.answerInput.value, 'answer');
    state.session = await deriveSession(state.identity, answer.publicKey, state.role);
    await state.peer.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
    elements.setupDescription.textContent = 'Svarskoden är godkänd. Väntar på den direkta datakanalen…';
  } catch (error) {
    showError(normalizeError(error));
    elements.applyAnswer.disabled = false;
  } finally {
    elements.applyAnswer.textContent = 'Slutför anslutningen';
  }
}

function handleChannelOpen() {
  if (!state.session) {
    failClosed('Krypteringsnycklarna blev inte klara före anslutningen. Sessionen stängdes säkert.');
    return;
  }
  elements.securityCode.textContent = state.session.securityCode;
  elements.confirmCode.disabled = false;
  elements.confirmCode.textContent = 'Koderna är identiska';
  elements.peerVerifyStatus.innerHTML = '<span class="spinner"></span> Väntar på att den andra personen bekräftar…';
  state.signalAbort?.abort();
  showView('#verifyView');
}

async function confirmSecurityCode() {
  if (!state.channel || state.channel.readyState !== 'open') return;
  state.localVerified = true;
  elements.confirmCode.disabled = true;
  elements.confirmCode.textContent = 'Du har bekräftat koden';
  try {
    await sendSecure({ kind: 'verified' });
    updateVerificationState();
  } catch (error) {
    failClosed(normalizeError(error));
  }
}

function updateVerificationState() {
  if (state.remoteVerified) {
    elements.peerVerifyStatus.innerHTML = '<span aria-hidden="true">✓</span> Den andra personen har också bekräftat.';
  }
  if (state.localVerified && state.remoteVerified) {
    setTimeout(() => {
      showView('#chatView');
      elements.messageInput.focus();
    }, 450);
  }
}

async function sendSecure(payload) {
  if (!state.session || !state.channel || state.channel.readyState !== 'open') throw new Error('Den säkra kanalen är inte öppen.');
  if (state.channel.bufferedAmount > 512_000) throw new Error('Sändkön är full. Vänta ett ögonblick och försök igen.');
  state.sendSequence += 1;
  const envelope = await encryptEnvelope(state.session.txKey, payload, state.sendSequence);
  state.channel.send(envelope);
}

async function handleEncryptedMessage(data) {
  try {
    if (typeof data !== 'string') throw new Error('Oväntat binärt datapaket stoppades.');
    const result = await decryptEnvelope(state.session.rxKey, data, state.receiveSequence);
    state.receiveSequence = result.sequence;
    const payload = result.payload;
    if (!payload || typeof payload.kind !== 'string') throw new Error('Okänd krypterad meddelandetyp.');
    if (payload.kind === 'verified') {
      state.remoteVerified = true;
      updateVerificationState();
      return;
    }
    if (!state.localVerified || !state.remoteVerified) throw new Error('Chattdata mottogs innan identiteten var verifierad.');
    if (payload.kind === 'message') {
      validateIncomingMessage(payload);
      addMessage(payload.text, false, payload.sentAt);
      if (document.hidden) { showUnread(unread + 1); navigator.vibrate?.(120); }
      await sendSecure({ kind: 'receipt', id: payload.id });
      return;
    }
    if (payload.kind === 'receipt' && typeof payload.id === 'string') {
      const delivery = state.pendingReceipts.get(payload.id);
      if (delivery) {
        delivery.textContent = 'Levererat';
        delivery.classList.add('delivered');
        state.pendingReceipts.delete(payload.id);
      }
      return;
    }
    throw new Error('Okänd krypterad meddelandetyp.');
  } catch (error) {
    failClosed(normalizeError(error));
  }
}

function validateIncomingMessage(payload) {
  if (typeof payload.text !== 'string' || payload.text.length < 1 || payload.text.length > MAX_CHAT_LENGTH) throw new Error('Ett ogiltigt meddelande stoppades.');
  if (typeof payload.id !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/u.test(payload.id)) throw new Error('Ett meddelande med ogiltigt ID stoppades.');
  if (typeof payload.sentAt !== 'number' || !Number.isFinite(payload.sentAt)) throw new Error('Ett meddelande med ogiltig tid stoppades.');
}

async function submitMessage(event) {
  event.preventDefault();
  const text = elements.messageInput.value.trim();
  if (!text || text.length > MAX_CHAT_LENGTH) return;
  const id = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const sentAt = Date.now();
  elements.sendButton.disabled = true;
  try {
    await sendSecure({ kind: 'message', id, text, sentAt });
    const delivery = addMessage(text, true, sentAt, 'Skickat');
    state.pendingReceipts.set(id, delivery);
    elements.messageInput.value = '';
    resizeComposer();
  } catch (error) {
    failClosed(normalizeError(error));
  } finally {
    elements.sendButton.disabled = false;
  }
}

function addMessage(text, mine, sentAt, deliveryText = '') {
  const row = document.createElement('div');
  row.className = `message-row${mine ? ' mine' : ''}`;
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  const content = document.createElement('p');
  content.textContent = text;
  const meta = document.createElement('div');
  meta.className = 'message-meta';
  const time = document.createElement('time');
  const date = new Date(sentAt);
  time.dateTime = date.toISOString();
  time.textContent = date.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  meta.append(time);
  let delivery = null;
  if (mine) {
    delivery = document.createElement('span');
    delivery.className = 'delivery';
    delivery.textContent = deliveryText;
    meta.append(delivery);
  }
  bubble.append(content, meta);
  row.append(bubble);
  elements.messages.append(row);
  elements.messages.scrollTop = elements.messages.scrollHeight;
  return delivery;
}

function handleConnectionState() {
  if (!state.peer || state.closingIntentionally) return;
  if (['failed', 'closed'].includes(state.peer.connectionState)) { failClosed('Den direkta anslutningen stängdes.'); return; }
  if (state.peer.connectionState === 'disconnected') toast('Anslutningen är tillfälligt avbruten…');
}

function failClosed(message) {
  if (state.closingIntentionally) return;
  // Same cleanup as a deliberate exit: no messages, draft or invitation may survive a broken session.
  resetSession(true);
  toast(message, 6000);
}

function safelyClosePeer() {
  try { state.channel?.close(); } catch { /* already closed */ }
  try { state.peer?.close(); } catch { /* already closed */ }
}

function resetSession(showLanding = true) {
  const roomCode = state.roomCode;
  const ownerToken = state.ownerToken;
  state.signalAbort?.abort();
  if (roomCode && ownerToken) {
    void fetch(`${SIGNAL_API}?code=${encodeURIComponent(roomCode)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerToken}` },
      keepalive: true
    }).catch(() => {});
  }
  state.closingIntentionally = true;
  safelyClosePeer();
  state = freshState();
  clearError();
  elements.offerInput.value = '';
  elements.answerInput.value = '';
  elements.offerOutput.value = '';
  elements.answerOutput.value = '';
  elements.answerArea.classList.add('hidden');
  elements.messageInput.value = '';
  resizeComposer();
  elements.securityCode.textContent = '•••• •••• •••• •••• •••• ••••';
  elements.createWaiting.classList.add('hidden');
  elements.shareInvite.classList.add('hidden');
  elements.joinWaiting.classList.add('hidden');
  elements.makeAnswer.disabled = true;
  elements.applyAnswer.disabled = true;
  elements.messages.querySelectorAll('.message-row').forEach(node => node.remove());
  if (showLanding) showView('#landingView');
}

function normalizeError(error) {
  if (error instanceof DOMException && error.name === 'InvalidStateError') return 'Anslutningskoden hör inte till den här sessionen eller har redan använts.';
  return error instanceof Error ? error.message : 'Ett oväntat fel inträffade.';
}

async function copyText(text, button) {
  if (!text || text === 'SKAPAR…') return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.append(helper);
    helper.select();
    document.execCommand('copy');
    helper.remove();
  }
  const span = button.querySelector('span');
  const original = span.textContent;
  span.textContent = 'Kopierad';
  setTimeout(() => { span.textContent = original; }, 1500);
}

// The code goes after # so it is never sent to the web host.
async function shareInvite() {
  if (!state.roomCode) { toast('Inbjudan gäller inte längre. Skapa en ny.'); return; }
  const url = `${location.origin}${location.pathname}#join=${encodeURIComponent(state.roomCode)}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'xhu-cipherlink', text: 'Anslut till vår privata chatt. Länken gäller i 5 minuter.', url }); return; }
    catch (error) { if (error?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Länken är kopierad.'); }
  catch { toast('Kunde inte dela. Skicka koden i stället.'); }
}

// Without this the page could wait forever when two networks cannot reach each other.
function failIfNotConnected(peer) {
  setTimeout(() => {
    if (state.peer === peer && state.channel?.readyState !== 'open') failClosed('Enheterna hittade ingen direkt väg till varandra. Skapa en ny inbjudan och försök igen, gärna på samma Wi-Fi.');
  }, 30_000);
}

function resizeComposer() {
  elements.messageInput.style.height = 'auto';
  elements.messageInput.style.height = `${Math.min(elements.messageInput.scrollHeight, 140)}px`;
}

function applyProtectedInputMode() {
  const enabled = elements.protectedInputToggle.checked;
  elements.messageInput.classList.toggle('protected-input', enabled);
  elements.messageInput.placeholder = enabled
    ? 'Skyddat utkast — tecknen maskeras…'
    : 'Skriv ett krypterat meddelande…';
  if (enabled) {
    elements.messageInput.setAttribute('spellcheck', 'false');
    elements.messageInput.setAttribute('autocomplete', 'off');
    elements.messageInput.setAttribute('autocorrect', 'off');
    elements.messageInput.setAttribute('autocapitalize', 'off');
  }
  toast(enabled ? 'Skyddat skrivläge aktiverat.' : 'Varning: utkastet visas nu öppet.');
}

elements.createButton.addEventListener('click', () => void startCreateFlow());
elements.joinButton.addEventListener('click', startJoinFlow);
elements.setupBack.addEventListener('click', () => resetSession(true));
elements.copyOffer.addEventListener('click', () => void copyText(elements.offerOutput.value, elements.copyOffer));
elements.copyAnswer.addEventListener('click', () => void copyText(elements.answerOutput.value, elements.copyAnswer));
elements.offerInput.addEventListener('input', () => {
  elements.offerInput.value = formatRoomCodeInput(elements.offerInput.value);
  elements.makeAnswer.disabled = elements.offerInput.value.replace(/-/gu, '').length !== 10;
  clearError();
});
elements.answerInput.addEventListener('input', () => { elements.applyAnswer.disabled = !elements.answerInput.value.trim(); clearError(); });
elements.makeAnswer.addEventListener('click', () => void makeAnswer());
elements.applyAnswer.addEventListener('click', () => void applyAnswer());
elements.confirmCode.addEventListener('click', () => void confirmSecurityCode());
elements.cancelVerify.addEventListener('click', () => failClosed('Sessionen avbröts eftersom säkerhetskoderna inte stämde.'));
elements.messageForm.addEventListener('submit', event => void submitMessage(event));
elements.messageInput.addEventListener('input', resizeComposer);
elements.messageInput.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    elements.messageForm.requestSubmit();
  }
});
elements.disconnectButton.addEventListener('click', () => { resetSession(true); toast('Den privata sessionen är avslutad och lokala data rensade.'); });
elements.endButton.addEventListener('click', () => elements.disconnectButton.click());
elements.shareInvite.addEventListener('click', () => void shareInvite());
elements.infoButton.addEventListener('click', () => elements.infoDialog.showModal());
elements.protectedInputToggle.addEventListener('change', applyProtectedInputMode);
elements.messageInput.addEventListener('copy', event => {
  if (elements.protectedInputToggle.checked) { event.preventDefault(); toast('Kopiering är blockerad i skyddat skrivläge.'); }
});
elements.messageInput.addEventListener('cut', event => {
  if (elements.protectedInputToggle.checked) { event.preventDefault(); toast('Klipp ut är blockerad i skyddat skrivläge.'); }
});
elements.closeInfo.addEventListener('click', () => elements.infoDialog.close());
elements.infoDialog.addEventListener('click', event => { if (event.target === elements.infoDialog) elements.infoDialog.close(); });
window.addEventListener('beforeunload', safelyClosePeer);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) showUnread(0);
  if (document.hidden && elements.protectedInputToggle.checked && elements.messageInput.value) {
    elements.messageInput.value = '';
    resizeComposer();
  }
});

if (!globalThis.RTCPeerConnection || !globalThis.crypto?.subtle) {
  elements.createButton.disabled = true;
  elements.joinButton.disabled = true;
  toast('Din webbläsare saknar WebRTC eller Web Crypto.');
}

const requestedRoom = new URLSearchParams(location.hash.slice(1)).get('join') || new URLSearchParams(location.search).get('join');
if (requestedRoom) {
  history.replaceState(null, '', location.pathname);
  startJoinFlow();
  elements.offerInput.value = formatRoomCodeInput(requestedRoom);
  elements.makeAnswer.disabled = elements.offerInput.value.replace(/-/gu, '').length !== 10;
}

// Kept as a deliberate named export for browser-level integration tests.
export const __test = { base64UrlToBytes };
