# FinMetaphor Public Aggregate Website

This repository contains a public, aggregate-only version of the FinMetaphor
research website.

It preserves the project design, methodology, aggregate RQ1-RQ3 results,
citation information, sanitised Codebook definitions and decision rules, and
sanitised researcher-authored Learning Report and AI Declaration text.

It intentionally excludes:

- the complete bilingual Financial Times corpus;
- bilingual keyword-in-context excerpts;
- entry-level source and target text;
- authentic Codebook example content;
- source-linked boundary-case evidence;
- API credentials, private Git history and restricted research files.

The complete corpus and audit archive are available only to authorised
instructors through the private research repository.

## Local preview

From the directory containing `PUBLIC_SITE`:

```bash
cd PUBLIC_SITE
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/`.

## GitHub Pages

The site is static and requires no Python backend at runtime. Publish the
repository root from the `main` branch.
