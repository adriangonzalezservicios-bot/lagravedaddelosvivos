# Security Specification — La Gravedad de los Vivos (Admin & Analytics)

## 1. Data Invariants
1. **Default Deny**: Any path not explicitly matched is denied for all reads and writes.
2. **Admin Authorization**: Only authenticated users with `request.auth.token.email_verified == true` AND either `request.auth.token.email == 'eurofoodmantenimiento2@gmail.com'` or an existing `/admins/{request.auth.uid}` document may modify `/siteConfig/{configId}`, read/list/delete `/analyticsEvents/{eventId}`, or manage `/admins/{adminUid}`.
3. **Public Site Config Integrity**: Public visitors may only `get` a valid `/siteConfig/{configId}` document (no anonymous listing). All updates require exact key sets, strict type/size bounds, `updatedBy == request.auth.uid`, and `updatedAt == request.time`.
4. **Immutable Anonymous Analytics**: Visitors may append `/analyticsEvents/{eventId}` documents strictly conforming to the `AnalyticsEvent` schema (no PII, bounded `label`, enum-validated `eventType` and `section`, valid `sessionId`, `YYYY-MM-DD` `day`, and `createdAt == request.time`). Updates are permanently forbidden; reads, lists, and deletes are restricted strictly to verified admins.
5. **Path Variable Hardening**: Every single-document target path ID must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length <= 128).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unverified admin email spoof** (`email == eurofoodmantenimiento2@gmail.com`, `email_verified == false`) attempting `siteConfig/main` update -> `PERMISSION_DENIED`.
2. **Shadow ghost field injection** on `siteConfig/main` (`{ ..., isSuperAdmin: true }`) -> `PERMISSION_DENIED`.
3. **Identity spoofing** on `siteConfig/main` (`updatedBy: "other-uid"`) -> `PERMISSION_DENIED`.
4. **Client timestamp forgery** on `siteConfig/main` (`updatedAt: "2020-01-01T00:00:00Z"`) -> `PERMISSION_DENIED`.
5. **Unbounded array poisoning** on `siteConfig/main` (`videos` with 25 items or `tracks` with 35 items) -> `PERMISSION_DENIED`.
6. **Non-admin analytics read** (`get`/`list` on `/analyticsEvents` by regular signed-in or anonymous user) -> `PERMISSION_DENIED`.
7. **Analytics event tampering** (`update` on `/analyticsEvents/{eventId}` even by admin) -> `PERMISSION_DENIED`.
8. **PII injection in analytics event** (`{ ..., email: "victim@example.com" }`) -> `PERMISSION_DENIED`.
9. **Invalid eventType enum** (`eventType: "arbitrary_script"`) -> `PERMISSION_DENIED`.
10. **Oversized analytics label** (`label` length 500 > 120) -> `PERMISSION_DENIED`.
11. **Malformed document ID poisoning** (`siteConfig/bad$id..with/spaces` or 1.5KB ID) -> `PERMISSION_DENIED`.
12. **Self-assigned admin privilege escalation** (regular user creating `/admins/{theirUid}`) -> `PERMISSION_DENIED`.
