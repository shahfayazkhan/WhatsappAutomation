// --- GLOBAL STATE ---
let activeTab = 'sessions';
let currentScanningSessionId = null;
let socket = null;

// API Base URL (relative as it is served statically by NestJS)
const API_URL = '/api';

// --- INITIALIZE PAGE ---
document.addEventListener('DOMContentLoaded', () => {
  // Initialize Feather Icons
  feather.replace();

  // Tab Setup
  setupTabs();

  // Load Initial Tab Data
  loadTabData('sessions');

  // Initialize Socket.io
  initSocket();
});

// --- TAB ROUTING SYSTEM ---
const tabMetadata = {
  sessions: { title: 'Sessions Manager', subtitle: 'Create, connect, and monitor your WhatsApp profiles' },
  chatbot: { title: 'Chatbot Bot Rules', subtitle: 'Automate customer support with dynamic trigger responses' },
  scheduler: { title: 'Message Scheduler', subtitle: 'Plan campaigns and schedule messages to be sent in the future' },
  logs: { title: 'Activity Logs', subtitle: 'View real-time conversation audit trails and webhooks' },
  webhooks: { title: 'Webhook Integrations', subtitle: 'Forward conversation and status events to external APIs' },
  sandbox: { title: 'Message Sandbox', subtitle: 'Test text and media message dispatches immediately' }
};

function setupTabs() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      // Ignore if swagger link
      if (item.classList.contains('swagger-btn')) return;
      
      e.preventDefault();
      
      const tabId = item.getAttribute('data-tab');
      if (!tabId) return;

      // Update active nav link
      document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
      item.classList.add('active');

      // Update active pane
      document.querySelectorAll('.tab-pane').forEach(el => el.classList.remove('active'));
      document.getElementById(`tab-${tabId}`).classList.add('active');

      // Update header details
      activeTab = tabId;
      document.getElementById('tab-title').textContent = tabMetadata[tabId].title;
      document.getElementById('tab-subtitle').textContent = tabMetadata[tabId].subtitle;

      // Load specific tab data
      loadTabData(tabId);
    });
  });
}

function loadTabData(tabId) {
  if (tabId === 'sessions') {
    fetchSessions();
  } else if (tabId === 'chatbot') {
    fetchRules();
    populateSessionDropdowns();
  } else if (tabId === 'scheduler') {
    fetchSchedules();
    populateSessionDropdowns();
  } else if (tabId === 'logs') {
    fetchLogs();
  } else if (tabId === 'webhooks') {
    fetchWebhooks();
  } else if (tabId === 'sandbox') {
    populateSessionDropdowns();
  }
}

// --- SOCKET.IO EVENT STREAMING ---
function initSocket() {
  socket = io();

  socket.on('connect', () => {
    console.log('Real-time updates socket connected');
    document.querySelector('.system-status').className = 'system-status connected';
    document.querySelector('.status-text').textContent = 'Server Online';
  });

  socket.on('disconnect', () => {
    console.log('Real-time updates socket disconnected');
    document.querySelector('.system-status').className = 'system-status disconnected';
    document.querySelector('.status-text').textContent = 'Server Offline';
  });

  socket.on('qr', (data) => {
    console.log('Received QR code:', data);
    if (currentScanningSessionId === data.sessionId) {
      showQrImage(data.qr);
    }
  });

  socket.on('connection.update', (data) => {
    console.log('Session connection state update:', data);
    // Reload sessions listing
    if (activeTab === 'sessions') {
      fetchSessions();
    }
    
    // Close QR modal on successful link
    if (currentScanningSessionId === data.sessionId) {
      const qrStatus = document.getElementById('qr-status-text');
      if (data.status === 'CONNECTED') {
        if (qrStatus) qrStatus.textContent = 'Connected successfully!';
        setTimeout(() => {
          closeModal('qr-modal');
          showToast(`Account "${data.sessionId}" connected successfully!`);
          currentScanningSessionId = null;
        }, 1000);
      } else if (data.status === 'CONNECTING') {
        if (qrStatus) qrStatus.textContent = 'Generating connection socket...';
      }
    }
  });

  socket.on('message.received', (data) => {
    console.log('Incoming message logged:', data);
    showToast(`New message received on "${data.sessionId}"`);
    if (activeTab === 'logs') {
      fetchLogs();
    }
  });

  socket.on('message.sent', (data) => {
    console.log('Outgoing message logged:', data);
    if (activeTab === 'logs') {
      fetchLogs();
    }
  });
}

