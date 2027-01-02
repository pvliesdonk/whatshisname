---
type: Reference
title: "Models of who may do what, and holding a web API to one: what NIST, OWASP and the HTTP standard say"
description: "What NIST, OWASP and RFC 9110 say about role-, attribute- and relationship-based models of permission, and about how a web API enforces, changes, logs and tests one."
subject_version: "OWASP ASVS 5.0.0; OWASP Top 10:2025; OWASP API Security Top 10 2023; OWASP Cheat Sheet Series at commit 05bcb39; OWASP WSTG default branch at commit 21d822e; NIST SP 800-53 Rev. 5; NIST SP 800-162; RFC 9110"
valid_for: "ASVS 5.0.x, Top 10:2025, API Security Top 10 2023, SP 800-53 Rev. 5, RFC 9110; the unversioned cheat sheets and WSTG pages until stale_after"
generated:
  by: process:researching-references
  at: 2026-12-27T09:12:00+01:00
stale_after: 2027-06-27T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-27T09:45:00+01:00
status: stable
sources:
  - id: rbac-faq
    title: "NIST CSRC, Role Based Access Control, FAQs"
    resource: https://csrc.nist.gov/projects/role-based-access-control/faqs
    accessed: 2026-12-27
  - id: incits-draft
    title: "BSR INCITS 359, Role Based Access Control, draft of 4 April 2003"
    resource: https://csrc.nist.gov/csrc/media/projects/role-based-access-control/documents/rbac-std-ncits.pdf
    accessed: 2026-12-27
  - id: sp800-162
    title: "NIST SP 800-162, Guide to Attribute Based Access Control (2014, updated 2019)"
    resource: https://nvlpubs.nist.gov/nistpubs/specialpublications/NIST.SP.800-162.pdf
    accessed: 2026-12-27
  - id: sp800-53
    title: "NIST SP 800-53 Rev. 5 (2020, with updates as of 10 December 2020)"
    resource: https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-53r5.pdf
    accessed: 2026-12-27
  - id: zanzibar
    title: "Pang et al., Zanzibar: Google's Consistent, Global Authorization System (USENIX ATC 2019)"
    resource: https://www.usenix.org/system/files/atc19-pang.pdf
    accessed: 2026-12-27
  - id: cs-authz
    title: "OWASP Authorization Cheat Sheet"
    resource: https://raw.githubusercontent.com/OWASP/CheatSheetSeries/05bcb397a84bc97238ed43cd5b99969f09721fb8/cheatsheets/Authorization_Cheat_Sheet.md
    accessed: 2026-12-27
  - id: cs-patterns
    title: "OWASP Authorization Patterns Cheat Sheet"
    resource: https://raw.githubusercontent.com/OWASP/CheatSheetSeries/05bcb397a84bc97238ed43cd5b99969f09721fb8/cheatsheets/Authorization_Patterns_Cheat_Sheet.md
    accessed: 2026-12-27
  - id: cs-decisions
    title: "OWASP Authorization Decisions and Output Handling Cheat Sheet"
    resource: https://raw.githubusercontent.com/OWASP/CheatSheetSeries/05bcb397a84bc97238ed43cd5b99969f09721fb8/cheatsheets/Authorization_Decisions_And_Output_Handling_Cheat_Sheet.md
    accessed: 2026-12-27
  - id: cs-tenant
    title: "OWASP Multi-Tenant Application Security Cheat Sheet"
    resource: https://raw.githubusercontent.com/OWASP/CheatSheetSeries/05bcb397a84bc97238ed43cd5b99969f09721fb8/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.md
    accessed: 2026-12-27
  - id: cs-matrix
    title: "OWASP Authorization Testing Automation Cheat Sheet"
    resource: https://raw.githubusercontent.com/OWASP/CheatSheetSeries/05bcb397a84bc97238ed43cd5b99969f09721fb8/cheatsheets/Authorization_Testing_Automation_Cheat_Sheet.md
    accessed: 2026-12-27
  - id: cs-regression
    title: "OWASP Authorization Regression Testing Cheat Sheet"
    resource: https://raw.githubusercontent.com/OWASP/CheatSheetSeries/05bcb397a84bc97238ed43cd5b99969f09721fb8/cheatsheets/Authorization_Regression_Testing_Cheat_Sheet.md
    accessed: 2026-12-27
  - id: asvs-intro
    title: "OWASP ASVS 5.0.0, What is the ASVS?"
    resource: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x03-What-is-the-ASVS.md
    accessed: 2026-12-27
  - id: asvs-v6
    title: "OWASP ASVS 5.0.0, V6 Authentication"
    resource: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x15-V6-Authentication.md
    accessed: 2026-12-27
  - id: asvs-v7
    title: "OWASP ASVS 5.0.0, V7 Session Management"
    resource: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x16-V7-Session-Management.md
    accessed: 2026-12-27
  - id: asvs-v8
    title: "OWASP ASVS 5.0.0, V8 Authorization"
    resource: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x17-V8-Authorization.md
    accessed: 2026-12-27
  - id: asvs-v15
    title: "OWASP ASVS 5.0.0, V15 Secure Coding and Architecture"
    resource: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md
    accessed: 2026-12-27
  - id: asvs-v16
    title: "OWASP ASVS 5.0.0, V16 Security Logging and Error Handling"
    resource: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md
    accessed: 2026-12-27
  - id: top10-a01
    title: "OWASP Top 10:2025, A01 Broken Access Control"
    resource: https://raw.githubusercontent.com/OWASP/Top10/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A01_2025-Broken_Access_Control.md
    accessed: 2026-12-27
  - id: api5
    title: "OWASP API Security Top 10 2023, API5 Broken Function Level Authorization"
    resource: https://raw.githubusercontent.com/OWASP/API-Security/33cea37b2ffde3e2e62f6b5d79a029a22a846633/editions/2023/en/0xa5-broken-function-level-authorization.md
    accessed: 2026-12-27
  - id: wstg-tenant
    title: "OWASP WSTG (unreleased), WSTG-ATHZ-06 Tenant Isolation"
    resource: https://raw.githubusercontent.com/OWASP/wstg/21d822e89bcf66baf88e99ebf0966ac61aa1a417/document/09-Authorization/06-Tenant_Isolation.md
    accessed: 2026-12-27
  - id: wstg-accounts
    title: "OWASP WSTG (unreleased), WSTG-IDNT-03 Account Provisioning Process"
    resource: https://raw.githubusercontent.com/OWASP/wstg/21d822e89bcf66baf88e99ebf0966ac61aa1a417/document/07-Identity_Management/03-Account_Provisioning_Process.md
    accessed: 2026-12-27
  - id: wstg-admin
    title: "OWASP WSTG (unreleased), WSTG-CONF-04 Enumerate Infrastructure and Application Admin Interfaces"
    resource: https://raw.githubusercontent.com/OWASP/wstg/21d822e89bcf66baf88e99ebf0966ac61aa1a417/document/06-Configuration_and_Deployment_Management/04-Enumerate_Infrastructure_and_Application_Admin_Interfaces.md
    accessed: 2026-12-27
  - id: wstg-roles
    title: "OWASP WSTG (unreleased), WSTG-IDNT-01 Role Definitions"
    resource: https://raw.githubusercontent.com/OWASP/wstg/21d822e89bcf66baf88e99ebf0966ac61aa1a417/document/07-Identity_Management/01-Role_Definitions.md
    accessed: 2026-12-27
  - id: rfc9110
    title: "RFC 9110, HTTP Semantics (June 2022)"
    resource: https://www.rfc-editor.org/rfc/rfc9110.txt
    accessed: 2026-12-27
