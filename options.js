document.addEventListener("DOMContentLoaded", () => {
  const input = document.getElementById("api-key");
  const btn = document.getElementById("save-button");

  chrome.storage.sync.get(["geminiApiKey"], (res) => {
    if (res.geminiApiKey) {
      input.value = res.geminiApiKey;
    }
  });

  btn.addEventListener("click", () => {
    const key = input.value.trim();

    if (!key) {
      alert("Enter API key");
      return;
    }

    chrome.storage.sync.set({ geminiApiKey: key }, () => {
      alert("Saved!");
    });
  });
});