// Side panel > Campaign mode: start / stop this Chrome profile as a campaign worker and show what it is doing.
// The worker itself runs in the background script (CP_CAMPAIGN_WORKER); its state is in chrome.storage.local.
(() => {
  const KEY = "cpCampaignWorker";
  const $ = (id) => document.getElementById(id);
  const box = $("cp-cw");
  if (!box) return;

  const STATE_LABEL = { off: "Off", starting: "Starting", running: "Running", idle: "Waiting", blocked: "Needs setup", needs_login: "Log in needed", error: "Problem" };
  const ago = (t) => {
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`;
  };

  function render(w) {
    const state = !w?.enabled ? "off" : w.current ? "running" : w.status || "idle";
    box.dataset.state = state;
    $("cp-cw-state").textContent = STATE_LABEL[state] || state;
    $("cp-cw-toggle").textContent = w?.enabled ? "Stop" : "Start";
    $("cp-cw-line").textContent = !w?.enabled
      ? "Runs your team's automatic campaigns in this Chrome."
      : w.message || "Looking for a task…";
    const cur = w?.enabled ? w.current : null;
    $("cp-cw-current").hidden = !cur;
    if (cur) {
      $("cp-cw-name").textContent = `${cur.name} · ${cur.platform === "naukri" ? "Naukri" : cur.platform}`;
      $("cp-cw-count").textContent = `${cur.submitted || 0} applied · ${Math.max(0, (cur.target || 0) - (cur.submitted || 0))} left${cur.skipped ? ` · ${cur.skipped} skipped` : ""}`;
      $("cp-cw-fill").style.width = `${Math.min(100, Math.round(((cur.submitted || 0) / Math.max(1, cur.target)) * 100))}%`;
    }
    const list = $("cp-cw-log");
    list.textContent = "";
    for (const item of [...(w?.log || [])].reverse().slice(0, 12)) {
      const li = document.createElement("li");
      const time = document.createElement("time");
      time.textContent = ago(item.at);
      li.append(time, document.createTextNode(` ${item.text}`));
      list.append(li);
    }
  }

  async function load() {
    const w = (await chrome.storage.local.get(KEY))[KEY] || {};
    render(w);
  }

  function send(action) {
    return new Promise((resolve) => chrome.runtime.sendMessage({ type: "CP_CAMPAIGN_WORKER", action }, (r) => resolve(r)));
  }

  $("cp-cw-toggle").addEventListener("click", async () => {
    const w = (await chrome.storage.local.get(KEY))[KEY] || {};
    $("cp-cw-toggle").disabled = true;
    await send(w.enabled ? "stop" : "start");
    $("cp-cw-toggle").disabled = false;
    void load();
  });
  $("cp-cw-skip").addEventListener("click", () => void send("skip"));
  $("cp-cw-show").addEventListener("click", async () => {
    const w = (await chrome.storage.local.get(KEY))[KEY] || {};
    if (w.current?.windowId) chrome.windows.update(w.current.windowId, { focused: true, state: "normal" }).catch(() => null);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) render(changes[KEY].newValue || {});
  });
  // Only agency owners / staff see this card (or anyone whose worker is still on, so they can stop it).
  async function checkTeam(fresh = false) {
    const r = await new Promise((resolve) => chrome.runtime.sendMessage({ type: "CP_CAMPAIGN_WORKER", action: "team", fresh }, (res) => resolve(res)));
    box.hidden = !(r?.team?.hasTeam || r?.worker?.enabled);
  }
  box.hidden = true;
  void checkTeam(true);
  setInterval(() => void checkTeam(false), 60000);

  void load();
  setInterval(load, 15000);
})();