---

# Models of who may do what, and holding a web API to one: what NIST, OWASP and the HTTP standard say

The published models of permission, the one the guidance prefers, and what it asks of a web API that keeps the data of several groups apart.

## Scope

- Covers: the role-based, attribute-based and relation-tuple models; OWASP's preference; ASVS 5.0.0 chapter V8; where a check is enforced; tenants; 401, 403 and 404; the first administrator; a permission that changes; tests; logging.
- Does not cover: what the login service, FastAPI and Python libraries offer for it ([mechanisms](authorization-mechanisms.md)); what the documentation of other applications says ([comparable applications](membership-in-comparable-apps.md)); how a user logs in ([browser login practice](browser-app-oauth-practice.md)); how FastAPI attaches a check ([shared checks](fastapi-shared-checks.md)).
- Depended on by: the model of who may do what that research issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328) decided, and through it the checks that hold the API to that model: `require_member` and `require_member_or_admin` in `src/whatshisname/api/campaigns.py` and `require_admin` in `src/whatshisname/api/admins.py`. What this page says is held against those checks and the test of every route in `tests/api/test_who_may_ask.py` (Where this project departs from the subject).

Each source was read on 27 December 2026; OWASP addresses name a tag or commit. Words in double quotes are the source's, as are role, tenant, administrator and account.

