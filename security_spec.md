# Security Specification — La Gravedad de los Vivos (Admin, Analytics & Moda)

## 1. Data Invariants
1. **Default Deny**: Any path not explicitly matched is denied for all reads and writes.
2. **Admin Authorization**: Only authenticated users with `request.auth.token.email_verified == true` AND either `request.auth.token.email` matching `'eurofoodmantenimiento2@gmail.com'` or `'adriangonzalezservicios@gmail.com'`, or an existing `/admins/{request.auth.uid}` document may modify `/siteConfig/{configId}`, read/list/delete `/analyticsEvents/{eventId}`, read/list/update-status/delete `/contactMessages/{messageId}`, read/list/update-status/delete `/modaOrders/{orderId}`, or manage `/admins/{adminUid}`.
3. **Public Site Config Integrity**: Public visitors may only `get` a valid `/siteConfig/{configId}` document (no anonymous listing). All updates require exact key sets (with optional `whatsappNumber` digits-only and `whatsappMessage`), strict type/size bounds, `updatedBy == request.auth.uid`, and `updatedAt == request.time`.
4. **Immutable Anonymous Analytics**: Visitors may append `/analyticsEvents/{eventId}` documents strictly conforming to the `AnalyticsEvent` schema (including Moda & Probador events, no PII, bounded `label`, enum-validated `eventType` and `section`, valid `sessionId`, `YYYY-MM-DD` `day`, and `createdAt == request.time`). Updates are permanently forbidden; reads, lists, and deletes are restricted strictly to verified admins.
5. **Write-Only Contact Inbox (PII Isolation)**: Public visitors may append `/contactMessages/{messageId}` documents only with `status == 'unread'`, validated email/length bounds, and `createdAt == request.time`. Reads, lists, status-only updates (`unread` / `read` / `archived`), and deletes are restricted strictly to verified admins; sender/content/timestamp fields are immutable after creation.
6. **Write-Only Moda Orders (PII & Sales Integrity)**: Public shoppers may append `/modaOrders/{orderId}` documents only with `status == 'pending'`, validated `orderCode`, bounded customer contact fields, bounded `items` list (`1..30` maps), non-negative integer totals (`subtotal`, `discount`, `total`, `itemCount`), `YYYY-MM-DD` `day`, and `createdAt == request.time`. Reads, lists, status-only updates (`pending` / `confirmed` / `shipped` / `delivered` / `cancelled`), and deletes are restricted strictly to verified admins; customer info, items, prices, totals, and timestamps are immutable after creation.
7. **Path Variable Hardening**: Every single-document target path ID must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length <= 128).

## 2. Adversarial Payloads
1. **Unverified admin email spoof** (`email_verified == false`) attempting `siteConfig/main` update -> `PERMISSION_DENIED`.
2. **Shadow ghost field injection** on `siteConfig/main` (`{ ..., isSuperAdmin: true }`) -> `PERMISSION_DENIED`.
3. **Identity spoofing** on `siteConfig/main` (`updatedBy: "other-uid"`) -> `PERMISSION_DENIED`.
4. **Client timestamp forgery** on `siteConfig/main` -> `PERMISSION_DENIED`.
5. **Unbounded array poisoning** on `siteConfig/main` (`videos` > 20 or `tracks` > 30) -> `PERMISSION_DENIED`.
6. **Non-admin analytics read** on `/analyticsEvents` -> `PERMISSION_DENIED`.
7. **Analytics event tampering** (`update` even by admin) -> `PERMISSION_DENIED`.
8. **PII injection in analytics event** -> `PERMISSION_DENIED`.
9. **Invalid eventType enum** -> `PERMISSION_DENIED`.
10. **Oversized analytics label** (`label` > 120) -> `PERMISSION_DENIED`.
11. **Malformed document ID poisoning** -> `PERMISSION_DENIED`.
12. **Self-assigned admin privilege escalation** -> `PERMISSION_DENIED`.
13. **Contact inbox PII leak** (`get`/`list` by non-admin) -> `PERMISSION_DENIED`.
14. **Pre-read status forgery** on `contactMessages` -> `PERMISSION_DENIED`.
15. **Contact message body tampering** on update -> `PERMISSION_DENIED`.
16. **Moda order PII leak** (`get`/`list` on `/modaOrders` by anonymous or non-admin) -> `PERMISSION_DENIED`.
17. **Pre-confirmed order forgery** (public shopper creating `/modaOrders/{id}` with `status: "confirmed"` or negative total) -> `PERMISSION_DENIED`.
18. **Order total / items tampering** (updating `total`, `items`, or `customerPhone` on `/modaOrders/{id}` instead of only `status`) -> `PERMISSION_DENIED`.
19. **Unbounded order items array** (`items.size() > 30` or empty `items`) -> `PERMISSION_DENIED`.
