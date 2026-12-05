const allowed = new Set(["https://chatgpt.com", "https://chat.openai.com"]);

function onChat(url) {
  try {
    return allowed.has(new URL(url).origin);
  } catch {
    return false;
  }
}

async function openStudio(tab, pdf = false) {
  const url = new URL(chrome.runtime.getURL("studio.html"));
  if (tab?.id && onChat(tab.url)) {
    const path = new URL(tab.url).pathname;
    const prime = () => chrome.tabs.sendMessage(tab.id, { type: "tf.prime", path });
    try {
      await prime();
    } catch {
      // A tab already open at installation may not have the declarative scripts yet.
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["words.js", "reader.js", "chat.js"],
        });
        await prime();
      } catch {
        /* The studio provides recovery instructions if the source is unavailable. */
      }
    }
    url.searchParams.set("tab", String(tab.id));
    url.searchParams.set("path", path);
  }
  if (pdf) url.searchParams.set("format", "pdf");
  return chrome.tabs.create({
    url: url.href,
    ...(tab?.id ? { openerTabId: tab.id, windowId: tab.windowId } : {}),
  });
}

chrome.runtime.onInstalled.addListener((info) => {
  if (info.reason === "install")
    chrome.tabs.create({ url: chrome.runtime.getURL("studio.html?welcome") }).catch(console.error);
});
chrome.action.onClicked.addListener((tab) => {
  openStudio(tab).catch(console.error);
});
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === "open-pdf") {
    const source = tab || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
    await openStudio(source, true);
  }
});
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (request?.type !== "tf.open" || sender.id !== chrome.runtime.id || !onChat(sender.tab?.url)) return;
  openStudio(sender.tab).then(
    () => reply({ ok: true }),
    () => reply({ ok: false }),
  );
  return true;
});
