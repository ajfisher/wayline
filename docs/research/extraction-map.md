# Wayline design rationale

Wayline started with a comparison of working review flows. These examples show which properties are worth keeping across repositories and where choices belong to the repository. The [v0 proposal](../protocol/v0-proposal.md) records the wider design and the [M1 profile](../protocol/m1-profile.md) sets the current implementation boundary.

## Keep policy with the repository

At the pinned 3FC snapshot, the [review policy](https://github.com/ajfisher/3fc/blob/a13813f4e578670cc6e0190fe87e9d36d744e9cb/.github/review-policy.yml) defines checks and triggers by risk tier. Its [evaluator](https://github.com/ajfisher/3fc/blob/a13813f4e578670cc6e0190fe87e9d36d744e9cb/scripts/review-gate/evaluate.mjs) derives effective risk from the declaration, changed paths and change type. Keep those rules and their reasons with the repository. Report the observed outcome, the policy that applies and who can act from that outcome.

## Bind evidence to the version it covers

The [3FC refinement example](../fixtures/README.md#source-provenance-and-limitations) records formal reviews at different commits. The final reviewed commit has finding comments. The reviewed SHA, reviewer provenance and finding disposition each answer a different question.

Wayline’s [own review examples](../implementation/m1c-reviews.md#live-wayline-examples) show how a receipt and managed summary can be associated with a pinned PR head. The [source and CI examples](../implementation/m1c.md#real-wayline-example) show why source resolution and check execution also need their own observations. Keep the source commit, check attempt and reviewed commit available to the reader.

## Keep claim evidence and authority visible

A check can run successfully while the claim it is cited for still needs evidence. The [typed evidence references](../protocol/evidence-refs.md) track source binding, execution and correspondence separately. Report unknown or incomplete evidence explicitly. Repository rules and human decisions determine whether the next action is authorised.

## Review the whole change

The [synthetic release-notes stack](../fixtures/stacked-release-review.json) compares the original goal, the whole stack, the final PR and the changes since a human checkpoint. It keeps an unclassified region and a pending decision visible alongside supported claims. These are different views over the same work and each needs its own baseline.

The [bounded remediation fixture](../fixtures/bounded-remediation.json) records incomplete items and spent attempts after a partial result. Keep these facts available when deciding whether a retry is still within the task’s budget and authority.
