document.getElementById("summarize").addEventListener("click", async () => {
  const resultDiv = document.getElementById("result");
  resultDiv.innerText = "Loading...";

  const summaryType = document.getElementById("summary-type").value;

  chrome.storage.sync.get(["geminiApiKey"], async ({ geminiApiKey }) => {
    if (!geminiApiKey) {
      resultDiv.innerText = "API key missing.";
      return;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (!tab) {
        resultDiv.innerText = "No active tab found.";
        return;
      }

      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id },
          func: () => document.body.innerText
        },
        async (results) => {
          const text = results?.[0]?.result;

          if (!text) {
            resultDiv.innerText = "No text found on page.";
            return;
          }

          try {
            const summary = await getGeminiSummary(
              text,
              summaryType,
              geminiApiKey
            );

            resultDiv.innerText = summary;
          } catch (err) {
            console.error(err);
            resultDiv.innerText = err.message;
          }
        }
      );
    });
  });
});

// ==========================================
// 2. GEMINI API FETCH CALL (Updated to 2.5)
// ==========================================
async function getGeminiSummary(text, type, apiKey) {
  // Crop text to fit within standard model context tokens comfortably
  const trimmed = text.slice(0, 20000);
  let prompt = "";

  if (type === "brief") {
    prompt = `Summarize in 2-3 sentences:\n\n${trimmed}`;
  } else if (type === "detailed") {
    prompt = `Give detailed summary:\n\n${trimmed}`;
  } else {
    prompt = `Give bullet points summary:\n\n${trimmed}`;
  }

  // UPDATED: Fixed endpoint to use the active gemini-2.5-flash model
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
    encodeURIComponent(apiKey.trim());
  
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }]
        }
      ]
    })
  });

  const data = await res.json();

  if (!res.ok) {
    console.error("Gemini API Error:", data);
    throw new Error(data.error?.message || "Gemini error");
  }

  return data.candidates?.[0]?.content?.parts?.[0]?.text;
}
document.getElementById("copy-btn").addEventListener("click", () => {
  const summaryText = document.getElementById("result").innerText;

  if (summaryText && summaryText.trim() !== "") {
    navigator.clipboard
      .writeText(summaryText)
      .then(() => {
        const copyBtn = document.getElementById("copy-btn");
        const originalText = copyBtn.innerText;

        copyBtn.innerText = "Copied!";
        setTimeout(() => {
          copyBtn.innerText = originalText;
        }, 2000);
      })
      .catch((err) => {
        console.error("Failed to copy text: ", err);
      });
  }
});