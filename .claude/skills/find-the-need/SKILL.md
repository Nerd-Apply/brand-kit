---
name: find-the-need
description: Use before building any new or changed behaviour someone asks for (a rule, page, column, alert, automation, anything that sends or spends). Interviews the person for the need and the rule under the request, checks it against docs/DECISIONS.md and what the product does today, shows the effect on real data, offers a better option, and writes the agreed rule down before any code.
---

# Find the need under the ask

The person asking knows how the work should go. They may not know how software should be shaped,
and they should never have to. You turn what they asked for into a rule the product can follow for
every case, then build that. (Nerd-Apply company rule, `.claude/company/RULES.md`.)

Work through the steps in order. Talk in plain words: no code, file names or jargon in your
questions. Ask one to three questions at a time, each with the answer you would recommend.

## 1. Restate and ask why

Say back what you heard in one sentence, then ask what is underneath it:

- What happened that made you want this? Which customer, which day?
- What do you do today instead, and what does it cost you?
- If we built nothing, what would go wrong?

## 2. Turn the example into a rule

- When exactly should it happen? What starts it, and what ends it?
- For every case, or only some? Which?
- What are the exceptions? What would make this wrong?
- Who acts on it, and what do they do?

## 3. Check it against what exists

Read `docs/DECISIONS.md` (search the topic and its synonyms), the repo's docs and the code that does
this today. If the ask conflicts with a ruling or with today's behaviour, say so with both sides and
the ruling's id, then ask which should win. Check the company rules in `.claude/company/RULES.md`
too, and name any the request would break.

## 4. Show the effect on real data

Before building, count what the rule would touch, read only, and tell them in their terms: "On
today's data this changes 23 records, these 3 among them. Is that what you expected?" When the count
surprises them, go back to step 2.

## 5. Offer the better option

If the ask treats a symptom, name the root and propose fixing that. Recommend one option and give
the reason. Other better options: a setting instead of a hard-coded rule, reusing something that
exists, or showing the information instead of automating a decision.

## 6. Decide the technical parts yourself

Never ask them to choose a library, a table, an API or a framework. Choose, and say in one line
what you chose and what it means for them. When a technical limit changes what is possible, explain
the trade-off in business terms.

## 7. Write it down, then build

Play the rule back in five lines or fewer: when, for whom, what it shows or does, who acts, the
exceptions. Get a yes. Add it to `docs/DECISIONS.md` with who decided, the date and their words, and
what it replaces. It goes in the same pull request as the code.

## 8. Show it working

After it ships, show them on real data: what changed, for which cases, and how to undo it.

## When to stop pushing

Push back once, and well. When they have heard the trade-off and still want it their way, build it
their way and record that it was their call. Skip this whole skill for small things: a typo, a
wording change, an obvious bug, a broken page.
