# LessonSpark

Turn any lesson into an interactive page a student works through on a phone.

Paste the lesson, upload a PDF with real text, or upload a photo of the page. LessonSpark finds the
title, the sections, the key points and the key terms, and builds a page with a section at a time,
flip cards for the terms, and a short self-test written from the lesson itself.

Live: **https://englishclub22.github.io/interactive-lessons/**

![Paste any lesson, get a page students work through](screenshot-lessonspark.png)

![The lesson editor on the left, the student page on the right](screenshot-editor.png)

- Free. No account, no ads, no analytics, no server.
- Any subject, any language. Right to left is detected from the text.
- Three ways to share: a link that carries the whole lesson, an offline HTML file, or just read it on screen.
- Photos and scans are read on the device with [tesseract.js](https://tesseract.projectnaptha.com/);
 PDF text comes from [pdf.js](https://mozilla.github.io/pdf.js/). Both are loaded from a CDN only when needed.

## How it works

1. **Give it the lesson.** Paste the text, upload a PDF with selectable text, or upload a photo
 (JPG, PNG, WebP) or a scanned PDF. For photos, pick the language: English, Arabic, or both.
2. **Check it.** The converter writes a plain-text layout you can edit, and the preview follows as you type.
 Anything it could not read is listed in plain words next to the preview.
3. **Share it.** Copy the link or download the offline file.

## The lesson format

```
TITLE: Water in our life
SUBJECT: Science
GRADE: Grade 5

# Why water matters
- Water is the basis of life on Earth.
- Plants need water to make their food.

# The water cycle
TERM: Evaporation = water turning from liquid into gas
TERM: Condensation = vapour turning back into drops
```

| Line | Meaning |
| --- | --- |
| `TITLE: …` | Lesson name |
| `SUBJECT: …` | Any subject |
| `GRADE: …` | Grade, class or year |
| `# Heading` | Starts a section (`##`, `SECTION:` and `HEADING:` also work) |
| `- point` | One key point in that section |
| `TERM: word = meaning` | A flip card: the word on one side, the meaning on the other |

A paragraph without a `-` is split into sentences and used as key points.
`TERM:` also accepts `:` or `–` instead of `=`.

## The self-test

Three to five questions are built from the lesson text, never from a template:

- **Fill in the blank** — a real sentence with one content word removed.
- **True or false** — a real sentence, or a term paired with a meaning (sometimes the wrong one).
- **Multiple choice** — a key term and four meanings, three of them from other terms in the same lesson.

The student answers one question at a time, sees the right answer and the sentence it came from,
then gets a score and a review of every question.

## Notes

- Nothing is uploaded. Conversion, OCR and the self-test all run in the browser.
- Scanned PDFs are read page by page with OCR, up to six pages at a time.
- Some PDFs store Arabic glyph by glyph in visual order, so copying the text out gives broken words.
 LessonSpark notices that and reads the pages with OCR instead.

## Using it in your classroom

Free for teachers, and the code is open for educational use: run it as it is, translate the
interface, or change the format for your own lessons.
