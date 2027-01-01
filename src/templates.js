// The files offered. Short on purpose: an agent reads them in every session.

// Tried with an invented project: docs/tidy.md. The name has no code marks, because
// the file is not there until the first decision changes, and no check must look for it.
export const OLD_DECISIONS = [
  "- When a decision changes, correct its line here. Keep what still holds of it, and move the rest to OLD-DECISIONS.md, with the date, what replaces it and why. Never leave both. Say in one sentence what you changed.",
  "- Before you propose something, look for it in OLD-DECISIONS.md: it may have been left out for a reason.",
];

export function agentsMd({ commands, specs }) {
  const out = ["# Agent instructions", ""];
  if (commands.length > 0) {
    out.push("## Commands", "", ...commands.map((c) => `- ${c.label}: \`${c.command}\``), "");
    out.push("Run what applies before you say a change is done, and show the result.", "");
  }
  if (specs) {
    out.push("## Specs", "", `Specs live in \`${specs.folder}/\`. ${specs.template
      ? `For a change in behaviour, copy \`${specs.folder}/TEMPLATE.md\`, agree on it with the person who asked, and then write the code.`
      : "Read the ones that touch your change before you write code."}`, "");
  }
  out.push(
    "## Working here",
    "",
    "- Work on a branch, never directly on the main one.",
    "- Do not invent files, commands or requirements. If something is missing, ask.",
    "- If your change makes a line in this file false, fix the line in the same change.",
    ...OLD_DECISIONS,
    "",
  );
  return out.join("\n");
}

export const SPEC_TEMPLATE = `# What will be true when this is done, in one line

## Why

The problem and how you know it exists.

## Success criteria

- [ ] One result per line, written so that someone else can check it.

## Out of scope

- What a reader might expect here and will not get.

## Decisions

- The decision, who made it, the date and the reason.
`;
