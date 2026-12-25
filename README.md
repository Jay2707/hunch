# Hunch

**Check what an AI wrote before you send it.**

AI tools mix up numbers, names and dates, and sound sure about all of it. Paste what the AI wrote, add the document it came from, and Hunch ties every sentence to its line in the source. You see which sentences hold, which ones say something else, and which ones the source never mentions.

**[Try it live](https://jay2707.github.io/hunch/)**. Press **See it on an example**.

![A cover letter checked against a CV](docs/check.jpg)

It runs entirely in the browser. No account, no API key, no server, and your files never leave your device.

## Run it yourself

You need [Node](https://nodejs.org) 22 or newer. There is nothing to install.

```
npm start
```

Open http://localhost:4321 and press **See it on an example**.

## What it is for

| The AI wrote | Check it against |
| --- | --- |
| A summary of a contract, report or study | The PDF or Word file |
| Meeting minutes | Your notes or the transcript |
| A cover letter | Your CV |
| A reply to a customer | The policy it should follow |
| A paragraph about your figures | The table |

Both sides take PDF, Word (.docx), web and text files, or pasted text. For each sentence you can put in the source's version, take the sentence out, edit it, or leave it. **Copy with sources** gives you the text with a numbered quote behind every backed sentence, and the page number if the source is a PDF.

## Put it online

It is a folder of plain files with no server code, so any static host works. With GitHub Pages: under Settings, Pages, set Source to GitHub Actions. The **Publish site** workflow then tests the site and puts it online on every push. If you host your own copy, put your address in the two `og:` lines at the top of `index.html`, so a shared link shows the right picture.

If your host lets you set headers, send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. The second reader is then about a third faster, because it may use several cores. It works without them too.

## How it works

1. **Find the line.** The text is cut into sentences. For each one, Hunch looks for the lines in the source that share its rarest words, much like a search engine does (`js/check.js`).
2. **Compare the facts.** Amounts, dates, times, lengths of time, how often, percentages and which way they went, names, sums, "not", "may" and "must" are compared by value, so "two weeks" matches "14 days" and £15,800 does not match £18,500 (`js/facts.js`).
3. **Score the rest.** 21 measurements go into a small model that learned from sentences people had marked as right or wrong (`js/model.js`). It decides when a sentence is too far from the source.
4. **Ask the second reader, if you like.** Switch it on and a small language model, [SqueezeBERT](https://huggingface.co/squeezebert/squeezebert-mnli), reads each sentence next to its source lines and says whether they agree, clash, or have nothing to do with each other (`js/reader.js`). It downloads once (57 MB) and runs in the browser with [ONNX Runtime](https://github.com/microsoft/onnxruntime).

Steps 1 to 3 take a few milliseconds.

## How good is it

Measured on 3,338 sentences from real AI summaries: correct ones, correct ones with a mistake planted in them, and real mistakes the AI made. They come from the test half of [RAGTruth](https://github.com/ParticleMedia/RAGTruth), where people had marked the correct ones and the real mistakes. None of them were used to build Hunch.

| Caught | Instant check | With the second reader |
| --- | --- | --- |
| Names from nowhere | 100% | 100% |
| Changed numbers, amounts and dates | 99% | 99% |
| Sentences about something else | 98% | 96% |
| A “not” added or lost | 80% | 86% |
| Two real names swapped | 31% | 37% |
| Real: an AI made it up | 45% | 49% |
| Real: an AI got it wrong | 28% | 32% |
| *Correct sentences it stops at anyway* | *10%* | *13%* |

Run it yourself with `npm run score`. It downloads the data and takes a few minutes. `npm run score 50` is a quick look.

## What it cannot do

- It checks the text against **your source**, not against the world. If the source is wrong, a wrong sentence still holds.
- It misses mistakes, above all two real names that changed places and subtle changes of meaning. No warning is not proof.
- It stops at some correct sentences, mostly loose rewording.
- It is built for English.
- A scanned PDF has no text in it, so it cannot be read.

## The files

| | |
| --- | --- |
| `index.html`, `style.css`, `js/app.js` | The page |
| `js/check.js`, `js/facts.js`, `js/model.js` | The instant check |
| `js/reader.js`, `model/` | The second reader |
| `js/files.js` | Reads PDF, Word, web and text files |
| `js/rope.js`, `js/cords.js` | The rope through the page and the cords between the two texts |
| `sw.js` | Keeps it working offline |
| `test/` | `npm test`. The browser tests need Playwright (`npm i -D playwright`) and are skipped without it |

Everything made by other people, with its licence, is listed in [`vendor/LICENSES.md`](vendor/LICENSES.md).
