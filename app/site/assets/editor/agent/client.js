(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };

  /* Мост для внешних агентов. Подключается только когда редактор открыт
     через локальный мост (или явно получил адрес WebSocket).
     Авторизация браузера — HttpOnly-cookie того же origin; JS токен не видит. */

  function bridgeUrl() {
    const forced = global.UNK_EDITOR_BRIDGE;
    if (typeof forced === "string" && forced) return forced;
    if (forced === true) {
      const protocol = global.location.protocol === "https:" ? "wss:" : "ws:";
      return protocol + "//" + global.location.host + "/editor-socket";
    }
    try {
      const query = new URLSearchParams(global.location.search).get("bridge");
      if (query) {
        if (/^wss?:\/\//i.test(query)) return query;
        return "ws://127.0.0.1:" + (Number(query) || 4318) + "/editor-socket";
      }
    } catch (err) {
      /* ignore */
    }
    // Файл, открытый напрямую с диска (file://), к мосту не подключается:
    // у него нет авторизованной cookie, а Origin равен null.
    return "";
  }

  const url = bridgeUrl();
  if (!url) return;

  let socket = null;
  let retryTimer = 0;
  let helloTimer = 0;
  let retryDelay = 1500;
  let stopped = false;
  let queue = Promise.resolve();

  function send(message) {
    if (!socket || socket.readyState !== 1) return;
    try { socket.send(JSON.stringify(message)); } catch (err) { /* ignore */ }
  }

  function sendHello() {
    const message = { type: "hello", protocol: 2, mode: global.UNK_EDITOR_MODE || "offline" };
    try {
      const info = global.UNKEditor && global.UNKEditor.agent && typeof global.UNKEditor.agent.info === "function"
        ? global.UNKEditor.agent.info()
        : null;
      if (info && typeof info === "object") {
        if (typeof info.title === "string") message.title = info.title;
        if (typeof info.projectId === "string") message.projectId = info.projectId;
        if (info.rev != null) message.rev = info.rev;
        if (typeof info.projectMode === "string") message.projectMode = info.projectMode;
      }
    } catch (err) { /* редактор ещё не готов */ }
    send(message);
  }

  function scheduleRetry() {
    if (stopped) return;
    retryTimer = global.setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 10000);
  }

  function connect() {
    if (stopped) return;
    try {
      socket = new WebSocket(url);
    } catch (err) {
      scheduleRetry();
      return;
    }
    socket.addEventListener("open", () => {
      retryDelay = 1500;
      document.documentElement.dataset.agentBridge = "connected";
      sendHello();
      if (helloTimer) global.clearInterval(helloTimer);
      helloTimer = global.setInterval(sendHello, 5000);
    });
    socket.addEventListener("message", (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch (err) { return; }
      if (message && message.type === "welcome" && message.editorId) {
        document.documentElement.dataset.editorId = String(message.editorId);
        return;
      }
      if (!message || message.type !== "op") return;
      queue = queue.then(async () => {
        try {
          if (!global.UNKEditor || !global.UNKEditor.agent) throw new Error(L("Редактор ещё не готов."));
          const result = await global.UNKEditor.agent.execute(message.op, message.args, message.client);
          send({ type: "result", id: message.id, ok: true, result: result === undefined ? null : result });
        } catch (err) {
          send({ type: "result", id: message.id, ok: false, error: String(err && err.message || err) });
        }
      });
    });
    socket.addEventListener("close", (event) => {
      delete document.documentElement.dataset.agentBridge;
      delete document.documentElement.dataset.editorId;
      if (helloTimer) { global.clearInterval(helloTimer); helloTimer = 0; }
      if (event && event.code === 1008) {
        stopped = true;
        document.documentElement.dataset.agentBridge = "update-required";
        return;
      }
      scheduleRetry();
    });
    socket.addEventListener("error", () => {
      try { socket.close(); } catch (err) { /* ignore */ }
    });
  }

  global.addEventListener("beforeunload", () => {
    stopped = true;
    if (retryTimer) global.clearTimeout(retryTimer);
    if (helloTimer) global.clearInterval(helloTimer);
    if (socket) { try { socket.close(); } catch (err) { /* ignore */ } }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", connect, { once: true });
  } else {
    connect();
  }
})(typeof window !== "undefined" ? window : globalThis);
