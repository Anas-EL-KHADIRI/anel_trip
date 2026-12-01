/* ==========================================================================
   ANEL TRIPS — Full-Stack Login, Sign Up & Password Reset Controller
   ========================================================================== */

(function () {
  const errorBox = document.getElementById("authError");

  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.classList.add("visible");
  }

  function clearError() {
    if (!errorBox) return;
    errorBox.textContent = "";
    errorBox.classList.remove("visible");
  }

  // Password visibility toggles
  document.querySelectorAll(".toggle-pw").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      btn.innerHTML = isPassword
        ? '<i class="fa-regular fa-eye-slash"></i>'
        : '<i class="fa-regular fa-eye"></i>';
    });
  });

  // Login Form
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearError();
      const username = document.getElementById("username").value.trim();
      const password = document.getElementById("password").value;
      const submitBtn = loginForm.querySelector(".btn-auth-submit");

      if (!username || !password) {
        showError("Please enter both your username and password.");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing in...';

      try {
        const res = await window.ANEL.loginUser({ username, password });
        window.ANEL.showToast(`Welcome back, ${res.user.full_name}!`, "success");
        setTimeout(() => {
          window.location.href = res.user.role === "admin" ? "admin.html" : "index.html";
        }, 500);
      } catch (err) {
        showError(err.message);
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Log In';
      }
    });

    document.getElementById("demoLoginBtn")?.addEventListener("click", async () => {
      clearError();
      try {
        const res = await window.ANEL.loginDemo();
        window.ANEL.showToast(`Signed in as ${res.user.full_name}!`, "success");
        setTimeout(() => {
          window.location.href = "index.html";
        }, 450);
      } catch (err) {
        showError(err.message);
      }
    });

    document.getElementById("forgotPwBtn")?.addEventListener("click", () => {
      let backdrop = document.getElementById("forgotPwModal");
      if (!backdrop) {
        backdrop = document.createElement("div");
        backdrop.id = "forgotPwModal";
        backdrop.className = "anel-modal-backdrop";
        document.body.appendChild(backdrop);
        backdrop.addEventListener("click", (ev) => {
          if (ev.target === backdrop) backdrop.classList.remove("open");
        });
      }
      backdrop.innerHTML = `
        <div class="anel-modal">
          <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
          <span class="modal-kicker">ACCOUNT RECOVERY</span>
          <h2>Reset Account Password</h2>
          <p class="modal-desc">
            Enter your registered username or email and choose a new password (saved securely with PBKDF2 hashing in SQLite).
          </p>
          <form id="resetPwForm">
            <div class="form-group">
              <label for="resetUser">Username or Email</label>
              <input type="text" id="resetUser" required placeholder="Your username or email">
            </div>
            <div class="form-group">
              <label for="resetNewPw">New Password</label>
              <input type="password" id="resetNewPw" required minlength="6" placeholder="At least 6 characters">
            </div>
            <button type="submit" class="btn-full">Update Password</button>
          </form>
        </div>
      `;
      backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
      backdrop.querySelector("#resetPwForm").onsubmit = async (ev) => {
        ev.preventDefault();
        const username = backdrop.querySelector("#resetUser").value.trim();
        const newPassword = backdrop.querySelector("#resetNewPw").value;
        try {
          await window.ANEL.resetPassword({ username, newPassword });
          backdrop.classList.remove("open");
          window.ANEL.showToast("Password updated! You can now log in.", "success");
        } catch (err) {
          window.ANEL.showToast(err.message, "error");
        }
      };
      backdrop.classList.add("open");
    });
  }

  // Sign Up Form
  const signupForm = document.getElementById("signupForm");
  if (signupForm) {
    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearError();
      const fullName = document.getElementById("fullName").value.trim();
      const username = document.getElementById("username").value.trim();
      const email = document.getElementById("email")?.value.trim() || "";
      const password = document.getElementById("password").value;
      const confirmPassword = document.getElementById("confirmPassword").value;
      const submitBtn = signupForm.querySelector(".btn-auth-submit");

      if (fullName.length < 2) {
        showError("Please enter your full name.");
        return;
      }
      if (username.length < 3) {
        showError("Username must be at least 3 characters.");
        return;
      }
      if (password.length < 6) {
        showError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        showError("Passwords do not match. Please check again.");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating account...';

      try {
        const res = await window.ANEL.registerUser({ fullName, username, email, password });
        window.ANEL.showToast(`Account created! Welcome, ${res.user.full_name}!`, "success");
        setTimeout(() => {
          window.location.href = "index.html";
        }, 550);
      } catch (err) {
        showError(err.message);
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Create Account';
      }
    });
  }
})();
