# 0007. Connector ids by operator and country (proposed)

**Context.** Today a connector is identified by its operator (`mtn_momo`). MTN MoMo in Cameroon and in Ghana have different credentials, currencies and sometimes behaviours, and a merchant may use both.

**Proposal.** Identify connectors as `operator:country` (`mtn_momo:CM`, `mtn_momo:GH`) in a registry that maps a phone number to a connector. Keep `operator` on transactions for compatibility, add `country`.

**Status.** Proposed. To decide before the first stable release; comment on the issue tracker.
