(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const elements = {
    workspace: $('.workspace'), editor: $('#editor'), lines: $('#lineNumbers'), filename: $('#filename'),
    language: $('#languageSelect'), list: $('#documentList'), dirty: $('#dirtyIndicator'), fileInput: $('#fileInput'),
    findPanel: $('#findPanel'), find: $('#findInput'), replace: $('#replaceInput'), findResult: $('#findResult'),
    caseSensitive: $('#caseSensitive'), position: $('#positionStatus'), selection: $('#selectionStatus'),
    count: $('#countStatus'), toast: $('#toast'), settings: $('#settingsDialog'), fontSize: $('#fontSize'),
    fontSizeValue: $('#fontSizeValue'), tabSize: $('#tabSize'), autoIndent: $('#autoIndent'),
    autoPairs: $('#autoPairs'), spellcheck: $('#spellcheck'), wrapToggle: $('#wrapToggle')
  };
  Object.assign(elements, {
    shareDialog: $('#shareDialog'), shareStartView: $('#shareStartView'), shareActiveView: $('#shareActiveView'),
    shareUrl: $('#shareUrl'), collaborationStatus: $('#collaborationStatus'), roomStateText: $('#roomStateText'),
    serverFilesDialog: $('#serverFilesDialog'), serverFilesLogin: $('#serverFilesLogin'), serverFilesBrowser: $('#serverFilesBrowser'),
    serverAdminKey: $('#serverAdminKey'), driveButtons: $('#driveButtons'), serverCurrentPath: $('#serverCurrentPath'),
    serverFileList: $('#serverFileList'), saveServerFileButton: $('#saveServerFileButton')
  });

  const STORAGE_KEY = 'rawpad-state-v1';
  const SETTINGS_KEY = 'rawpad-settings-v1';
  const defaultSettings = { fontSize: 15, tabSize: 4, autoIndent: true, autoPairs: true, spellcheck: false, wrap: false };
  let settings = { ...defaultSettings, ...readJSON(SETTINGS_KEY, {}) };
  let state = readJSON(STORAGE_KEY, null) || { activeId: null, documents: [] };
  let saveTimer;
  let toastTimer;
  let searchMatches = [];
  let searchIndex = -1;
  let shownLines = 0;
  let hasServer = true;
  let collaboration = { roomId: null, source: null, clientId: uid(), connected: false, applyingRemote: false, sendTimer: null };
  let serverFiles = { key: sessionStorage.getItem('rawpad-admin-key') || '', currentPath: '', parent: '', roots: [] };

  function uid() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function activeDoc() { return state.documents.find((doc) => doc.id === state.activeId); }
  function escapeHTML(text) { return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  }
  function extensionLanguage(name) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    return ({ js: 'javascript', jsx: 'javascript', mjs: 'javascript', ts: 'typescript', tsx: 'typescript', html: 'html', htm: 'html', css: 'css', json: 'json', py: 'python', ps1: 'powershell', md: 'markdown', markdown: 'markdown' })[ext] || 'plain';
  }
  function extensionFor(language) {
    return ({ javascript: 'js', typescript: 'ts', html: 'html', css: 'css', json: 'json', python: 'py', powershell: 'ps1', markdown: 'md', plain: 'txt' })[language];
  }
  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elements.toast.classList.remove('show'), 1800);
  }

  function formatBytes(bytes) {
    if (bytes === null || bytes === undefined) return '—';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let value = bytes / 1024;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1; }
    return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
  }

  async function adminFetch(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { ...(options.headers || {}), 'X-RawPad-Admin-Key': serverFiles.key }
    });
    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) data = await response.json();
    if (response.status === 401) {
      lockServerFiles();
      throw new Error(data?.error || 'Administratörsnyckeln godkändes inte');
    }
    if (!response.ok) throw new Error(data?.error || `Serverfel ${response.status}`);
    return { response, data };
  }

  async function connectServerFiles() {
    const key = elements.serverAdminKey.value.trim() || serverFiles.key;
    if (!key) { showToast('Ange administratörsnyckeln'); return; }
    serverFiles.key = key;
    try {
      const { data } = await adminFetch('/api/files/roots');
      serverFiles.roots = data.roots;
      sessionStorage.setItem('rawpad-admin-key', key);
      elements.serverAdminKey.value = '';
      elements.serverFilesLogin.hidden = true;
      elements.serverFilesBrowser.hidden = false;
      elements.driveButtons.innerHTML = data.roots.map((root) => `<button data-drive="${encodeURIComponent(root.path)}">${escapeHTML(root.name)}</button>`).join('');
      if (!data.roots.length) { elements.serverFileList.innerHTML = '<div class="server-file-empty">Ingen av de tillåtna enheterna D:, E:, F: eller G: är tillgänglig.</div>'; return; }
      await browseServerPath(serverFiles.currentPath || data.roots[0].path);
    } catch (error) { showToast(error.message); }
  }

  function lockServerFiles() {
    serverFiles.key = '';
    serverFiles.currentPath = '';
    sessionStorage.removeItem('rawpad-admin-key');
    elements.serverFilesBrowser.hidden = true;
    elements.serverFilesLogin.hidden = false;
  }

  async function browseServerPath(targetPath) {
    try {
      elements.serverFileList.innerHTML = '<div class="server-file-empty">Läser mappen…</div>';
      const { data } = await adminFetch(`/api/files/list?path=${encodeURIComponent(targetPath)}`);
      serverFiles.currentPath = data.path;
      serverFiles.parent = data.parent;
      elements.serverCurrentPath.value = data.path;
      elements.serverFileList.innerHTML = data.entries.length ? data.entries.map((entry) => `
        <div class="server-file-item" data-path="${encodeURIComponent(entry.path)}" data-directory="${entry.isDirectory}">
          <span class="server-file-name"><span class="${entry.isDirectory ? 'folder-icon' : 'file-icon'}">${entry.isDirectory ? '▰' : '▤'}</span>${escapeHTML(entry.name)}</span>
          <span class="server-file-meta">${entry.isDirectory ? 'Mapp' : formatBytes(entry.size)}</span>
          <span class="server-file-meta">${new Date(entry.mtime).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}</span>
          ${entry.isDirectory ? '<span></span>' : `<button class="server-file-download" data-download="${encodeURIComponent(entry.path)}" title="Ladda ner">↓</button>`}
        </div>`).join('') : '<div class="server-file-empty">Mappen är tom.</div>';
    } catch (error) {
      elements.serverFileList.innerHTML = `<div class="server-file-empty">${escapeHTML(error.message)}</div>`;
      showToast(error.message);
    }
  }

  async function openServerFile(filePath) {
    try {
      const { data } = await adminFetch(`/api/files/read?path=${encodeURIComponent(filePath)}`);
      let doc = state.documents.find((item) => item.serverPath === data.path);
      if (!doc) {
        doc = { id: uid(), name: data.name, content: data.content, language: extensionLanguage(data.name), updatedAt: Date.now(), serverPath: data.path, serverMtime: data.mtime };
        state.documents.unshift(doc);
      } else {
        doc.content = data.content;
        doc.serverMtime = data.mtime;
        doc.updatedAt = Date.now();
      }
      state.activeId = doc.id;
      persist(true); renderDocuments(); loadActiveDocument();
      elements.serverFilesDialog.close();
      showToast(`Öppnade ${data.path}`);
    } catch (error) { showToast(error.message); }
  }

  async function saveServerFile() {
    const doc = activeDoc();
    if (!doc?.serverPath) return;
    try {
      const { data } = await adminFetch('/api/files/write', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: doc.serverPath, content: doc.content, expectedMtime: doc.serverMtime })
      });
      doc.serverMtime = data.mtime;
      persist(true);
      showToast(`Sparade ${doc.serverPath}`);
    } catch (error) { showToast(error.message); }
  }

  async function downloadServerFile(filePath) {
    try {
      const { response } = await adminFetch(`/api/files/download?path=${encodeURIComponent(filePath)}`);
      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filePath.split(/[\\/]/).pop();
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 500);
    } catch (error) { showToast(error.message); }
  }

  function createDocument(name = 'anteckning.txt', content = '', language = extensionLanguage(name)) {
    const doc = { id: uid(), name, content, language, updatedAt: Date.now() };
    state.documents.unshift(doc);
    state.activeId = doc.id;
    persist(true);
    renderDocuments();
    loadActiveDocument();
    elements.editor.focus();
  }

  function persist(immediate = false) {
    elements.dirty.classList.add('saving');
    elements.dirty.title = 'Sparar lokalt…';
    clearTimeout(saveTimer);
    const save = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        elements.dirty.classList.remove('saving');
        elements.dirty.title = 'Alla ändringar lokalsparade';
      } catch {
        elements.dirty.title = 'Kunde inte lokalspara';
        showToast('Lagringsutrymmet är fullt – ladda ner dina filer');
      }
    };
    if (immediate) save(); else saveTimer = setTimeout(save, 180);
  }

  function syncActiveDocument() {
    const doc = activeDoc();
    if (!doc) return;
    doc.content = elements.editor.value;
    doc.name = elements.filename.value.trim() || `namnlös.${extensionFor(doc.language)}`;
    doc.language = elements.language.value;
    doc.updatedAt = Date.now();
    persist();
    updateStats();
    updateLineNumbers();
    renderDocuments();
    scheduleRoomUpdate();
  }

  function setCollaborationStatus(mode, label) {
    collaboration.connected = mode === 'online';
    elements.collaborationStatus.innerHTML = `<span class="connection-dot ${mode}"></span> ${escapeHTML(label)}`;
    if (elements.roomStateText) elements.roomStateText.textContent = label;
  }

  async function createRoom() {
    const doc = activeDoc();
    if (!doc) return;
    setCollaborationStatus('connecting', 'Skapar rum…');
    try {
      const response = await fetch('/api/rooms', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: doc.content, name: doc.name, language: doc.language })
      });
      if (!response.ok) throw new Error('Servern avvisade rummet');
      const data = await response.json();
      doc.sharedRoom = data.roomId;
      persist(true);
      history.replaceState(null, '', `${location.pathname}?room=${encodeURIComponent(data.roomId)}`);
      connectRoom(data.roomId);
      showToast('Det delade rummet har skapats');
    } catch (error) {
      setCollaborationStatus('', 'Endast lokal');
      showToast(`Kunde inte skapa rum: ${error.message}`);
    }
  }

  function connectRoom(roomId) {
    if (collaboration.source) collaboration.source.close();
    collaboration.roomId = roomId;
    elements.shareStartView.hidden = true;
    elements.shareActiveView.hidden = false;
    elements.shareUrl.value = `${location.origin}${location.pathname}?room=${encodeURIComponent(roomId)}`;
    setCollaborationStatus('connecting', 'Ansluter…');
    const source = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}/events?client=${encodeURIComponent(collaboration.clientId)}`);
    collaboration.source = source;
    source.addEventListener('state', (event) => applyRoomState(JSON.parse(event.data)));
    source.addEventListener('update', (event) => {
      const data = JSON.parse(event.data);
      if (data.clientId !== collaboration.clientId) applyRoomState(data);
    });
    source.addEventListener('presence', (event) => {
      const data = JSON.parse(event.data);
      setCollaborationStatus('online', `Delad · ${data.clients} online`);
    });
    source.onopen = () => setCollaborationStatus('online', 'Delad · ansluten');
    source.onerror = () => setCollaborationStatus('connecting', 'Återansluter…');
  }

  function applyRoomState(data) {
    collaboration.applyingRemote = true;
    let doc = state.documents.find((item) => item.sharedRoom === collaboration.roomId);
    if (!doc) {
      doc = { id: uid(), name: data.name || 'delad.txt', content: '', language: data.language || 'plain', updatedAt: Date.now(), sharedRoom: collaboration.roomId };
      state.documents.unshift(doc);
      state.activeId = doc.id;
      loadActiveDocument();
    }
    const old = doc.content;
    doc.content = typeof data.content === 'string' ? data.content : doc.content;
    doc.name = data.name || doc.name;
    doc.language = data.language || doc.language;
    doc.updatedAt = Date.now();
    if (doc.id === state.activeId) {
      // Behåll markören på samma ställe i texten när någon annan skriver.
      const editor = elements.editor; const next = doc.content;
      let head = 0; while (head < old.length && head < next.length && old[head] === next[head]) head += 1;
      let tail = 0; while (tail < old.length - head && tail < next.length - head && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail += 1;
      const move = (pos) => (pos <= head ? pos : pos >= old.length - tail ? pos + next.length - old.length : head);
      const [start, end, scroll] = [move(editor.selectionStart), move(editor.selectionEnd), editor.scrollTop];
      if (editor.value !== next) { editor.value = next; editor.setSelectionRange(start, end); editor.scrollTop = scroll; }
      if (document.activeElement !== elements.filename) elements.filename.value = doc.name;
      elements.language.value = doc.language;
    }
    persist(); renderDocuments(); updateLineNumbers(); updateStats();
    collaboration.applyingRemote = false;
  }

  function scheduleRoomUpdate() {
    // Bara dokumentet som hör till rummet skickas. Andra öppna dokument är privata.
    const doc = activeDoc();
    if (!collaboration.roomId || !collaboration.connected || collaboration.applyingRemote || doc?.sharedRoom !== collaboration.roomId) return;
    clearTimeout(collaboration.sendTimer);
    collaboration.sendTimer = setTimeout(async () => {
      if (doc.sharedRoom !== collaboration.roomId) return;
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(collaboration.roomId)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: doc.content, name: doc.name, language: doc.language, clientId: collaboration.clientId })
        });
        if (!response.ok) throw new Error();
      } catch { setCollaborationStatus('connecting', 'Återansluter…'); }
    }, 80);
  }

  function leaveRoom() {
    if (collaboration.source) collaboration.source.close();
    for (const doc of state.documents) if (doc.sharedRoom === collaboration.roomId) delete doc.sharedRoom;
    persist(true);
    collaboration = { roomId: null, source: null, clientId: collaboration.clientId, connected: false, applyingRemote: false, sendTimer: null };
    history.replaceState(null, '', location.pathname);
    elements.shareStartView.hidden = false;
    elements.shareActiveView.hidden = true;
    setCollaborationStatus('', 'Endast lokal');
    elements.shareDialog.close();
  }

  function loadActiveDocument() {
    const doc = activeDoc();
    if (!doc) return;
    elements.editor.value = doc.content;
    elements.filename.value = doc.name;
    elements.language.value = doc.language || extensionLanguage(doc.name);
    elements.saveServerFileButton.hidden = !doc.serverPath;
    elements.saveServerFileButton.title = doc.serverPath ? `Spara tillbaka till ${doc.serverPath}` : '';
    applySpellcheck();
    updateLineNumbers();
    updateStats();
  }

  function renderDocuments() {
    elements.list.innerHTML = state.documents.map((doc) => `
      <div class="document-item ${doc.id === state.activeId ? 'active' : ''}" data-id="${doc.id}" role="option" aria-selected="${doc.id === state.activeId}">
        <div><div class="document-name">${doc.serverPath ? '◈ ' : ''}${escapeHTML(doc.name)}</div><div class="document-meta">${formatTime(doc.updatedAt)} · ${doc.content.length.toLocaleString('sv-SE')} tecken${doc.serverPath ? ' · serverfil' : ''}</div></div>
        <button class="delete-doc" data-delete="${doc.id}" title="Ta bort" aria-label="Ta bort ${escapeHTML(doc.name)}">×</button>
      </div>`).join('');
  }

  function updateLineNumbers() {
    const lineCount = elements.editor.value.split('\n').length;
    if (lineCount !== shownLines) { shownLines = lineCount; elements.lines.textContent = Array.from({ length: lineCount }, (_, i) => i + 1).join('\n'); }
    elements.lines.scrollTop = elements.editor.scrollTop;
  }

  function updateStats() {
    const text = elements.editor.value;
    const start = elements.editor.selectionStart;
    const end = elements.editor.selectionEnd;
    const before = text.slice(0, start);
    const line = before.split('\n').length;
    const column = start - before.lastIndexOf('\n');
    const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
    elements.position.textContent = `Rad ${line}, kol ${column}`;
    elements.selection.textContent = `${end - start} markerade`;
    elements.count.textContent = `${words.toLocaleString('sv-SE')} ord · ${text.length.toLocaleString('sv-SE')} tecken`;
  }

  // Ändrar texten så att Ctrl+Z fortfarande fungerar (setRangeText tömmer ångra-historiken).
  function replaceRange(text, start, end) {
    const editor = elements.editor;
    editor.focus(); editor.setSelectionRange(start, end);
    const done = text ? document.execCommand('insertText', false, text) : start === end || document.execCommand('delete');
    if (!done) editor.setRangeText(text, start, end, 'end');
  }

  function insertText(text, cursorOffset = text.length) {
    const start = elements.editor.selectionStart;
    const end = elements.editor.selectionEnd;
    replaceRange(text, start, end);
    elements.editor.selectionStart = elements.editor.selectionEnd = start + cursorOffset;
    syncActiveDocument();
  }

  function handleEditorKeydown(event) {
    const editor = elements.editor;
    if (event.key === 'Tab') {
      event.preventDefault();
      const indent = ' '.repeat(Number(settings.tabSize));
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      if (start !== end && editor.value.slice(start, end).includes('\n')) {
        const lineStart = editor.value.lastIndexOf('\n', start - 1) + 1;
        const selected = editor.value.slice(lineStart, end);
        const replacement = event.shiftKey ? selected.replace(/^ {1,8}/gm, (space) => space.slice(Math.min(space.length, settings.tabSize))) : selected.replace(/^/gm, indent);
        replaceRange(replacement, lineStart, end); editor.setSelectionRange(lineStart, lineStart + replacement.length);
      } else if (event.shiftKey) {
        const lineStart = editor.value.lastIndexOf('\n', start - 1) + 1;
        const spaces = editor.value.slice(lineStart, start).match(/^\s*/)?.[0].length || 0;
        const remove = Math.min(spaces, settings.tabSize);
        replaceRange('', lineStart, lineStart + remove);
      } else insertText(indent);
      syncActiveDocument();
      return;
    }
    if (event.key === 'Enter' && settings.autoIndent) {
      event.preventDefault();
      const before = editor.value.slice(0, editor.selectionStart);
      const currentLine = before.slice(before.lastIndexOf('\n') + 1);
      const indent = currentLine.match(/^\s*/)?.[0] || '';
      const extra = /[{[( :]\s*$/.test(currentLine) ? ' '.repeat(Number(settings.tabSize)) : '';
      insertText(`\n${indent}${extra}`);
      return;
    }
    if (settings.autoPairs && !event.ctrlKey && !event.metaKey && !event.altKey && editor.selectionStart === editor.selectionEnd) {
      const at = editor.selectionStart; const nextChar = editor.value[at] || ''; const previous = editor.value[at - 1] || '';
      // Skriv över den avslutande parentesen i stället för att dubblera den.
      if (')]}"\'`'.includes(event.key) && nextChar === event.key) { event.preventDefault(); editor.setSelectionRange(at + 1, at + 1); updateStats(); return; }
      if (event.key === 'Backspace' && previous && ['()', '[]', '{}', '""', "''", '``'].includes(previous + nextChar)) { event.preventDefault(); replaceRange('', at - 1, at + 1); syncActiveDocument(); return; }
      // Apostrof inne i ett ord (don't) och tecken framför text ska inte paras ihop.
      if (/[\p{L}\p{N}]/u.test(nextChar) || ('"\'`'.includes(event.key) && /[\p{L}\p{N}]/u.test(previous))) return;
    }
    if (settings.autoPairs && !event.ctrlKey && !event.metaKey && !event.altKey && ['(', '[', '{', '"', "'", '`'].includes(event.key)) {
      const closing = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' }[event.key];
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const selected = editor.value.slice(start, end);
      event.preventDefault();
      replaceRange(event.key + selected + closing, start, end);
      if (selected) editor.setSelectionRange(start + 1, start + 1 + selected.length); else editor.setSelectionRange(start + 1, start + 1);
      syncActiveDocument();
    }
  }

  function downloadActive() {
    const doc = activeDoc();
    if (!doc) return;
    const blob = new Blob([doc.content], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = doc.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 500);
    showToast(`${doc.name} har laddats ner`);
  }

  function runSearch(direction = 1) {
    const query = elements.find.value;
    searchMatches = [];
    searchIndex = direction < 0 ? 0 : -1;
    if (!query) { elements.findResult.textContent = '0 träffar'; return; }
    const haystack = elements.caseSensitive.checked ? elements.editor.value : elements.editor.value.toLocaleLowerCase('sv');
    const needle = elements.caseSensitive.checked ? query : query.toLocaleLowerCase('sv');
    let index = 0;
    while ((index = haystack.indexOf(needle, index)) !== -1) {
      searchMatches.push(index);
      index += Math.max(needle.length, 1);
    }
    if (!searchMatches.length) { elements.findResult.textContent = '0 träffar'; return; }
    const caret = elements.editor.selectionStart;
    if (direction > 0) searchIndex = searchMatches.findIndex((pos) => pos >= caret);
    else searchIndex = searchMatches.map((pos) => pos < caret).lastIndexOf(true);
    if (searchIndex < 0) searchIndex = direction > 0 ? 0 : searchMatches.length - 1;
    selectMatch(searchIndex);
  }

  function selectMatch(index) {
    if (!searchMatches.length) return;
    searchIndex = (index + searchMatches.length) % searchMatches.length;
    const start = searchMatches[searchIndex];
    elements.editor.focus();
    elements.editor.setSelectionRange(start, start + elements.find.value.length);
    elements.findResult.textContent = `${searchIndex + 1}/${searchMatches.length}`;
    updateStats();
  }

  function replaceCurrent() {
    if (!searchMatches.length) return;
    const start = elements.editor.selectionStart;
    const end = elements.editor.selectionEnd;
    const same = (a, b) => (elements.caseSensitive.checked ? a === b : a.toLocaleLowerCase('sv') === b.toLocaleLowerCase('sv'));
    // Ersätt bara om en träff verkligen är markerad.
    if (!same(elements.editor.value.slice(start, end), elements.find.value)) { runSearch(); return; }
    replaceRange(elements.replace.value, start, end);
    syncActiveDocument();
    runSearch();
  }

  function replaceAll() {
    const query = elements.find.value;
    if (!query) return;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const flags = elements.caseSensitive.checked ? 'g' : 'gi';
    const count = (elements.editor.value.match(new RegExp(escaped, flags)) || []).length;
    if (!count) { showToast('0 träffar'); return; }
    replaceRange(elements.editor.value.replace(new RegExp(escaped, flags), () => elements.replace.value), 0, elements.editor.value.length);
    syncActiveDocument();
    runSearch();
    showToast(`${count} träffar ersattes`);
  }

  function applySettings() {
    document.documentElement.style.setProperty('--editor-size', `${settings.fontSize}px`);
    document.documentElement.style.setProperty('--tab-size', settings.tabSize);
    elements.fontSize.value = settings.fontSize;
    elements.fontSizeValue.value = `${settings.fontSize} px`;
    elements.tabSize.value = settings.tabSize;
    elements.autoIndent.checked = settings.autoIndent;
    elements.autoPairs.checked = settings.autoPairs;
    elements.spellcheck.checked = settings.spellcheck;
    elements.editor.classList.toggle('wrap', settings.wrap);
    elements.wrapToggle.textContent = `Radbrytning: ${settings.wrap ? 'på' : 'av'}`;
    applySpellcheck();
  }

  function applySpellcheck() {
    elements.editor.spellcheck = settings.spellcheck && elements.language.value === 'plain';
  }

  function saveSettings() {
    settings = {
      ...settings, fontSize: Number(elements.fontSize.value), tabSize: Number(elements.tabSize.value),
      autoIndent: elements.autoIndent.checked, autoPairs: elements.autoPairs.checked, spellcheck: elements.spellcheck.checked
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    applySettings();
  }

  elements.editor.addEventListener('input', syncActiveDocument);
  elements.editor.addEventListener('keydown', handleEditorKeydown);
  elements.editor.addEventListener('scroll', () => { elements.lines.scrollTop = elements.editor.scrollTop; });
  ['click', 'keyup', 'select'].forEach((name) => elements.editor.addEventListener(name, updateStats));
  elements.filename.addEventListener('input', syncActiveDocument);
  elements.filename.addEventListener('change', () => { elements.language.value = extensionLanguage(elements.filename.value); syncActiveDocument(); applySpellcheck(); });
  elements.language.addEventListener('change', () => { syncActiveDocument(); applySpellcheck(); });

  elements.list.addEventListener('click', (event) => {
    const deleteButton = event.target.closest('[data-delete]');
    if (deleteButton) {
      event.stopPropagation();
      if (state.documents.length === 1) { showToast('Minst ett dokument måste finnas'); return; }
      const id = deleteButton.dataset.delete;
      const doc = state.documents.find((item) => item.id === id);
      if (!confirm(`Ta bort “${doc.name}” från lokal lagring?`)) return;
      state.documents = state.documents.filter((item) => item.id !== id);
      if (state.activeId === id) state.activeId = state.documents[0].id;
      persist(true); renderDocuments(); loadActiveDocument();
      return;
    }
    const item = event.target.closest('[data-id]');
    if (item) { state.activeId = item.dataset.id; persist(true); renderDocuments(); loadActiveDocument(); }
  });

  const openFiles = async (files) => {
    for (const file of files) createDocument(file.name, await file.text(), extensionLanguage(file.name));
    showToast(`${files.length} fil${files.length === 1 ? '' : 'er'} öppnad${files.length === 1 ? '' : 'e'}`);
  };
  elements.fileInput.addEventListener('change', () => { openFiles([...elements.fileInput.files]); elements.fileInput.value = ''; });
  $('#openButton').addEventListener('click', () => elements.fileInput.click());
  $('#saveButton').addEventListener('click', downloadActive);
  $('#newButton').addEventListener('click', () => createDocument());
  $('#addDocumentButton').addEventListener('click', () => createDocument());
  $('#sidebarToggle').addEventListener('click', () => {
    if (matchMedia('(max-width: 720px)').matches) elements.workspace.classList.toggle('mobile-sidebar');
    else elements.workspace.classList.toggle('sidebar-hidden');
  });

  const showFind = () => { elements.findPanel.hidden = false; elements.find.focus(); elements.find.select(); };
  $('#findButton').addEventListener('click', showFind);
  $('#closeFind').addEventListener('click', () => { elements.findPanel.hidden = true; elements.editor.focus(); });
  elements.find.addEventListener('input', () => runSearch());
  elements.caseSensitive.addEventListener('change', () => runSearch());
  $('#findNext').addEventListener('click', () => selectMatch(searchIndex + 1));
  $('#findPrevious').addEventListener('click', () => selectMatch(searchIndex - 1));
  $('#replaceOne').addEventListener('click', replaceCurrent);
  $('#replaceAll').addEventListener('click', replaceAll);
  elements.find.addEventListener('keydown', (event) => { if (event.key === 'Enter') selectMatch(searchIndex + (event.shiftKey ? -1 : 1)); if (event.key === 'Escape') $('#closeFind').click(); });

  $('#settingsButton').addEventListener('click', () => elements.settings.showModal());
  $('#shareButton').addEventListener('click', () => { if (hasServer) elements.shareDialog.showModal(); else shareCopy(); });
  $('#serverFilesButton').addEventListener('click', () => {
    elements.serverFilesDialog.showModal();
    if (serverFiles.key) connectServerFiles(); else setTimeout(() => elements.serverAdminKey.focus(), 0);
  });
  $('#closeServerFiles').addEventListener('click', () => elements.serverFilesDialog.close());
  $('#connectServerFiles').addEventListener('click', connectServerFiles);
  elements.serverAdminKey.addEventListener('keydown', (event) => { if (event.key === 'Enter') connectServerFiles(); });
  $('#lockServerFiles').addEventListener('click', lockServerFiles);
  $('#serverFilesRefresh').addEventListener('click', () => browseServerPath(serverFiles.currentPath));
  $('#serverFilesUp').addEventListener('click', () => browseServerPath(serverFiles.parent));
  elements.driveButtons.addEventListener('click', (event) => {
    const button = event.target.closest('[data-drive]');
    if (button) browseServerPath(decodeURIComponent(button.dataset.drive));
  });
  elements.serverFileList.addEventListener('dblclick', (event) => {
    const item = event.target.closest('[data-path]');
    if (!item) return;
    const itemPath = decodeURIComponent(item.dataset.path);
    if (item.dataset.directory === 'true') browseServerPath(itemPath); else openServerFile(itemPath);
  });
  elements.serverFileList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-download]');
    if (button) { event.stopPropagation(); downloadServerFile(decodeURIComponent(button.dataset.download)); }
  });
  elements.saveServerFileButton.addEventListener('click', saveServerFile);
  elements.collaborationStatus.addEventListener('click', () => $('#shareButton').click());
  $('#closeShare').addEventListener('click', () => elements.shareDialog.close());
  $('#createRoomButton').addEventListener('click', createRoom);
  $('#copyShareButton').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(elements.shareUrl.value); showToast('Länken kopierades'); }
    catch { elements.shareUrl.select(); document.execCommand('copy'); showToast('Länken kopierades'); }
  });
  $('#leaveRoomButton').addEventListener('click', leaveRoom);
  [elements.fontSize, elements.tabSize, elements.autoIndent, elements.autoPairs, elements.spellcheck].forEach((input) => input.addEventListener('input', saveSettings));
  $('#clearDataButton').addEventListener('click', () => {
    if (!confirm('Radera alla lokalt sparade RawPad-dokument? Detta kan inte ångras.')) return;
    localStorage.removeItem(STORAGE_KEY);
    state = { activeId: null, documents: [] };
    createDocument('anteckning.txt', '');
    elements.settings.close();
    showToast('Lokala dokument raderades');
  });
  elements.wrapToggle.addEventListener('click', () => {
    settings.wrap = !settings.wrap;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    applySettings();
  });

  function goToLine() {
    const rows = elements.editor.value.split('\n');
    const wanted = Number.parseInt(prompt(`Gå till rad (1–${rows.length})`) || '', 10);
    if (!wanted) return;
    const row = Math.max(1, Math.min(rows.length, wanted));
    const start = rows.slice(0, row - 1).reduce((sum, line) => sum + line.length + 1, 0);
    elements.editor.focus(); elements.editor.setSelectionRange(start, start);
    const lineHeight = Number.parseFloat(getComputedStyle(elements.editor).lineHeight) || 22;
    elements.editor.scrollTop = Math.max(0, (row - 4) * lineHeight); updateStats();
  }
  elements.position.style.cursor = 'pointer';
  elements.position.title = 'Gå till rad (Ctrl+G)';
  elements.position.addEventListener('click', goToLine);

  // Utan server: länken bär själv en kopia av texten efter #, som webbläsaren aldrig skickar vidare.
  const toText = (bytes) => { let out = ''; bytes.forEach((byte) => { out += String.fromCharCode(byte); }); return btoa(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  async function pack(value) {
    const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return toText(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  async function unpack(text) {
    const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const parts = []; let size = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 2e6) throw new Error('för stor'); parts.push(value); }
    return JSON.parse(await new Blob(parts).text());
  }
  async function shareCopy() {
    const doc = activeDoc(); if (!doc) return;
    const url = `${location.origin}${location.pathname}#text=${await pack({ n: doc.name, t: doc.content })}`;
    if (url.length > 16000) { showToast('Texten är för lång för en länk – spara filen och skicka den'); return; }
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: doc.name, url }); } catch { /* avbruten */ } return; }
    try { await navigator.clipboard.writeText(url); showToast('Länk kopierad. Den innehåller en kopia av texten.'); } catch { prompt('Kopiera länken', url); }
  }
  async function openSharedCopy() {
    const match = /^#text=([\w-]+)$/.exec(location.hash); if (!match) return;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const data = await unpack(match[1]); if (typeof data.t !== 'string') throw new Error();
      const name = String(data.n || 'delad.txt').slice(0, 80);
      if (confirm(`Öppna den delade texten “${name}”?`)) createDocument(name, data.t);
    } catch { showToast('Länken gick inte att öppna'); }
  }
  async function detectServer() {
    try { const response = await fetch('api/files/roots'); hasServer = (response.headers.get('content-type') || '').includes('json'); } catch { hasServer = false; }
    $('#serverFilesButton').hidden = !hasServer;
  }

  document.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 's') { event.preventDefault(); if (activeDoc()?.serverPath) saveServerFile(); else downloadActive(); }
    if (key === 'o') { event.preventDefault(); elements.fileInput.click(); }
    if (key === 'n') { event.preventDefault(); createDocument(); }
    if (key === 'f') { event.preventDefault(); showFind(); }
    if (key === 'g') { event.preventDefault(); goToLine(); }
  });
  window.addEventListener('beforeunload', () => persist(true));
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => { event.preventDefault(); if (event.dataTransfer.files.length) openFiles([...event.dataTransfer.files]); });

  if (!state.documents.length) createDocument('välkommen.md', `# XHU RawPad\n\nRen text. Inga dolda format.\n\n- Skriv anteckningar eller kod\n- Tryck Tab för indragning\n- Dra in textfiler för att öppna dem\n- Ctrl+S laddar ner aktuell fil\n- Allt autosparas lokalt i webbläsaren\n` , 'markdown');
  else { renderDocuments(); loadActiveDocument(); }
  applySettings();

  detectServer();
  openSharedCopy();
  window.addEventListener('hashchange', openSharedCopy);
  const initialRoom = new URLSearchParams(location.search).get('room');
  if (initialRoom && /^[a-f0-9]{32}$/.test(initialRoom)) connectRoom(initialRoom);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
