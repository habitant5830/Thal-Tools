"use strict";

const input = document.getElementById("spellcheckInput");
const autoCorrectToggle = document.getElementById("autoCorrectToggle");

const checkButton = document.getElementById("checkButton");
const correctAllButton = document.getElementById("correctAllButton");
const copyButton = document.getElementById("copyButton");
const downloadButton = document.getElementById("downloadButton");
const clearButton = document.getElementById("clearButton");

const wordCount = document.getElementById("wordCount");
const characterCount = document.getElementById("characterCount");
const errorCount = document.getElementById("errorCount");
const status = document.getElementById("spellcheckStatus");

const suggestionPlaceholder = document.getElementById("suggestionPlaceholder");
const suggestionList = document.getElementById("suggestionList");

const customWordInput = document.getElementById("customWordInput");
const addWordButton = document.getElementById("addWordButton");
const manageDictionaryButton = document.getElementById(
  "manageDictionaryButton",
);
const dictionaryManager = document.getElementById("dictionaryManager");
const customWordList = document.getElementById("customWordList");

const exportDictionaryButton = document.getElementById(
  "exportDictionaryButton",
);
const importDictionaryButton = document.getElementById(
  "importDictionaryButton",
);
const importDictionaryFile = document.getElementById("importDictionaryFile");
const clearDictionaryButton = document.getElementById("clearDictionaryButton");

const DICTIONARY_PATH = "/dictionaries/en_US/";
const STORAGE_KEY = "thalSpellcheckerCustomWords";

let dictionary = null;
let spellingErrors = [];
let selectedWord = null;
let customWords = loadCustomWords();

/* ----------------------------------
   Custom dictionary storage
---------------------------------- */

function loadCustomWords() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

    if (!Array.isArray(saved)) {
      return [];
    }

    return [
      ...new Set(
        saved
          .filter((word) => typeof word === "string" && word.trim() !== "")
          .map((word) => word.trim()),
      ),
    ];
  } catch (error) {
    console.error("Could not load custom dictionary:", error);
    return [];
  }
}

function saveCustomWords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(customWords));
    return true;
  } catch (error) {
    showStatus("Could not save your custom dictionary.", "error");
    return false;
  }
}

function addCustomWord(word) {
  word = word.trim();

  if (!word) {
    showStatus("Please enter a word.", "error");
    return;
  }

  if (word.length > 100 || /\s/.test(word)) {
    showStatus("Please enter a single word.", "error");
    return;
  }

  if (customWords.some((item) => item.toLowerCase() === word.toLowerCase())) {
    showStatus("That word is already in your dictionary.", "info");
    return;
  }

  customWords.push(word);

  if (!saveCustomWords()) {
    customWords.pop();
    return;
  }

  customWordInput.value = "";
  renderCustomWords();
  checkSpelling();

  showStatus(`"${word}" added to your dictionary.`, "success");
}

function removeCustomWord(word) {
  customWords = customWords.filter(
    (item) => item.toLowerCase() !== word.toLowerCase(),
  );

  saveCustomWords();
  renderCustomWords();
  checkSpelling();

  showStatus(`"${word}" removed from your dictionary.`, "success");
}

function renderCustomWords() {
  customWordList.replaceChildren();

  if (customWords.length === 0) {
    const message = document.createElement("li");
    message.textContent = "Your custom dictionary is empty.";
    customWordList.appendChild(message);
    return;
  }

  customWords
    .slice()
    .sort((a, b) => a.localeCompare(b))
    .forEach((word) => {
      const item = document.createElement("li");
      const label = document.createElement("span");
      const removeButton = document.createElement("button");

      label.textContent = word;
      removeButton.textContent = "Remove";
      removeButton.type = "button";
      removeButton.addEventListener("click", () => {
        removeCustomWord(word);
      });

      item.append(label, removeButton);
      customWordList.appendChild(item);
    });
}

/* ----------------------------------
   Load local spelling dictionary
---------------------------------- */

