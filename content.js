(function () {
  if (window.__usageLensLoaded) return;
  window.__usageLensLoaded = true;

  const SITE = location.hostname.includes("claude")
    ? "claude"
    : "aistudio";

  const DAILY_LIMIT = 50;

  function extReady() {
    try {
      return (
        typeof chrome !== "undefined" &&
        chrome.storage &&
        chrome.storage.local
      );
    } catch {
      return false;
    }
  }

  function safeGet(keys, callback) {
    if (!extReady()) return;

    try {
      chrome.storage.local.get(keys, callback);
    } catch {}
  }

  function safeSet(data, callback = () => {}) {
    if (!extReady()) return;

    try {
      chrome.storage.local.set(data, callback);
    } catch {}
  }

  function today() {
    return new Date().toISOString().split("T")[0];
  }

  function monthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}`;
  }

  function getCurrentDay() {
    return new Date().getDate();
  }

  function getDaysInMonth() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }

  function getMonthLimit() {
    return getDaysInMonth() * DAILY_LIMIT;
  }

  function init(cb) {
    safeGet(["usageData"], (res) => {
      let data = res.usageData || {};

      if (!data[SITE]) {
        data[SITE] = {
          daily: 0,
          monthly: 0,
          lastDay: today(),
          lastMonth: monthKey(),
          limitMarkedToday: false
        };
      }

      if (data[SITE].lastDay !== today()) {
        data[SITE].daily = 0;
        data[SITE].lastDay = today();
        data[SITE].limitMarkedToday = false;
      }

      if (data[SITE].lastMonth !== monthKey()) {
        data[SITE].monthly = 0;
        data[SITE].lastMonth = monthKey();
        data[SITE].limitMarkedToday = false;
      }

      safeSet({ usageData: data }, () => cb(data));
    });
  }

  function addUsage() {
    init((data) => {
      data[SITE].daily += 1;
      data[SITE].monthly += 1;

      const monthLimit = getMonthLimit();

      if (data[SITE].daily > DAILY_LIMIT) {
        data[SITE].daily = DAILY_LIMIT;
      }

      if (data[SITE].monthly > monthLimit) {
        data[SITE].monthly = monthLimit;
      }

      safeSet({ usageData: data }, render);
    });
  }

  function mount(box) {
    const area =
      document.querySelector("textarea") ||
      document.querySelector('[contenteditable="true"]');

    if (area && area.parentElement) {
      area.parentElement.appendChild(box);
      bindTyping(area);
    }
  }

  function bindTyping(area) {
    if (area.dataset.ulBound) return;
    area.dataset.ulBound = "1";

    const activate = () => {
      const bar = document.getElementById("usageLensBar");
      if (!bar) return;

      if (area.value?.trim()) {
        bar.classList.add("typing-active");
        bar.classList.remove("typing");
      } else {
        bar.classList.add("typing");
        bar.classList.remove("typing-active");
      }
    };

    const reset = () => {
      const bar = document.getElementById("usageLensBar");
      if (!bar) return;

      if (!area.value?.trim()) {
        bar.classList.remove("typing");
        bar.classList.remove("typing-active");
      }
    };

    area.addEventListener("focus", activate);
    area.addEventListener("input", activate);
    area.addEventListener("blur", reset);
  }

  function detectLimitReached() {
    const text = document.body.innerText.toLowerCase();

    if (
      text.includes("out of free messages") ||
      text.includes("message limit reached") ||
      text.includes("try again later")
    ) {
      safeGet(["usageData"], (res) => {
        const data = res.usageData || {};
        if (!data[SITE]) return;

        const day = getCurrentDay();
        const monthLimit = getMonthLimit();

        data[SITE].daily = DAILY_LIMIT;

        if (!data[SITE].limitMarkedToday) {
          data[SITE].monthly = day * DAILY_LIMIT;

          if (data[SITE].monthly > monthLimit) {
            data[SITE].monthly = monthLimit;
          }

          data[SITE].limitMarkedToday = true;
        }

        safeSet({ usageData: data }, render);
      });
    }
  }

  function render() {
    safeGet(["usageData"], (res) => {
      const d = res.usageData?.[SITE];
      if (!d) return;

      const monthLimit = getMonthLimit();

      const dailyPercent =
        Math.min((d.daily / DAILY_LIMIT) * 100, 100);

      const monthPercent =
        Math.min((d.monthly / monthLimit) * 100, 100);

      let box = document.getElementById("usageLensBar");

      if (!box) {
        box = document.createElement("div");
        box.id = "usageLensBar";
      }

      box.innerHTML = `
        <div class="ul-row">
          <div class="ul-label">
            <span>Daily</span>
            <span>${d.daily}/${DAILY_LIMIT}</span>
          </div>
          <div class="ul-track">
            <div class="ul-fill daily" style="width:${dailyPercent}%"></div>
          </div>
        </div>

        <div class="ul-row">
          <div class="ul-label">
            <span>Estimated Month</span>
            <span>${d.monthly}/${monthLimit}</span>
          </div>
          <div class="ul-track">
            <div class="ul-fill monthly" style="width:${monthPercent}%"></div>
          </div>
        </div>
      `;

      mount(box);
    });
  }

  function detectSend() {
    document.addEventListener("click", (e) => {
      const txt = e.target.innerText?.toLowerCase();

      if (
        txt?.includes("send") ||
        txt?.includes("run") ||
        txt?.includes("submit")
      ) {
        addUsage();

        const bar = document.getElementById("usageLensBar");
        if (bar) {
          bar.classList.remove("typing");
          bar.classList.remove("typing-active");
        }
      }
    });
  }

  init(() => {
    render();
    detectSend();
    detectLimitReached();
  });

  setInterval(() => {
    render();
    detectLimitReached();
  }, 4000);
})();