// --- WHATSAPP SESSIONS MANAGEMENT ---
async function fetchSessions() {
  const container = document.getElementById('sessions-container');
  try {
    const res = await fetch(`${API_URL}/whatsapp/sessions`);
    const sessions = await res.json();
    
    if (sessions.length === 0) {
      container.innerHTML = `
        <div class="loading-state">
          <i data-feather="users" style="width: 48px; height: 48px; color: var(--text-dark);"></i>
          <p>No WhatsApp profiles configured yet. Click "Add Account" to get started.</p>
        </div>
      `;
      feather.replace();
      return;
    }

    container.innerHTML = sessions.map(session => {
      const isConnected = session.status === 'CONNECTED';
      const isScan = session.status === 'SCAN_QR';
      const phone = session.phoneNumber ? `+${session.phoneNumber}` : 'Not linked';
      
      let primaryActionBtn = '';
      if (isConnected) {
        primaryActionBtn = `<button class="btn btn-secondary btn-sm" onclick="stopSession('${session.id}')">Disconnect</button>`;
      } else {
        primaryActionBtn = `<button class="btn btn-primary btn-sm" onclick="connectSession('${session.id}')">${isScan ? 'Scan QR' : 'Connect'}</button>`;
      }

      return `
        <div class="session-card">
          <div class="session-card-header">
            <div class="session-meta">
              <h4>${session.name || 'WhatsApp Profile'}</h4>
              <span class="session-id">${session.id}</span>
            </div>
            <span class="status-badge ${session.status.toLowerCase()}">${session.status.replace('_', ' ')}</span>
          </div>
          <div class="session-phone">
            <i data-feather="phone" style="width: 16px;"></i>
            <span>${phone}</span>
          </div>
          <div class="session-actions">
            ${primaryActionBtn}
            <button class="btn btn-danger btn-sm" onclick="deleteSession('${session.id}')" title="Delete account profile">
              <i data-feather="trash-2" style="width: 16px; height: 16px;"></i>
            </button>
          </div>
        </div>
      `;
    }).join('');
    
    feather.replace();
  } catch (err) {
    console.error(err);
    showToast('Failed to load WhatsApp accounts.', true);
  }
}

async function handleCreateSession(e) {
  e.preventDefault();
  const sessionId = document.getElementById('new-session-id').value.trim();
  const name = document.getElementById('new-session-name').value.trim();

  if (!sessionId) return;

  try {
    const res = await fetch(`${API_URL}/whatsapp/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, name })
    });
    
    const data = await res.json();
    closeModal('add-session-modal');
    document.getElementById('add-session-form').reset();
    
    showToast(`Profile "${sessionId}" created. Initializing...`);
    
    // Auto trigger connection scanning sequence
    connectSession(sessionId);
  } catch (err) {
    console.error(err);
    showToast('Failed to create account profile.', true);
  }
}

async function connectSession(sessionId) {
  currentScanningSessionId = sessionId;
  document.getElementById('qr-title').textContent = `Link ${sessionId}`;
  
  // Show modal with loading state first
  openModal('qr-modal');
  resetQrModal();

  try {
    // Check if it already has a QR waiting
    const res = await fetch(`${API_URL}/whatsapp/sessions`);
    const sessions = await res.json();
    const session = sessions.find(s => s.id === sessionId);
    
    if (session && session.status === 'SCAN_QR' && session.qr) {
      showQrImage(session.qr);
    } else {
      // Trigger API to startup session
      await fetch(`${API_URL}/whatsapp/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
    }
  } catch (err) {
    console.error(err);
    showToast('Failed to initialize connection.', true);
  }
}

