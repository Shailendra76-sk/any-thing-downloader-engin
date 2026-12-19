const API = "https://any-thing-downloader-engin.onrender.com";
const $ = (id) => document.getElementById(id);
const input = $("url"), statusBox = $("status"), results = $("results"), button = $("download");
const MAX_LINKS = 5;
const downloadItems = [];
$("year").textContent = new Date().getFullYear();

function showStatus(message, kind = "") {
  statusBox.textContent = message;
  statusBox.className = "status show " + kind;
}
function getLinks() {
  return [...new Set(input.value.split(/\s+/).map(x => x.trim()).filter(Boolean))];
}
function updateCount() {
  const count = getLinks().length;
  $("link-count").textContent = count + " / " + MAX_LINKS + " links";
  $("link-count").classList.toggle("over-limit", count > MAX_LINKS);
}
function addDownload(url, label, filename) {
  const absoluteUrl = new URL(url, API).href;
  downloadItems.push({ url: absoluteUrl, filename: safeFilename(filename || label) });
  const a = document.createElement("a");
  a.className = "result-link";
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = label + "  ↓";
  if (filename) a.setAttribute("download", filename);
  results.appendChild(a);
}
function safeFilename(name) {
  return String(name || "download").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 120) || "download";
}

function addZipButton() {
  const zipButton = document.createElement("button");
  zipButton.type = "button";
  zipButton.className = "download-btn zip-btn";
  zipButton.textContent = "↓ Download all as ZIP (" + downloadItems.length + " files)";
  zipButton.addEventListener("click", async () => {
    if (!window.JSZip) {
      showStatus("ZIP library did not load. Individual downloads are still available; refresh and try again.", "error");
      return;
    }
    zipButton.disabled = true;
    showStatus("Creating ZIP in your browser… Please keep this page open.");
    try {
      const zip = new JSZip();
      let totalBytes = 0;
      for (let i = 0; i < downloadItems.length; i++) {
        showStatus("Adding file " + (i + 1) + " of " + downloadItems.length + " to ZIP…");
        const response = await fetch(downloadItems[i].url);
        if (!response.ok) throw new Error("A file could not be fetched for ZIP. Use its individual download link instead.");
        const blob = await response.blob();
        totalBytes += blob.size;
        if (totalBytes > 150 * 1024 * 1024) throw new Error("ZIP is over the 150 MB safety limit. Please download the files individually.");
        zip.file(downloadItems[i].filename, blob);
      }
      showStatus("Compressing " + downloadItems.length + " files…");
      const archive = await zip.generateAsync({ type: "blob", compression: "STORE" });
      const objectUrl = URL.createObjectURL(archive);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = "any-thing-downloader-" + new Date().toISOString().slice(0, 10) + ".zip";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      showStatus("ZIP is ready. Your browser should start downloading it.", "ok");
    } catch (error) {
      const reason = error instanceof TypeError ? "The source host blocked browser access to the file (CORS). Use the individual download links instead." : (error.message || "Could not create ZIP.");
      showStatus(reason + " Individual downloads remain available below.", "error");
    } finally {
      zipButton.disabled = false;
    }
  });
  results.appendChild(zipButton);
}

function addHeading(text) {
  const heading = document.createElement("div");
  heading.className = "result-heading";
  heading.textContent = text;
  results.appendChild(heading);
}
function errorText(code) {
  const known = {
    "error.api.link.invalid": "Unsupported or private link.",
    "error.api.rate_exceeded": "Too many requests. Wait a little and try again.",
    "error.api.youtube.login": "This content requires sign-in.",
    "error.api.fetch.fail": "The platform could not provide this media right now."
  };
  return known[code] || ("Could not prepare this link (" + (code || "unknown error") + ").");
}
async function processOne(url, index, total) {
  showStatus("Preparing link " + index + " of " + total + "…");
  const response = await fetch(API + "/", {
    method: "POST",
    headers: { "Accept": "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      url,
      videoQuality: $("quality").value,
      downloadMode: $("mode").value,
      filenameStyle: "pretty"
    })
  });
  let data;
  try { data = await response.json(); }
  catch { throw new Error("API returned an unreadable response."); }
  if (!response.ok || data.status === "error") throw new Error(errorText(data.error?.code));
  if (data.status === "tunnel" || data.status === "redirect") {
    addDownload(data.url, "Download " + (data.filename || "file"), data.filename);
  } else if (data.status === "picker" && Array.isArray(data.picker)) {
    data.picker.forEach((item, n) => addDownload(item.url, "Download item " + (n + 1) + " · " + (item.type || "media"), item.filename || ("media-" + (n + 1))));
    if (data.audio) addDownload(data.audio, "Download post audio", data.audioFilename);
  } else if (data.status === "local-processing") {
    throw new Error("This media needs a conversion feature not enabled in this version.");
  } else {
    throw new Error("Unsupported API response.");
  }
}
$("paste").addEventListener("click", async () => {
  try {
    const clip = await navigator.clipboard.readText();
    input.value = input.value.trim() ? input.value.trimEnd() + "\n" + clip : clip;
    updateCount();
    input.focus();
  } catch {
    showStatus("Clipboard permission was blocked. Paste the links into the box manually.", "error");
  }
});
$("clear").addEventListener("click", () => {
  input.value = "";
  results.replaceChildren();
  statusBox.className = "status";
  updateCount();
  input.focus();
});
input.addEventListener("input", updateCount);
button.addEventListener("click", async () => {
  const links = getLinks();
  results.replaceChildren();
  downloadItems.length = 0;
  if (!links.length) { showStatus("Please paste at least one link.", "error"); input.focus(); return; }
  if (links.length > MAX_LINKS) {
    showStatus("Please use no more than " + MAX_LINKS + " links per batch.", "error");
    return;
  }
  const invalid = links.find(url => {
    try { return !["http:", "https:"].includes(new URL(url).protocol); }
    catch { return true; }
  });
  if (invalid) { showStatus("One or more lines are not valid web links. Check the links and try again.", "error"); return; }

  button.disabled = true;
  $("paste").disabled = true;
  $("clear").disabled = true;
  let success = 0, failed = 0;
  try {
    for (let i = 0; i < links.length; i++) {
      addHeading("Link " + (i + 1) + " of " + links.length + " · " + links[i]);
      try {
        await processOne(links[i], i + 1, links.length);
        success++;
      } catch (error) {
        failed++;
        const message = document.createElement("div");
        message.className = "result-error";
        message.textContent = error.message || "Could not process this link.";
        results.appendChild(message);
      }
    }
    if (downloadItems.length === 1) {
      showStatus("Your video is ready. Tap the individual Download link below — no ZIP needed.", failed ? "" : "ok");
    } else if (downloadItems.length > 1) {
      showStatus("Finished: " + success + " link(s) ready, " + failed + " failed. Download files separately or choose ZIP.", failed ? "" : "ok");
      addZipButton();
    } else {
      showStatus("Finished: " + success + " ready, " + failed + " failed.", failed ? "" : "error");
    }
  } finally {
    button.disabled = false;
    $("paste").disabled = false;
    $("clear").disabled = false;
  }
});
updateCount();