async function loadDictionary() {
  showStatus("Loading English dictionary...", "info");
  checkButton.disabled = true;

  try {
    const [affResponse, dicResponse] = await Promise.all([
      fetch(`${DICTIONARY_PATH}en_US.aff`),
      fetch(`${DICTIONARY_PATH}en_US.dic`),
    ]);

    if (!affResponse.ok || !dicResponse.ok) {
      throw new Error("Dictionary files could not be loaded.");
    }

    const [affData, dicData] = await Promise.all([
      affResponse.text(),
      dicResponse.text(),
    ]);

    dictionary = new Typo("en_US", affData, dicData);

    checkButton.disabled = false;
    showStatus(
      "English dictionary loaded. Ready to check spelling.",
      "success",
    );

    updateCounts();
    checkSpelling();
  } catch (error) {
    console.error("Dictionary loading failed:", error);

    showStatus(
      "Could not load the dictionary. Check that the local dictionary files exist.",
      "error",
    );
  }
}

/* ----------------------------------
   Spelling checks
---------------------------------- */

function isCustomWord(word) {
  return customWords.some((item) => item.toLowerCase() === word.toLowerCase());
}

function isCorrectWord(word) {
  return isCustomWord(word) || dictionary.check(word);
}

function findSpellingErrors(text) {
  const errors = [];
  const wordPattern = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

  let match;

  while ((match = wordPattern.exec(text)) !== null) {
    const word = match[0];

    if (!isCorrectWord(word)) {
      errors.push({
        word,
        start: match.index,
        end: match.index + word.length,
        suggestions: dictionary.suggest(word).slice(0, 8),
      });
    }
  }

  return errors;
}

function checkSpelling() {
  if (!dictionary) {
    return;
  }

  spellingErrors = findSpellingErrors(input.value);

  updateCounts();

  correctAllButton.disabled = spellingErrors.length === 0;

  if (spellingErrors.length === 0) {
    showStatus("No spelling mistakes found.", "success");
  } else {
    showStatus(
      `Found ${spellingErrors.length} possible spelling mistake(s).`,
      "info",
    );
  }

  showSelectedWord();
}

/* ----------------------------------
   Select a word for suggestions
---------------------------------- */

