# RFCs

An RFC (request for comments) proposes a change before it is made. A change that users build on (an HTTP route, an error type, a webhook event, the `Connector` contract, a new platform) starts here, before any code, so that merchants and contributors can give their opinion while it is still easy to change ([ADR 0013](../docs/adr/0013-rfcs-and-governance.md)). Internal choices stay in [docs/adr](../docs/adr/README.md).

The text lives in a pull request, so every revision can be compared with the one before. The debate lives in a GitHub discussion, so each point keeps its replies under it.

## How

1. Open an issue, or a discussion in the [Ideas](https://github.com/nativia-co/passerelle/discussions/categories/ideas) category, if the idea is new, to check there is a need.
2. Copy the headings below into `rfcs/NNNN-short-title.md`, with the next number not used here or in any [pull request titled `docs(rfc)`](https://github.com/nativia-co/passerelle/pulls?q=is%3Apr+in%3Atitle+%22docs%28rfc%29%22), and open it as a pull request titled `docs(rfc): ...`. Link the issue.
3. Open a discussion in the [RFC category](https://github.com/nativia-co/passerelle/discussions/categories/rfc), titled like the file (`RFC NNNN: short title`), with a link to the pull request. Add `**Discussion:** <link>` to the status line at the top of the file.
4. Debate in the discussion: one comment per point, and replies under it. In the pull request, comment only on a specific line of the text. English and French are both welcome.
5. Comments stay open for 7 to 14 days, until the **Comments until** date in the status line. The author revises the file, announces each revision in the discussion, and lists it under History.
6. The maintainers record the decision at the top of the file, **Accepted** or **Declined** with the reason, then merge the pull request, a declined RFC too, and close the discussion.
7. Code comes in separate pull requests that link the RFC.

## Headings

Summary · Motivation · Design · Compatibility · Threats · Alternatives · Open questions · Rollout · History

Add sections as needed, such as Emergencies or Later.

## Where to find them

- Decided: the files in this folder.
- In discussion: the [open pull requests titled `docs(rfc)`](https://github.com/nativia-co/passerelle/pulls?q=is%3Apr+is%3Aopen+in%3Atitle+%22docs%28rfc%29%22) and the [RFC category](https://github.com/nativia-co/passerelle/discussions/categories/rfc) of Discussions.
