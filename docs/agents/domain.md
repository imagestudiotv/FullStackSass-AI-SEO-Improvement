# Domain docs

How the engineering skills read RepGet's domain documentation. Single-context layout.

## Before exploring, read these

- **[GLOSSARY.md](../../GLOSSARY.md)** at the repository root: the domain terms, their invariants, and open product questions.
- **`docs/adr/`**: architecture and product decisions, once any are recorded. It does not exist yet; `/domain-modeling` creates it when the first lasting, hard-to-reverse decision is settled.
- **[docs/README.md](../README.md)**: which guide covers each product area, and which documents are dated records rather than current guides.

If a file is missing, proceed without it; do not create it up front.

## Use the glossary's vocabulary

Name domain concepts as `GLOSSARY.md` does, in ticket titles, test names, hypotheses and code. Where the glossary lists two meanings for one word (for example "approved" for videos), say which one.

A concept the glossary lacks is either invented language (reconsider) or a real gap (add it in the same change, or note it in the ticket).

## Owner decisions

The owner's decisions are recorded in the product guides under `docs/` (each states the client's or owner's decision and its date), and in [releases.md](releases.md#owner-rules) for how work is released. They take precedence over a skill's generic default. Surface a conflict explicitly instead of overriding it:

> _Contradicts docs/credits.md (credits never expire, client decision), but worth asking because…_

Open product questions go in the glossary's **Open questions** or the ticket's, and are asked once, bundled.
