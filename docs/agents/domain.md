# Domain Docs

This repository has a single domain context.

## Before exploring the codebase

Read the root `GLOSSARY.md` and the decisions in `docs/adr/` relevant to the work.
If either is missing, proceed silently. The `domain-modeling` skill creates these
documents when the team settles a term or makes a decision.

## Use the glossary's vocabulary

Use the defined terms in tickets, proposals, hypotheses and tests. Avoid synonyms
the glossary rules out. If a term is missing, check whether an existing term fits
and flag genuine gaps for `domain-modeling`.

## Flag ADR conflicts

If a proposal conflicts with an accepted decision, cite the ADR and explain
why the decision merits reconsideration. Record a replacement in a new ADR
with `Supersedes: ADR-NNN` and preserve the original decision.
