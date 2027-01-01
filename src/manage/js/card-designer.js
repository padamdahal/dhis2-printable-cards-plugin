(function () {
  'use strict';

  const ME_URL = '../../../../api/me.json?fields=id,username,displayName,firstName,surname,phoneNumber,email,jobTitle,authorities,userRoles[id,name,authorities],organisationUnits[id,name,shortName,displayName]';
  const DATASTORE_BASE = '../../../../api/dataStore/cardDesigner';
  const PROGRAMS_URL = '../../../../api/programs.json?filter=programType:eq:WITH_REGISTRATION&paging=false&fields=id,displayName,programTrackedEntityAttributes[trackedEntityAttribute[id,displayName,valueType,optionSet[id,displayName]]],programStages[id,displayName,programStageDataElements[dataElement[id,displayName,valueType,optionSet[id,displayName]]]]';
  const KEY_PATTERN = /^[A-Za-z0-9._-]+$/;

  // ── Application State ───────────────────────────────────────────────────────
  let currentUser = null;
  let datastoreKeys = [];
  let programs = [];
  let selectedProgram = null;
  let cardDraft = null;
  let originalKey = null; // null if brand new unsaved card
  let activeSectionIndex = 0;
  let activeSlot = 'htmlBody'; // htmlBody | htmlHeader | htmlFooter
  let editorMode = 'visual';   // visual | html | preview
  let previewMode = 'sample';  // sample | enrollment
  let loadedEnrollment = null; // { enrollmentData, explicitEvent, orgUnit, optionSetCollection }
  let isDirty = false;
  let savedRange = null;
  let pendingImportArray = null;

  // ── DOM References ──────────────────────────────────────────────────────────
  const gateLoading = document.getElementById('gate-loading');
  const gateDenied = document.getElementById('gate-denied');
  const deniedReason = document.getElementById('denied-reason');
  const studioWorkspace = document.getElementById('studio-workspace');
  const adminUserLabel = document.getElementById('admin-user-label');
  const saveStateLabel = document.getElementById('save-state-label');
  const btnOpenImport = document.getElementById('btn-open-import');
  const btnSaveCard = document.getElementById('btn-save-card');

  const statusBanner = document.getElementById('status-banner');
  const statusBannerText = document.getElementById('status-banner-text');
  const btnDismissBanner = document.getElementById('btn-dismiss-banner');
  const deleteConfirmBar = document.getElementById('delete-confirm-bar');
  const deleteConfirmText = document.getElementById('delete-confirm-text');
  const btnConfirmDelete = document.getElementById('btn-confirm-delete');
  const btnCancelDelete = document.getElementById('btn-cancel-delete');

  // Left Rail
  const cardCountLabel = document.getElementById('card-count-label');
  const cardSelector = document.getElementById('card-selector');
  const btnReloadCards = document.getElementById('btn-reload-cards');
  const btnNewCard = document.getElementById('btn-new-card');
  const btnStarterCard = document.getElementById('btn-starter-card');
  const btnDuplicateCard = document.getElementById('btn-duplicate-card');
  const btnDeleteCard = document.getElementById('btn-delete-card');

  const cardOriginLabel = document.getElementById('card-origin-label');
  const cardKeyInput = document.getElementById('card-key-input');
  const cardNameInput = document.getElementById('card-name-input');
  const accessAtGroup = document.getElementById('access-at-group');
  const cardPathInput = document.getElementById('card-path-input');

  const btnAddSection = document.getElementById('btn-add-section');
  const sectionsList = document.getElementById('sections-list');
  const sectionTitleInput = document.getElementById('section-title-input');
  const sectionTypeSelect = document.getElementById('section-type-select');
  const sectionModeSelect = document.getElementById('section-mode-select');
  const sectionStageInput = document.getElementById('section-stage-input');
  const programStagesDatalist = document.getElementById('program-stages-datalist');

  const optionSetCountLabel = document.getElementById('optionset-count-label');
  const optionSetsList = document.getElementById('optionsets-list');
  const optFieldUidInput = document.getElementById('opt-field-uid');
  const optSetUidInput = document.getElementById('opt-set-uid');
  const btnAddOptionSet = document.getElementById('btn-add-optionset');

  // Center Stage
  const modeVisualBtn = document.getElementById('mode-visual-btn');
  const modeHtmlBtn = document.getElementById('mode-html-btn');
  const modePreviewBtn = document.getElementById('mode-preview-btn');
  const slotTabs = document.getElementById('slot-tabs');

  const viewVisual = document.getElementById('view-visual');
  const viewHtml = document.getElementById('view-html');
  const viewPreview = document.getElementById('view-preview');

  const tbBlockFormat = document.getElementById('tb-block-format');
  const tbForeColor = document.getElementById('tb-forecolor');
  const tbHiliteColor = document.getElementById('tb-hilitecolor');
  const btnToggleTablePopover = document.getElementById('btn-toggle-table-popover');
  const tablePopover = document.getElementById('table-popover');
  const tblRowsInput = document.getElementById('tbl-rows');
  const tblColsInput = document.getElementById('tbl-cols');
  const tblHeaderInput = document.getElementById('tbl-header');
  const tblBorderedInput = document.getElementById('tbl-bordered');
  const btnInsertTableConfirm = document.getElementById('btn-insert-table-confirm');
  const btnInsertTableCancel = document.getElementById('btn-insert-table-cancel');
  const btnTblAddRow = document.getElementById('btn-tbl-add-row');
  const btnTblDelRow = document.getElementById('btn-tbl-del-row');
  const btnTblAddCol = document.getElementById('btn-tbl-add-col');
  const btnTblDelCol = document.getElementById('btn-tbl-del-col');
  const btnTblBorder = document.getElementById('btn-tbl-border');
  const visualCanvas = document.getElementById('visual-canvas');

  const htmlSlotLabel = document.getElementById('html-slot-label');
  const btnFormatHtml = document.getElementById('btn-format-html');
  const htmlEditor = document.getElementById('html-editor');

  const previewModeSampleBtn = document.getElementById('preview-mode-sample');
  const previewModeEnrollmentBtn = document.getElementById('preview-mode-enrollment');
  const btnRefreshPreview = document.getElementById('btn-refresh-preview');
  const btnPrintPreview = document.getElementById('btn-print-preview');
  const previewEnrollmentBar = document.getElementById('preview-enrollment-bar');
  const previewEnrollmentIdInput = document.getElementById('preview-enrollment-id');
  const previewEventIdInput = document.getElementById('preview-event-id');
  const btnLoadEnrollment = document.getElementById('btn-load-enrollment');
  const previewEnrollmentStatus = document.getElementById('preview-enrollment-status');
  const previewFrame = document.getElementById('preview-frame');

  // Right Inspector
  const tabFields = document.getElementById('tab-fields');
  const tabSystem = document.getElementById('tab-system');
  const tabBlocks = document.getElementById('tab-blocks');
  const inspectorFields = document.getElementById('inspector-fields');
  const inspectorSystem = document.getElementById('inspector-system');
  const inspectorBlocks = document.getElementById('inspector-blocks');

  const programSelect = document.getElementById('program-select');
  const fieldSearchInput = document.getElementById('field-search-input');
  const fieldPropSelect = document.getElementById('field-prop-select');
  const attrCount = document.getElementById('attr-count');
  const attributesList = document.getElementById('attributes-list');
  const deCount = document.getElementById('de-count');
  const stageFilterSelect = document.getElementById('stage-filter-select');
  const dataElementsList = document.getElementById('dataelements-list');

  const systemEventList = document.getElementById('system-event-list');
  const systemUserList = document.getElementById('system-user-list');
  const systemOuList = document.getElementById('system-ou-list');

  const btnInsertQr = document.getElementById('btn-insert-qr');
  const btnInsertGrowth = document.getElementById('btn-insert-growth');
  const repeatStageSelect = document.getElementById('repeat-stage-select');
  const btnInsertRepeat = document.getElementById('btn-insert-repeat');
  const suffixKeyInput = document.getElementById('suffix-key-input');
  const suffixTextInput = document.getElementById('suffix-text-input');
  const btnInsertSuffix = document.getElementById('btn-insert-suffix');

  // JSON Modal
  const jsonModalBackdrop = document.getElementById('json-modal-backdrop');
  const btnCloseJsonModal = document.getElementById('btn-close-json-modal');
  const btnCloseJsonModal2 = document.getElementById('btn-close-json-modal-2');
  const btnDownloadJson = document.getElementById('btn-download-json');
  const btnCopyJson = document.getElementById('btn-copy-json');
  const jsonFileInput = document.getElementById('json-file-input');
  const importArrayPicker = document.getElementById('import-array-picker');
  const importArraySelect = document.getElementById('import-array-select');
  const btnLoadSelectedImport = document.getElementById('btn-load-selected-import');
  const jsonModalTextarea = document.getElementById('json-modal-textarea');
  const jsonModalFeedback = document.getElementById('json-modal-feedback');
  const btnApplyImportJson = document.getElementById('btn-apply-import-json');

  // ── Utilities & Sanitization ────────────────────────────────────────────────
  function hasAdminAccess(me) {
    if (!me || typeof me !== 'object') return false;
    const direct = Array.isArray(me.authorities) ? me.authorities : [];
    if (direct.includes('ALL')) return true;
    const roles = Array.isArray(me.userRoles) ? me.userRoles : [];
    for (let i = 0; i < roles.length; i++) {
      const r = roles[i] || {};
      if (Array.isArray(r.authorities) && r.authorities.includes('ALL')) return true;
      if (typeof r.name === 'string' && /\b(super\s*user|admin(istrator)?)\b/i.test(r.name)) return true;
    }
    return false;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Removes active scripts and inline event handlers when loading template HTML
   * into the admin editor or preview frame while preserving tables, inline CSS,
   * data-repeat, data-stage, and placeholder tokens.
   */
  function stripUnsafeHtml(html) {
    if (!html) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString('<body>' + String(html) + '</body>', 'text/html');
    const blockedTags = doc.body.querySelectorAll('script, iframe, object, embed, link[rel="import"], base');
    blockedTags.forEach(function (el) { el.remove(); });
    doc.body.querySelectorAll('*').forEach(function (el) {
      const attrs = Array.from(el.attributes);
      attrs.forEach(function (attr) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim().toLowerCase();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if ((name === 'href' || name === 'src') && val.startsWith('javascript:')) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return doc.body.innerHTML;
  }

  function showBanner(text, level) {
    statusBannerText.textContent = text;
    statusBanner.className = 'banner' + (level ? ' ' + level : '');
  }

  function hideBanner() {
    statusBanner.className = 'banner hidden';
    statusBannerText.textContent = '';
  }

  function markDirty(dirty) {
    isDirty = Boolean(dirty);
    saveStateLabel.textContent = isDirty ? 'Unsaved changes' : (originalKey ? 'Saved' : 'New draft');
    saveStateLabel.style.color = isDirty ? 'var(--warn)' : 'var(--ink-soft)';
  }

  function createBlankSection(index) {
    return {
      id: String(index + 1),
      type: 'single',
      title: 'Section ' + (index + 1),
      programStage: '',
      mode: 'history',
      htmlHeader: '',
      htmlBody: '<table class="bordered" width="100%" style="border-collapse:collapse;"><tbody><tr><th>Field</th><td>Value</td></tr></tbody></table>',
      htmlFooter: ''
    };
  }

  function createBlankCard() {
    return {
      id: '',
      name: 'New Patient Card',
      accessAt: ['everywhere', 'enrollment-dashboard'],
      path: '',
      optionSets: {},
      sections: [createBlankSection(0)]
    };
  }

  function createStarterTemplateCard() {
    return {
      id: 'starterTemplate',
      name: 'Starter Template',
      accessAt: ['everywhere', 'enrollment-dashboard'],
      path: '',
      optionSets: {},
      sections: [
        {
          id: '1',
          type: 'single',
          title: 'Starter Template',
          programStage: '',
          mode: 'history',
          htmlHeader: '',
          htmlBody:
            '<table style="border-collapse: collapse; width:100%; text-align: center;">\n' +
            '    <tbody>\n' +
            '        <tr>\n' +
            '            <td style="width: 12.8041%;"><img src="https://hmis.gov.np/assets/frontend/uploads/img/logo.png" width="120" style="width: 120px;"><br></td>\n' +
            '            <td style="width: 70.2945%;"><strong>नेपाल सरकार<br>स्वास्थ्य तथा खाध्य स्वच्छता मन्त्रालय<br>स्वास्थ्य सेवा विभाग<br>स्वास्थ्य व्यवस्थापन सूचना प्रणाली</strong><br></td>\n' +
            '            <td style="width: 16.7734%;">{QRCode}</td>\n' +
            '        </tr>\n' +
            '\n' +
            '        <tr>\n' +
            '            <td colspan="3"><strong style="font-size: 16px;">TITLE OF THE CARD</strong><br></td>\n' +
            '        </tr>\n' +
            '    </tbody>\n' +
            '</table>\n' +
            '<p></p>',
          htmlFooter: ''
        }
      ]
    };
  }

  function normalizeCardObject(raw, fallbackKey) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('Card JSON must be a JSON object.');
    }

    let accessAt = [];
    if (Array.isArray(raw.accessAt)) {
      accessAt = raw.accessAt.map(String);
    } else if (typeof raw.accessAt === 'string') {
      accessAt = raw.accessAt.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    }
    if (!accessAt.length) accessAt = ['everywhere', 'enrollment-dashboard'];

    const sections = Array.isArray(raw.sections) && raw.sections.length
      ? raw.sections.map(function (sec, idx) {
          return {
            id: sec && sec.id != null ? String(sec.id) : String(idx + 1),
            type: sec && sec.type === 'repeatable' ? 'repeatable' : 'single',
            title: sec && sec.title ? String(sec.title) : 'Section ' + (idx + 1),
            programStage: sec && sec.programStage ? String(sec.programStage) : '',
            mode: sec && sec.mode === 'today' ? 'today' : 'history',
            htmlHeader: sec && typeof sec.htmlHeader === 'string' ? sec.htmlHeader : '',
            htmlBody: sec && typeof sec.htmlBody === 'string' ? sec.htmlBody : '',
            htmlFooter: sec && typeof sec.htmlFooter === 'string' ? sec.htmlFooter : ''
          };
        })
      : [createBlankSection(0)];

    const optionSets = {};
    if (raw.optionSets && typeof raw.optionSets === 'object' && !Array.isArray(raw.optionSets)) {
      Object.keys(raw.optionSets).forEach(function (k) {
        if (raw.optionSets[k]) optionSets[String(k)] = String(raw.optionSets[k]);
      });
    }

    return {
      id: raw.id ? String(raw.id) : (fallbackKey || ''),
      name: raw.name ? String(raw.name) : (fallbackKey || 'Untitled Card'),
      accessAt: accessAt,
      path: raw.path ? String(raw.path) : '',
      optionSets: optionSets,
      sections: sections
    };
  }

  function serializeCardDraft() {
    syncActiveEditorToDraft();
    const out = {
      id: cardDraft.id.trim(),
      name: cardDraft.name.trim() || cardDraft.id.trim(),
      accessAt: cardDraft.accessAt.slice(),
      sections: cardDraft.sections.map(function (sec, idx) {
        const s = {
          id: String(idx + 1),
          type: sec.type || 'single',
          title: sec.title || 'Section ' + (idx + 1),
          programStage: sec.programStage || '',
          htmlHeader: sec.htmlHeader || '',
          htmlBody: sec.htmlBody || '',
          htmlFooter: sec.htmlFooter || ''
        };
        if (sec.mode && sec.mode !== 'history') {
          s.mode = sec.mode;
        }
        return s;
      }),
      optionSets: Object.assign({}, cardDraft.optionSets)
    };
    if (cardDraft.path && cardDraft.path.trim()) {
      out.path = cardDraft.path.trim();
    }
    return out;
  }

  // ── Admin Session Verification ──────────────────────────────────────────────
  async function boot() {
    let me = null;
    try {
      const res = await fetch(ME_URL, {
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
        showDenied('No DHIS2 session detected. Open the Visual Card Designer inside a DHIS2 instance as an administrator.');
        return;
      }

      me = await res.json();
    } catch (err) {
      showDenied('Could not verify your DHIS2 administrator session. Ensure you are signed in to DHIS2.');
      return;
    }

    if (!hasAdminAccess(me)) {
      const who = me.username || me.displayName || 'Current user';
      showDenied(who + ' does not have a DHIS2 administrator role (ALL / Admin). Access to the Visual Card Designer is restricted.');
      return;
    }

    currentUser = me;
    const displayLabel = me.displayName
      ? me.displayName + (me.username ? ' (' + me.username + ')' : '')
      : (me.username || 'Administrator');
    adminUserLabel.textContent = displayLabel;

    gateLoading.classList.add('hidden');
    gateDenied.classList.add('hidden');
    studioWorkspace.classList.remove('hidden');
    btnOpenImport.classList.remove('hidden');
    btnSaveCard.classList.remove('hidden');

    try {
      renderSystemTokens();
      await Promise.all([loadDatastoreList(), loadProgramsMetadata()]);

      if (datastoreKeys.length > 0) {
        await openCardFromDatastore(datastoreKeys[0]);
      } else {
        loadDraft(createStarterTemplateCard(), null, false);
        showBanner('No cards found in /api/dataStore/cardDesigner yet. Loaded Starter Template ready to customize and save.', '');
      }
    } catch (err) {
      loadDraft(createStarterTemplateCard(), null, false);
      showBanner('Loaded Starter Template. Some DHIS2 metadata failed to load: ' + (err && err.message ? err.message : 'Unknown error'), 'error');
    }
  }

  function showDenied(message) {
    gateLoading.classList.add('hidden');
    studioWorkspace.classList.add('hidden');
    deniedReason.textContent = message;
    gateDenied.classList.remove('hidden');
  }

  // ── Datastore CRUD ──────────────────────────────────────────────────────────
  async function loadDatastoreList() {
    try {
      const res = await fetch(DATASTORE_BASE, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });

      if (res.status === 404) {
        datastoreKeys = [];
      } else if (!res.ok) {
        throw new Error('HTTP ' + res.status);
      } else {
        const data = await res.json();
        datastoreKeys = Array.isArray(data) ? data.slice().sort() : [];
      }
      renderCardSelector();
    } catch (err) {
      datastoreKeys = [];
      renderCardSelector();
      showBanner('Could not list cards from /api/dataStore/cardDesigner (' + err.message + ').', 'warn');
    }
  }

  function renderCardSelector() {
    cardSelector.textContent = '';
    cardCountLabel.textContent = datastoreKeys.length + ' card' + (datastoreKeys.length === 1 ? '' : 's');

    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = datastoreKeys.length ? 'Select a saved card...' : 'No saved cards yet';
    cardSelector.appendChild(defaultOpt);

    datastoreKeys.forEach(function (key) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = key;
      if (originalKey === key) opt.selected = true;
      cardSelector.appendChild(opt);
    });

    btnDeleteCard.disabled = !originalKey;
  }

  async function openCardFromDatastore(key) {
    if (!key) return;
    hideDeleteConfirm();
    try {
      const res = await fetch(DATASTORE_BASE + '/' + encodeURIComponent(key), {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const raw = await res.json();
      const normalized = normalizeCardObject(raw, key);
      loadDraft(normalized, key, false);
      showBanner('Loaded card "' + key + '" from datastore.', 'ok');
    } catch (err) {
      showBanner('Failed to load card "' + key + '": ' + err.message, 'error');
    }
  }

  async function saveCurrentCard() {
    const payload = serializeCardDraft();
    const key = payload.id;

    if (!key) {
      showBanner('Enter a Datastore Key (ID) before saving.', 'error');
      cardKeyInput.focus();
      return;
    }
    if (!KEY_PATTERN.test(key)) {
      showBanner('Datastore Key may only contain letters, numbers, dots, underscores, and hyphens.', 'error');
      cardKeyInput.focus();
      return;
    }

    btnSaveCard.disabled = true;
    try {
      const existsInStore = datastoreKeys.includes(key);
      const url = DATASTORE_BASE + '/' + encodeURIComponent(key);
      const method = existsInStore ? 'PUT' : 'POST';

      let res = await fetch(url, {
        method: method,
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (method === 'POST' && res.status === 409) {
        res = await fetch(url, {
          method: 'PUT',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify(payload)
        });
      }

      if (!res.ok) {
        throw new Error('DHIS2 returned HTTP ' + res.status);
      }

      originalKey = key;
      if (!datastoreKeys.includes(key)) {
        datastoreKeys.push(key);
        datastoreKeys.sort();
      }
      cardOriginLabel.textContent = 'Datastore: ' + key;
      renderCardSelector();
      markDirty(false);
      showBanner('Saved card "' + key + '" to /api/dataStore/cardDesigner.', 'ok');
    } catch (err) {
      showBanner('Save failed: ' + err.message, 'error');
    } finally {
      btnSaveCard.disabled = false;
    }
  }

  function showDeleteConfirm() {
    if (!originalKey) return;
    deleteConfirmText.textContent = 'Delete "' + originalKey + '" permanently from /api/dataStore/cardDesigner?';
    deleteConfirmBar.classList.remove('hidden');
  }

  function hideDeleteConfirm() {
    deleteConfirmBar.classList.add('hidden');
  }

  async function confirmDeleteCard() {
    if (!originalKey) return;
    const keyToDelete = originalKey;
    btnConfirmDelete.disabled = true;
    try {
      const res = await fetch(DATASTORE_BASE + '/' + encodeURIComponent(keyToDelete), {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      if (!res.ok && res.status !== 404) {
        throw new Error('DHIS2 returned HTTP ' + res.status);
      }

      datastoreKeys = datastoreKeys.filter(function (k) { return k !== keyToDelete; });
      hideDeleteConfirm();

      if (datastoreKeys.length > 0) {
        await openCardFromDatastore(datastoreKeys[0]);
      } else {
        loadDraft(createBlankCard(), null, false);
      }
      renderCardSelector();
      showBanner('Deleted card "' + keyToDelete + '" from datastore.', 'ok');
    } catch (err) {
      showBanner('Delete failed: ' + err.message, 'error');
    } finally {
      btnConfirmDelete.disabled = false;
    }
  }

  // ── Draft Hydration & Left Rail Rendering ───────────────────────────────────
  function loadDraft(cardObj, savedKey, dirtyFlag) {
    cardDraft = cardObj;
    originalKey = savedKey || null;
    activeSectionIndex = 0;
    activeSlot = 'htmlBody';
    savedRange = null;

    cardKeyInput.value = cardDraft.id || '';
    cardNameInput.value = cardDraft.name || '';
    cardPathInput.value = cardDraft.path || '';
    cardOriginLabel.textContent = originalKey ? 'Datastore: ' + originalKey : 'New draft';

    const checkboxes = accessAtGroup.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(function (cb) {
      cb.checked = cardDraft.accessAt.includes(cb.value);
    });

    renderCardSelector();
    renderSectionsList();
    renderActiveSectionMeta();
    renderOptionSetsList();
    loadActiveSlotIntoEditors();
    markDirty(Boolean(dirtyFlag));

    if (editorMode === 'preview') {
      renderLivePreview();
    }
  }

  function renderSectionsList() {
    sectionsList.textContent = '';

    cardDraft.sections.forEach(function (sec, idx) {
      const li = document.createElement('li');
      li.className = 'section-item' + (idx === activeSectionIndex ? ' active' : '');

      const info = document.createElement('div');
      info.className = 'section-item-info';

      const title = document.createElement('div');
      title.className = 'section-item-title';
      title.textContent = (idx + 1) + '. ' + (sec.title || 'Untitled');

      const meta = document.createElement('div');
      meta.className = 'section-item-meta';
      meta.textContent = sec.type + (sec.programStage ? ' · ' + sec.programStage : '');

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'section-item-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.title = 'Move up';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        moveSection(idx, -1);
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'icon-btn';
      downBtn.title = 'Move down';
      downBtn.textContent = '↓';
      downBtn.disabled = idx === cardDraft.sections.length - 1;
      downBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        moveSection(idx, 1);
      });

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'icon-btn';
      dupBtn.title = 'Duplicate section';
      dupBtn.textContent = '+';
      dupBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        duplicateSection(idx);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn danger';
      delBtn.title = 'Remove section';
      delBtn.textContent = '×';
      delBtn.disabled = cardDraft.sections.length <= 1;
      delBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeSection(idx);
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(dupBtn);
      actions.appendChild(delBtn);

      li.appendChild(info);
      li.appendChild(actions);

      li.addEventListener('click', function () {
        if (idx === activeSectionIndex) return;
        syncActiveEditorToDraft();
        activeSectionIndex = idx;
        renderSectionsList();
        renderActiveSectionMeta();
        loadActiveSlotIntoEditors();
      });

      sectionsList.appendChild(li);
    });
  }

  function renderActiveSectionMeta() {
    const sec = cardDraft.sections[activeSectionIndex];
    if (!sec) return;
    sectionTitleInput.value = sec.title || '';
    sectionTypeSelect.value = sec.type || 'single';
    sectionModeSelect.value = sec.mode || 'history';
    sectionStageInput.value = sec.programStage || '';
    updateHtmlSlotLabel();
  }

  function moveSection(idx, delta) {
    const target = idx + delta;
    if (target < 0 || target >= cardDraft.sections.length) return;
    syncActiveEditorToDraft();
    const item = cardDraft.sections.splice(idx, 1)[0];
    cardDraft.sections.splice(target, 0, item);
    activeSectionIndex = target;
    renderSectionsList();
    renderActiveSectionMeta();
    loadActiveSlotIntoEditors();
    markDirty(true);
  }

  function duplicateSection(idx) {
    syncActiveEditorToDraft();
    const copy = Object.assign({}, cardDraft.sections[idx], {
      title: (cardDraft.sections[idx].title || 'Section') + ' (Copy)'
    });
    cardDraft.sections.splice(idx + 1, 0, copy);
    activeSectionIndex = idx + 1;
    renderSectionsList();
    renderActiveSectionMeta();
    loadActiveSlotIntoEditors();
    markDirty(true);
  }

  function removeSection(idx) {
    if (cardDraft.sections.length <= 1) return;
    syncActiveEditorToDraft();
    cardDraft.sections.splice(idx, 1);
    if (activeSectionIndex >= cardDraft.sections.length) {
      activeSectionIndex = cardDraft.sections.length - 1;
    }
    renderSectionsList();
    renderActiveSectionMeta();
    loadActiveSlotIntoEditors();
    markDirty(true);
  }

  function renderOptionSetsList() {
    optionSetsList.textContent = '';
    const keys = Object.keys(cardDraft.optionSets || {});
    optionSetCountLabel.textContent = keys.length + ' mapped';

    if (!keys.length) {
      const li = document.createElement('li');
      li.className = 'pane-sub';
      li.textContent = 'Inserted coded fields map here automatically.';
      optionSetsList.appendChild(li);
      return;
    }

    keys.forEach(function (fieldUid) {
      const optSetUid = cardDraft.optionSets[fieldUid];
      const li = document.createElement('li');
      li.className = 'optionset-row';

      const pair = document.createElement('span');
      pair.className = 'optionset-pair';
      pair.title = fieldUid + ' → ' + optSetUid;
      pair.textContent = fieldUid + ' → ' + optSetUid;

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'icon-btn danger';
      rmBtn.title = 'Remove mapping';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', function () {
        delete cardDraft.optionSets[fieldUid];
        renderOptionSetsList();
        markDirty(true);
      });

      li.appendChild(pair);
      li.appendChild(rmBtn);
      optionSetsList.appendChild(li);
    });
  }

  // ── Visual WYSIWYG ↔ HTML Editor Sync ───────────────────────────────────────
  function updateHtmlSlotLabel() {
    const sec = cardDraft && cardDraft.sections[activeSectionIndex];
    const title = sec ? sec.title : 'Section';
    htmlSlotLabel.textContent = 'Section ' + (activeSectionIndex + 1) + ' (' + title + ') · ' + activeSlot;

    slotTabs.querySelectorAll('button[data-slot]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.slot === activeSlot));
    });
  }

  function syncActiveEditorToDraft() {
    if (!cardDraft || !cardDraft.sections[activeSectionIndex]) return;
    if (editorMode === 'visual') {
      cardDraft.sections[activeSectionIndex][activeSlot] = visualCanvas.innerHTML;
    } else if (editorMode === 'html') {
      cardDraft.sections[activeSectionIndex][activeSlot] = htmlEditor.value;
    }
  }

  function loadActiveSlotIntoEditors() {
    if (!cardDraft || !cardDraft.sections[activeSectionIndex]) return;
    const rawHtml = cardDraft.sections[activeSectionIndex][activeSlot] || '';
    visualCanvas.innerHTML = stripUnsafeHtml(rawHtml);
    htmlEditor.value = rawHtml;
    updateHtmlSlotLabel();
  }

  function setEditorMode(nextMode) {
    if (nextMode === editorMode) return;
    syncActiveEditorToDraft();
    editorMode = nextMode;

    modeVisualBtn.setAttribute('aria-pressed', String(editorMode === 'visual'));
    modeHtmlBtn.setAttribute('aria-pressed', String(editorMode === 'html'));
    modePreviewBtn.setAttribute('aria-pressed', String(editorMode === 'preview'));

    viewVisual.classList.toggle('hidden', editorMode !== 'visual');
    viewHtml.classList.toggle('hidden', editorMode !== 'html');
    viewPreview.classList.toggle('hidden', editorMode !== 'preview');
    slotTabs.classList.toggle('hidden', editorMode === 'preview');

    if (editorMode === 'visual' || editorMode === 'html') {
      loadActiveSlotIntoEditors();
    } else if (editorMode === 'preview') {
      renderLivePreview();
    }
  }

  function setActiveSlot(slotName) {
    if (slotName === activeSlot) return;
    syncActiveEditorToDraft();
    activeSlot = slotName;
    loadActiveSlotIntoEditors();
  }

  function saveVisualSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (visualCanvas.contains(range.commonAncestorContainer)) {
      savedRange = range.cloneRange();
    }
  }

  function restoreVisualSelection() {
    visualCanvas.focus();
    if (!savedRange) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedRange);
  }

  function insertTextAtCursor(text) {
    if (editorMode === 'preview') {
      setEditorMode('visual');
    }

    if (editorMode === 'html') {
      const start = htmlEditor.selectionStart || 0;
      const end = htmlEditor.selectionEnd || 0;
      const val = htmlEditor.value;
      htmlEditor.value = val.slice(0, start) + text + val.slice(end);
      const nextPos = start + text.length;
      htmlEditor.focus();
      htmlEditor.setSelectionRange(nextPos, nextPos);
      cardDraft.sections[activeSectionIndex][activeSlot] = htmlEditor.value;
      markDirty(true);
      return;
    }

    restoreVisualSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && visualCanvas.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(text);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      savedRange = range.cloneRange();
    } else {
      visualCanvas.appendChild(document.createTextNode(text));
    }
    cardDraft.sections[activeSectionIndex][activeSlot] = visualCanvas.innerHTML;
    markDirty(true);
  }

  function insertHtmlAtCursor(htmlSnippet) {
    const safeHtml = stripUnsafeHtml(htmlSnippet);
    if (editorMode === 'preview') {
      setEditorMode('visual');
    }

    if (editorMode === 'html') {
      insertTextAtCursor(safeHtml);
      return;
    }

    restoreVisualSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && visualCanvas.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const frag = range.createContextualFragment(safeHtml);
      const lastNode = frag.lastChild;
      range.insertNode(frag);
      if (lastNode) {
        range.setStartAfter(lastNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        savedRange = range.cloneRange();
      }
    } else {
      const tmp = document.createElement('div');
      tmp.innerHTML = safeHtml;
      while (tmp.firstChild) {
        visualCanvas.appendChild(tmp.firstChild);
      }
    }
    cardDraft.sections[activeSectionIndex][activeSlot] = visualCanvas.innerHTML;
    markDirty(true);
  }

  // ── Table Authoring Helpers ─────────────────────────────────────────────────
  function getActiveTableCell() {
    const sel = window.getSelection();
    let node = sel && sel.rangeCount ? sel.anchorNode : (savedRange ? savedRange.startContainer : null);
    if (!node || !visualCanvas.contains(node)) return null;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
    return node ? node.closest('td, th') : null;
  }

  function insertConfiguredTable() {
    const rows = Math.max(1, Math.min(20, parseInt(tblRowsInput.value, 10) || 3));
    const cols = Math.max(1, Math.min(12, parseInt(tblColsInput.value, 10) || 4));
    const hasHeader = tblHeaderInput.checked;
    const isBordered = tblBorderedInput.checked;

    const tableClass = isBordered ? ' class="bordered"' : '';
    let html = '<table' + tableClass + ' width="100%" style="border-collapse:collapse;"><tbody>';
    for (let r = 0; r < rows; r++) {
      html += '<tr>';
      for (let c = 0; c < cols; c++) {
        if (r === 0 && hasHeader) {
          html += '<th>Header ' + (c + 1) + '</th>';
        } else {
          html += '<td>&nbsp;</td>';
        }
      }
      html += '</tr>';
    }
    html += '</tbody></table><p></p>';

    insertHtmlAtCursor(html);
    tablePopover.classList.add('hidden');
  }

  function addTableRowBelow() {
    const cell = getActiveTableCell();
    if (!cell) {
      showBanner('Click inside a table cell first to add a row.', 'warn');
      return;
    }
    const tr = cell.closest('tr');
    const colCount = tr.children.length;
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement('td');
      td.innerHTML = '&nbsp;';
      newRow.appendChild(td);
    }
    tr.parentNode.insertBefore(newRow, tr.nextSibling);
    syncVisualAfterMutation();
  }

  function deleteActiveTableRow() {
    const cell = getActiveTableCell();
    if (!cell) {
      showBanner('Click inside a table cell first to remove a row.', 'warn');
      return;
    }
    const tr = cell.closest('tr');
    const table = cell.closest('table');
    if (table.querySelectorAll('tr').length <= 1) {
      table.remove();
    } else {
      tr.remove();
    }
    syncVisualAfterMutation();
  }

  function addTableColumnRight() {
    const cell = getActiveTableCell();
    if (!cell) {
      showBanner('Click inside a table cell first to add a column.', 'warn');
      return;
    }
    const colIdx = cell.cellIndex;
    const table = cell.closest('table');
    table.querySelectorAll('tr').forEach(function (row) {
      const isHeaderRow = row.children[0] && row.children[0].tagName === 'TH';
      const newCell = document.createElement(isHeaderRow ? 'th' : 'td');
      newCell.innerHTML = isHeaderRow ? 'Header' : '&nbsp;';
      const refCell = row.children[colIdx];
      if (refCell && refCell.nextSibling) {
        row.insertBefore(newCell, refCell.nextSibling);
      } else {
        row.appendChild(newCell);
      }
    });
    syncVisualAfterMutation();
  }

  function deleteActiveTableColumn() {
    const cell = getActiveTableCell();
    if (!cell) {
      showBanner('Click inside a table cell first to remove a column.', 'warn');
      return;
    }
    const colIdx = cell.cellIndex;
    const table = cell.closest('table');
    table.querySelectorAll('tr').forEach(function (row) {
      if (row.children.length > 1 && row.children[colIdx]) {
        row.children[colIdx].remove();
      }
    });
    syncVisualAfterMutation();
  }

  function toggleActiveTableBorders() {
    const cell = getActiveTableCell();
    if (!cell) {
      showBanner('Click inside a table first to toggle borders.', 'warn');
      return;
    }
    const table = cell.closest('table');
    table.classList.toggle('bordered');
    syncVisualAfterMutation();
  }

  function syncVisualAfterMutation() {
    cardDraft.sections[activeSectionIndex][activeSlot] = visualCanvas.innerHTML;
    htmlEditor.value = visualCanvas.innerHTML;
    markDirty(true);
  }

  function formatHtmlString(raw) {
    const tokens = String(raw || '')
      .replace(/>\s+</g, '><')
      .replace(/(<\/?(?:table|thead|tbody|tfoot|tr|td|th|div|p|h[1-6]|ul|ol|li|section|header|footer|hr)[^>]*>)/gi, '\n$1\n')
      .split('\n')
      .map(function (line) { return line.trim(); })
      .filter(Boolean);

    let indent = 0;
    const out = [];
    tokens.forEach(function (line) {
      const isClose = /^<\/(table|thead|tbody|tfoot|tr|div|ul|ol|section|header|footer)/i.test(line);
      const isOpen = /^<(table|thead|tbody|tfoot|tr|div|ul|ol|section|header|footer)[^>]*>$/i.test(line) && !/\/>$/.test(line);
      if (isClose && indent > 0) indent--;
      out.push('  '.repeat(indent) + line);
      if (isOpen) indent++;
    });
    return out.join('\n');
  }

  // ── DHIS2 Metadata Browser ──────────────────────────────────────────────────
  async function loadProgramsMetadata() {
    try {
      const res = await fetch(PROGRAMS_URL, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      programs = Array.isArray(data.programs) ? data.programs : [];
      renderProgramSelect();
    } catch (err) {
      programs = [];
      renderProgramSelect();
    }
  }

  function renderProgramSelect() {
    programSelect.textContent = '';

    if (!programs.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No Tracker programs found';
      programSelect.appendChild(opt);
      selectedProgram = null;
      renderMetadataLists();
      return;
    }

    programs.forEach(function (p) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.displayName;
      programSelect.appendChild(opt);
    });

    selectedProgram = programs[0];
    programSelect.value = selectedProgram.id;
    populateStagePickers();
    renderMetadataLists();
  }

  function populateStagePickers() {
    stageFilterSelect.textContent = '';
    repeatStageSelect.textContent = '';
    programStagesDatalist.textContent = '';

    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'All Program Stages';
    stageFilterSelect.appendChild(allOpt);

    const repDefault = document.createElement('option');
    repDefault.value = '';
    repDefault.textContent = 'Use section stage / all stages';
    repeatStageSelect.appendChild(repDefault);

    if (!selectedProgram || !Array.isArray(selectedProgram.programStages)) return;

    selectedProgram.programStages.forEach(function (stage) {
      const o1 = document.createElement('option');
      o1.value = stage.id;
      o1.textContent = stage.displayName;
      stageFilterSelect.appendChild(o1);

      const o2 = document.createElement('option');
      o2.value = stage.id;
      o2.textContent = stage.displayName + ' (' + stage.id + ')';
      repeatStageSelect.appendChild(o2);

      const o3 = document.createElement('option');
      o3.value = stage.id;
      o3.label = stage.displayName;
      programStagesDatalist.appendChild(o3);
    });
  }

  function renderMetadataLists() {
    const query = fieldSearchInput.value.trim().toLowerCase();
    const stageFilter = stageFilterSelect.value;

    // 1. Tracked Entity Attributes
    attributesList.textContent = '';
    const attrs = selectedProgram && Array.isArray(selectedProgram.programTrackedEntityAttributes)
      ? selectedProgram.programTrackedEntityAttributes
          .map(function (ptea) { return ptea && ptea.trackedEntityAttribute; })
          .filter(Boolean)
          .filter(function (a) {
            if (!query) return true;
            return (a.displayName || '').toLowerCase().includes(query) || (a.id || '').toLowerCase().includes(query);
          })
      : [];

    attrCount.textContent = String(attrs.length);
    if (!attrs.length) {
      const li = document.createElement('li');
      li.className = 'pane-sub';
      li.textContent = selectedProgram ? 'No matching attributes.' : 'Select a Tracker program to browse attributes.';
      attributesList.appendChild(li);
    } else {
      attrs.forEach(function (attr) {
        attributesList.appendChild(createFieldButton(attr.displayName, attr.id, attr.valueType, attr.optionSet));
      });
    }

    // 2. Program Stage Data Elements
    dataElementsList.textContent = '';
    const elements = [];
    if (selectedProgram && Array.isArray(selectedProgram.programStages)) {
      selectedProgram.programStages.forEach(function (stage) {
        if (stageFilter && stage.id !== stageFilter) return;
        const psdes = Array.isArray(stage.programStageDataElements) ? stage.programStageDataElements : [];
        psdes.forEach(function (psde) {
          const de = psde && psde.dataElement;
          if (!de) return;
          if (query && !(de.displayName || '').toLowerCase().includes(query) && !(de.id || '').toLowerCase().includes(query)) {
            return;
          }
          elements.push({ de: de, stageName: stage.displayName });
        });
      });
    }

    deCount.textContent = String(elements.length);
    if (!elements.length) {
      const li = document.createElement('li');
      li.className = 'pane-sub';
      li.textContent = selectedProgram ? 'No matching data elements.' : 'Select a Tracker program to browse data elements.';
      dataElementsList.appendChild(li);
    } else {
      elements.forEach(function (item) {
        dataElementsList.appendChild(
          createFieldButton(item.de.displayName, item.de.id, item.stageName, item.de.optionSet)
        );
      });
    }
  }

  function createFieldButton(name, uid, subLabel, optionSet) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'field-btn';

    const nameEl = document.createElement('span');
    nameEl.className = 'field-btn-name';
    nameEl.textContent = name || uid;

    const metaEl = document.createElement('span');
    metaEl.className = 'field-btn-meta';

    const uidSpan = document.createElement('span');
    uidSpan.textContent = uid;
    metaEl.appendChild(uidSpan);

    if (subLabel) {
      const subSpan = document.createElement('span');
      subSpan.textContent = '· ' + subLabel;
      metaEl.appendChild(subSpan);
    }

    if (optionSet && optionSet.id) {
      const optSpan = document.createElement('span');
      optSpan.className = 'field-btn-opt';
      optSpan.textContent = '· OptionSet';
      metaEl.appendChild(optSpan);
    }

    btn.appendChild(nameEl);
    btn.appendChild(metaEl);

    btn.addEventListener('click', function () {
      const prop = fieldPropSelect.value;
      const token = '{' + uid + (prop ? '.' + prop : '') + '}';
      insertTextAtCursor(token);

      if (optionSet && optionSet.id && !cardDraft.optionSets[uid]) {
        cardDraft.optionSets[uid] = optionSet.id;
        renderOptionSetsList();
        showBanner('Inserted ' + token + ' and auto-mapped OptionSet ' + optionSet.id + '.', 'ok');
      }
    });

    li.appendChild(btn);
    return li;
  }

  function renderSystemTokens() {
    const eventTokens = [
      { label: 'Event Occurred Date', token: '{occurredAt}' },
      { label: 'Event Date (event.occurredAt)', token: '{event.occurredAt}' },
      { label: 'Enrollment Date', token: '{enrolledAt}' },
      { label: 'Repeat Row Index (1..N)', token: '{eventIndex}' },
      { label: 'Event Status', token: '{event.status}' },
      { label: 'Event Org Unit', token: '{event.orgUnitName}' }
    ];

    const userTokens = [
      { label: 'Provider First Name', token: '{me.firstName}' },
      { label: 'Provider Surname', token: '{me.surname}' },
      { label: 'Provider Username', token: '{me.username}' },
      { label: 'Provider Job Title', token: '{me.jobTitle}' },
      { label: 'Provider Phone', token: '{me.phoneNumber}' }
    ];

    const ouTokens = [
      { label: 'Facility / Current Org Unit (Level 6)', token: '{ou6}' },
      { label: 'Facility Code (ou6.code)', token: '{ou6.code}' },
      { label: 'Parent Org Unit (Level 5)', token: '{ou5}' },
      { label: 'Municipality / Level 4', token: '{ou4}' },
      { label: 'District / Level 3', token: '{ou3}' },
      { label: 'Province / Level 2', token: '{ou2}' }
    ];

    fillTokenList(systemEventList, eventTokens);
    fillTokenList(systemUserList, userTokens);
    fillTokenList(systemOuList, ouTokens);
  }

  function fillTokenList(ul, items) {
    ul.textContent = '';
    items.forEach(function (item) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'field-btn';

      const nameEl = document.createElement('span');
      nameEl.className = 'field-btn-name';
      nameEl.textContent = item.label;

      const metaEl = document.createElement('span');
      metaEl.className = 'field-btn-meta';
      metaEl.textContent = item.token;

      btn.appendChild(nameEl);
      btn.appendChild(metaEl);
      btn.addEventListener('click', function () {
        insertTextAtCursor(item.token);
      });

      li.appendChild(btn);
      ul.appendChild(li);
    });
  }

  // ── Live Preview Engine (parity with cards.js) ──────────────────────────────
  function isIsoDate(value) {
    const str = value ? String(value).substring(0, 10) : '';
    return /^\d{4}-\d{2}-\d{2}$/.test(str) && !isNaN(new Date(str).getTime());
  }

  function formatPreviewDate(value) {
    const iso = String(value).split('T')[0];
    if (window.NepaliFunctions && typeof window.NepaliFunctions.AD2BS === 'function') {
      try {
        return window.NepaliFunctions.AD2BS(iso, 'YYYY-MM-DD') + ' (' + iso + ')';
      } catch (e) {
        return iso;
      }
    }
    return iso;
  }

  function buildSampleDataContext(card) {
    const today = new Date().toISOString().split('T')[0];
    const sampleAttrs = [
      { attribute: 'q3NpuWzGvso', value: 'HMIS-2082-00419', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'yBYTz1M15tf', value: 'Sita', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'MqBkcXtzszn', value: 'Sharma', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'yifOETNxcrj', value: '05', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'RzyHxE71iyC', value: 'F', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'WPekgdeclbX', value: '2', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'i607dSgfm4F', value: '2024-06-15', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'SbNxjxMkC0w', value: 'KTM', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'mDR6zfT5lEl', value: '04', createdAt: '2025-02-10T08:30:00', updatedAt: today },
      { attribute: 'EWFhOqCrPBX', value: '9841000123', createdAt: '2025-02-10T08:30:00', updatedAt: today }
    ];

    // Also include sample values for any attributes from the currently loaded Tracker program
    if (selectedProgram && Array.isArray(selectedProgram.programTrackedEntityAttributes)) {
      selectedProgram.programTrackedEntityAttributes.forEach(function (ptea) {
        const a = ptea && ptea.trackedEntityAttribute;
        if (!a) return;
        if (!sampleAttrs.some(function (s) { return s.attribute === a.id; })) {
          sampleAttrs.push({
            attribute: a.id,
            value: '[' + a.displayName + ']',
            createdAt: '2025-02-10T08:30:00',
            updatedAt: today
          });
        }
      });
    }

    const stageIds = [];
    card.sections.forEach(function (s) {
      if (s.programStage && !stageIds.includes(s.programStage)) stageIds.push(s.programStage);
    });
    const defaultStage = stageIds[0] || 'bqd9yievDDw';

    const sampleEvents = [
      {
        event: 'evSample001',
        programStage: defaultStage,
        occurredAt: today + 'T09:15:00',
        enrolledAt: '2024-07-01T10:00:00',
        status: 'COMPLETED',
        orgUnitName: 'Kirtipur Primary Health Center',
        dataValues: [
          { dataElement: 'Ywk0nodmiOh', value: 'Fever and mild cough (2 days)', createdAt: today, storedBy: 'dr.sharma' },
          { dataElement: 'J6QgfoUf5my', value: '11.4', createdAt: today, storedBy: 'nurse.rai' }
        ]
      },
      {
        event: 'evSample002',
        programStage: defaultStage,
        occurredAt: '2025-06-15T10:30:00',
        enrolledAt: '2024-07-01T10:00:00',
        status: 'COMPLETED',
        orgUnitName: 'Kirtipur Primary Health Center',
        dataValues: [
          { dataElement: 'Ywk0nodmiOh', value: 'Routine growth monitoring & immunization', createdAt: '2025-06-15', storedBy: 'dr.sharma' },
          { dataElement: 'J6QgfoUf5my', value: '9.2', createdAt: '2025-06-15', storedBy: 'nurse.rai' }
        ]
      },
      {
        event: 'evSample003',
        programStage: defaultStage,
        occurredAt: '2024-12-15T11:00:00',
        enrolledAt: '2024-07-01T10:00:00',
        status: 'COMPLETED',
        orgUnitName: 'Kirtipur Primary Health Center',
        dataValues: [
          { dataElement: 'Ywk0nodmiOh', value: 'Six-month well-child checkup', createdAt: '2024-12-15', storedBy: 'dr.sharma' },
          { dataElement: 'J6QgfoUf5my', value: '7.4', createdAt: '2024-12-15', storedBy: 'nurse.rai' }
        ]
      }
    ];

    if (selectedProgram && Array.isArray(selectedProgram.programStages)) {
      selectedProgram.programStages.forEach(function (st) {
        const psdes = Array.isArray(st.programStageDataElements) ? st.programStageDataElements : [];
        psdes.forEach(function (psde) {
          const de = psde && psde.dataElement;
          if (!de) return;
          sampleEvents.forEach(function (ev, evIdx) {
            if (!ev.dataValues.some(function (d) { return d.dataElement === de.id; })) {
              ev.dataValues.push({
                dataElement: de.id,
                value: de.displayName + ' #' + (evIdx + 1),
                createdAt: ev.occurredAt.split('T')[0],
                storedBy: 'clinician'
              });
            }
          });
        });
      });
    }

    return {
      enrollmentData: {
        enrolledAt: '2024-07-01T10:00:00',
        attributes: sampleAttrs,
        events: sampleEvents
      },
      explicitEvent: null,
      me: currentUser || {
        username: 'admin',
        firstName: 'Anil',
        surname: 'Thapa',
        jobTitle: 'Medical Officer',
        phoneNumber: '9851000000'
      },
      orgUnit: {
        displayName: 'Kirtipur Primary Health Center',
        name: 'Kirtipur Primary Health Center',
        code: 'PHC-014',
        parent: {
          displayName: 'Ward 04',
          name: 'Ward 04',
          code: 'W04',
          parent: {
            displayName: 'Kirtipur Municipality',
            name: 'Kirtipur Municipality',
            code: 'MUN-27',
            parent: {
              displayName: 'Kathmandu District',
              name: 'Kathmandu District',
              code: 'DIST-27',
              parent: {
                displayName: 'Bagmati Province',
                name: 'Bagmati Province',
                code: 'P3'
              }
            }
          }
        }
      },
      optionSetCollection: {
        RzyHxE71iyC: [{ code: 'F', name: 'Female' }, { code: 'M', name: 'Male' }],
        SbNxjxMkC0w: [{ code: 'KTM', name: 'Kathmandu' }],
        yifOETNxcrj: [{ code: '05', name: 'Brahmin/Chhetri' }]
      }
    };
  }

  function renderQrDataUrl(clientId) {
    if (!clientId || typeof window.QRCode !== 'function') return '';
    try {
      const container = document.createElement('div');
      new window.QRCode(container, {
        text: String(clientId),
        width: 65,
        height: 65,
        correctLevel: window.QRCode.CorrectLevel.M
      });
      const canvas = container.querySelector('canvas');
      if (canvas) {
        return '<img src="' + canvas.toDataURL('image/png') + '" width="65" height="65" alt="QR Code">';
      }
      const img = container.querySelector('img');
      if (img && img.src) {
        return '<img src="' + img.src + '" width="65" height="65" alt="QR Code">';
      }
    } catch (e) {
      return '';
    }
    return '';
  }

  function resolveCardToHtml(card, ctx) {
    const enrollmentData = ctx.enrollmentData || {};
    const events = Array.isArray(enrollmentData.events) ? enrollmentData.events : [];
    const attributes = Array.isArray(enrollmentData.attributes) ? enrollmentData.attributes : [];
    const explicitEvent = ctx.explicitEvent || null;
    const me = ctx.me || {};
    const orgUnit = ctx.orgUnit || {};
    const optionSetCollection = ctx.optionSetCollection || {};

    const resolvedPlaceholders = new Set();
    const regex = /\{.+?\}/g;
    let cardHtmlString = '';

    function getFilteredEvents(section, mode) {
      if (explicitEvent) return [explicitEvent];
      if (!events.length) return [];
      if (mode === 'today') {
        const today = new Date().toISOString().split('T')[0];
        return events.filter(function (ev) {
          return (!section.programStage || ev.programStage == section.programStage) &&
            String(ev.occurredAt || '').substring(0, 10) === today;
        });
      }
      return section.programStage
        ? events.filter(function (ev) { return ev.programStage == section.programStage; })
        : events;
    }

    function resolveEventPlaceholders(html, event, eventIndex) {
      return html.replace(/\{([^}]+)\}/g, function (match, expr) {
        const parts = expr.split('.');
        const key = parts[0];
        const subKey = parts[1];

        if (key === 'eventIndex') return String(eventIndex);

        if (key === 'event') {
          const val = event[subKey || 'status'];
          if (val == null) return match;
          resolvedPlaceholders.add(match);
          return escapeHtml(isIsoDate(val) ? formatPreviewDate(val) : String(val));
        }

        if (key === 'occurredAt' || key === 'enrolledAt') {
          const val = event[key];
          if (!val) return match;
          resolvedPlaceholders.add(match);
          return escapeHtml(isIsoDate(val) ? formatPreviewDate(val) : String(val));
        }

        const dv = (event.dataValues || []).find(function (d) { return d.dataElement === key; });
        if (!dv) return match;

        let val;
        const dvKey = subKey || 'value';
        if (Object.prototype.hasOwnProperty.call(optionSetCollection, key)) {
          const opt = (optionSetCollection[key] || []).find(function (o) { return o.code === dv.value; });
          val = (!subKey || subKey === 'value') ? (opt ? opt.name : dv.value) : dv[dvKey];
        } else if (dvKey === 'occurredAt' || dvKey === 'enrolledAt') {
          val = event[dvKey];
        } else {
          val = dv[dvKey] !== undefined ? dv[dvKey] : dv.value;
        }

        if (val != null && isIsoDate(val)) val = formatPreviewDate(val);
        if (val != null && val !== '') {
          resolvedPlaceholders.add(match);
          return escapeHtml(String(val));
        }
        return match;
      });
    }

    function expandRepeatElements(htmlStr, section) {
      const tmp = document.createElement('div');
      tmp.innerHTML = stripUnsafeHtml(htmlStr);

      tmp.querySelectorAll('[data-repeat="events"]').forEach(function (templateEl) {
        const stageFilter = templateEl.getAttribute('data-stage') || section.programStage || null;
        const mode = section.mode || 'history';

        let repeatEvents = explicitEvent ? [explicitEvent] : events.slice();
        if (stageFilter) {
          repeatEvents = repeatEvents.filter(function (ev) { return ev.programStage === stageFilter; });
        }
        if (mode === 'today') {
          const today = new Date().toISOString().split('T')[0];
          repeatEvents = repeatEvents.filter(function (ev) {
            return String(ev.occurredAt || '').substring(0, 10) === today;
          });
        }
        repeatEvents.sort(function (a, b) {
          return String(b.occurredAt || '').localeCompare(String(a.occurredAt || ''));
        });

        const rawTemplate = templateEl.outerHTML
          .replace(/\s+data-repeat="events"/, '')
          .replace(/\s+data-stage="[^"]*"/, '');

        const expandedHtml = repeatEvents
          .map(function (ev, i) { return resolveEventPlaceholders(rawTemplate, ev, i + 1); })
          .join('\n');

        const range = document.createRange();
        range.selectNode(templateEl);
        const frag = range.createContextualFragment(expandedHtml);
        templateEl.parentNode.replaceChild(frag, templateEl);
      });

      return tmp.innerHTML;
    }

    (card.sections || []).forEach(function (section) {
      const htmlHeader = section.htmlHeader ? section.htmlHeader.replace(/<\/tbody>\s*<\/table>\s*$/, '') : '';
      const htmlFooter = section.htmlFooter ? section.htmlFooter.replace(/^\s*<table[^>]*>\s*<tbody>/, '') : '';
      let htmlBody = expandRepeatElements(section.htmlBody || '', section);

      const placeholders = htmlBody.match(regex) || [];
      placeholders.forEach(function (placeholder) {
        const parts = placeholder.replace(/[{}]/g, '').split('.');
        const key = parts[0];
        let valueKey = parts[1];

        const attr = attributes.find(function (a) { return a.attribute == key; });
        if (attr) {
          let value;
          if (Object.prototype.hasOwnProperty.call(optionSetCollection, attr.attribute)) {
            const opt = (optionSetCollection[attr.attribute] || []).find(function (o) { return o.code === attr.value; });
            value = (!valueKey || valueKey === 'value') ? (opt ? opt.name : attr.value) : attr[valueKey];
          } else {
            const ak = valueKey || 'value';
            value = (ak === 'occurredAt' || ak === 'enrolledAt') ? enrollmentData[ak] : attr[ak];
          }
          if (isIsoDate(value)) value = formatPreviewDate(value);
          if (value != null && value !== '') {
            resolvedPlaceholders.add(placeholder);
            htmlBody = htmlBody.replaceAll(placeholder, escapeHtml(String(value)));
          }
        }

        const filteredEvents = getFilteredEvents(section, section.mode || 'history');
        filteredEvents.forEach(function (ev) {
          let evVal;
          if (key === 'event') {
            evVal = !valueKey ? ev.status : ev[valueKey];
          } else {
            const dv = (ev.dataValues || []).find(function (d) { return d.dataElement == key; });
            if (dv) {
              if (Object.prototype.hasOwnProperty.call(optionSetCollection, dv.dataElement)) {
                const opt = (optionSetCollection[dv.dataElement] || []).find(function (o) { return o.code === dv.value; });
                evVal = (!valueKey || valueKey === 'value') ? (opt ? opt.name : dv.value) : dv[valueKey];
              } else {
                const dk = valueKey || 'value';
                evVal = (dk === 'occurredAt' || dk === 'enrolledAt') ? ev[dk] : dv[dk];
              }
            }
          }
          if (isIsoDate(evVal)) evVal = formatPreviewDate(evVal);
          if (evVal != null && evVal !== '') {
            resolvedPlaceholders.add(placeholder);
            htmlBody = htmlBody.replaceAll(placeholder, escapeHtml(String(evVal)));
          }
        });

        if (key === 'me' || key === 'provider') {
          const meVal = me[valueKey || 'username'];
          if (meVal) {
            resolvedPlaceholders.add(placeholder);
            htmlBody = htmlBody.replaceAll(placeholder, escapeHtml(String(meVal)));
          }
        } else if (Object.keys(me).length && me[key]) {
          resolvedPlaceholders.add(placeholder);
          htmlBody = htmlBody.replaceAll(placeholder, escapeHtml(String(me[key])));
        }

        const ouKey = valueKey || 'displayName';
        let ouVal;
        if (key === 'ou6') ouVal = orgUnit[ouKey];
        else if (key === 'ou5') ouVal = orgUnit.parent && orgUnit.parent[ouKey];
        else if (key === 'ou4') ouVal = orgUnit.parent && orgUnit.parent.parent && orgUnit.parent.parent[ouKey];
        else if (key === 'ou3') ouVal = orgUnit.parent && orgUnit.parent.parent && orgUnit.parent.parent.parent && orgUnit.parent.parent.parent[ouKey];
        else if (key === 'ou2') ouVal = orgUnit.parent && orgUnit.parent.parent && orgUnit.parent.parent.parent && orgUnit.parent.parent.parent.parent && orgUnit.parent.parent.parent.parent[ouKey];
        if (ouVal) {
          resolvedPlaceholders.add(placeholder);
          htmlBody = htmlBody.replaceAll(placeholder, escapeHtml(String(ouVal)));
        }
      });

      cardHtmlString += htmlHeader + htmlBody + htmlFooter;
    });

    // Conditional suffixes [[suffix:key:text]]
    cardHtmlString = cardHtmlString.replace(/\[\[suffix:([^:\]]+):(.*?)\]\]/g, function (_m, key, text) {
      return resolvedPlaceholders.has('{' + key + '}') ? text : '';
    });

    // Growth chart
    if (cardHtmlString.includes('{growthChart}') && window.GrowthChart) {
      const sexAttr = attributes.find(function (a) { return a.attribute === 'RzyHxE71iyC'; });
      const dobAttr = attributes.find(function (a) { return a.attribute === 'i607dSgfm4F'; });
      const svg = window.GrowthChart.renderFromEvents({
        sex: sexAttr ? sexAttr.value : 'F',
        dob: dobAttr ? dobAttr.value : '2024-06-15',
        events: events,
        weightDeUid: 'J6QgfoUf5my'
      });
      cardHtmlString = window.GrowthChart.injectPlaceholder(cardHtmlString, '{growthChart}', svg);
    }

    // QR Code
    if (cardHtmlString.includes('{QRCode}')) {
      const idAttr = attributes.find(function (a) { return a.attribute === 'q3NpuWzGvso'; });
      const qrImg = renderQrDataUrl(idAttr ? idAttr.value : (card.id || 'PREVIEW-ID'));
      cardHtmlString = cardHtmlString.replaceAll('{QRCode}', qrImg);
    }

    // Clean unresolved placeholders
    const remaining = cardHtmlString.match(regex) || [];
    remaining.forEach(function (ph) {
      cardHtmlString = cardHtmlString.replaceAll(ph, '');
    });

    return stripUnsafeHtml(cardHtmlString);
  }

  function renderLivePreview() {
    const card = serializeCardDraft();
    const ctx = (previewMode === 'enrollment' && loadedEnrollment)
      ? loadedEnrollment
      : buildSampleDataContext(card);

    const renderedBody = resolveCardToHtml(card, ctx);

    const docHtml =
      '<!DOCTYPE html><html lang="ne"><head><meta charset="UTF-8">' +
      '<style>' +
      'html,body{margin:0;padding:0;background:#ffffff;color:#000;}' +
      'body{font-family:"Noto Sans Devanagari","Arial Unicode MS",Arial,sans-serif;padding:18px 22px;font-size:11.5px;line-height:1.5;}' +
      '#slip{width:794px;max-width:100%;margin:0 auto;background:#fff;}' +
      '#slip *{box-sizing:border-box;margin:0;padding:5px;}' +
      '#slip table.bordered td,#slip table.bordered th{border:1px solid #ddd;}' +
      '@media print{body{padding:0;}#slip{width:100%;font-size:11px;}}' +
      '</style></head><body><div id="slip"><div id="card">' +
      renderedBody +
      '</div></div></body></html>';

    previewFrame.srcdoc = docHtml;
  }

  async function loadRealEnrollmentForPreview() {
    const enrollmentId = previewEnrollmentIdInput.value.trim();
    const eventId = previewEventIdInput.value.trim();

    if (!enrollmentId) {
      previewEnrollmentStatus.textContent = 'Enter an Enrollment UID.';
      return;
    }

    btnLoadEnrollment.disabled = true;
    previewEnrollmentStatus.textContent = 'Loading enrollment...';

    try {
      const enrRes = await fetch('../../../../api/tracker/enrollments/' + encodeURIComponent(enrollmentId) + '?fields=*', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      if (!enrRes.ok) throw new Error('Enrollment fetch failed (HTTP ' + enrRes.status + ')');
      const enrollmentData = await enrRes.json();

      let explicitEvent = null;
      if (eventId) {
        const evRes = await fetch('../../../../api/tracker/events/' + encodeURIComponent(eventId) + '?fields=*', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' }
        });
        if (!evRes.ok) throw new Error('Event fetch failed (HTTP ' + evRes.status + ')');
        explicitEvent = await evRes.json();
      }

      const ouId = enrollmentData.orgUnit || (currentUser && currentUser.organisationUnits && currentUser.organisationUnits[0] && currentUser.organisationUnits[0].id);
      let orgUnit = {};
      if (ouId) {
        const ouUrl = '../../../../api/organisationUnits/' + encodeURIComponent(ouId) +
          '?fields=id,name,displayName,code,parent[id,name,displayName,code,parent[id,name,displayName,code,parent[id,name,displayName,code,parent[id,name,displayName,code]]]]';
        const ouRes = await fetch(ouUrl, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        if (ouRes.ok) orgUnit = await ouRes.json();
      }

      const optionSetCollection = {};
      const optMap = cardDraft.optionSets || {};
      const optPromises = Object.keys(optMap).map(function (fieldUid) {
        const setId = optMap[fieldUid];
        if (!setId) return Promise.resolve();
        return fetch('../../../../api/optionSets/' + encodeURIComponent(setId) + '?fields=options[code,name]', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' }
        })
          .then(function (r) { return r.ok ? r.json() : { options: [] }; })
          .then(function (d) { optionSetCollection[fieldUid] = d.options || []; })
          .catch(function () { optionSetCollection[fieldUid] = []; });
      });
      await Promise.all(optPromises);

      loadedEnrollment = {
        enrollmentData: enrollmentData,
        explicitEvent: explicitEvent,
        me: currentUser || {},
        orgUnit: orgUnit,
        optionSetCollection: optionSetCollection
      };

      previewEnrollmentStatus.textContent = 'Loaded enrollment ' + enrollmentId;
      renderLivePreview();
    } catch (err) {
      previewEnrollmentStatus.textContent = err.message;
    } finally {
      btnLoadEnrollment.disabled = false;
    }
  }

  // ── JSON Import / Export Modal ──────────────────────────────────────────────
  function openJsonModal() {
    pendingImportArray = null;
    importArrayPicker.classList.add('hidden');
    jsonModalFeedback.textContent = '';
    jsonModalTextarea.value = JSON.stringify(serializeCardDraft(), null, 2);
    jsonModalBackdrop.classList.remove('hidden');
  }

  function closeJsonModal() {
    jsonModalBackdrop.classList.add('hidden');
  }

  function applyImportedJsonText(rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed)) {
        if (!parsed.length) throw new Error('JSON array is empty.');
        pendingImportArray = parsed;
        importArraySelect.textContent = '';
        parsed.forEach(function (item, idx) {
          const opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = (item && (item.name || item.id)) ? (item.name || item.id) + (item.id ? ' (' + item.id + ')' : '') : 'Card #' + (idx + 1);
          importArraySelect.appendChild(opt);
        });
        importArrayPicker.classList.remove('hidden');
        jsonModalFeedback.textContent = 'Found ' + parsed.length + ' cards in array. Pick one above and click "Load Selected".';
        return;
      }

      const normalized = normalizeCardObject(parsed, '');
      const matchingSaved = datastoreKeys.includes(normalized.id) ? normalized.id : null;
      loadDraft(normalized, matchingSaved, true);
      closeJsonModal();
      showBanner('Imported card "' + (normalized.name || normalized.id) + '" into designer. Click Save Card to publish.', 'ok');
    } catch (err) {
      jsonModalFeedback.textContent = 'Invalid JSON: ' + err.message;
    }
  }

  // ── Event Wiring ────────────────────────────────────────────────────────────
  btnDismissBanner.addEventListener('click', hideBanner);
  btnSaveCard.addEventListener('click', saveCurrentCard);
  btnDeleteCard.addEventListener('click', showDeleteConfirm);
  btnCancelDelete.addEventListener('click', hideDeleteConfirm);
  btnConfirmDelete.addEventListener('click', confirmDeleteCard);

  btnReloadCards.addEventListener('click', async function () {
    await loadDatastoreList();
    showBanner('Reloaded card list from datastore.', '');
  });

  cardSelector.addEventListener('change', function () {
    if (cardSelector.value) {
      openCardFromDatastore(cardSelector.value);
    }
  });

  btnNewCard.addEventListener('click', function () {
    hideDeleteConfirm();
    loadDraft(createBlankCard(), null, true);
    showBanner('Created new blank card draft.', '');
  });

  btnStarterCard.addEventListener('click', function () {
    hideDeleteConfirm();
    loadDraft(createStarterTemplateCard(), null, true);
    showBanner('Loaded Starter Template.', '');
  });

  btnDuplicateCard.addEventListener('click', function () {
    const copy = serializeCardDraft();
    copy.id = (copy.id || 'card') + '_copy';
    copy.name = (copy.name || 'Card') + ' (Copy)';
    loadDraft(normalizeCardObject(copy, copy.id), null, true);
    showBanner('Duplicated card as a new unsaved draft.', '');
  });

  // Card metadata bindings
  cardKeyInput.addEventListener('input', function () {
    cardDraft.id = cardKeyInput.value.trim();
    markDirty(true);
  });

  cardNameInput.addEventListener('input', function () {
    cardDraft.name = cardNameInput.value;
    markDirty(true);
  });

  cardPathInput.addEventListener('input', function () {
    cardDraft.path = cardPathInput.value.trim();
    markDirty(true);
  });

  accessAtGroup.addEventListener('change', function () {
    const checked = [];
    accessAtGroup.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
      checked.push(cb.value);
    });
    cardDraft.accessAt = checked.length ? checked : ['everywhere'];
    markDirty(true);
  });

  // Section bindings
  btnAddSection.addEventListener('click', function () {
    syncActiveEditorToDraft();
    cardDraft.sections.push(createBlankSection(cardDraft.sections.length));
    activeSectionIndex = cardDraft.sections.length - 1;
    renderSectionsList();
    renderActiveSectionMeta();
    loadActiveSlotIntoEditors();
    markDirty(true);
  });

  sectionTitleInput.addEventListener('input', function () {
    cardDraft.sections[activeSectionIndex].title = sectionTitleInput.value;
    renderSectionsList();
    updateHtmlSlotLabel();
    markDirty(true);
  });

  sectionTypeSelect.addEventListener('change', function () {
    cardDraft.sections[activeSectionIndex].type = sectionTypeSelect.value;
    renderSectionsList();
    markDirty(true);
  });

  sectionModeSelect.addEventListener('change', function () {
    cardDraft.sections[activeSectionIndex].mode = sectionModeSelect.value;
    markDirty(true);
  });

  sectionStageInput.addEventListener('input', function () {
    cardDraft.sections[activeSectionIndex].programStage = sectionStageInput.value.trim();
    renderSectionsList();
    markDirty(true);
  });

  // Option Sets manual add
  btnAddOptionSet.addEventListener('click', function () {
    const fUid = optFieldUidInput.value.trim();
    const oUid = optSetUidInput.value.trim();
    if (!fUid || !oUid) return;
    cardDraft.optionSets[fUid] = oUid;
    optFieldUidInput.value = '';
    optSetUidInput.value = '';
    renderOptionSetsList();
    markDirty(true);
  });

  // Mode & slot switches
  modeVisualBtn.addEventListener('click', function () { setEditorMode('visual'); });
  modeHtmlBtn.addEventListener('click', function () { setEditorMode('html'); });
  modePreviewBtn.addEventListener('click', function () { setEditorMode('preview'); });

  slotTabs.querySelectorAll('button[data-slot]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setActiveSlot(btn.dataset.slot);
    });
  });

  // WYSIWYG toolbar commands
  document.querySelectorAll('.tb-btn[data-cmd]').forEach(function (btn) {
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      restoreVisualSelection();
      document.execCommand(btn.dataset.cmd, false, null);
      syncVisualAfterMutation();
      saveVisualSelection();
    });
  });

  tbBlockFormat.addEventListener('change', function () {
    restoreVisualSelection();
    document.execCommand('formatBlock', false, '<' + tbBlockFormat.value + '>');
    syncVisualAfterMutation();
    saveVisualSelection();
  });

  tbForeColor.addEventListener('input', function () {
    restoreVisualSelection();
    document.execCommand('foreColor', false, tbForeColor.value);
    syncVisualAfterMutation();
  });

  tbHiliteColor.addEventListener('input', function () {
    const cell = getActiveTableCell();
    if (cell) {
      cell.style.backgroundColor = tbHiliteColor.value;
      syncVisualAfterMutation();
    } else {
      restoreVisualSelection();
      document.execCommand('hiliteColor', false, tbHiliteColor.value);
      syncVisualAfterMutation();
    }
  });

  btnToggleTablePopover.addEventListener('click', function () {
    tablePopover.classList.toggle('hidden');
  });
  btnInsertTableCancel.addEventListener('click', function () {
    tablePopover.classList.add('hidden');
  });
  btnInsertTableConfirm.addEventListener('click', insertConfiguredTable);
  btnTblAddRow.addEventListener('click', addTableRowBelow);
  btnTblDelRow.addEventListener('click', deleteActiveTableRow);
  btnTblAddCol.addEventListener('click', addTableColumnRight);
  btnTblDelCol.addEventListener('click', deleteActiveTableColumn);
  btnTblBorder.addEventListener('click', toggleActiveTableBorders);

  visualCanvas.addEventListener('keyup', saveVisualSelection);
  visualCanvas.addEventListener('mouseup', saveVisualSelection);
  visualCanvas.addEventListener('blur', saveVisualSelection);
  visualCanvas.addEventListener('input', function () {
    cardDraft.sections[activeSectionIndex][activeSlot] = visualCanvas.innerHTML;
    markDirty(true);
  });

  // HTML Editor bindings
  htmlEditor.addEventListener('input', function () {
    cardDraft.sections[activeSectionIndex][activeSlot] = htmlEditor.value;
    markDirty(true);
  });

  btnFormatHtml.addEventListener('click', function () {
    htmlEditor.value = formatHtmlString(htmlEditor.value);
    cardDraft.sections[activeSectionIndex][activeSlot] = htmlEditor.value;
    markDirty(true);
  });

  // Preview bindings
  previewModeSampleBtn.addEventListener('click', function () {
    previewMode = 'sample';
    previewModeSampleBtn.setAttribute('aria-pressed', 'true');
    previewModeEnrollmentBtn.setAttribute('aria-pressed', 'false');
    previewEnrollmentBar.classList.add('hidden');
    renderLivePreview();
  });

  previewModeEnrollmentBtn.addEventListener('click', function () {
    previewMode = 'enrollment';
    previewModeSampleBtn.setAttribute('aria-pressed', 'false');
    previewModeEnrollmentBtn.setAttribute('aria-pressed', 'true');
    previewEnrollmentBar.classList.remove('hidden');
    renderLivePreview();
  });

  btnRefreshPreview.addEventListener('click', renderLivePreview);
  btnLoadEnrollment.addEventListener('click', loadRealEnrollmentForPreview);
  btnPrintPreview.addEventListener('click', function () {
    if (previewFrame.contentWindow) {
      previewFrame.contentWindow.focus();
      previewFrame.contentWindow.print();
    }
  });

  // Right Inspector Tabs
  function setInspectorTab(active) {
    tabFields.setAttribute('aria-pressed', String(active === 'fields'));
    tabSystem.setAttribute('aria-pressed', String(active === 'system'));
    tabBlocks.setAttribute('aria-pressed', String(active === 'blocks'));

    inspectorFields.classList.toggle('hidden', active !== 'fields');
    inspectorSystem.classList.toggle('hidden', active !== 'system');
    inspectorBlocks.classList.toggle('hidden', active !== 'blocks');
  }

  tabFields.addEventListener('click', function () { setInspectorTab('fields'); });
  tabSystem.addEventListener('click', function () { setInspectorTab('system'); });
  tabBlocks.addEventListener('click', function () { setInspectorTab('blocks'); });

  programSelect.addEventListener('change', function () {
    selectedProgram = programs.find(function (p) { return p.id === programSelect.value; }) || null;
    populateStagePickers();
    renderMetadataLists();
  });

  fieldSearchInput.addEventListener('input', renderMetadataLists);
  stageFilterSelect.addEventListener('change', renderMetadataLists);

  // Quick Inserts
  btnInsertQr.addEventListener('click', function () {
    insertTextAtCursor('{QRCode}');
  });

  btnInsertGrowth.addEventListener('click', function () {
    insertTextAtCursor('{growthChart}');
  });

  btnInsertRepeat.addEventListener('click', function () {
    const stageUid = repeatStageSelect.value.trim();
    const stageAttr = stageUid && KEY_PATTERN.test(stageUid) ? ' data-stage="' + stageUid + '"' : '';
    const html =
      '<table class="bordered" width="100%" style="border-collapse:collapse;">' +
      '<thead><tr style="background:#f4f6f6;"><th>#</th><th>Date</th><th>Details</th><th>Provider</th></tr></thead>' +
      '<tbody><tr data-repeat="events"' + stageAttr + '><td>{eventIndex}</td><td>{occurredAt}</td><td>&nbsp;</td><td>{me.firstName} {me.surname}</td></tr></tbody>' +
      '</table><p></p>';
    insertHtmlAtCursor(html);
  });

  btnInsertSuffix.addEventListener('click', function () {
    const key = suffixKeyInput.value.trim();
    const text = suffixTextInput.value;
    if (!key) {
      showBanner('Enter a Field UID or placeholder key for the conditional suffix.', 'warn');
      suffixKeyInput.focus();
      return;
    }
    insertTextAtCursor('[[suffix:' + key + ':' + text + ']]');
  });

  // JSON Modal bindings
  btnOpenImport.addEventListener('click', openJsonModal);
  btnCloseJsonModal.addEventListener('click', closeJsonModal);
  btnCloseJsonModal2.addEventListener('click', closeJsonModal);
  jsonModalBackdrop.addEventListener('click', function (e) {
    if (e.target === jsonModalBackdrop) closeJsonModal();
  });

  btnDownloadJson.addEventListener('click', function () {
    const payload = serializeCardDraft();
    const filename = (payload.id || 'patient-card') + '.json';
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    jsonModalFeedback.textContent = 'Downloaded ' + filename + '.';
  });

  btnCopyJson.addEventListener('click', function () {
    const text = JSON.stringify(serializeCardDraft(), null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        jsonModalFeedback.textContent = 'Copied formatted JSON to clipboard.';
      });
    } else {
      jsonModalTextarea.select();
      document.execCommand('copy');
      jsonModalFeedback.textContent = 'Copied formatted JSON to clipboard.';
    }
  });

  jsonFileInput.addEventListener('change', function () {
    const file = jsonFileInput.files && jsonFileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      jsonModalTextarea.value = String(reader.result || '');
      applyImportedJsonText(jsonModalTextarea.value);
      jsonFileInput.value = '';
    };
    reader.readAsText(file);
  });

  btnLoadSelectedImport.addEventListener('click', function () {
    if (!Array.isArray(pendingImportArray)) return;
    const idx = parseInt(importArraySelect.value, 10);
    const chosen = pendingImportArray[idx];
    if (!chosen) return;
    try {
      const normalized = normalizeCardObject(chosen, '');
      const matchingSaved = datastoreKeys.includes(normalized.id) ? normalized.id : null;
      loadDraft(normalized, matchingSaved, true);
      closeJsonModal();
      showBanner('Imported "' + (normalized.name || normalized.id) + '" from array. Click Save Card to publish.', 'ok');
    } catch (err) {
      jsonModalFeedback.textContent = err.message;
    }
  });

  btnApplyImportJson.addEventListener('click', function () {
    applyImportedJsonText(jsonModalTextarea.value);
  });

  // Start boot
  boot();
})();