function getWordAtCursor() {
  const text = input.value;
  const position = input.selectionStart;

  const wordPattern = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
  let match;

  while ((match = wordPattern.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    if (position >= start && position <= end) {
      return spellingErrors.find((error) => error.start === start) || null;
    }
  }

  return null;
}

function showSelectedWord() {
  const error = getWordAtCursor();

  if (!error) {
    selectedWord = null;
    suggestionList.replaceChildren();
    suggestionPlaceholder.hidden = false;
    return;
  }

  selectedWord = error;

  suggestionPlaceholder.hidden = true;
  suggestionList.replaceChildren();

  const heading = document.createElement("p");
  heading.textContent = `Suggestions for "${error.word}"`;
  suggestionList.appendChild(heading);

  if (error.suggestions.length === 0) {
    const message = document.createElement("p");
    message.textContent = "No suggestions available.";
    suggestionList.appendChild(message);
    return;
  }

  error.suggestions.forEach((suggestion) => {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = suggestion;

    button.addEventListener("click", () => {
      replaceWord(error, suggestion);
    });

    suggestionList.appendChild(button);
  });

  const ignoreButton = document.createElement("button");
  ignoreButton.type = "button";
  ignoreButton.textContent = "Add to dictionary";

  ignoreButton.addEventListener("click", () => {
    addCustomWord(error.word);
    suggestionList.replaceChildren();
    suggestionPlaceholder.hidden = false;
  });

  suggestionList.appendChild(ignoreButton);
}

function replaceWord(error, replacement) {
  const text = input.value;

  input.value =
    text.slice(0, error.start) + replacement + text.slice(error.end);

  input.focus();
  input.setSelectionRange(
    error.start + replacement.length,
    error.start + replacement.length,
  );

  checkSpelling();
  showStatus(`Replaced "${error.word}" with "${replacement}".`, "success");
}

/* ----------------------------------
   Automatic correction
---------------------------------- */

function correctAll() {
  if (!dictionary || spellingErrors.length === 0) {
    return;
  }

  const errors = findSpellingErrors(input.value);
  const autoCorrect = autoCorrectToggle.checked;

  let correctedText = input.value;
  let correctedCount = 0;

  for (let i = errors.length - 1; i >= 0; i--) {
    const error = errors[i];

    if (
      error.suggestions.length === 1 ||
      (autoCorrect && error.suggestions.length > 0)
    ) {
      const replacement = error.suggestions[0];

      correctedText =
        correctedText.slice(0, error.start) +
        replacement +
        correctedText.slice(error.end);

      correctedCount++;
    }
  }

  input.value = correctedText;
  checkSpelling();

  if (correctedCount === 0) {
    showStatus("No unambiguous corrections were available.", "info");
  } else {
    showStatus(`Applied ${correctedCount} correction(s).`, "success");
  }
}

/* ----------------------------------
   Text statistics
---------------------------------- */

function updateCounts() {
  const text = input.value;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  wordCount.textContent = `${words} words`;
  characterCount.textContent = `${text.length} characters`;

  errorCount.textContent = `${spellingErrors.length} spelling error${spellingErrors.length === 1 ? "" : "s"}`;

  copyButton.disabled = text.length === 0;
  downloadButton.disabled = text.length === 0;
}

/* ----------------------------------
   Copy and download
---------------------------------- */

async function copyText() {
  try {
    await navigator.clipboard.writeText(input.value);
    showStatus("Text copied to clipboard.", "success");
  } catch (error) {
    input.focus();
    input.select();

    const successful = document.execCommand("copy");

    showStatus(
      successful ? "Text copied to clipboard." : "Could not copy text.",
      successful ? "success" : "error",
    );
  }
}

function downloadText() {
  const blob = new Blob([input.value], {
    type: "text/plain;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "thal-proofread.txt";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showStatus("Text downloaded.", "success");
}

/* ----------------------------------
   Dictionary import and export
---------------------------------- */

function exportDictionary() {
  const blob = new Blob([JSON.stringify(customWords, null, 2)], {
    type: "application/json",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "thal-custom-dictionary.json";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showStatus("Custom dictionary exported.", "success");
}

function importDictionary(file) {
  if (!file) {
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);

      if (!Array.isArray(imported)) {
        throw new Error("Invalid dictionary format.");
      }

      const validWords = imported.filter(
        (word) =>
          typeof word === "string" &&
          word.trim() !== "" &&
          word.trim().length <= 100 &&
          !/\s/.test(word.trim()),
      );

      customWords = [
        ...new Map(
          [...customWords, ...validWords.map((word) => word.trim())].map(
            (word) => [word.toLowerCase(), word],
          ),
        ).values(),
      ];

      if (!saveCustomWords()) {
        return;
      }

      renderCustomWords();
      checkSpelling();

      showStatus(
        `Imported ${validWords.length} dictionary word(s).`,
        "success",
      );
    } catch (error) {
      showStatus("Could not import this dictionary file.", "error");
    }

    importDictionaryFile.value = "";
  };

  reader.readAsText(file);
}

/* ----------------------------------
   Interface helpers
---------------------------------- */

function showStatus(message, type = "info") {
  status.textContent = message;
  status.dataset.type = type;
}

function clearText() {
  input.value = "";
  spellingErrors = [];
  selectedWord = null;

  suggestionList.replaceChildren();
  suggestionPlaceholder.hidden = false;

  updateCounts();

  correctAllButton.disabled = true;

  showStatus("Text cleared.", "info");
}

function toggleDictionaryManager() {
  dictionaryManager.hidden = !dictionaryManager.hidden;

  if (!dictionaryManager.hidden) {
    renderCustomWords();
  }
}

/* ----------------------------------
   Event listeners
---------------------------------- */

input.addEventListener("input", () => {
  updateCounts();
  checkSpelling();
});

input.addEventListener("click", showSelectedWord);
input.addEventListener("keyup", showSelectedWord);
input.addEventListener("select", showSelectedWord);

checkButton.addEventListener("click", checkSpelling);
correctAllButton.addEventListener("click", correctAll);
copyButton.addEventListener("click", copyText);
downloadButton.addEventListener("click", downloadText);
clearButton.addEventListener("click", clearText);

addWordButton.addEventListener("click", () => {
  addCustomWord(customWordInput.value);
});

customWordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    addCustomWord(customWordInput.value);
  }
});

manageDictionaryButton.addEventListener("click", toggleDictionaryManager);
exportDictionaryButton.addEventListener("click", exportDictionary);

importDictionaryButton.addEventListener("click", () => {
  importDictionaryFile.click();
});

importDictionaryFile.addEventListener("change", (event) => {
  importDictionary(event.target.files[0]);
});

clearDictionaryButton.addEventListener("click", () => {
  if (
    !confirm("Are you sure you want to delete all custom dictionary words?")
  ) {
    return;
  }

  customWords = [];
  saveCustomWords();
  renderCustomWords();
  checkSpelling();

  showStatus("Custom dictionary cleared.", "success");
});

/* ----------------------------------
   Initialization
---------------------------------- */

renderCustomWords();
updateCounts();
loadDictionary();
