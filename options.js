document.addEventListener("DOMContentLoaded", () => {
  const input = document.getElementById("api-key");
  const saveButton = document.getElementById("save-button");

  chrome.storage.sync.get(["geminiApiKey"], (result) => {
    if (result.geminiApiKey) {
      input.value = result.geminiApiKey;
    }
  });

  saveButton.addEventListener("click", () => {
    const apiKey = input.value.trim();

    if (!apiKey) {
      alert("Please enter a Gemini API key.");
      return;
    }
    chrome.storage.sync.set(
      {
        geminiApiKey: apiKey
      },
      () => {
        alert("API key saved successfully.");
      }
    );
  });
});