## Claims

### The models

- The RBAC standard has "four model components: Core RBAC, Hierarchical RBAC, Static Separation of Duty Relations, and Dynamic Separation of Duty Relations". [source: rbac-faq] (What Is The RBAC Standard?)
- The 2003 draft of INCITS 359 requires only the first, and defines a role as "a job function within the context of an organization with some associated semantics regarding the authority and responsibility conferred on the user assigned to the role". [source: incits-draft] (4; 5)
- In that draft a permission is "an approval to perform an operation on one or more RBAC protected objects", and a session of RBAC is "a mapping between a user and an activated subset of roles that are assigned to the user". [source: incits-draft] (4; 5.1)
- A role may be needed without being enough: the model "grants access 'only if', not 'if' or 'if and only if' the role requirements are met", and "nothing in the RBAC model will interfere with adding these constraints". [source: rbac-faq] (What About Complex Relationships And Constraints?)
- ABAC is "An access control method where subject requests to perform operations on objects are granted or denied based on assigned attributes of the subject, assigned attributes of the object, environment conditions, and a set of policies that are specified in terms of those attributes and conditions." [source: sp800-162] (2.2)
- SP 800-162 takes a role as one attribute, says that "RBAC does not easily support multi-factor decisions", and names the price: "Enterprise ABAC carries with it significant development, implementation, and operations costs". [source: sp800-162] (2; 2.1; 3.1.1)
- OWASP defines the third model: "ReBAC is an access control model that grants access based on the relationships between resources." [source: cs-authz] (Prefer Attribute and Relationship Based Access Control over RBAC)
- The Zanzibar paper does not use that term; it calls itself "a global system for storing and evaluating access control lists". [source: zanzibar] (Abstract)
- Its data are relation tuples of object, relation and user: "doc:readme#owner@10" means "User 10 is an owner of doc:readme", and the user can be a set, as in "doc:readme#viewer@group:eng#member". [source: zanzibar] (2.1, Table 1)
- A check asks "does user U have relation R to object O?", and a rule for every object of a kind is written once, as a userset rewrite: "All owners are editors, and all editors are viewers." [source: zanzibar] (1; 2.3.1, Figure 1)
- Whether a subject may pass its access on (discretionary) or may not (mandatory) is another question: "RBAC can be implemented as a mandatory or discretionary form of access control." [source: sp800-53] (AC-3(7) Discussion; Appendix A)

### Which model OWASP prefers, and what it concedes

- "ABAC and ReBAC should typically be preferred for application development." Two of its five reasons: role checks serve decisions about one object or about several factors poorly, and RBAC is "poorly suited" where distinct organizations reach the same resources. [source: cs-authz] (Prefer Attribute and Relationship Based Access Control over RBAC)
- It concedes that "a couple of simple roles, such as User and Admin, may suffice for some apps" in the beginning, though hardly for long in production, and wants the choice made "as early as possible". [source: cs-authz] (the same heading)
- Rules written in the application's own code "can suit a small application with a limited policy surface". [source: cs-patterns] (Policies in Application Code)

### ASVS 5.0.0: chapter V8 and what bears on it

- Level 1 is "the minimum requirements to consider when securing an application", Level 2 what "Most applications should be striving to achieve", and Level 3 mostly "defense-in-depth mechanisms or other useful but hard-to-implement controls". [source: asvs-intro] (Application Security Verification Levels)
- The thirteen requirements of V8 and five from other chapters, each shortened to a clause: [source: asvs-v8] (V8.1 to V8.4) [source: asvs-v7] (V7.4) [source: asvs-v15] (V15.3, V15.4) [source: asvs-v16] (V16.3)