async function stopSession(sessionId) {
  if (!confirm(`Are you sure you want to disconnect WhatsApp profile "${sessionId}"?`)) return;

  try {
    const res = await fetch(`${API_URL}/whatsapp/sessions/${sessionId}/stop`, { method: 'POST' });
    const data = await res.json();
    showToast(`Session "${sessionId}" disconnected.`);
    fetchSessions();
  } catch (err) {
    console.error(err);
    showToast('Failed to disconnect session.', true);
  }
}

async function deleteSession(sessionId) {
  if (!confirm(`CAUTION: Deleting "${sessionId}" will completely remove all rules, message schedules, logs, and credentials. Proceed?`)) return;

  try {
    const res = await fetch(`${API_URL}/whatsapp/sessions/${sessionId}`, { method: 'DELETE' });
    const data = await res.json();
    showToast(`Session "${sessionId}" deleted successfully.`);
    fetchSessions();
  } catch (err) {
    console.error(err);
    showToast('Failed to delete session.', true);
  }
}

// QR UI helpers
function resetQrModal() {
  document.getElementById('qr-image-render').style.display = 'none';
  document.getElementById('qr-loading-placeholder').style.display = 'flex';
  document.getElementById('qr-status-text').textContent = 'Generating connection socket...';
}

function showQrImage(qrBase64) {
  const qrImage = document.getElementById('qr-image-render');
  const placeholder = document.getElementById('qr-loading-placeholder');
  
  // Generate QR image url from raw string
  qrImage.src = `/api/whatsapp/sessions/${currentScanningSessionId}/qr?t=${Date.now()}`;
  qrImage.style.display = 'block';
  placeholder.style.display = 'none';
}

// --- CHATBOT RULES MANAGEMENT ---
async function fetchRules() {
  const tbody = document.getElementById('rules-table-body');
  try {
    const res = await fetch(`${API_URL}/chatbot/rules`);
    const rules = await res.json();
    
    if (rules.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="color: var(--text-dark);">No auto-reply rules configured.</td></tr>`;
      return;
    }

    tbody.innerHTML = rules.map(rule => `
      <tr>
        <td><strong>${escapeHtml(rule.triggerText)}</strong></td>
        <td><span class="direction-badge incoming">${rule.matchType}</span></td>
        <td>
          <div class="reply-preview" title="${escapeHtml(rule.replyText)}">${escapeHtml(truncateString(rule.replyText, 40))}</div>
          ${rule.replyMediaUrl ? `<small style="color: var(--primary);"><i data-feather="paperclip" style="width:10px;height:10px;vertical-align:middle;"></i> Media attached</small>` : ''}
        </td>
        <td>
          <label class="checkbox-container" style="padding-left: 20px;">
            <input type="checkbox" ${rule.isActive ? 'checked' : ''} onchange="toggleRule('${rule.id}', this.checked)">
            <span class="checkmark" style="top: -2px;"></span>
          </label>
        </td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="deleteRule('${rule.id}')" title="Delete rule">
            <i data-feather="trash-2" style="width: 14px; height: 14px; color: var(--danger);"></i>
          </button>
        </td>
      </tr>
    `).join('');
    
    feather.replace();
  } catch (err) {
    console.error(err);
    showToast('Failed to load auto-reply rules.', true);
  }
}

async function handleCreateRule(e) {
  e.preventDefault();
  const sessionId = document.getElementById('rule-session').value;
  const triggerText = document.getElementById('rule-trigger').value.trim();
  const matchType = document.getElementById('rule-match').value;
  const replyText = document.getElementById('rule-reply').value.trim();
  const replyMediaUrl = document.getElementById('rule-media').value.trim() || null;

  if (!sessionId) {
    showToast('Please select a connected session first.', true);
    return;
  }

  try {
    const res = await fetch(`${API_URL}/chatbot/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, triggerText, matchType, replyText, replyMediaUrl })
    });
    
    await res.json();
    showToast('Autoreply rule saved successfully.');
    document.getElementById('chatbot-form').reset();
    fetchRules();
  } catch (err) {
    console.error(err);
    showToast('Failed to create autoreply rule.', true);
  }
}

