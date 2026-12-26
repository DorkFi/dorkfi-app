# Governance documentation

Guides for **DorkFi protocol governance** in this repository: using the Governance UI as a UNIT holder and (where noted) developer workflows that touch proposal categories and display. Add new governance-specific docs here.

| Document | Summary |
|----------|---------|
| [Governance User Guide](GOVERNANCE_USER_GUIDE.md) | Participant manual: voting power, viewing proposals, single and batch voting, statuses, categories, mobile usage, troubleshooting. |
| [Analytics and Governance page flags](../development/PAGE_FEATURE_FLAGS.md) | `/governance` stays hidden unless `VITE_ENABLE_GOVERNANCE` is `true` or `1`. The UI flag is not contract or API authorization. |
| [Governance API integration](GOVERNANCE_API_INTEGRATION.md) | Developer guide: HTTP governance node, env and proxies, endpoints, response shapes, pagination, errors, and reusing hub client patterns. |

Related contributor workflow (not in this folder): [Adding a new governance proposal category](../workflows/ADD_PROPOSAL_CATEGORY_TO_GOVERNANCE.md).
