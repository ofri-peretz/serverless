---
'@interlace/serverless-iam-roles-per-function': patch
---

A function with only `iamRoleStatementsTemplate` now gets its own role with the template's statements. Before, it stayed on the global role and the template was ignored without a message. `requirePerFunctionRoles`, `suppressGlobalRole`, `iam audit` and `iam status` now count it as having its own role.

Packaging now fails when such a function names an unknown template, or also sets `role`. It also fails when the service uses an existing role (`provider.iam.role` or `provider.role` set to an ARN): remove `iamRoleStatementsTemplate` from the function there. After you upgrade, a function that relied on the global role's permissions has only its own role: run `sls iam preview` to see which functions change.
