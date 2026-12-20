# RemDesk Phase 2 — Intelligence

## Implemented in this build

1. **Personal AI provider connection** — OpenAI, Anthropic Claude and Google Gemini. The student enters a provider API key and model. The key is scoped by account in the active tab's `sessionStorage`; it is not persisted in the notebook or sent to the RemDesk backend.
2. **Photo-to-Notes OCR** — Tesseract.js served by RemDesk itself from `web/vendor/tesseract/` (installed once with `node scripts/vendor-ocr.mjs`). English and English + Filipino are available. Supported image formats: PNG, JPEG, WEBP, BMP and TIFF; maximum 15 MB. OCR output is editable and saved as a new page in the student's selected subject.
3. **Note organization** — basic rule-based formatting is available without AI. Optional AI organization can restructure the current note or selected notes.
4. **PowerPoint generation** — PptxGenJS creates editable PPTX slides from selected notes. No AI key is required.
5. **Selected-note AI interaction** — explain, summarize, generate a quiz, organize, or create flashcards. Only checked notes are sent to the chosen provider. The student reviews output and chooses whether to save it as a new note.

## How to use

- Sign in and open the student's notebook storage.
- Open **Intelligence** from the left navigation.
- To use AI, choose a provider, model and API key, then select **Connect for this tab**. Obtain API keys from the provider's official developer console. API billing is separate from consumer subscriptions and may incur charges.
- Select one or more notes in the note picker and choose an AI action.
- Review the generated output. Use **Save result as a new note** to store it in the student's selected storage.
- To OCR a photo, choose a language and image, extract, review/edit the text and save it under a subject.
- To create a PowerPoint, select notes, enter a presentation title and generate the PPTX.

## Limitations and verification

- OCR is not guaranteed to accurately read cursive or poor-quality handwriting. Students must review OCR output.
- Provider model availability, API account access, CORS behavior and rate limits depend on the provider and may change.
- AI requests and provider API usage may cost money. RemDesk does not pay the provider charges.
- Browser-side API keys are visible to the person controlling that browser session and to potentially unsafe browser extensions/malware. Use only on a trusted private device; keys clear when the tab session ends.
- No library is fetched from a CDN. PptxGenJS is bundled; for OCR the site owner runs `node scripts/vendor-ocr.mjs` once on a machine with internet, commits `web/vendor/`, and redeploys. Record the installed Tesseract.js / core versions here when you do. Until then Photo-to-Notes shows that the engine is not installed.
- The generated PowerPoint is a clean text-first deck; students may need to refine layout, visuals and citations.
- Automated browser coverage: `node tests/remdesk-intelligence.js` (25 checks, provider calls intercepted). Real-provider calls and OCR accuracy still need a manual check with your own key and a real photo.
