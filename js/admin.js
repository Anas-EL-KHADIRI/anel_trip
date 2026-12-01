/* ==========================================================================
   ANEL TRIPS — Admin Dashboard Controller
   ========================================================================== */

(function () {
  window.ANEL.renderHeader("admin");
  window.ANEL.renderFooter();

  const root = document.getElementById("adminRoot");
  let activeTab = "bookings";
  let overviewData = null;

  function fmtDate(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleString();
  }

  function renderAdminGate() {
    root.innerHTML = `
      <section class="admin-gate">
        <span class="modal-kicker">PROTECTED ADMIN CONSOLE</span>
        <h2>Admin Sign In</h2>
        <p>Log in with an administrator account to inspect bookings, payments, contact messages, and subscribers.<br>
        Default credentials: <code>admin</code> / <code>admin123</code></p>
        <form id="adminGateForm">
          <div class="form-group">
            <label for="admUser">Username</label>
            <input type="text" id="admUser" required value="admin">
          </div>
          <div class="form-group">
            <label for="admPass">Password</label>
            <input type="password" id="admPass" required placeholder="admin123">
          </div>
          <button type="submit" class="btn-full">Sign In to Admin Dashboard</button>
        </form>
      </section>
    `;

    document.getElementById("adminGateForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await window.ANEL.loginUser({
          username: document.getElementById("admUser").value.trim(),
          password: document.getElementById("admPass").value
        });
        await loadOverview();
      } catch (err) {
        window.ANEL.showToast(err.message, "error");
      }
    };
  }

  function renderDashboard() {
    const d = overviewData;
    const esc = window.ANEL.escapeHTML;

    const kpisHTML = `
      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-icon"><i class="fa-solid fa-dollar-sign"></i></div>
          <div><small>Total Revenue</small><strong>$${Number(d.kpis.total_revenue).toLocaleString()}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon"><i class="fa-solid fa-ticket"></i></div>
          <div><small>Confirmed Bookings</small><strong>${d.kpis.confirmed_bookings}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon"><i class="fa-solid fa-envelope"></i></div>
          <div><small>Unread Messages</small><strong>${d.kpis.unread_messages}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon"><i class="fa-solid fa-users"></i></div>
          <div><small>Registered Users</small><strong>${d.kpis.total_users}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon"><i class="fa-solid fa-bell"></i></div>
          <div><small>Subscribers</small><strong>${d.kpis.total_subscribers}</strong></div>
        </div>
      </section>
    `;

    let tableHTML = "";
    if (activeTab === "bookings") {
      tableHTML = d.bookings.length
        ? `<table class="admin-table">
            <thead>
              <tr><th>Ref / Txn</th><th>Destination</th><th>Passenger</th><th>Dates &amp; Cabin</th><th>Payment</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${d.bookings
                .map(
                  (b) => `
                <tr>
                  <td><strong>${esc(b.booking_ref)}</strong><br><small style="color:var(--text-muted)">${esc(b.transaction_id)}</small></td>
                  <td>${esc(b.country_name)}</td>
                  <td>${esc(b.passenger_name)}<br><small style="color:var(--text-muted)">${esc(b.passenger_email)}</small></td>
                  <td>${esc(b.depart_date)} → ${esc(b.return_date)}<br><small style="color:var(--text-muted)">${esc(b.cabin_class)} · ${b.travelers} pax</small></td>
                  <td><strong>$${Number(b.total_price).toLocaleString()}</strong><br><small style="color:var(--text-muted)">${esc(b.card_brand || "Card")} •••• ${esc(b.card_last4 || "")}</small></td>
                  <td><span class="badge ${esc(b.status)}">${esc(b.status)}</span> <span class="badge ${esc(b.payment_status)}">${esc(b.payment_status)}</span></td>
                  <td>
                    ${
                      b.status === "confirmed"
                        ? `<button type="button" class="btn-mini danger" data-adm-cancel="${esc(b.booking_ref)}">Refund</button>`
                        : `<small style="color:var(--text-muted)">—</small>`
                    }
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>`
        : `<div class="empty-state">No bookings recorded yet.</div>`;
    } else if (activeTab === "messages") {
      tableHTML = d.messages.length
        ? `<table class="admin-table">
            <thead>
              <tr><th>From</th><th>Topic</th><th>Message</th><th>Status</th><th>Received</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${d.messages
                .map(
                  (m) => `
                <tr>
                  <td><strong>${esc(m.name)}</strong><br><small style="color:var(--text-muted)">${esc(m.email)}</small></td>
                  <td>${esc(m.topic)}</td>
                  <td style="max-width:340px;white-space:pre-wrap;">${esc(m.message)}</td>
                  <td><span class="badge ${esc(m.status)}">${esc(m.status)}</span></td>
                  <td><small style="color:var(--text-muted)">${esc(fmtDate(m.created_at))}</small></td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn-mini" data-msg-status="${m.id}" data-next="${m.status === "unread" ? "read" : "replied"}">
                      ${m.status === "unread" ? "Mark Read" : "Mark Replied"}
                    </button>
                    <button type="button" class="btn-mini danger" data-msg-del="${m.id}">Delete</button>
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>`
        : `<div class="empty-state">No contact messages yet.</div>`;
    } else if (activeTab === "subscribers") {
      tableHTML = d.subscribers.length
        ? `<table class="admin-table">
            <thead><tr><th>Email</th><th>Preferred Destination</th><th>Welcome Email</th><th>Subscribed At</th></tr></thead>
            <tbody>
              ${d.subscribers
                .map(
                  (s) => `
                <tr>
                  <td><strong>${esc(s.email)}</strong></td>
                  <td>${esc(s.interest)}</td>
                  <td><span class="badge ${s.email_sent ? "paid" : "unread"}">${s.email_sent ? "Sent / Outbox" : "Pending"}</span></td>
                  <td><small style="color:var(--text-muted)">${esc(fmtDate(s.created_at))}</small></td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>`
        : `<div class="empty-state">No newsletter subscribers yet.</div>`;
    } else {
      tableHTML = `<table class="admin-table">
        <thead><tr><th>ID</th><th>Full Name</th><th>Username</th><th>Email</th><th>Role</th><th>Joined</th></tr></thead>
        <tbody>
          ${d.users
            .map(
              (u) => `
            <tr>
              <td>#${u.id}</td>
              <td><strong>${esc(u.full_name)}</strong></td>
              <td>@${esc(u.username)}</td>
              <td>${esc(u.email || "—")}</td>
              <td><span class="badge ${esc(u.role)}">${esc(u.role)}</span></td>
              <td><small style="color:var(--text-muted)">${esc(fmtDate(u.created_at))}</small></td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>`;
    }

    root.innerHTML = `
      <header class="admin-header">
        <div>
          <span class="modal-kicker">LIVE BACKEND OPERATIONS</span>
          <h1>ANEL Trips Admin Console</h1>
          <p>Real-time SQLite database records for payments, bookings, inbox messages, and accounts.</p>
        </div>
        <div class="system-pills">
          <span class="sys-pill"><span class="dot"></span> SQLite DB</span>
          <span class="sys-pill"><i class="fa-solid fa-envelope" style="color:var(--accent)"></i> Email: ${esc(d.system.email_mode)}</span>
          <span class="sys-pill"><i class="fa-solid fa-credit-card" style="color:var(--accent)"></i> Pay: ${esc(d.system.payment_mode)}</span>
          <a href="/docs" target="_blank" class="sys-pill"><i class="fa-solid fa-code"></i> Swagger API Docs</a>
          <button type="button" id="refreshAdminBtn" class="sys-pill" style="cursor:pointer;"><i class="fa-solid fa-rotate"></i> Refresh</button>
        </div>
      </header>

      ${kpisHTML}

      <div class="admin-tabs">
        <button type="button" class="admin-tab ${activeTab === "bookings" ? "active" : ""}" data-tab="bookings">
          <i class="fa-solid fa-plane"></i> Bookings &amp; Payments (${d.bookings.length})
        </button>
        <button type="button" class="admin-tab ${activeTab === "messages" ? "active" : ""}" data-tab="messages">
          <i class="fa-solid fa-inbox"></i> Contact Inbox (${d.messages.length})
        </button>
        <button type="button" class="admin-tab ${activeTab === "subscribers" ? "active" : ""}" data-tab="subscribers">
          <i class="fa-solid fa-paper-plane"></i> Subscribers (${d.subscribers.length})
        </button>
        <button type="button" class="admin-tab ${activeTab === "users" ? "active" : ""}" data-tab="users">
          <i class="fa-solid fa-users"></i> Users (${d.users.length})
        </button>
      </div>

      <section class="admin-panel">
        <div class="table-scroll">${tableHTML}</div>
      </section>
    `;

    root.querySelectorAll(".admin-tab").forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        renderDashboard();
      };
    });

    document.getElementById("refreshAdminBtn").onclick = loadOverview;

    root.querySelectorAll("[data-adm-cancel]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await window.ANEL.cancelBooking(btn.dataset.admCancel);
          window.ANEL.showToast("Booking refunded.", "info");
          await loadOverview();
        } catch (err) {
          window.ANEL.showToast(err.message, "error");
        }
      };
    });

    root.querySelectorAll("[data-msg-status]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await window.ANEL.apiFetch(`/api/admin/messages/${btn.dataset.msgStatus}`, {
            method: "PATCH",
            body: JSON.stringify({ status: btn.dataset.next })
          });
          await loadOverview();
        } catch (err) {
          window.ANEL.showToast(err.message, "error");
        }
      };
    });

    root.querySelectorAll("[data-msg-del]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await window.ANEL.apiFetch(`/api/admin/messages/${btn.dataset.msgDel}`, {
            method: "DELETE"
          });
          window.ANEL.showToast("Message deleted.", "info");
          await loadOverview();
        } catch (err) {
          window.ANEL.showToast(err.message, "error");
        }
      };
    });
  }

  async function loadOverview() {
    const user = window.ANEL.getSession();
    if (!user || user.role !== "admin") {
      renderAdminGate();
      return;
    }
    try {
      overviewData = await window.ANEL.apiFetch("/api/admin/overview");
      renderDashboard();
    } catch (err) {
      window.ANEL.showToast(err.message, "error");
      renderAdminGate();
    }
  }

  window.ANEL.ready.then(loadOverview);
})();
