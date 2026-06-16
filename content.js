chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
  const tabId = tabs[0].id;

  try {
    // Inject Readability.js
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["lib/readability.js"]
    });

    // Extract clean article text
    const result = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        try {
          const docClone = document.cloneNode(true);

          const article = new Readability(docClone).parse();

          if (article?.textContent?.trim()) {
            return article.textContent;
          }

          // Fallback
          return Array.from(document.querySelectorAll("p"))
            .map((p) => p.innerText.trim())
            .filter(Boolean)
            .join("\n");

        } catch (err) {
          return Array.from(document.querySelectorAll("p"))
            .map((p) => p.innerText.trim())
            .filter(Boolean)
            .join("\n");
        }
      }
    });

    const text = result?.[0]?.result;

    if (!text || !text.trim()) {
      throw new Error("No readable article content found.");
    }

    const type = summaryType.value;

    const summary = await getSmartGeminiSummary(
      text,
      type,
      apiKey
    );

    resultBox.innerText = summary;

  } catch (err) {
    resultBox.innerText = "Error: " + err.message;
    console.error(err);
  }
});