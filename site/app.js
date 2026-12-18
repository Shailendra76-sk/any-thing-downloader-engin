const API = "https://any-thing-downloader-engin.onrender.com";
const $ = (id) => document.getElementById(id);
const input = $("url"), statusBox = $("status"), results = $("results"), button = $("download");
const MAX_LINKS = 5;
$("year").textContent = new Date().getFullYear();

function showStatus(message, kind = "") {
  statusBox.textContent = message;
  statusBox.className = "status show " + kind;
}
function getLinks() {
  return [...new Set(input.value.split(/\\s+/).map(x => x.trim()).filter(Boolean))];
}
function updateCount() {
  const count = getLinks().length;
  $("link-count").textContent = count + " / " + MAX_LINKS + " links";
  $("link-count").classList.toggle("over-limit", count > MAX_LINKS);
}
function addDownload(url, label, filename) {
  const a = document.createElement("a");
  a.className = "result-link";
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = label + "  ↓";
  if (filename) a.setAttribute("download", filename);
  results.appendChild(a);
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
    data.picker.forEach((item, n) => addDownload(item.url, "Download item " + (n + 1) + " · " + (item.type || "media")));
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
    input.value = input.value.trim() ? input.value.trimEnd() + "\\n" + clip : clip;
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
    showStatus("Finished: " + success + " ready, " + failed + " failed. Tap each download link below.", failed ? "" : "ok");
  } finally {
    button.disabled = false;
    $("paste").disabled = false;
    $("clear").disabled = false;
  }
});
updateCount();