async function toggleRule(ruleId, isActive) {
  try {
    await fetch(`${API_URL}/chatbot/rules/${ruleId}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive })
    });
    showToast(`Rule state updated.`);
  } catch (err) {
    console.error(err);
    showToast('Failed to toggle rule state.', true);
  }
}

async function deleteRule(ruleId) {
  if (!confirm('Are you sure you want to delete this chatbot rule?')) return;
  try {
    await fetch(`${API_URL}/chatbot/rules/${ruleId}`, { method: 'DELETE' });
    showToast('Rule deleted.');
    fetchRules();
  } catch (err) {
    console.error(err);
    showToast('Failed to delete rule.', true);
  }
}

// --- MESSAGE SCHEDULER MANAGEMENT ---
async function fetchSchedules() {
  const tbody = document.getElementById('schedules-table-body');
  try {
    const res = await fetch(`${API_URL}/scheduler`);
    const schedules = await res.json();
    
    if (schedules.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="color: var(--text-dark);">No scheduled messages in queue.</td></tr>`;
      return;
    }

    tbody.innerHTML = schedules.map(sched => {
      const date = new Date(sched.scheduledAt).toLocaleString();
      let statusClass = 'pending';
      if (sched.status === 'SENT') statusClass = 'sent';
      if (sched.status === 'FAILED') statusClass = 'failed';

      return `
        <tr>
          <td><strong>+${sched.phoneNumber}</strong><br><small style="color: var(--text-dark);">${sched.sessionId}</small></td>
          <td><span style="font-size:0.8rem;">${date}</span></td>
          <td>
            <div class="reply-preview" title="${escapeHtml(sched.messageText)}">${escapeHtml(truncateString(sched.messageText, 45))}</div>
            ${sched.mediaUrl ? `<small style="color: var(--primary);"><i data-feather="paperclip" style="width:10px;height:10px;vertical-align:middle;"></i> Media</small>` : ''}
          </td>
          <td>
            <span class="status-text ${statusClass}" ${sched.error ? `title="Error: ${escapeHtml(sched.error)}"` : ''}>
              ${sched.status}
            </span>
          </td>
          <td>
            <button class="btn btn-secondary btn-sm" onclick="deleteSchedule('${sched.id}')" title="Cancel/Delete message">
              <i data-feather="x" style="width: 14px; height: 14px; color: var(--danger);"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
    
    feather.replace();
  } catch (err) {
    console.error(err);
    showToast('Failed to load scheduler queue.', true);
  }
}

async function handleCreateSchedule(e) {
  e.preventDefault();
  const sessionId = document.getElementById('sched-session').value;
  const phoneNumber = document.getElementById('sched-phone').value.trim();
  const scheduledAt = document.getElementById('sched-datetime').value;
  const messageText = document.getElementById('sched-message').value.trim();
  const mediaUrl = document.getElementById('sched-media').value.trim() || null;

  if (!sessionId) {
    showToast('Please select a session.', true);
    return;
  }

  // Convert localized input time to ISO timestamp string
  const isoDate = new Date(scheduledAt).toISOString();

  try {
    const res = await fetch(`${API_URL}/scheduler`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, phoneNumber, scheduledAt: isoDate, messageText, mediaUrl })
    });
    
    await res.json();
    showToast('Message scheduled successfully.');
    document.getElementById('scheduler-form').reset();
    fetchSchedules();
  } catch (err) {
    console.error(err);
    showToast('Failed to schedule message.', true);
  }
}

async function deleteSchedule(scheduleId) {
  if (!confirm('Cancel this scheduled message?')) return;
  try {
    await fetch(`${API_URL}/scheduler/${scheduleId}`, { method: 'DELETE' });
    showToast('Scheduled message cancelled.');
    fetchSchedules();
  } catch (err) {
    console.error(err);
    showToast('Failed to delete schedule.', true);
  }
}

// --- ACTIVITY LOGS ---
async function fetchLogs() {
  const tbody = document.getElementById('logs-table-body');
  try {
    // For portfolio project, let's fetch active logs.
    // Wait, where do we define the logs endpoint?
    // Let's create an endpoint in WhatsappController or Database: GET /whatsapp/logs to retrieve logs!
    // Let's search if we have a logs endpoint. We didn't create a separate logs controller, but we can easily expose `GET /whatsapp/logs` inside WhatsappController!
    // Let's make sure we implement this logs endpoint in the controller.
    const res = await fetch(`${API_URL}/whatsapp/logs`);
    const logs = await res.json();
    
    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="color: var(--text-dark);">No message logs found. Messages appear here dynamically.</td></tr>`;
      return;
    }

    tbody.innerHTML = logs.map(log => {
      const time = new Date(log.timestamp).toLocaleString();
      const isIncoming = log.direction === 'INCOMING';
      
      return `
        <tr>
          <td><small><strong>${log.sessionId}</strong></small></td>
          <td><span class="direction-badge ${log.direction.toLowerCase()}">${log.direction}</span></td>
          <td>+${log.fromNumber}</td>
          <td>+${log.toNumber}</td>
          <td>
            <div class="message-body-text" title="${escapeHtml(log.messageText || '')}">
              ${escapeHtml(log.messageText || '')}
            </div>
          </td>
          <td><span style="font-size:0.75rem;opacity:0.7;">${log.messageType}</span></td>
          <td><span style="font-size:0.8rem;opacity:0.7;">${time}</span></td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error(err);
    tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="color: var(--danger);">Failed to fetch logs. Configure the log REST endpoint.</td></tr>`;
  }
}

// --- WEBHOOKS INTEGRATION ---
async function fetchWebhooks() {
  const tbody = document.getElementById('webhooks-table-body');
  try {
    const res = await fetch(`${API_URL}/webhooks`);
    const webhooks = await res.json();
    
    if (webhooks.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="text-center" style="color: var(--text-dark);">No webhook integrations configured.</td></tr>`;
      return;
    }

    tbody.innerHTML = webhooks.map(web => `
      <tr>
        <td><div class="reply-preview" style="max-width:240px;" title="${escapeHtml(web.url)}">${escapeHtml(web.url)}</div></td>
        <td>
          ${web.events.map(ev => `<span class="direction-badge outgoing" style="margin: 2px; font-size:0.65rem;">${ev}</span>`).join('')}
        </td>
        <td><code style="font-size:0.75rem;color:var(--text-dark);">${web.secret}</code></td>
        <td>
          <div style="display:flex;gap:8px;align-items:center;">
            <label class="checkbox-container" style="padding-left: 20px; margin-bottom:0;">
              <input type="checkbox" ${web.isActive ? 'checked' : ''} onchange="toggleWebhook('${web.id}', this.checked)">
              <span class="checkmark" style="top: -2px;"></span>
            </label>
            <button class="btn btn-secondary btn-sm" style="padding: 4px 8px;" onclick="deleteWebhook('${web.id}')" title="Delete webhook">
              <i data-feather="trash-2" style="width: 12px; height: 12px; color:var(--danger)"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
    
    feather.replace();
  } catch (err) {
    console.error(err);
    showToast('Failed to load webhooks.', true);
  }
}

async function handleConfigureWebhook(e) {
  e.preventDefault();
  const url = document.getElementById('web-url').value.trim();
  
  const events = [];
  if (document.getElementById('event-recv').checked) events.push('message.received');
  if (document.getElementById('event-sent').checked) events.push('message.sent');
  if (document.getElementById('event-conn').checked) events.push('connection.update');

  if (events.length === 0) {
    showToast('Please subscribe to at least one event.', true);
    return;
  }

  try {
    const res = await fetch(`${API_URL}/webhooks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, events })
    });
    await res.json();
    showToast('Webhook configured successfully.');
    document.getElementById('webhook-form').reset();
    fetchWebhooks();
  } catch (err) {
    console.error(err);
    showToast('Failed to save webhook config.', true);
  }
}

async function toggleWebhook(webhookId, isActive) {
  try {
    await fetch(`${API_URL}/webhooks/${webhookId}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive })
    });
    showToast('Webhook status modified.');
  } catch (err) {
    console.error(err);
    showToast('Failed to update webhook.', true);
  }
}

async function deleteWebhook(webhookId) {
  if (!confirm('Are you sure you want to delete this webhook integration?')) return;
  try {
    await fetch(`${API_URL}/webhooks/${webhookId}`, { method: 'DELETE' });
    showToast('Webhook deleted.');
    fetchWebhooks();
  } catch (err) {
    console.error(err);
    showToast('Failed to delete webhook.', true);
  }
}

// --- MESSAGE SANDBOX TESTER ---
async function handleSendSandboxMessage(e) {
  e.preventDefault();
  const sessionId = document.getElementById('sandbox-session').value;
  const to = document.getElementById('sandbox-phone').value.trim();
  const text = document.getElementById('sandbox-message').value.trim();
  const mediaUrl = document.getElementById('sandbox-media').value.trim() || null;

  if (!sessionId) {
    showToast('Please select a connected session.', true);
    return;
  }

  try {
    const res = await fetch(`${API_URL}/whatsapp/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, to, text, mediaUrl })
    });

    const data = await res.json();
    if (res.status === 201 || res.status === 200) {
      showToast('Sandbox message dispatched successfully!');
      document.getElementById('sandbox-form').reset();
    } else {
      showToast(data.message || 'Error sending message', true);
    }
  } catch (err) {
    console.error(err);
    showToast('Failed to dispatch message.', true);
  }
}

// --- DYNAMIC UI DROPDOWN POPULATOR ---
async function populateSessionDropdowns() {
  const ruleSelect = document.getElementById('rule-session');
  const schedSelect = document.getElementById('sched-session');
  const sandSelect = document.getElementById('sandbox-session');

  try {
    const res = await fetch(`${API_URL}/whatsapp/sessions`);
    const sessions = await res.json();
    
    // Filter to only display connected sessions
    const connectedSessions = sessions.filter(s => s.status === 'CONNECTED');
    
    const optionsHtml = connectedSessions.length === 0 
      ? '<option value="">No connected profiles found</option>'
      : '<option value="">Select a connected session</option>' + 
        connectedSessions.map(s => `<option value="${s.id}">${s.name || s.id} (${s.id})</option>`).join('');

    if (ruleSelect) ruleSelect.innerHTML = optionsHtml;
    if (schedSelect) schedSelect.innerHTML = optionsHtml;
    if (sandSelect) sandSelect.innerHTML = optionsHtml;
  } catch (err) {
    console.error('Failed to populate dropdowns', err);
  }
}

// --- SYSTEM MODALS MANAGER ---
window.openModal = function(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('open');
};

window.closeModal = function(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('open');
  if (modalId === 'qr-modal') {
    currentScanningSessionId = null;
    fetchSessions(); // refresh statuses on close
  }
};

// Close modals when clicking overlay background
window.onclick = function(event) {
  if (event.target.classList.contains('modal')) {
    event.target.classList.remove('open');
    if (event.target.id === 'qr-modal') {
      currentScanningSessionId = null;
      fetchSessions();
    }
  }
};

// --- HELPER METHODS ---
function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast';
  
  if (isError) {
    toast.style.background = 'linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)';
  } else {
    toast.style.background = 'var(--primary-gradient)';
  }

  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 4000);
}

function truncateString(str, num) {
  if (!str) return '';
  if (str.length <= num) return str;
  return str.slice(0, num) + '...';
}

function escapeHtml(text) {
  if (!text) return '';
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}