| Id | Level | Requirement, shortened |
| --- | --- | --- |
| 8.1.1 | 1 | Documentation defines the rules for function-level and data-specific access |
| 8.1.2 | 2 | Documentation defines the field-level rules, for reading and for writing |
| 8.1.3 | 3 | Documentation defines the environmental and contextual attributes used in decisions |
| 8.1.4 | 3 | Documentation defines how those factors are used in a decision |
| 8.2.1 | 1 | Function-level access only for consumers with explicit permissions |
| 8.2.2 | 1 | Data-specific access only with explicit permissions to the specific data items |
| 8.2.3 | 2 | Field-level access only with explicit permissions to the specific fields |
| 8.2.4 | 3 | Controls that adapt to context apply at the start of a login session and during it |
| 8.3.1 | 1 | Rules are enforced at a trusted service layer, not by what the consumer could manipulate |
| 8.3.2 | 3 | A change to a value that decisions rest on is applied immediately, or controls alert and revert |
| 8.3.3 | 3 | Access rests on the originating subject's permissions, not an intermediary's |
| 8.4.1 | 2 | Cross-tenant controls: operations never affect a tenant the consumer has no permission in |
| 8.4.2 | 3 | Administrative interfaces have several layers of security, not network location alone |
| 7.4.2 | 1 | All active login sessions end when a user account is disabled or deleted |
| 15.3.1 | 1 | Only the required subset of an object's fields is returned |
| 15.3.3 | 2 | Mass assignment is countered by limiting the allowed fields per controller and action |
| 15.4.2 | 3 | A check on a resource's state, such as its permissions, and the action that depends on it are atomic |
| 16.3.2 | 2 | Failed authorization attempts are logged; at Level 3 every decision |

### Where the check is enforced

- "Except for public resources, deny by default." [source: top10-a01] (How to prevent)
- One shared mechanism covers every function: it is configured for the whole application "rather than needing to be applied individually to every method or class" [source: cs-authz] (Validate the Permissions on Every Request), as one module "invoked from all your business functions". [source: api5] (How To Prevent) [pins: tests/api/test_who_may_ask.py::test_every_route_answers_those_who_may_ask_it_and_nobody_else]
- It works only "in trusted server-side code or serverless APIs, where the attacker cannot modify the access control check or metadata". [source: top10-a01] (How to prevent)
- It is made "on *every* request for the *specific* object or functionality being accessed": access to a kind of object is not access to each one. [source: cs-authz] (Ensure Lookup IDs are Not Accessible Even When Guessed or Cannot Be Tampered With)
- The address does not say what a function needs: "Don't assume that an API endpoint is regular or administrative only based on the URL path." [source: api5] (Is the API Vulnerable?)
- SP 800-53 asks to enforce approved authorizations (AC-3), to "Define system access authorizations to support separation of duties" (AC-5), and to allow only accesses "necessary to accomplish assigned organizational tasks" (AC-6). [source: sp800-53] (AC-3, AC-5, AC-6, Control)

### Tenants in one application

- "In a multi-tenant application, a user holds a role in a tenant, not in the application as a whole." [source: wstg-tenant] (Tenant Roles and Operator Functions)
- The server works the tenant out "from the authenticated user and the current memberships of that user", and takes a tenant identifier from the client "as a selection, not as proof of access". [source: wstg-tenant] (Remediation)
- The tenant filter is enforced "at one point that every access to tenant data passes through", and the user's permission on the object is checked as well. [source: wstg-tenant] (Remediation)
- A missing or invalid tenant context fails closed, without falling back "to an unscoped query"; the tenant is in the lookup or the authorization policy where ownership is tenant-specific; and random identifiers "are not authorization controls". [source: cs-tenant] (1.; 2.; 3.)
- "Enforce the restriction on list, search, export, count, aggregate, and direct-object reads." [source: cs-decisions] (Cover every data path)
- A path across tenants is to be "explicit, separately authorized, and auditable", and "Tenant administrator rights must not grant platform-wide audit access." [source: cs-tenant] (Do's and Don'ts; 8.)

### 401, 403 and 404

- 401 says the request "lacks valid authentication credentials for the target resource", and "The server generating a 401 response MUST send a WWW-Authenticate header field". [source: rfc9110] (15.5.2)
- 403 says "the server understood the request but refuses to fulfill it"; with credentials, "the server considers them insufficient to grant access". [source: rfc9110] (15.5.4)
- Hiding is allowed, not asked: "An origin server that wishes to 'hide' the current existence of a forbidden target resource MAY instead respond with a status code of 404 (Not Found)." A 404 says the server "did not find a current representation for the target resource or is not willing to disclose that one exists". [source: rfc9110] (15.5.4; 15.5.5)
- For another tenant's object OWASP hides: "Return 404 rather than 403 so the response does not reveal that the object exists in another tenant". [source: cs-tenant] (3., example) WSTG names no status: "Answer a request for an object of another tenant in the same way as a request for an object that does not exist." [source: wstg-tenant] (Remediation)
- A test of another user's object accepts either: a 403, or "`404 Not Found` (to avoid information leakage about resource existence), never a `200 OK`." [source: cs-regression] (Horizontal Escalation (IDOR) Validation)

