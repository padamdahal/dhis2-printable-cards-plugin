(function () {
  'use strict';

  const LOCAL_ME_URL = '../../../../api/me.json?fields=id,username,displayName,authorities,userRoles[id,name,authorities]';
  const LOCAL_DATASTORE_BASE = '../../../../api/dataStore/';
  const NAMESPACE_PATTERN = /^[A-Za-z0-9._-]+$/;

  let authMode = 'basic'; // 'basic' | 'token'
  let remoteKeys = [];
  let localKeysSet = new Set();
  let lastConnection = null;
  let isBusy = false;

  // DOM references
  const gateLoading = document.getElementById('gate-loading');
  const gateDenied = document.getElementById('gate-denied');
  const deniedReason = document.getElementById('denied-reason');
  const adminWorkspace = document.getElementById('admin-workspace');
  const adminUserLabel = document.getElementById('admin-user-label');
  const targetNamespaceLabel = document.getElementById('target-namespace-label');
  const hostOriginEl = document.getElementById('host-origin');

  const sourceForm = document.getElementById('source-form');
  const sourceUrlInput = document.getElementById('source-url');
  const namespaceInput = document.getElementById('namespace');
  const modeBasicBtn = document.getElementById('mode-basic');
  const modeTokenBtn = document.getElementById('mode-token');
  const groupUsername = document.getElementById('group-username');
  const groupPassword = document.getElementById('group-password');
  const groupToken = document.getElementById('group-token');
  const usernameInput = document.getElementById('source-username');
  const passwordInput = document.getElementById('source-password');
  const tokenInput = document.getElementById('source-token');
  const fetchKeysBtn = document.getElementById('btn-fetch-keys');
  const clearCredsBtn = document.getElementById('btn-clear-creds');
  const statusBanner = document.getElementById('status-banner');

  const keysSection = document.getElementById('keys-section');
  const keysSummary = document.getElementById('keys-summary');
  const selectionCount = document.getElementById('selection-count');
  const keysTbody = document.getElementById('keys-tbody');
  const selectAllBtn = document.getElementById('btn-select-all');
  const deselectAllBtn = document.getElementById('btn-deselect-all');
  const pullSelectedBtn = document.getElementById('btn-pull-selected');

  const logSection = document.getElementById('log-section');
  const syncLog = document.getElementById('sync-log');

  if (hostOriginEl) {
    hostOriginEl.textContent = window.location.origin;
  }

  function hasAdminAccess(me) {
    if (!me || typeof me !== 'object') return false;

    const directAuthorities = Array.isArray(me.authorities) ? me.authorities : [];
    if (directAuthorities.includes('ALL')) return true;

    const roles = Array.isArray(me.userRoles) ? me.userRoles : [];
    for (let i = 0; i < roles.length; i++) {
      const role = roles[i] || {};
      const roleAuths = Array.isArray(role.authorities) ? role.authorities : [];
      if (roleAuths.includes('ALL')) return true;
      if (typeof role.name === 'string' && /\b(super\s*user|admin(istrator)?)\b/i.test(role.name)) {
        return true;
      }
    }
    return false;
  }

  async function verifyAdminSession() {
    try {
      const res = await fetch(LOCAL_ME_URL, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });

      if (!res.ok) {
        showDenied('Unable to verify an active DHIS2 administrator session (HTTP ' + res.status + '). Open this page while signed in to DHIS2 as an administrator.');
        return;
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showDenied('No DHIS2 session detected. This page must be accessed inside a DHIS2 instance by an administrator.');
        return;
      }

      const me = await res.json();
      if (!hasAdminAccess(me)) {
        const who = me.username || me.displayName || 'Current user';
        showDenied(who + ' does not have a DHIS2 administrator role (ALL / Admin). Access to datastore sync is restricted.');
        return;
      }

      const displayLabel = me.displayName
        ? me.displayName + (me.username ? ' (' + me.username + ')' : '')
        : (me.username || 'Administrator');
      adminUserLabel.textContent = 'Signed in as ' + displayLabel;

      gateLoading.classList.add('hidden');
      gateDenied.classList.add('hidden');
      adminWorkspace.classList.remove('hidden');
    } catch (err) {
      showDenied('Could not verify your DHIS2 administrator session. Ensure you are signed in to DHIS2.');
    }
  }

  function showDenied(message) {
    gateLoading.classList.add('hidden');
    adminWorkspace.classList.add('hidden');
    deniedReason.textContent = message;
    gateDenied.classList.remove('hidden');
  }

  function setStatus(message, level) {
    if (!message) {
      statusBanner.className = 'alert hidden';
      statusBanner.textContent = '';
      return;
    }
    statusBanner.className = 'alert' + (level ? ' ' + level : '');
    statusBanner.textContent = message;
  }

  function appendLog(message, level) {
    logSection.classList.remove('hidden');
    const li = document.createElement('li');
    const time = new Date().toLocaleTimeString([], { hour12: false });
    li.textContent = '[' + time + '] ' + message;
    if (level) li.className = level;
    syncLog.appendChild(li);
    syncLog.scrollTop = syncLog.scrollHeight;
  }

  function setAuthMode(mode) {
    authMode = mode === 'token' ? 'token' : 'basic';
    const isBasic = authMode === 'basic';

    modeBasicBtn.setAttribute('aria-pressed', String(isBasic));
    modeTokenBtn.setAttribute('aria-pressed', String(!isBasic));

    groupUsername.classList.toggle('hidden', !isBasic);
    groupPassword.classList.toggle('hidden', !isBasic);
    groupToken.classList.toggle('hidden', isBasic);

    usernameInput.required = isBasic;
    passwordInput.required = isBasic;
    tokenInput.required = !isBasic;
  }

  function encodeBasicAuth(username, password) {
    const raw = username + ':' + password;
    const bytes = new TextEncoder().encode(raw);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return 'Basic ' + btoa(binary);
  }

  function normalizeSourceBaseUrl(rawValue) {
    const trimmed = String(rawValue || '').trim();
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (e) {
      throw new Error('Enter a valid source DHIS2 URL starting with https:// or http://.');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Only https:// and http:// URLs are supported.');
    }

    let pathname = parsed.pathname.replace(/\/+$/, '');
    pathname = pathname.replace(/\/api(\/dataStore(\/.*)?)?$/i, '');

    return {
      baseUrl: parsed.origin + pathname,
      isInsecureHttp: parsed.protocol === 'http:'
    };
  }

  function buildRemoteHeaders(authHeader) {
    return {
      Accept: 'application/json',
      Authorization: authHeader
    };
  }

  function readConnectionInputs() {
    const urlInfo = normalizeSourceBaseUrl(sourceUrlInput.value);
    const namespace = String(namespaceInput.value || '').trim();

    if (!NAMESPACE_PATTERN.test(namespace)) {
      throw new Error('Datastore namespace may only contain letters, numbers, dots, underscores, and hyphens.');
    }

    let authHeader = '';
    if (authMode === 'basic') {
      const user = usernameInput.value.trim();
      const pass = passwordInput.value;
      if (!user || !pass) {
        throw new Error('Enter both username and password for the source DHIS2 server.');
      }
      authHeader = encodeBasicAuth(user, pass);
    } else {
      const token = tokenInput.value.trim();
      if (!token) {
        throw new Error('Enter a DHIS2 Personal Access Token.');
      }
      authHeader = 'ApiToken ' + token;
    }

    return {
      baseUrl: urlInfo.baseUrl,
      isInsecureHttp: urlInfo.isInsecureHttp,
      namespace: namespace,
      authHeader: authHeader
    };
  }

  async function fetchLocalNamespaceKeys(namespace) {
    const url = LOCAL_DATASTORE_BASE + encodeURIComponent(namespace);
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    });

    if (res.status === 404) {
      return [];
    }
    if (!res.ok) {
      throw new Error('Could not read local datastore namespace (HTTP ' + res.status + ').');
    }
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  }

  async function fetchRemoteNamespaceKeys(conn) {
    const url = conn.baseUrl + '/api/dataStore/' + encodeURIComponent(conn.namespace);
    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        headers: buildRemoteHeaders(conn.authHeader)
      });
    } catch (networkErr) {
      throw new Error(
        'Network or CORS error contacting ' + conn.baseUrl +
        '. Confirm the URL is reachable and add ' + window.location.origin +
        ' to the source DHIS2 server CORS Whitelist.'
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error('Authentication failed on the source DHIS2 server (HTTP ' + res.status + '). Check your credentials and datastore permissions.');
    }
    if (res.status === 404) {
      throw new Error('Namespace "' + conn.namespace + '" was not found on the source DHIS2 server.');
    }
    if (!res.ok) {
      throw new Error('Source DHIS2 server returned HTTP ' + res.status + ' while listing keys.');
    }

    const data = await res.json();
    if (!Array.isArray(data)) {
      throw new Error('Unexpected response format from source datastore endpoint.');
    }
    return data;
  }

  function updateSelectionSummary() {
    const checkboxes = keysTbody.querySelectorAll('input[type="checkbox"][data-key]');
    let checked = 0;
    checkboxes.forEach(function (cb) {
      if (cb.checked) checked++;
    });
    selectionCount.textContent = checked + ' of ' + checkboxes.length + ' keys selected';
    pullSelectedBtn.disabled = isBusy || checked === 0;
  }

  function setBusyState(busy) {
    isBusy = busy;
    fetchKeysBtn.disabled = busy;
    clearCredsBtn.disabled = busy;
    selectAllBtn.disabled = busy;
    deselectAllBtn.disabled = busy;
    updateSelectionSummary();
  }

  function renderKeysTable(keys, localSet) {
    keysTbody.textContent = '';

    if (!keys.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.className = 'status-text muted';
      td.textContent = 'No keys found in this namespace on the source DHIS2 server.';
      tr.appendChild(td);
      keysTbody.appendChild(tr);
      keysSection.classList.remove('hidden');
      updateSelectionSummary();
      return;
    }

    keys.forEach(function (keyName) {
      const existsLocally = localSet.has(keyName);
      const tr = document.createElement('tr');
      tr.dataset.key = keyName;

      // Checkbox cell
      const tdCheck = document.createElement('td');
      tdCheck.className = 'col-check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.dataset.key = keyName;
      cb.setAttribute('aria-label', 'Select key ' + keyName);
      cb.addEventListener('change', updateSelectionSummary);
      tdCheck.appendChild(cb);

      // Key cell
      const tdKey = document.createElement('td');
      tdKey.className = 'mono';
      tdKey.textContent = keyName;

      // Local Status cell
      const tdLocal = document.createElement('td');
      tdLocal.textContent = existsLocally ? 'Exists locally' : 'Not present locally';

      // Sync Action cell
      const tdAction = document.createElement('td');
      tdAction.className = 'status-text ' + (existsLocally ? 'warn' : 'ok');
      tdAction.textContent = existsLocally ? 'Overwrite (PUT)' : 'Create (POST)';

      // Result cell
      const tdResult = document.createElement('td');
      tdResult.className = 'status-text muted';
      tdResult.dataset.role = 'result';
      tdResult.textContent = 'Ready';

      tr.appendChild(tdCheck);
      tr.appendChild(tdKey);
      tr.appendChild(tdLocal);
      tr.appendChild(tdAction);
      tr.appendChild(tdResult);
      keysTbody.appendChild(tr);
    });

    keysSection.classList.remove('hidden');
    updateSelectionSummary();
  }

  function setRowResult(keyName, text, level) {
    const rows = keysTbody.querySelectorAll('tr');
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].dataset.key === keyName) {
        const cell = rows[i].querySelector('[data-role="result"]');
        if (cell) {
          cell.textContent = text;
          cell.className = 'status-text ' + (level || 'muted');
        }
        break;
      }
    }
  }

  async function saveKeyToLocalDatastore(namespace, keyName, payload, existsLocally) {
    const url = LOCAL_DATASTORE_BASE + encodeURIComponent(namespace) + '/' + encodeURIComponent(keyName);
    const body = JSON.stringify(payload);
    const primaryMethod = existsLocally ? 'PUT' : 'POST';

    let res = await fetch(url, {
      method: primaryMethod,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: body
    });

    // If key already existed despite earlier check, retry with PUT
    if (primaryMethod === 'POST' && res.status === 409) {
      res = await fetch(url, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: body
      });
      if (!res.ok) {
        throw new Error('Local PUT failed (HTTP ' + res.status + ')');
      }
      return 'Updated';
    }

    if (!res.ok) {
      throw new Error('Local ' + primaryMethod + ' failed (HTTP ' + res.status + ')');
    }

    return primaryMethod === 'POST' ? 'Created' : 'Updated';
  }

  async function handleFetchKeys(event) {
    event.preventDefault();
    if (isBusy) return;

    let conn;
    try {
      conn = readConnectionInputs();
    } catch (validationErr) {
      setStatus(validationErr.message, 'error');
      return;
    }

    setBusyState(true);
    setStatus(
      conn.isInsecureHttp
        ? 'Connecting over unencrypted HTTP — prefer HTTPS when transmitting credentials...'
        : 'Fetching datastore keys from remote DHIS2 server...',
      conn.isInsecureHttp ? 'warn' : ''
    );

    try {
      const results = await Promise.all([
        fetchRemoteNamespaceKeys(conn),
        fetchLocalNamespaceKeys(conn.namespace)
      ]);

      remoteKeys = results[0].slice().sort();
      localKeysSet = new Set(results[1]);
      lastConnection = conn;

      keysSummary.textContent =
        remoteKeys.length + ' remote key' + (remoteKeys.length === 1 ? '' : 's') +
        ' in "' + conn.namespace + '" (' + localKeysSet.size + ' currently on this server)';

      renderKeysTable(remoteKeys, localKeysSet);
      setStatus(
        'Loaded ' + remoteKeys.length + ' key' + (remoteKeys.length === 1 ? '' : 's') +
        ' from ' + conn.baseUrl + ' (namespace: ' + conn.namespace + ').' +
        (conn.isInsecureHttp ? ' Warning: source connection is using HTTP rather than HTTPS.' : ''),
        conn.isInsecureHttp ? 'warn' : 'ok'
      );
      appendLog('Connected to ' + conn.baseUrl + ' — found ' + remoteKeys.length + ' keys in "' + conn.namespace + '".', 'ok');
    } catch (err) {
      setStatus(err.message || 'Failed to load remote datastore keys.', 'error');
      appendLog('Fetch failed: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setBusyState(false);
    }
  }

  async function handlePullSelected() {
    if (isBusy || !lastConnection) return;

    const selected = [];
    keysTbody.querySelectorAll('input[type="checkbox"][data-key]:checked').forEach(function (cb) {
      selected.push(cb.dataset.key);
    });

    if (!selected.length) return;

    // Re-read credentials in case the admin cleared or updated them since fetching keys
    let conn;
    try {
      conn = readConnectionInputs();
    } catch (validationErr) {
      setStatus(validationErr.message, 'error');
      return;
    }

    if (conn.baseUrl !== lastConnection.baseUrl || conn.namespace !== lastConnection.namespace) {
      setStatus('Source URL or namespace changed. Click "Fetch Remote Configs" again before pulling.', 'warn');
      return;
    }

    setBusyState(true);
    setStatus('Pulling ' + selected.length + ' configuration' + (selected.length === 1 ? '' : 's') + '...', '');

    let succeeded = 0;
    let failed = 0;

    for (let i = 0; i < selected.length; i++) {
      const keyName = selected[i];
      setRowResult(keyName, 'Pulling...', 'muted');

      try {
        const remoteKeyUrl =
          conn.baseUrl +
          '/api/dataStore/' +
          encodeURIComponent(conn.namespace) +
          '/' +
          encodeURIComponent(keyName);

        const remoteRes = await fetch(remoteKeyUrl, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          headers: buildRemoteHeaders(conn.authHeader)
        });

        if (!remoteRes.ok) {
          throw new Error('Remote GET failed (HTTP ' + remoteRes.status + ')');
        }

        const payload = await remoteRes.json();
        const outcome = await saveKeyToLocalDatastore(
          conn.namespace,
          keyName,
          payload,
          localKeysSet.has(keyName)
        );

        localKeysSet.add(keyName);
        setRowResult(keyName, outcome, 'ok');
        appendLog(outcome + ' "' + keyName + '" in local namespace "' + conn.namespace + '".', 'ok');
        succeeded++;
      } catch (err) {
        const msg = err && err.message ? err.message : 'Sync failed';
        setRowResult(keyName, 'Failed: ' + msg, 'error');
        appendLog('Failed "' + keyName + '": ' + msg, 'error');
        failed++;
      }
    }

    if (failed === 0) {
      setStatus(
        'Successfully pulled ' + succeeded + ' datastore configuration' + (succeeded === 1 ? '' : 's') +
        ' into "' + conn.namespace + '".',
        'ok'
      );
    } else {
      setStatus(
        'Completed with ' + succeeded + ' succeeded and ' + failed + ' failed. Review the table and log below.',
        'warn'
      );
    }

    setBusyState(false);
  }

  function handleClearCredentials() {
    usernameInput.value = '';
    passwordInput.value = '';
    tokenInput.value = '';
    lastConnection = null;
    setStatus('Credentials cleared from form.', '');
  }

  // Event listeners
  modeBasicBtn.addEventListener('click', function () { setAuthMode('basic'); });
  modeTokenBtn.addEventListener('click', function () { setAuthMode('token'); });
  namespaceInput.addEventListener('input', function () {
    const ns = namespaceInput.value.trim() || 'cardDesigner';
    if (targetNamespaceLabel) {
      targetNamespaceLabel.textContent = '/api/dataStore/' + ns;
    }
  });
  sourceForm.addEventListener('submit', handleFetchKeys);
  clearCredsBtn.addEventListener('click', handleClearCredentials);
  pullSelectedBtn.addEventListener('click', handlePullSelected);

  selectAllBtn.addEventListener('click', function () {
    keysTbody.querySelectorAll('input[type="checkbox"][data-key]').forEach(function (cb) {
      cb.checked = true;
    });
    updateSelectionSummary();
  });

  deselectAllBtn.addEventListener('click', function () {
    keysTbody.querySelectorAll('input[type="checkbox"][data-key]').forEach(function (cb) {
      cb.checked = false;
    });
    updateSelectionSummary();
  });

  // Boot: verify DHIS2 administrator session
  verifyAdminSession();
})();
