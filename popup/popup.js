
// 1. CHUNKING

function chunkText(text, maxChars = 8000) {
  const chunks = [];

  while (text.length > maxChars) {
    let splitPoint = text.lastIndexOf("\n", maxChars);

    if (splitPoint === -1) {
      splitPoint = maxChars;
    }

    chunks.push(text.slice(0, splitPoint).trim());
    text = text.slice(splitPoint).trim();
  }

  if (text.length) {
    chunks.push(text);
  }

  return chunks;
}


// 2. GEMINI API CALL

async function callGemini(prompt, apiKey) {
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
    encodeURIComponent(apiKey.trim());

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: prompt
            }
          ]
        }
      ]
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.message || "Gemini API request failed"
    );
  }

  return (
    data?.candidates?.[0]?.content?.parts?.[0]?.text || ""
  );
}


// 3. EXTRACT ARTICLE USING READABILITY

async function extractPageText(tabId) {
  const result = await chrome.scripting.executeScript({
    target: { tabId },

    func: () => {
      try {
        const article =
          new Readability(
            document.cloneNode(true)
          ).parse();

        if (article?.textContent?.trim()) {
          return `
TITLE:
${article.title || document.title}

CONTENT:
${article.textContent}
          `;
        }

        const main =
          document.querySelector("main") ||
          document.body;

        return `
TITLE:
${document.title}

CONTENT:
${main.innerText}
        `;
      } catch (err) {
        const main =
          document.querySelector("main") ||
          document.body;

        return `
TITLE:
${document.title}

CONTENT:
${main.innerText}
        `;
      }
    }
  });

  return result?.[0]?.result || "";
}


// 4. SUMMARIZE CHUNKS

async function summarizeChunks(chunks, apiKey) {
  return Promise.all(
    chunks.map((chunk) =>
      callGemini(
        `
Summarize this section.

Rules:
- Preserve names
- Preserve organizations
- Preserve dates
- Preserve numbers
- Preserve key findings
- Preserve conclusions
- Do not add information
- Do not omit important facts

SECTION:

${chunk}
        `,
        apiKey
      )
    )
  );
}


// 5. COMBINE CHUNK SUMMARIES

async function combineSummaries(
  summaries,
  type,
  apiKey
) {
  let instruction = "";

  if (type === "brief") {
    instruction = `
Create a concise 3-5 sentence summary.

Rules:
- Preserve important facts
- Mention the main topic
- Mention major conclusions
`;
  } else if (type === "detailed") {
    instruction = `
Create a structured summary.

Format:

Overview

Key Points

Important Details

Conclusion

Rules:
- Use only information provided
- Preserve names
- Preserve dates
- Preserve numbers
- Preserve organizations
- No opinions
- No recommendations
- No invented facts
`;
  } else {
    instruction = `
Create bullet points.

Rules:
- 5-10 bullets
- Preserve important facts
- Preserve names
- Preserve dates
- Preserve numbers
- No unnecessary explanations
`;
  }

  return await callGemini(
    `
${instruction}

${summaries.join("\n\n")}
    `,
    apiKey
  );
}

// 6. MAIN SUMMARY PIPELINE

async function getSmartGeminiSummary(
  text,
  type,
  apiKey
) {
  let instruction = "";

  if (type === "brief") {
    instruction = `
Summarize the article in 3-5 sentences.

Rules:
- Preserve names
- Preserve dates
- Preserve numbers
- Mention key findings
- Mention conclusions
- Do not invent information
If information is not explicitly stated in the article,
do not include it.
`;
  } else if (type === "detailed") {
    instruction = `
Create a structured summary.

Rules:
- Use ONLY information from the article
- Do not add opinions
- Do not add recommendations
- Do not add analysis
- Do not imagine missing details
- Preserve names, dates, organizations and numbers
- Remove repetition
- Be concise

Format:

Overview
(2-3 sentences)

Key Initiatives
- bullet points

Additional Facts
- include only facts NOT already mentioned above
- avoid repetition

Conclusion
(1-2 sentences)

If information is not explicitly stated in the article, do not include it.
`;
  } else {
    instruction = `
Summarize the article as bullet points.

Rules:
- 5-10 bullets
- Preserve names
- Preserve dates
- Preserve numbers
- Preserve conclusions
If information is not explicitly stated in the article,
do not include it.
`;
  }

  // Small & medium articles
  if (text.length < 30000) {
    return await callGemini(
      `
${instruction}

ARTICLE:

${text}
      `,
      apiKey
    );
  }

  // Large articles
  const chunks = chunkText(text, 8000);

  const partialSummaries =
    await summarizeChunks(
      chunks,
      apiKey
    );

  return await combineSummaries(
    partialSummaries,
    type,
    apiKey
  );
}


// 7. UI ELEMENTS

const resultBox =
  document.getElementById("result");

const summarizeBtn =
  document.getElementById("summarize");

const copyBtn =
  document.getElementById("copy-btn");

const summaryType =
  document.getElementById("summary-type");


// 8. COPY BUTTON

copyBtn.addEventListener(
  "click",
  async () => {
    const text = resultBox.innerText;

    if (!text.trim()) return;

    try {
      await navigator.clipboard.writeText(
        text
      );

      const oldText =
        copyBtn.innerText;

      copyBtn.innerText =
        "Copied!";

      setTimeout(() => {
        copyBtn.innerText =
          oldText;
      }, 1500);
    } catch (err) {
      console.error(err);
    }
  }
);

// 9. SUMMARIZE BUTTON

summarizeBtn.addEventListener(
  "click",
  async () => {
    resultBox.innerHTML =
      "Reading article and generating summary...";

    chrome.storage.sync.get(
      ["geminiApiKey"],
      async (data) => {
        const apiKey =
          data.geminiApiKey;

        if (!apiKey) {
          resultBox.innerText =
            "Please add your Gemini API key in Settings.";
          return;
        }

        try {
          const tabs =
            await chrome.tabs.query({
              active: true,
              currentWindow: true
            });

          const tabId =
            tabs[0].id;

          // Inject Readability
          try {
            await chrome.scripting.executeScript(
              {
                target: {
                  tabId
                },
                files: [
                  "lib/readability.js"
                ]
              }
            );
          } catch (e) {
            console.log(
              "Readability already injected"
            );
          }

          // Extract article
          const text =
            await extractPageText(
              tabId
            );

          if (
            !text ||
            !text.trim()
          ) {
            throw new Error(
              "No readable article content found."
            );
          }

          // Generate summary
          const summary =
            await getSmartGeminiSummary(
              text,
              summaryType.value,
              apiKey
            );

          resultBox.innerText =
            summary;
        } catch (err) {
          console.error(err);

          resultBox.innerText =
            "Error: " +
            err.message;
        }
      }
    );
  }
);