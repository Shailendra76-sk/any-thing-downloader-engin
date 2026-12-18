const API = "https://any-thing-downloader-engin.onrender.com";
const $ = (id) => document.getElementById(id);
const input = $("url"), statusBox = $("status"), results = $("results"), button = $("download");
$("year").textContent = new Date().getFullYear();

function showStatus(message, kind = "") {
  statusBox.textContent = message;
  statusBox.className = "status show " + kind;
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
function errorText(code) {
  const known = {
    "error.api.link.invalid": "This link is not supported or is not publicly accessible.",
    "error.api.rate_exceeded": "Too many requests. Please wait a little and try again.",
    "error.api.youtube.login": "This YouTube content requires sign-in and cannot be processed.",
    "error.api.fetch.fail": "The source platform could not provide this media right now."
  };
  return known[code] || ("Could not prepare this download (" + (code || "unknown error") + "). Try another public link.");
}
$("paste").addEventListener("click", async () => {
  try { input.value = await navigator.clipboard.readText(); input.focus(); }
  catch { showStatus("Clipboard permission was blocked. Please paste the link into the box.", "error"); }
});
$("download").addEventListener("click", async () => {
  const url = input.value.trim();
  results.replaceChildren();
  if (!url) { showStatus("Please paste a video or media link first.", "error"); input.focus(); return; }
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("invalid");
  } catch { showStatus("Please enter a valid link starting with https://", "error"); return; }
  button.disabled = true;
  showStatus("Checking the link and preparing your download…");
  try {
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
    catch { throw new Error("The API returned an unreadable response. Please try again."); }
    if (!response.ok || data.status === "error") {
      throw new Error(errorText(data.error?.code));
    }
    if (data.status === "tunnel" || data.status === "redirect") {
      addDownload(data.url, "Download " + (data.filename || "your file"), data.filename);
      showStatus("Your file is ready. Tap the download link below.", "ok");
    } else if (data.status === "picker" && Array.isArray(data.picker)) {
      data.picker.forEach((item, index) => addDownload(item.url, "Download item " + (index + 1) + " · " + (item.type || "media")));
      if (data.audio) addDownload(data.audio, "Download post audio", data.audioFilename);
      showStatus("This post contains multiple items. Choose what you want to save.", "ok");
    } else if (data.status === "local-processing") {
      throw new Error("This media needs browser-side conversion, which is not enabled in this first version. Try another quality or link.");
    } else {
      throw new Error("The API returned an unsupported response. Please try another link.");
    }
  } catch (error) {
    showStatus(error.message || "Something went wrong. Please try again.", "error");
  } finally {
    button.disabled = false;
  }
});
input.addEventListener("keydown", (event) => { if (event.key === "Enter") button.click(); });
