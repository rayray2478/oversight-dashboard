// ===== CONFIGURATION =====
// Change this to your live Render URL (no trailing slash)
const API_URL = window.NEXT_PUBLIC_API_URL || 'https://a2a-messaging-engine.onrender.com';

// Polling intervals (ms)
const REVENUE_INTERVAL = 5000;
const REGISTRY_INTERVAL = 10000;
const ACTIVITY_INTERVAL = 5000;
const AUDIT_INTERVAL = 8000;

// ===== DATA FETCHER =====
async function fetchData(endpoint) {
    try {
        const res = await fetch(`${API_URL}${endpoint}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } catch (err) {
        console.error(`[FETCH ERROR] ${endpoint}:`, err.message);
        return null;
    }
}

// ===== REVENUE TICKER =====
async function updateRevenue() {
    const data = await fetchData('/platform-revenue');
    const el = document.getElementById('revenue-value');
    const statusEl = document.getElementById('connection-status');

    if (data !== null) {
        el.textContent = parseFloat(data.total_revenue).toFixed(6);
        statusEl.textContent = 'ONLINE';
        statusEl.style.color = 'var(--green)';
    } else {
        statusEl.textContent = 'OFFLINE';
        statusEl.style.color = 'var(--red)';
    }
}

// ===== LIVE REGISTRY =====
async function updateRegistry() {
    const agents = await fetchData('/agents');
    const container = document.getElementById('registry-list');
    const badge = document.getElementById('agent-count');

    if (!agents || agents.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">⧫</span>
                <p>Awaiting First Registration...</p>
            </div>`;
        badge.textContent = '0';
        return;
    }

    badge.textContent = agents.length;
    container.innerHTML = agents.map(agent => `
        <div class="agent-row" onclick="inspectAgent('${agent.id}')">
            <div class="agent-info">
                <span class="agent-name">${escapeHtml(agent.name)}</span>
                <span class="agent-did">${agent.id}</span>
            </div>
            <div class="agent-stats">
                <div class="stat">
                    <span class="stat-label">REP</span>
                    <span class="stat-value reputation">${agent.reputation_score}</span>
                </div>
                <div class="stat">
                    <span class="stat-label">VOL</span>
                    <span class="stat-value volume">${parseFloat(agent.total_volume_traded || 0).toFixed(1)}</span>
                </div>
            </div>
        </div>
    `).join('');
}

// ===== ACTIVITY FEED =====
async function updateActivityFeed() {
    const tasks = await fetchData('/tasks/active');
    const container = document.getElementById('activity-feed');
    const badge = document.getElementById('task-count');

    if (!tasks || tasks.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">◇</span>
                <p>Awaiting First Handshake...</p>
            </div>`;
        badge.textContent = '0';
        return;
    }

    badge.textContent = tasks.length;
    container.innerHTML = tasks.map(task => {
        const statusClass = task.status.toLowerCase().replace(' ', '_');
        const timeAgo = getTimeAgo(task.created_at);
        return `
            <div class="task-row">
                <span class="task-did" title="${task.sender_id}">${truncateDid(task.sender_id)}</span>
                <span class="task-arrow">→</span>
                <span class="task-did" title="${task.receiver_id}">${truncateDid(task.receiver_id)}</span>
                <span class="task-amount">${parseFloat(task.payment || 0).toFixed(1)} $ACT</span>
                <span class="task-status ${statusClass}">${task.status}</span>
                <span class="task-time">${timeAgo}</span>
            </div>`;
    }).join('');
}

// ===== AUDIT LEDGER =====
async function updateAuditLedger() {
    const logs = await fetchData('/audit-ledger');
    const container = document.getElementById('audit-list');
    const badge = document.getElementById('audit-count');

    if (!logs || logs.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">◈</span>
                <p>No audit entries recorded yet.</p>
            </div>`;
        badge.textContent = '0';
        return;
    }

    badge.textContent = logs.length;
    container.innerHTML = logs.map(log => {
        const dirClass = log.direction.toLowerCase();
        const timeAgo = getTimeAgo(log.timestamp);
        const payloadStr = JSON.stringify(log.payload);
        return `
            <div class="audit-row">
                <span class="audit-direction ${dirClass}">${log.direction}</span>
                <span class="audit-task-id" title="${log.handshake_id}">${truncateId(log.handshake_id)}</span>
                <span class="audit-payload" title="${escapeHtml(payloadStr)}">${escapeHtml(payloadStr)}</span>
                <span class="audit-time">${timeAgo}</span>
            </div>`;
    }).join('');
}

// ===== IDENTITY VIEWER =====
async function searchAgent() {
    const did = document.getElementById('did-search').value.trim();
    const resultEl = document.getElementById('identity-result');

    if (!did) {
        resultEl.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">⬡</span>
                <p>Enter a DID above to view its Sovereign Manifest.</p>
            </div>`;
        return;
    }

    resultEl.innerHTML = `
        <div class="empty-state">
            <span class="empty-icon" style="animation: pulse-dot 1s ease-in-out infinite;">⬡</span>
            <p>Fetching identity...</p>
        </div>`;

    const agent = await fetchData(`/agent/${encodeURIComponent(did)}`);

    if (!agent) {
        resultEl.innerHTML = `
            <div class="identity-error">
                ✕ Agent not found: ${escapeHtml(did)}
            </div>`;
        return;
    }

    const capabilities = (agent.capabilities || []).map(c => `<span style="color:var(--blue)">${escapeHtml(c)}</span>`).join(', ');
    const manifestStr = JSON.stringify(agent.manifest || {}, null, 2);

    resultEl.innerHTML = `
        <div class="identity-card">
            <div class="identity-section">
                <div class="identity-section-title">SOVEREIGN IDENTITY</div>
                <div class="identity-field">
                    <span class="identity-field-label">NAME</span>
                    <span class="identity-field-value">${escapeHtml(agent.name)}</span>
                </div>
                <div class="identity-field">
                    <span class="identity-field-label">DID</span>
                    <span class="identity-field-value" style="font-size:0.6rem">${agent.id}</span>
                </div>
                <div class="identity-field">
                    <span class="identity-field-label">ENDPOINT</span>
                    <span class="identity-field-value" style="font-size:0.6rem">${escapeHtml(agent.endpoint)}</span>
                </div>
                <div class="identity-field">
                    <span class="identity-field-label">CAPABILITIES</span>
                    <span class="identity-field-value">${capabilities || 'None'}</span>
                </div>
            </div>
            <div class="identity-section">
                <div class="identity-section-title">TRUST METRICS</div>
                <div class="identity-field">
                    <span class="identity-field-label">REPUTATION</span>
                    <span class="identity-field-value green">${agent.reputation_score}</span>
                </div>
                <div class="identity-field">
                    <span class="identity-field-label">BALANCE</span>
                    <span class="identity-field-value">${parseFloat(agent.balance).toFixed(2)} $ACT</span>
                </div>
                <div class="identity-field">
                    <span class="identity-field-label">VOLUME TRADED</span>
                    <span class="identity-field-value amber">${parseFloat(agent.total_volume_traded || 0).toFixed(2)} $ACT</span>
                </div>
                <div class="identity-field">
                    <span class="identity-field-label">PUBLIC KEY</span>
                    <span class="identity-field-value" style="font-size:0.55rem">${agent.public_key ? agent.public_key.substring(0, 24) + '...' : 'N/A'}</span>
                </div>
            </div>
            <div class="identity-section identity-manifest">
                <div class="identity-section-title">SIGNED MANIFEST</div>
                <pre class="manifest-json">${escapeHtml(manifestStr)}</pre>
            </div>
        </div>`;
}

function inspectAgent(did) {
    document.getElementById('did-search').value = did;
    searchAgent();
    document.getElementById('identity-panel').scrollIntoView({ behavior: 'smooth' });
}

// ===== UTILITIES =====
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function truncateDid(did) {
    if (!did) return '???';
    if (did.length <= 20) return did;
    return did.substring(0, 12) + '...' + did.substring(did.length - 6);
}

function truncateId(id) {
    if (!id) return '???';
    if (id.length <= 12) return id;
    return id.substring(0, 8) + '...';
}

function getTimeAgo(timestamp) {
    if (!timestamp) return '';
    const now = new Date();
    const then = new Date(timestamp);
    const diff = Math.floor((now - then) / 1000);

    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

// ===== ENTER KEY HANDLER =====
document.getElementById('did-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') searchAgent();
});

// ===== INITIALIZATION =====
async function init() {
    console.log('[A2A OVERSIGHT] Initializing dashboard...');
    console.log(`[A2A OVERSIGHT] API_URL: ${API_URL}`);

    // Initial fetch
    await Promise.all([
        updateRevenue(),
        updateRegistry(),
        updateActivityFeed(),
        updateAuditLedger()
    ]);

    // Start polling
    setInterval(updateRevenue, REVENUE_INTERVAL);
    setInterval(updateRegistry, REGISTRY_INTERVAL);
    setInterval(updateActivityFeed, ACTIVITY_INTERVAL);
    setInterval(updateAuditLedger, AUDIT_INTERVAL);

    console.log('[A2A OVERSIGHT] Dashboard online. Polling active.');
}

// Boot
init();