### The first administrator

- No source read says how the first administrator of a newly installed application is to come to exist. [observed: keyword searches of all of ASVS 5.0.0, the 146 cheat sheets and WSTG at their commits, Top 10:2025 A01, A02 and A07, and SP 800-53 Rev. 5]
- The nearest it comes is a test of setup pages left open: "some tools allow anyone to claim the first admin account if setup wasn't completed", and where an interface has "a setup/first-run wizard, confirm it cannot be re-triggered or reached post-deployment to claim an admin account". [source: wstg-admin] (Kubernetes and Container Orchestration Dashboards; Default Credential and Exposure Checks)
- Default user accounts "are not present in the application or are disabled" (6.3.2, Level 1). [source: asvs-v6] (V6.3)
- An account made at a user's first login through a login service "must get the default role with the lowest privileges, and the application must ignore the claims without a mapping". [source: wstg-accounts] (Test Trust in Claims)
- Such a user is known "by the issuer and the subject", and what they can edit at the login service "must not change the role, the tenant, or the account that you get". [source: wstg-accounts] (Remediation; Test Trust in Claims)
- Outside very specific circumstances, users are not "able to perform actions that increase their own privileges (such as adding themselves to a more privileged role)". [source: wstg-roles] (Review Roles Permissions)
- "Log every change with the channel and the credential that made it, and alert on new privileged accounts." [source: wstg-accounts] (Remediation)

### When a permission changes

- ASVS asks, at Level 3 only, that changes "are applied immediately"; where they cannot be, controls must "alert when a consumer performs an action when they are no longer authorized to do so and revert the change", which "would not mitigate information leakage". [source: asvs-v8] (8.3.2)
- Also at Level 3, a check on a resource and the action that depends on it "are performed as a single atomic operation to prevent time-of-check to time-of-use (TOCTOU) race conditions". [source: asvs-v15] (15.4.2)
- SP 800-53 asks to enforce revocation by organization-defined "rules governing the timing of revocations of access authorizations", and accepts that after removal from a group "access may not be revoked until the next time the object is opened or the next time the subject attempts to access the object", unless "immediate revocation is necessary". [source: sp800-53] (AC-3(8), Control and Discussion)
- WSTG counts any delay: "Access that continues after the change is a finding. Report how long it lasts." [source: wstg-tenant] (Membership Changes and Tenant Removal)
- It names a cause: "An application that stores the role in the session or in a token can keep the role of tenant A after the switch." [source: wstg-tenant] (Tenant Roles and Operator Functions)
- A role that follows a group at the login service has the same risk: "If the application keeps the old role, a user who lost the group still has the privileges." [source: wstg-accounts] (Test Trust in Claims)

### Tests

- Design first lays down, for every combination of user type and resource, which operations the user must be able to perform, and tests then check that those permissions "are being correctly enforced". [source: cs-authz] (Enforce Least Privileges)
- That table, of feature and logical role and sometimes data, is "called an **authorization matrix**". [source: cs-matrix] (Context)
- "Store this matrix in a machine-readable format (e.g., JSON, YAML, or structured test fixtures) rather than a spreadsheet." [source: cs-regression] (Machine-Readable Rules) The tests "fully use the authorization matrix pivot file as an input source". [source: cs-matrix] (Preparing to automate the authorization matrix)
- A second user of the same role tries "to read, update, and delete Resource X", and the tests go "through all non-administrative roles (including unauthenticated users)". [source: cs-regression] (Horizontal Escalation (IDOR) Validation; Vertical Escalation Validation)
- "Run automated tests with two tenants against every new endpoint and feature." [source: wstg-tenant] (Remediation) [pins: tests/api/test_who_may_ask.py::test_every_route_answers_those_who_may_ask_it_and_nobody_else]
- The tests are to "test every protected entry point". [source: cs-patterns] (Policies in Application Code) What is kept by hand falls behind: "A hand-maintained table list can drift". [source: cs-tenant] (2., Verify Tenant Isolation)
- "The authorization test suite must be a required check in the CI/CD pipeline". [source: cs-regression] (CI/CD Gating and SDLC Integration)

