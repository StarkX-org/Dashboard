"use strict";
/* ============================================
   NADINA Admin Dashboard - Prototype Logic
   Pure TypeScript (no frameworks)
   ============================================ */
/* ---------- Live API data ---------- */
const organizations = [];
const applications = [];
const publications = [];
const API_BASE_KEY = 'nadina-admin-api-base';
const API_TOKEN_KEY = 'nadina-admin-access-token';
let apiBase = sessionStorage.getItem(API_BASE_KEY) || '';
let apiToken = sessionStorage.getItem(API_TOKEN_KEY) || '';
let apiConnected = false;
let apiLoading = false;
let apiError = '';
const apiAvailable = () => Boolean(apiBase && apiToken);
async function adminApi(path, method = 'GET', body) {
    if (!apiAvailable()) throw new Error('Connect the admin API and provide an administrator access token first.');
    const response = await fetch(`${apiBase.replace(/\/+$/, '')}/api/v1${path}`, {
        method, headers: { Accept: 'application/json, application/problem+json', Authorization: `Bearer ${apiToken}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) {
        let message = `API request failed (${response.status})`;
        try { const problem = await response.json(); message = problem.detail || problem.title || message; } catch { }
        throw new Error(message);
    }
    if (response.status === 204) return undefined;
    return response.json();
}
function connectAdminApi() {
    if (apiAvailable() && window.confirm('Disconnect the current API session and clear loaded data?')) { disconnectAdminApi(); return; }
    const base = window.prompt('Backend API base URL (without /api/v1):', apiBase || 'http://localhost:5080');
    if (!base) return;
    const token = window.prompt('Paste your admin OIDC access token. It is stored for this browser tab session only:', '');
    if (!token) return;
    apiBase = base.trim().replace(/\/+$/, '');
    apiToken = token.trim();
    sessionStorage.setItem(API_BASE_KEY, apiBase); sessionStorage.setItem(API_TOKEN_KEY, apiToken);
    loadAdminData();
}
function disconnectAdminApi() {
    apiBase = ''; apiToken = ''; apiConnected = false;
    sessionStorage.removeItem(API_BASE_KEY); sessionStorage.removeItem(API_TOKEN_KEY);
    organizations.splice(0); applications.splice(0); publications.splice(0);
    renderAll(); showToast('info', 'API disconnected', 'Dashboard data cleared from this session.');
}
function toApplication(item) {
    return { id: item.id, organizationName: item.name, type: item.kind === 'team' ? 'Team' : 'Company',
        appliedDate: (item.createdAt || '').slice(0, 10), status: item.status, email: '—', phone: '—',
        location: '—', website: '—', description: item.description || 'No description provided',
        contactPerson: '—', rejectionReason: item.rejectionReason || undefined };
}
async function loadAdminData() {
    if (!apiAvailable()) { showToast('info', 'Connect the API', 'Use Connect API to load live admin data.'); return; }
    if (apiLoading) return;
    apiLoading = true; apiError = '';
    try {
        const records = [];
        for (const status of ['pending', 'approved', 'rejected']) {
            let cursor = null;
            do {
                const query = new URLSearchParams({ status, limit: '50' });
                if (cursor) query.set('cursor', cursor);
                const page = await adminApi(`/admin/organizations?${query.toString()}`);
                records.push(...page.items); cursor = page.nextCursor;
            } while (cursor);
        }
        const publicationRecords = [];
        let publicationCursor = null;
        do {
            const query = new URLSearchParams({ limit: '50' });
            if (publicationCursor)
                query.set('cursor', publicationCursor);
            const page = await adminApi(`/admin/publications?${query.toString()}`);
            publicationRecords.push(...page.items);
            publicationCursor = page.nextCursor;
        } while (publicationCursor);
        applications.splice(0, applications.length, ...records.map(toApplication));
        organizations.splice(0, organizations.length, ...records.filter(x => x.status === 'approved').map(x => ({
            id: x.id, name: x.name, type: x.kind === 'team' ? 'Team' : 'Company', description: x.description || '',
            status: 'Active', email: '', phone: '', location: '', website: '', registeredAt: (x.createdAt || '').slice(0, 10)
        })));
        publications.splice(0, publications.length, ...publicationRecords.map(item => ({
            id: item.id, title: item.title, organization: item.organizationName,
            category: capitalize(item.category), publishedAt: item.publishedAt.slice(0, 10),
            visibility: item.visibility === 'hidden' ? 'Hidden' : 'Published'
        })));
        apiConnected = true; renderAll();
        showToast('success', 'API connected', `Loaded ${records.length} organization applications and ${publicationRecords.length} publications.`);
    } catch (error) {
        apiConnected = false; apiError = error instanceof Error ? error.message : 'Unknown API error';
        renderAll(); showToast('error', 'API connection failed', apiError);
    } finally { apiLoading = false; }
}
/* ---------- State ---------- */
let currentPage = 'dashboard';
let currentAppTab = 'all';
let orgSearchQuery = '';
let orgTypeFilter = 'all';
let pubCategoryFilter = 'all';
const pageTitles = {
    dashboard: 'Dashboard Overview',
    organizations: 'Organizations',
    applications: 'Applications',
    publications: 'Publications',
    moderation: 'Content Moderation',
    profile: 'Admin Profile'
};
/* ---------- Utilities ---------- */
function getEl(id) {
    const el = document.getElementById(id);
    if (!el) {
        throw new Error(`Missing element: #${id}`);
    }
    return el;
}
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function formatDate(iso) {
    const d = new Date(iso + 'T00:00:00');
    if (Number.isNaN(d.getTime()))
        return iso;
    return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}
function formatDateLong(iso) {
    const d = new Date(iso + 'T00:00:00');
    if (Number.isNaN(d.getTime()))
        return iso;
    return d.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
}
function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
}
function statusBadge(status) {
    const label = capitalize(status);
    return `<span class="badge badge-${status}"><span class="badge-dot" aria-hidden="true"></span>${label}</span>`;
}
function visibilityBadge(visibility) {
    const cls = visibility === 'Published' ? 'badge-published' : 'badge-hidden';
    return `<span class="badge ${cls}"><span class="badge-dot" aria-hidden="true"></span>${escapeHtml(visibility)}</span>`;
}
function orgTypeBadge(type) {
    const cls = type === 'Team' ? 'badge badge-type badge-type-team' : 'badge badge-type';
    return `<span class="${cls}">${escapeHtml(type)}</span>`;
}
function orgStatusBadge(status) {
    const cls = status === 'Active' ? 'badge badge-approved' : 'badge badge-hidden';
    return `<span class="${cls}"><span class="badge-dot" aria-hidden="true"></span>${escapeHtml(status)}</span>`;
}
function iconSvg(name) {
    const icons = {
        eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12C2 12 5 5 12 5C19 5 22 12 22 12C22 12 19 19 12 19C5 19 2 12 2 12Z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg>',
        check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12L10 17L19 7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
        hide: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 3L21 21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M10.5 10.7C10.1872 11.0342 10 11.4934 10 12C10 13.1046 10.8954 14 12 14C12.52 14 12.99 13.8 13.33 13.47" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M6.2 6.3C3.3 7.8 2 12 2 12C2 12 5 19 12 19C14.1 19 15.9 18.4 17.4 17.6M9.5 5.1C10.3 4.96 11.1 4.9 12 4.9C19 4.9 22 12 22 12C22 12 21.1 14.1 19.4 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
    };
    return icons[name] || '';
}
function countByStatus(status) {
    return applications.filter((a) => a.status === status).length;
}
/* ---------- Navigation ---------- */
function navigateTo(page) {
    currentPage = page;
    // Update nav items
    document.querySelectorAll('.nav-item[data-page]').forEach((btn) => {
        const isActive = btn.dataset.page === page;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
    // Update pages
    document.querySelectorAll('.page').forEach((section) => {
        section.classList.toggle('is-active', section.id === `page-${page}`);
    });
    // Update title
    const titleEl = getEl('page-title');
    titleEl.textContent = pageTitles[page];
    // Close mobile sidebar
    closeMobileSidebar();
    // Scroll to top of content
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
function setupNavigation() {
    document.querySelectorAll('.nav-item[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const page = btn.dataset.page;
            if (page)
                navigateTo(page);
        });
    });
    // Quick actions
    getEl('qa-review-apps').addEventListener('click', () => navigateTo('applications'));
    getEl('qa-manage-orgs').addEventListener('click', () => navigateTo('organizations'));
    getEl('qa-moderate').addEventListener('click', () => navigateTo('moderation'));
    // Dashboard "View all" links
    getEl('btn-view-all-apps').addEventListener('click', () => navigateTo('applications'));
    getEl('btn-view-all-pubs').addEventListener('click', () => navigateTo('publications'));
}
/* ---------- Mobile sidebar ---------- */
function openMobileSidebar() {
    const sidebar = document.querySelector('.sidebar');
    const overlay = getEl('sidebar-overlay');
    const menuBtn = getEl('mobile-menu-btn');
    if (sidebar)
        sidebar.classList.add('is-open');
    overlay.classList.add('is-open');
    menuBtn.setAttribute('aria-expanded', 'true');
}
function closeMobileSidebar() {
    const sidebar = document.querySelector('.sidebar');
    const overlay = getEl('sidebar-overlay');
    const menuBtn = getEl('mobile-menu-btn');
    if (sidebar)
        sidebar.classList.remove('is-open');
    overlay.classList.remove('is-open');
    menuBtn.setAttribute('aria-expanded', 'false');
}
function setupMobileSidebar() {
    const menuBtn = getEl('mobile-menu-btn');
    const overlay = getEl('sidebar-overlay');
    menuBtn.addEventListener('click', () => {
        const sidebar = document.querySelector('.sidebar');
        if (sidebar && sidebar.classList.contains('is-open')) {
            closeMobileSidebar();
        }
        else {
            openMobileSidebar();
        }
    });
    overlay.addEventListener('click', closeMobileSidebar);
}
/* ---------- Dashboard ---------- */
function renderDashboard() {
    const pendingApps = countByStatus('pending');
    getEl('stat-total-orgs').textContent = apiConnected ? String(organizations.length) : '—';
    getEl('stat-pending-apps').textContent = apiConnected ? String(pendingApps) : '—';
    getEl('stat-approved-orgs').textContent = apiConnected ? String(countByStatus('approved')) : '—';
    getEl('stat-rejected-apps').textContent = apiConnected ? String(countByStatus('rejected')) : '—';
    getEl('stat-total-pubs').textContent = apiConnected ? String(publications.length) : '—'; getEl('stat-published-pubs').textContent = apiConnected ? String(publications.filter(p => p.visibility === 'Published').length) : '—';
    const badge = getEl('sidebar-pending-badge'); badge.textContent = apiConnected ? String(pendingApps) : '—'; badge.classList.toggle('is-empty', pendingApps === 0);
    getEl('apps-pending-count').textContent = apiConnected ? `${pendingApps} pending` : 'Connect API to load review queue';
    const appsBody = getEl('dashboard-apps-body');
    const recentApps = [...applications].sort((a,b) => b.appliedDate.localeCompare(a.appliedDate)).slice(0,5);
    appsBody.innerHTML = recentApps.length ? recentApps.map(app => `<tr><td class="td-primary">${escapeHtml(app.organizationName)}</td><td>${orgTypeBadge(app.type)}</td><td class="td-muted">${formatDate(app.appliedDate)}</td><td>${statusBadge(app.status)}</td></tr>`).join('') : emptyRow(4, apiConnected ? 'No applications found' : 'Connect API to load data', apiError);
    const recentPubs = [...publications].sort((a,b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0,5);
    getEl('dashboard-pubs-body').innerHTML = recentPubs.length ? recentPubs.map(pub => `<tr><td class="td-primary">${escapeHtml(pub.title)}</td><td>${escapeHtml(pub.organization)}</td><td>${escapeHtml(pub.category)}</td><td>${visibilityBadge(pub.visibility)}</td></tr>`).join('') : emptyRow(4, apiConnected ? 'No publications found' : 'Connect API to load data', apiError);
}

function emptyRow(colspan, title, text) {
    return `
    <tr class="table-empty-row">
      <td colspan="${colspan}">
        <div class="table-empty-inline">
          <div class="table-empty-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.5"/><path d="M8 12H16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          </div>
          <span class="table-empty-title">${escapeHtml(title)}</span>
          <span class="table-empty-text">${escapeHtml(text)}</span>
        </div>
      </td>
    </tr>
  `;
}
/* ---------- Organizations ---------- */
function getFilteredOrganizations() {
    const q = orgSearchQuery.trim().toLowerCase();
    return organizations.filter((org) => {
        const matchesQuery = q === '' || org.name.toLowerCase().includes(q);
        const matchesType = orgTypeFilter === 'all' || org.type === orgTypeFilter;
        return matchesQuery && matchesType;
    });
}
function renderOrganizations() {
    const tbody = getEl('orgs-table-body');
    const countEl = getEl('orgs-count');
    const items = getFilteredOrganizations();
    countEl.textContent = `Showing ${items.length} organization${items.length === 1 ? '' : 's'}`;
    if (items.length === 0) {
        tbody.innerHTML = emptyRow(5, 'No organizations match your filters', 'Try adjusting the search term or type filter.');
        return;
    }
    tbody.innerHTML = items
        .map((org) => `
      <tr>
        <td class="td-primary">${escapeHtml(org.name)}</td>
        <td>${orgTypeBadge(org.type)}</td>
        <td class="td-truncate" title="${escapeHtml(org.description)}">${escapeHtml(org.description)}</td>
        <td>${orgStatusBadge(org.status)}</td>
        <td class="td-actions">
          <button class="icon-btn" data-action="view-org" data-org-id="${escapeHtml(org.id)}">
            ${iconSvg('eye')}
            <span>Details</span>
          </button>
        </td>
      </tr>
    `)
        .join('');
}
function openOrgModal(orgId) {
    const org = organizations.find((o) => o.id === orgId);
    if (!org)
        return;
    const title = getEl('org-modal-title');
    const body = getEl('org-modal-body');
    title.textContent = org.name;
    body.innerHTML = `
    <div class="detail-grid">
      <div class="detail-block">
        <span class="detail-label">Organization name</span>
        <span class="detail-value">${escapeHtml(org.name)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Type</span>
        <span class="detail-value">${orgTypeBadge(org.type)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Status</span>
        <span class="detail-value">${orgStatusBadge(org.status)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Registered on</span>
        <span class="detail-value">${formatDateLong(org.registeredAt)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Email</span>
        <span class="detail-value">${escapeHtml(org.email)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Phone</span>
        <span class="detail-value">${escapeHtml(org.phone)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Location</span>
        <span class="detail-value">${escapeHtml(org.location)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Website</span>
        <span class="detail-value">${escapeHtml(org.website)}</span>
      </div>
      <div class="detail-block detail-block-full">
        <span class="detail-label">Description</span>
        <span class="detail-value">${escapeHtml(org.description)}</span>
      </div>
    </div>
    <div class="detail-note">
      <strong>Note:</strong> The current API contract returns organization name, type, description, review status, and timestamps only. Contact and website fields are not provided by the backend yet.
    </div>
  `;
    openModal('org-modal');
}
function setupOrganizations() {
    const searchInput = getEl('org-search');
    const typeFilter = getEl('org-type-filter');
    searchInput.addEventListener('input', () => {
        orgSearchQuery = searchInput.value;
        renderOrganizations();
    });
    typeFilter.addEventListener('change', () => {
        orgTypeFilter = typeFilter.value;
        renderOrganizations();
    });
    // Delegated click for details buttons
    getEl('orgs-table-body').addEventListener('click', (e) => {
        const target = e.target;
        const btn = target.closest('[data-action="view-org"]');
        if (btn && btn.dataset.orgId) {
            openOrgModal(btn.dataset.orgId);
        }
    });
}
/* ---------- Applications ---------- */
function getFilteredApplications() {
    const sorted = [...applications].sort((a, b) => b.appliedDate.localeCompare(a.appliedDate));
    if (currentAppTab === 'all')
        return sorted;
    return sorted.filter((a) => a.status === currentAppTab);
}
function renderApplications() {
    const tbody = getEl('apps-table-body');
    const countEl = getEl('apps-count');
    const items = getFilteredApplications();
    // Update tab counts
    getEl('tab-count-all').textContent = String(applications.length);
    getEl('tab-count-pending').textContent = String(countByStatus('pending'));
    getEl('tab-count-approved').textContent = String(countByStatus('approved'));
    getEl('tab-count-rejected').textContent = String(countByStatus('rejected'));
    countEl.textContent = `Showing ${items.length} application${items.length === 1 ? '' : 's'}`;
    if (items.length === 0) {
        const msg = currentAppTab === 'all'
            ? 'No applications have been submitted yet.'
            : `No ${currentAppTab} applications at the moment.`;
        tbody.innerHTML = emptyRow(5, `No ${currentAppTab === 'all' ? '' : capitalize(currentAppTab) + ' '}applications`, msg);
        return;
    }
    tbody.innerHTML = items
        .map((app) => `
      <tr>
        <td class="td-primary">${escapeHtml(app.organizationName)}</td>
        <td>${orgTypeBadge(app.type)}</td>
        <td class="td-muted">${formatDate(app.appliedDate)}</td>
        <td>${statusBadge(app.status)}</td>
        <td class="td-actions">
          <button class="icon-btn" data-action="review-app" data-app-id="${escapeHtml(app.id)}">
            ${iconSvg('eye')}
            <span>Review</span>
          </button>
        </td>
      </tr>
    `)
        .join('');
}
function setAppTab(tab) {
    currentAppTab = tab;
    document.querySelectorAll('.tab-btn[data-app-tab]').forEach((btn) => {
        const isActive = btn.dataset.appTab === tab;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        btn.setAttribute('tabindex', isActive ? '0' : '-1');
    });
    renderApplications();
}
function openReviewModal(appId) {
    const app = applications.find((a) => a.id === appId);
    if (!app)
        return;
    const title = getEl('review-modal-title');
    const body = getEl('review-modal-body');
    const footer = getEl('review-modal-footer');
    title.textContent = app.organizationName;
    const rejectionBlock = app.status === 'rejected' && app.rejectionReason
        ? `
      <div class="detail-block detail-block-full">
        <span class="detail-label">Rejection reason</span>
        <span class="detail-value" style="color:#7a1a2b;">${escapeHtml(app.rejectionReason)}</span>
      </div>
    `
        : '';
    body.innerHTML = `
    <div class="detail-grid">
      <div class="detail-block">
        <span class="detail-label">Organization name</span>
        <span class="detail-value">${escapeHtml(app.organizationName)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Type</span>
        <span class="detail-value">${orgTypeBadge(app.type)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Applied date</span>
        <span class="detail-value">${formatDateLong(app.appliedDate)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Status</span>
        <span class="detail-value">${statusBadge(app.status)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Contact person</span>
        <span class="detail-value">${escapeHtml(app.contactPerson)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Email</span>
        <span class="detail-value">${escapeHtml(app.email)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Phone</span>
        <span class="detail-value">${escapeHtml(app.phone)}</span>
      </div>
      <div class="detail-block">
        <span class="detail-label">Location</span>
        <span class="detail-value">${escapeHtml(app.location)}</span>
      </div>
      <div class="detail-block detail-block-full">
        <span class="detail-label">Website</span>
        <span class="detail-value">${escapeHtml(app.website)}</span>
      </div>
      <div class="detail-block detail-block-full">
        <span class="detail-label">Description</span>
        <span class="detail-value">${escapeHtml(app.description)}</span>
      </div>
      ${rejectionBlock}
    </div>
    ${app.status === 'pending' ? `
      <div class="detail-note">
        <strong>Review guidance:</strong> Verify the organization's details before making a decision. Approving will mark this application as approved. Rejecting requires a clear reason that will be recorded.
      </div>
    ` : `
      <div class="detail-note">
        <strong>Decision recorded:</strong> This application has already been ${escapeHtml(app.status)}. No further action is required.
      </div>
    `}
  `;
    if (app.status === 'pending') {
        footer.innerHTML = `
      <button class="btn btn-secondary" id="review-close-btn">Close</button>
      <button class="btn btn-danger" id="review-reject-btn">${iconSvg('x')}<span>Reject</span></button>
      <button class="btn btn-primary" id="review-approve-btn">${iconSvg('check')}<span>Approve</span></button>
    `;
        getEl('review-close-btn').addEventListener('click', () => closeModal('review-modal'));
        getEl('review-approve-btn').addEventListener('click', () => handleApprove(app.id));
        getEl('review-reject-btn').addEventListener('click', () => handleReject(app.id));
    }
    else {
        footer.innerHTML = `
      <button class="btn btn-secondary" id="review-close-btn">Close</button>
    `;
        getEl('review-close-btn').addEventListener('click', () => closeModal('review-modal'));
    }
    openModal('review-modal');
}
function handleApprove(appId) {
    const app = applications.find(a => a.id === appId); if (!app) return;
    openConfirmDialog({ kicker: 'Approve application', title: 'Approve this organization?',
        message: `You are about to approve <strong>${escapeHtml(app.organizationName)}</strong>. This decision will be saved to the backend.`,
        okLabel: 'Approve application', okClass: 'btn-primary', requireReason: false,
        onConfirm: async () => {
            try { await adminApi(`/admin/organizations/${encodeURIComponent(app.id)}/decision`, 'PUT', { status: 'approved' });
                closeModal('review-modal'); await loadAdminData(); showToast('success','Application approved',`${app.organizationName} has been approved.`);
            } catch (e) { showToast('error','Approval failed',e instanceof Error ? e.message : 'Request failed'); }
        } });
}

function handleReject(appId) {
    const app = applications.find(a => a.id === appId); if (!app) return;
    openConfirmDialog({ kicker: 'Reject application', title: 'Reject this application?',
        message: `You are about to reject <strong>${escapeHtml(app.organizationName)}</strong>. Provide a reason; it will be recorded.`,
        okLabel: 'Reject application', okClass: 'btn-danger', requireReason: true,
        reasonLabel: 'Rejection reason', reasonPlaceholder: 'Explain the reason (at least 10 characters).',
        onConfirm: async reason => {
            try { await adminApi(`/admin/organizations/${encodeURIComponent(app.id)}/decision`, 'PUT', { status: 'rejected', reason });
                closeModal('review-modal'); await loadAdminData(); showToast('success','Application rejected',`${app.organizationName} has been rejected.`);
            } catch (e) { showToast('error','Rejection failed',e instanceof Error ? e.message : 'Request failed'); }
        } });
}

function setupApplications() {
    // Tabs
    document.querySelectorAll('.tab-btn[data-app-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.appTab;
            if (tab)
                setAppTab(tab);
        });
    });
    // Delegated review button
    getEl('apps-table-body').addEventListener('click', (e) => {
        const target = e.target;
        const btn = target.closest('[data-action="review-app"]');
        if (btn && btn.dataset.appId) {
            openReviewModal(btn.dataset.appId);
        }
    });
}
/* ---------- Publications ---------- */
function getFilteredPublications() {
    const sorted = [...publications].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    if (pubCategoryFilter === 'all')
        return sorted;
    return sorted.filter((p) => p.category === pubCategoryFilter);
}
function renderPublications() {
    const tbody = getEl('pubs-table-body');
    const countEl = getEl('pubs-count');
    const items = getFilteredPublications();
    countEl.textContent = `Showing ${items.length} publication${items.length === 1 ? '' : 's'}`;
    if (items.length === 0) {
        tbody.innerHTML = emptyRow(6, 'Publication list API unavailable', 'The backend currently has no admin endpoint to list publications. Add an admin publication list endpoint to enable this table.');
        return;
    }
    tbody.innerHTML = items
        .map((pub) => {
        const action = pub.visibility === 'Published'
            ? `<button class="btn btn-ghost-danger" data-action="hide-pub" data-pub-id="${escapeHtml(pub.id)}">${iconSvg('hide')}<span>Hide</span></button>`
            : `<span class="td-muted" style="font-size:0.72rem;">Hidden by admin</span>`;
        return `
        <tr>
          <td class="td-primary">${escapeHtml(pub.title)}</td>
          <td class="td-muted">${escapeHtml(pub.organization)}</td>
          <td>${escapeHtml(pub.category)}</td>
          <td class="td-muted">${formatDate(pub.publishedAt)}</td>
          <td>${visibilityBadge(pub.visibility)}</td>
          <td class="td-actions">${action}</td>
        </tr>
      `;
    })
        .join('');
}
function handleHidePublication(pubId) {
    const pub = publications.find((p) => p.id === pubId);
    if (!pub || pub.visibility === 'Hidden')
        return;
    openConfirmDialog({
        kicker: 'Hide publication',
        title: 'Hide this publication?',
        message: `You are about to hide <strong>${escapeHtml(pub.title)}</strong> by ${escapeHtml(pub.organization)}. This will remove it from public visibility.`,
        okLabel: 'Hide publication',
        okClass: 'btn-danger',
        requireReason: false,
        onConfirm: () => {
            void (async () => {
                try {
                    await adminApi(`/admin/posts/${encodeURIComponent(pub.id)}/visibility`, 'PUT', { visibility: 'hidden' });
                    await loadAdminData();
                    showToast('success', 'Publication hidden', `"${pub.title}" is now hidden on the server.`);
                }
                catch (error) {
                    showToast('error', 'Could not hide publication', error instanceof Error ? error.message : 'Unknown API error');
                }
            })();
        }
    });
}
function setupPublications() {
    const filter = getEl('pub-category-filter');
    filter.addEventListener('change', () => {
        pubCategoryFilter = filter.value;
        renderPublications();
    });
    getEl('pubs-table-body').addEventListener('click', (e) => {
        const target = e.target;
        const btn = target.closest('[data-action="hide-pub"]');
        if (btn && btn.dataset.pubId) {
            handleHidePublication(btn.dataset.pubId);
        }
    });
}
/* ---------- Modal utilities ---------- */
const openModalIds = [];
function openModal(id) {
    const overlay = getEl(id);
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    if (!openModalIds.includes(id))
        openModalIds.push(id);
    document.body.style.overflow = 'hidden';
    // Focus first focusable
    window.setTimeout(() => {
        const focusable = overlay.querySelector('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (focusable)
            focusable.focus();
    }, 30);
}
function closeModal(id) {
    const overlay = getEl(id);
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    const idx = openModalIds.indexOf(id);
    if (idx >= 0)
        openModalIds.splice(idx, 1);
    if (openModalIds.length === 0) {
        document.body.style.overflow = '';
    }
}
function closeTopModal() {
    const id = openModalIds[openModalIds.length - 1];
    if (id)
        closeModal(id);
}
function setupModalBasics() {
    // Review modal
    getEl('review-modal-close').addEventListener('click', () => closeModal('review-modal'));
    getEl('review-modal').addEventListener('click', (e) => {
        if (e.target === e.currentTarget)
            closeModal('review-modal');
    });
    // Org modal
    getEl('org-modal-close').addEventListener('click', () => closeModal('org-modal'));
    getEl('org-modal-close-btn').addEventListener('click', () => closeModal('org-modal'));
    getEl('org-modal').addEventListener('click', (e) => {
        if (e.target === e.currentTarget)
            closeModal('org-modal');
    });
    // Confirm modal close buttons
    getEl('confirm-modal-close').addEventListener('click', () => closeModal('confirm-modal'));
    getEl('confirm-cancel-btn').addEventListener('click', () => closeModal('confirm-modal'));
    getEl('confirm-modal').addEventListener('click', (e) => {
        if (e.target === e.currentTarget)
            closeModal('confirm-modal');
    });
    // ESC
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            // If confirm modal is open, close it first
            const confirm = getEl('confirm-modal');
            if (confirm.classList.contains('is-open')) {
                closeModal('confirm-modal');
                return;
            }
            closeTopModal();
        }
    });
}
function openConfirmDialog(options) {
    const kickerEl = getEl('confirm-modal-kicker');
    const titleEl = getEl('confirm-modal-title');
    const messageEl = getEl('confirm-modal-message');
    const reasonWrap = getEl('confirm-reason-wrap');
    const reasonInput = getEl('confirm-reason');
    const reasonError = getEl('confirm-reason-error');
    const okBtn = getEl('confirm-ok-btn');
    const reasonLabel = reasonWrap.querySelector('label[for="confirm-reason"]');
    kickerEl.textContent = options.kicker;
    titleEl.textContent = options.title;
    messageEl.innerHTML = options.message;
    okBtn.textContent = options.okLabel;
    okBtn.className = `btn ${options.okClass}`;
    // Reason
    reasonError.textContent = '';
    reasonInput.value = '';
    reasonInput.classList.remove('has-error');
    if (options.requireReason) {
        reasonWrap.classList.add('is-visible');
        reasonInput.placeholder = options.reasonPlaceholder || 'Enter a reason...';
        if (reasonLabel) {
            reasonLabel.innerHTML = `${escapeHtml(options.reasonLabel || 'Reason')} <span class="required-mark">*</span>`;
        }
    }
    else {
        reasonWrap.classList.remove('is-visible');
    }
    // Replace ok button to clear old listeners
    const newOkBtn = okBtn.cloneNode(true);
    okBtn.parentNode?.replaceChild(newOkBtn, okBtn);
    newOkBtn.addEventListener('click', () => {
        let reason = undefined;
        if (options.requireReason) {
            reason = reasonInput.value.trim();
            if (!reason) {
                reasonError.textContent = 'A rejection reason is required before you can continue.';
                reasonInput.classList.add('has-error');
                reasonInput.focus();
                return;
            }
            if (reason.length < 10) {
                reasonError.textContent = 'Please provide a clearer reason (at least 10 characters).';
                reasonInput.classList.add('has-error');
                reasonInput.focus();
                return;
            }
        }
        closeModal('confirm-modal');
        options.onConfirm(reason);
    });
    // Clear error on input
    const onInput = () => {
        reasonError.textContent = '';
        reasonInput.classList.remove('has-error');
    };
    reasonInput.removeEventListener('input', onInput);
    reasonInput.addEventListener('input', onInput);
    openModal('confirm-modal');
}
/* ---------- Toasts ---------- */
function showToast(type, title, message) {
    const container = getEl('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const iconMap = {
        success: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M8 12L10.5 14.5L16.5 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        error: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M9 9L15 15M15 9L9 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
        info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M12 7V12L15 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
    };
    toast.innerHTML = `
    <span class="toast-icon">${iconMap[type]}</span>
    <div class="toast-content">
      <span class="toast-title">${escapeHtml(title)}</span>
      <span class="toast-message">${escapeHtml(message)}</span>
    </div>
  `;
    container.appendChild(toast);
    window.setTimeout(() => {
        toast.remove();
    }, 3800);
}
/* ---------- Logout / Session ---------- */
function handleLogout() {
    openConfirmDialog({
        kicker: 'Sign out',
        title: 'Log out of the admin panel?',
        message: 'You will be signed out and the API access token will be removed from this browser tab.',
        okLabel: 'Logout',
        okClass: 'btn-danger',
        requireReason: false,
        onConfirm: () => {
            disconnectAdminApi();
            showSessionEnded();
        }
    });
}
function showSessionEnded() {
    // Create session overlay if not present
    let overlay = document.getElementById('session-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'session-overlay';
        overlay.className = 'session-overlay';
        overlay.innerHTML = `
      <div class="session-card" role="dialog" aria-modal="true" aria-label="Session ended">
        <div class="session-card-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M9 21H5C3.89543 21 3 20.1046 3 19V5C3 3.89543 3.89543 3 5 3H9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M16 17L21 12L16 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 12H9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        </div>
        <h2 class="session-card-title">You have been logged out</h2>
        <p class="session-card-text">This admin session has ended. In a production environment, you would be redirected to the secure sign-in page.</p>
        <button class="btn btn-primary" id="btn-return-session">Connect admin API</button>
      </div>
    `;
        document.body.appendChild(overlay);
        const returnBtn = document.getElementById('btn-return-session');
        if (returnBtn) {
            returnBtn.addEventListener('click', () => {
                overlay?.classList.remove('is-open');
                document.body.style.overflow = '';
                connectAdminApi();
            });
        }
    }
    overlay.classList.add('is-open');
    document.body.style.overflow = 'hidden';
}
function setupLogout() {
    getEl('btn-logout-sidebar').addEventListener('click', handleLogout);
    getEl('btn-logout-profile').addEventListener('click', handleLogout);
}
/* ---------- Top bar date & profile ---------- */
function setupTopbar() {
    document.getElementById('btn-connect-api')?.addEventListener('click', connectAdminApi);
    document.getElementById('btn-refresh-api')?.addEventListener('click', loadAdminData);
    const dateEl = getEl('topbar-date');
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: '2-digit',
        year: 'numeric'
    });
    const lastSignIn = getEl('profile-last-signin');
    lastSignIn.textContent = now.toLocaleString('en-US', {
        month: 'long',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}
/* ---------- Render all ---------- */
function renderAll() {
    renderDashboard();
    renderOrganizations();
    renderApplications();
    renderPublications();
}
/* ---------- Init ---------- */
function init() {
    setupTopbar();
    setupNavigation();
    if (apiAvailable()) loadAdminData();
    setupMobileSidebar();
    setupModalBasics();
    setupOrganizations();
    setupApplications();
    setupPublications();
    setupLogout();
    renderAll();
    if (apiAvailable())
        void loadAdminData();
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
}
else {
    init();
}
