    const CORRECT_CODE = "343434";
    const OTP_DURATION_SECONDS = 180; // 3 minutes
    const MAX_ATTEMPTS = 3;

    let soundEnabled = true;
    let isVerified = false;
    let isExpired = false;
    let isLocked = false;
    let attemptsLeft = MAX_ATTEMPTS;
    let timeLeft = OTP_DURATION_SECONDS;
    let countdownInterval = null;
    let clearTimeoutId = null;
    let selectedSlot = 0;

    const DIGITS = {
      "0": [
        0, 1, 1, 1, 0,
        1, 0, 0, 0, 1,
        1, 0, 0, 1, 1,
        1, 0, 1, 0, 1,
        1, 1, 0, 0, 1,
        1, 0, 0, 0, 1,
        0, 1, 1, 1, 0
      ],
      "1": [
        0, 0, 1, 0, 0,
        0, 1, 1, 0, 0,
        0, 0, 1, 0, 0,
        0, 0, 1, 0, 0,
        0, 0, 1, 0, 0,
        0, 0, 1, 0, 0,
        0, 1, 1, 1, 0
      ],
      "2": [
        0, 1, 1, 1, 0,
        1, 0, 0, 0, 1,
        0, 0, 0, 0, 1,
        0, 0, 1, 1, 0,
        0, 1, 0, 0, 0,
        1, 0, 0, 0, 0,
        1, 1, 1, 1, 1
      ],
      "3": [
        0, 1, 1, 1, 0,
        1, 0, 0, 0, 1,
        0, 0, 0, 0, 1,
        0, 0, 1, 1, 0,
        0, 0, 0, 0, 1,
        1, 0, 0, 0, 1,
        0, 1, 1, 1, 0
      ],
      "4": [
        0, 0, 0, 1, 0,
        0, 0, 1, 1, 0,
        0, 1, 0, 1, 0,
        1, 0, 0, 1, 0,
        1, 1, 1, 1, 1,
        0, 0, 0, 1, 0,
        0, 0, 0, 1, 0
      ],
      "5": [
        1, 1, 1, 1, 1,
        1, 0, 0, 0, 0,
        1, 1, 1, 1, 0,
        0, 0, 0, 0, 1,
        0, 0, 0, 0, 1,
        1, 0, 0, 0, 1,
        0, 1, 1, 1, 0
      ],
      "6": [
        0, 1, 1, 1, 0,
        1, 0, 0, 0, 0,
        1, 1, 1, 1, 0,
        1, 0, 0, 0, 1,
        1, 0, 0, 0, 1,
        1, 0, 0, 0, 1,
        0, 1, 1, 1, 0
      ],
      "7": [
        1, 1, 1, 1, 1,
        0, 0, 0, 0, 1,
        0, 0, 0, 1, 0,
        0, 0, 1, 0, 0,
        0, 1, 0, 0, 0,
        0, 1, 0, 0, 0,
        0, 1, 0, 0, 0
      ],
      "8": [
        0, 1, 1, 1, 0,
        1, 0, 0, 0, 1,
        1, 0, 0, 0, 1,
        0, 1, 1, 1, 0,
        1, 0, 0, 0, 1,
        1, 0, 0, 0, 1,
        0, 1, 1, 1, 0
      ],
      "9": [
        0, 1, 1, 1, 0,
        1, 0, 0, 0, 1,
        1, 0, 0, 0, 1,
        0, 1, 1, 1, 1,
        0, 0, 0, 0, 1,
        0, 0, 0, 1, 0,
        0, 1, 1, 0, 0
      ]
    };

    const datetimeDisplay = document.getElementById("datetime-display");
    const timerPill = document.getElementById("timer-pill");
    const timerDisplay = document.getElementById("timer-display");
    const attemptsPill = document.getElementById("attempts-pill");
    const attemptsDisplay = document.getElementById("attempts-display");
    const wrapper = document.getElementById("otp-wrapper");
    const hiddenInput = document.getElementById("hidden-input");
    const statusMsg = document.getElementById("status-msg");
    const verifyBtn = document.getElementById("verify-btn");
    const verifiedBadge = document.getElementById("verified-badge");
    const soundToggle = document.getElementById("sound-toggle");
    const resendBtn = document.getElementById("resend-btn");
    const dotModeBtn = document.getElementById("dotModeBtn");
    const orbitModeBtn = document.getElementById("orbitModeBtn");
    const orbitalStage = document.getElementById("orbital-stage");
    const starMap = document.getElementById("star-map");
    const inspectorTitle = document.getElementById("inspector-title");
    const inspectorSub = document.getElementById("inspector-sub");
    const inspectorBadge = document.getElementById("inspector-badge");

    const boxes = [];
    const planetNodes = [];

    function updateClock() {
      const now = new Date();
      const datePart = now.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
      });
      const timePart = now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
      datetimeDisplay.textContent = `${datePart} • ${timePart}`;
    }

    function formatTimer(seconds) {
      const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
      const secs = String(seconds % 60).padStart(2, "0");
      return `${mins}:${secs}`;
    }

    function updateTimerUI() {
      timerDisplay.textContent = isExpired ? "00:00" : formatTimer(timeLeft);
      timerPill.classList.remove("warning", "danger");

      if (isExpired) {
        timerPill.classList.add("danger");
      } else if (timeLeft <= 20 && !isVerified) {
        timerPill.classList.add("warning");
      }
    }

    function updateAttemptsUI() {
      attemptsDisplay.textContent = String(attemptsLeft);
      attemptsPill.classList.remove("warning", "danger");

      if (attemptsLeft === 0) {
        attemptsPill.classList.add("danger");
      } else if (attemptsLeft === 1) {
        attemptsPill.classList.add("warning");
      }

      resendBtn.classList.toggle("enabled", isLocked || isExpired);
    }

    function playTone(type) {
      if (!soundEnabled) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (type === "tick") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (type === "error") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(170, now);
        osc.frequency.linearRampToValueAtTime(110, now + 0.22);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (type === "success") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.09);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      }
    }

    // Build 6 dot-matrix digit boxes
    for (let i = 0; i < 6; i++) {
      if (i === 3) {
        const sep = document.createElement("span");
        sep.className = "separator";
        sep.textContent = "-";
        wrapper.appendChild(sep);
      }

      const box = document.createElement("div");
      box.className = "digit-box";
      for (let d = 0; d < 35; d++) {
        const dot = document.createElement("div");
        dot.className = "dot";
        box.appendChild(dot);
      }
      wrapper.appendChild(box);
      boxes.push(box);
    }

    // Build 6 orbiting planet nodes for Star Map view
    for (let i = 0; i < 6; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "planet-node";
      btn.textContent = "•";
      btn.title = `Digit Slot ${i + 1}`;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        selectedSlot = i;
        updateInspector(hiddenInput.value);
        if (!isVerified && !isLocked && !isExpired) hiddenInput.focus();
      });
      starMap.appendChild(btn);
      planetNodes.push(btn);
    }

    let orbitAngle = 0;
    function renderOrbits() {
      orbitAngle += 0.006;
      const cx = starMap.clientWidth ? starMap.clientWidth / 2 : 200;
      const cy = starMap.clientHeight ? starMap.clientHeight / 2 : 112;

      planetNodes.forEach((node, idx) => {
        const isInner = idx % 2 === 0;
        const radius = isInner ? 61 : 93;
        const speedMult = isInner ? 1 : -0.75;
        const baseAngle = (idx * Math.PI) / 3;
        const theta = baseAngle + orbitAngle * speedMult;

        const x = cx + Math.cos(theta) * radius;
        const y = cy + Math.sin(theta) * (radius * 0.84);
        node.style.left = `${x}px`;
        node.style.top = `${y}px`;
      });

      requestAnimationFrame(renderOrbits);
    }
    requestAnimationFrame(renderOrbits);

    function updateInspector(value) {
      const char = value[selectedSlot];
      const ringLabel = selectedSlot % 2 === 0 ? "Inner Orbit" : "Outer Orbit";
      inspectorTitle.textContent = `Slot ${selectedSlot + 1} • ${ringLabel}`;
      inspectorSub.textContent = char
        ? `Captured digit "${char}" synchronized with core`
        : "Awaiting numeric input — click to focus OTP entry";

      if (isVerified) {
        inspectorBadge.textContent = "VERIFIED";
      } else if (isLocked) {
        inspectorBadge.textContent = "LOCKED";
      } else if (isExpired) {
        inspectorBadge.textContent = "EXPIRED";
      } else {
        inspectorBadge.textContent = char ? `DIGIT ${char}` : "EMPTY";
      }

      planetNodes.forEach((node, idx) => {
        const hasDigit = Boolean(value[idx]);
        node.textContent = hasDigit ? value[idx] : "•";
        node.classList.toggle("filled", hasDigit);
        node.classList.toggle("selected", idx === selectedSlot);
      });

      orbitalStage.classList.remove("state-success", "state-error", "state-expired", "state-locked");
      if (isVerified) orbitalStage.classList.add("state-success");
      else if (isLocked) orbitalStage.classList.add("state-locked");
      else if (isExpired) orbitalStage.classList.add("state-expired");
      else if (wrapper.classList.contains("error")) orbitalStage.classList.add("state-error");
    }

    function setDisplayMode(mode) {
      const isOrbit = mode === "orbit";
      dotModeBtn.classList.toggle("active", !isOrbit);
      orbitModeBtn.classList.toggle("active", isOrbit);
      wrapper.style.display = isOrbit ? "none" : "flex";
      orbitalStage.classList.toggle("active", isOrbit);
      updateInspector(hiddenInput.value);
    }

    dotModeBtn.addEventListener("click", () => setDisplayMode("dot"));
    orbitModeBtn.addEventListener("click", () => setDisplayMode("orbit"));

    function triggerShake() {
      wrapper.classList.remove("shake");
      void wrapper.offsetWidth;
      wrapper.classList.add("shake");
    }

    function expireOTP() {
      clearInterval(countdownInterval);
      clearTimeout(clearTimeoutId);
      if (isVerified) return;

      isExpired = true;
      updateTimerUI();
      updateAttemptsUI();
      wrapper.classList.remove("error", "success");
      wrapper.classList.add("expired");
      boxes.forEach((box) => box.classList.remove("active"));
      verifyBtn.disabled = true;
      statusMsg.className = "status-msg status-error";
      statusMsg.textContent = "OTP expired after 3 minutes. Click Resend for a new code.";
      updateInspector(hiddenInput.value);
      playTone("error");
    }

    function startOTPTimer() {
      clearInterval(countdownInterval);
      isExpired = false;
      timeLeft = OTP_DURATION_SECONDS;
      updateTimerUI();

      countdownInterval = setInterval(() => {
        if (isVerified) {
          clearInterval(countdownInterval);
          return;
        }
        timeLeft -= 1;
        if (timeLeft <= 0) {
          timeLeft = 0;
          expireOTP();
        } else {
          updateTimerUI();
        }
      }, 1000);
    }

    function renderDigits(value) {
      boxes.forEach((box, idx) => {
        const char = value[idx];
        const dots = box.querySelectorAll(".dot");
        const pattern = DIGITS[char] || Array(35).fill(0);

        box.classList.toggle(
          "active",
          !isVerified && !isExpired && !isLocked && idx === value.length && value.length < 6
        );

        dots.forEach((dot, dotIdx) => {
          const isOn = pattern[dotIdx] === 1;
          dot.classList.toggle("on", isOn);
          dot.style.transitionDelay = isOn ? `${(dotIdx % 5) * 15}ms` : "0ms";
        });
      });

      if (value.length < 6) {
        selectedSlot = value.length;
      }
      updateInspector(value);
      verifyBtn.disabled = value.length !== 6 || isVerified || isExpired || isLocked;
    }

    function clearWrongEntryForRetry() {
      clearTimeout(clearTimeoutId);
      clearTimeoutId = setTimeout(() => {
        if (isVerified || isLocked || isExpired) return;
        hiddenInput.value = "";
        hiddenInput.dataset.prevLen = "0";
        wrapper.classList.remove("error");
        renderDigits("");
        hiddenInput.focus();
      }, 500);
    }

    function verifyOTP() {
      const value = hiddenInput.value;
      if (value.length !== 6 || isVerified || isLocked) return;

      if (isExpired) {
        wrapper.classList.add("expired");
        statusMsg.className = "status-msg status-error";
        statusMsg.textContent = "OTP has expired. Click Resend to get a new code.";
        updateInspector(value);
        triggerShake();
        playTone("error");
        return;
      }

      wrapper.classList.remove("error", "success");
      statusMsg.className = "status-msg";
      statusMsg.textContent = "";

      if (value === CORRECT_CODE) {
        isVerified = true;
        clearInterval(countdownInterval);
        clearTimeout(clearTimeoutId);
        wrapper.classList.add("success");
        verifiedBadge.classList.add("show");
        verifyBtn.classList.add("verified-btn");
        verifyBtn.textContent = "✓ Verified";
        verifyBtn.disabled = true;
        boxes.forEach((box) => box.classList.remove("active"));
        updateInspector(value);
        playTone("success");
      } else {
        attemptsLeft = Math.max(0, attemptsLeft - 1);
        updateAttemptsUI();
        triggerShake();
        playTone("error");

        if (attemptsLeft === 0) {
          isLocked = true;
          clearInterval(countdownInterval);
          clearTimeout(clearTimeoutId);
          hiddenInput.value = "";
          hiddenInput.dataset.prevLen = "0";
          renderDigits("");
          wrapper.classList.add("locked");
          verifyBtn.disabled = true;
          boxes.forEach((box) => box.classList.remove("active"));
          statusMsg.className = "status-msg status-error";
          statusMsg.textContent = "3 failed attempts reached. Click Resend to try again.";
          updateInspector("");
        } else {
          wrapper.classList.add("error");
          verifyBtn.disabled = true;
          statusMsg.className = "status-msg status-error";
          statusMsg.textContent = `Wrong code. ${attemptsLeft} ${attemptsLeft === 1 ? "retry" : "retries"} left — enter again.`;
          updateInspector(value);
          clearWrongEntryForRetry();
        }
      }
    }

    function resetSession() {
      clearTimeout(clearTimeoutId);
      isVerified = false;
      isLocked = false;
      attemptsLeft = MAX_ATTEMPTS;
      hiddenInput.value = "";
      hiddenInput.dataset.prevLen = "0";
      wrapper.classList.remove("error", "success", "expired", "locked");
      verifiedBadge.classList.remove("show");
      verifyBtn.classList.remove("verified-btn");
      verifyBtn.textContent = "Verify Code";
      statusMsg.className = "status-msg";
      statusMsg.textContent = "";
      updateAttemptsUI();
      startOTPTimer();
      renderDigits("");
      playTone("tick");
      hiddenInput.focus();
    }

    wrapper.addEventListener("click", () => {
      if (!isVerified && !isLocked && !isExpired) hiddenInput.focus();
    });

    hiddenInput.addEventListener("input", (e) => {
      if (isLocked || isExpired || isVerified) {
        e.target.value = hiddenInput.value;
        return;
      }

      clearTimeout(clearTimeoutId);
      const prevLen = hiddenInput.dataset.prevLen ? Number(hiddenInput.dataset.prevLen) : 0;
      const clean = e.target.value.replace(/[^0-9]/g, "").slice(0, 6);
      e.target.value = clean;
      e.target.dataset.prevLen = String(clean.length);

      wrapper.classList.remove("error", "success");
      statusMsg.className = "status-msg";
      statusMsg.textContent = "";
      renderDigits(clean);

      if (clean.length > prevLen) {
        playTone("tick");
      }
    });

    hiddenInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && hiddenInput.value.length === 6 && !isVerified && !isLocked && !isExpired) {
        verifyOTP();
      }
    });

    verifyBtn.addEventListener("click", verifyOTP);
    resendBtn.addEventListener("click", resetSession);

    soundToggle.addEventListener("click", () => {
      soundEnabled = !soundEnabled;
      soundToggle.textContent = soundEnabled ? "Sound: ON" : "Sound: OFF";
    });

    updateClock();
    setInterval(updateClock, 1000);
    updateAttemptsUI();
    hiddenInput.value = "";
    hiddenInput.dataset.prevLen = "0";
    startOTPTimer();
    renderDigits("");