### Logging what is refused

- "Verify that failed authorization attempts are logged." [source: asvs-v16] (16.3.2, Level 2)
- "Log access control failures, alert admins when appropriate (e.g., repeated failures)." [source: top10-a01] (How to prevent)

### Where the sources pull in different directions

- OWASP prefers ABAC and ReBAC [source: cs-authz] (Prefer Attribute and Relationship Based Access Control over RBAC), NIST warns of ABAC's costs [source: sp800-162] (3.1.1), and OWASP allows rules in code for a small application. [source: cs-patterns] (Policies in Application Code)
- Roles and tenants are combined, not chosen between: the application is to "Evaluate roles per tenant" [source: wstg-tenant] (Remediation), which NIST's role as needed but not enough allows. [source: rbac-faq] (What About Complex Relationships And Constraints?)
- On 403 or 404 the RFC leaves the choice [source: rfc9110] (15.5.4), the multi-tenant sheet chooses 404 [source: cs-tenant] (3., example), and the testing sheet accepts both. [source: cs-regression] (Horizontal Escalation (IDOR) Validation)
- On how soon a change acts, ASVS says immediately, at Level 3 [source: asvs-v8] (8.3.2), SP 800-53 asks for a stated rule [source: sp800-53] (AC-3(8)), and WSTG reports any delay. [source: wstg-tenant] (Membership Changes and Tenant Removal)

## Where this project departs from the subject

Read in the repository on 27 December 2026. As built, a user who is part of a campaign may read and change everything in it, and nobody else anything but an admin, who may read and change its roster, rename it, archive it and bring it back ([ontology](../ontology.md), Member; [#681](https://github.com/pvliesdonk/whatshisname/issues/681), 29 December 2026). The owner answered the questions of research issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328) on 27 December 2026 and approved the model that follows (the [model page](../../superpowers/specs/2026-12-27-who-may-do-what.md); decision [0020](../../decisions/0020-campaigns-apart-admin-above.md)); of the admin of that model, these are built: the setting that names them, `GET /api/me`, which tells a user whether they are one, `require_admin`, the check for what only an admin may do ([#683](https://github.com/pvliesdonk/whatshisname/issues/683)), and the routes that have it ([API](../api.md), What only an admin may do), and `require_member_or_admin`, which lets an admin at the roster and at the correction of a campaign they are not part of, but for the number of its first session (there, An admin and any campaign; [#731](https://github.com/pvliesdonk/whatshisname/issues/731)).

- A 401 of the notebook carries no `WWW-Authenticate` header ([access tokens for programs](program-access-tokens.md), Where this project departs from the subject). This bears on 401, 403 and 404.
- The check and the write are two database transactions ([API](../api.md), Who may read and change a campaign): `require_member` and `require_member_or_admin` read in a `read_notebook` of their own before the route writes. This bears on ASVS 15.4.2.
- The notebook logs a request that `require_member`, `require_member_or_admin` or `require_admin` refuses, and none that is refused as forged or for want of a login: those are in uvicorn's access log alone, by their path and status, without the query ([threat model](../threat-model.md), T25). This bears on ASVS 16.3.2.

## Not covered

- The published INCITS 359-2004 and 359-2012 were not read, only the 2003 draft that NIST hosts; whether the quoted sentences stand in the standard is unknown. [unverified] Its clauses 4 and 5 would settle it.
- No primary definition of relationship-based access control was read: neither the Zanzibar paper nor the NIST glossary has the term. The term is usually traced to Gates (2007) and Fong (2011). [unverified] Those papers would settle it.
- The WSTG pages are from the unreleased default branch; release v4.2 (2020) has no tenant isolation test.
- No source addresses an application of a few users that its owner hosts; OWASP's two concessions are nearest.
- ASVS V10 (OAuth and OIDC) was not read for what an application does with role or group claims.
- Left out for length: a login session that is a self-contained token (ASVS 7.4.1), a user whom the login service disabled, a written longest delay for a change, fields (API3:2023), caches.
