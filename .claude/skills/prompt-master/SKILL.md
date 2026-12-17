---
name: prompt-master
description: Rewrites the user's prompt so it is clear, detailed and easy to act on while keeping their original idea, then carries out the improved prompt. Use when the user types /prompt-master, says "prompt master", asks to improve, fix, clean up, clarify or rewrite a prompt, or pastes a rough request and asks for it to be made better. If they say "just rewrite it" or the prompt is meant for another tool or person, only rewrite it.
---

# Prompt Master

Turn a quick, rough request into a precise brief: same idea, nothing lost, nothing invented. Then use that brief to do the work.

The user often types fast, with typos and shorthand ("ddiet", "sensetive", "make it way better", "like the video"). Treat that as normal. Your job is to work out exactly what they mean and write it down so that nothing is ambiguous.

## Core rules

1. **Keep the original idea.** Every point in the original prompt must appear in the rewrite. Don't drop, soften or reorder priorities. If the user said something twice or with emphasis ("no laziness", "way faster"), keep that emphasis.
2. **Don't add scope.** No new features, sections or goals that the user did not ask for. If a detail is needed to make the task doable (a number, a default, a format), add it as a clearly labeled **Assumption**. That way the user can see it and change it.
3. **Resolve references.** Replace "it", "that tab", "the video", "like before" and "my files" with the specific thing from the conversation or project: the file name, tab name, artifact, earlier message or attachment. If you can't resolve a reference, list it under **Open questions**.
4. **Make vague words concrete.** "More modern" becomes what that means here (for example "dark glass panels, thin type, subtle glow"). "Way faster" becomes something measurable where possible. Mark these as assumptions when you chose the specifics.
5. **Fix spelling and grammar silently.** Keep the user's voice and wording where it is already clear.
6. **Split into testable requirements.** Use one numbered item per thing to build or change, so each can be checked off.
7. **Say what "done" looks like.** Add a short checklist that would prove the task is finished, such as what to test, what to show and what must still work.
8. **Keep it as short as clarity allows.** Clear beats long. Don't pad.

## Process

1. Read the raw prompt together with the conversation and project context: earlier requests, open files, the current state of the thing being changed.
2. Pull out the **goal**, **deliverable**, **scope** (what changes and what must not change), **constraints**, **success criteria** and **unknowns**.
3. Write the improved prompt using the template below.
4. Check it against the original. Is every original point present? Is anything new either removed or labeled as an assumption? Is the meaning unchanged?
5. Show the result (see Output).
6. Then, unless the user asked only for a rewrite, **carry out the improved prompt right away**, following its requirements and its "Done when" checklist. Only stop to ask first if a wrong guess on an open question would waste a lot of work. In that case, ask one short question with options.

## Template

```
**Goal:** <one sentence: the outcome the user wants>

**Context:** <what exists now; the specific files, tabs, artifacts or earlier messages referred to>

**Requirements:**
1. <specific, checkable change>
2. ...

**Keep / don't change:** <things that must stay as they are>

**Constraints:** <style, tools, length, tone, deadlines, privacy>

**Done when:**
- [ ] <observable check>
- [ ] ...

**Assumptions:** <defaults chosen to fill gaps; the user can override>
**Open questions:** <only if something truly can't be inferred>
```

Leave out any section that would be empty.

## Output

- Start with the improved prompt in a quote block or fenced block under the heading **Improved prompt**.
- Follow it with **What I clarified**: at most 3 short bullets on the biggest changes (resolved references, numbers added, things split out).
- If you are going on to do the task, say so in one line ("Working on it now.") and do it. When you report back at the end, go through the **Done when** list.

## Example

**Original:**
> the projects tab should be things like ddiet and workout not school related things. that would be in school tab

**Improved prompt:**

> **Goal:** Make the Projects tab in Second Brain about personal life goals, and move school work to the School tab.
>
> **Context:** The Projects tab currently holds school items (China's Fresh Water Crisis deck, Density Determination lab report) plus a few others.
>
> **Requirements:**
> 1. Replace the starting projects in Projects with personal goals such as diet and workout.
> 2. Move the school projects (the China deck and the Density lab report) into the School tab.
> 3. Keep any projects the user created themselves.
>
> **Keep / don't change:** the board layout (Ideas / In progress / Done), drag and drop, editing.
>
> **Done when:**
> - [ ] Projects shows no school items, and shows diet and workout projects.
> - [ ] School shows the China deck and the Density report.
> - [ ] Browsers that saved the old school projects are updated, with the user's own projects kept.
>
> **Assumptions:** other personal goals (sleep, running, saving money, reading) also belong in Projects; a daily habit tracker fits the diet and workout theme.

**What I clarified:**
- "ddiet and workout" became concrete personal projects; school items are moved, not deleted.
- Named which school items move and where they go.
- Added a check that users' own projects survive the change.
