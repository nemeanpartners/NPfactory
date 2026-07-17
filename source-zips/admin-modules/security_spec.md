# Security Specification: Cafe Express Firestore ABAC Specifications

This document defines the zero-trust data invariants, our "Dirty Dozen" adversarial test payloads to verify rule enforcement, and a comprehensive suite of rule assertions.

## 1. Data Invariants

1. **User Identity Security**: Users can only create or update their own user profile matching their authenticated `request.auth.uid`. They cannot self-escalate their `role` or change their role after the initial assignment unless verified by a Super Admin.
2. **Multi-Tenant Cafes**: Each Cafe card belongs to its specific registering owner (`ownerUid`). Only the assigned owner can modify the cafe's configurations. Only Super Admins can delete or deactivate cafe entries.
3. **Menu Isolation**: Menus are sub-collections nested under `/cafes/{cafeId}/menuItems/{itemId}`. Only authorized cafe operators (owners or registered staff) can add, update, or remove food items.
4. **Order Ownership & Trajectory**: Customers can create an order matching their customer UID. They can read only their own orders. Cafe operators can view/update order status for tickets directed to their `cafeId`.
5. **State Machine Locking**: Order transitions are strictly ordered. Customers cannot skip cooking queues or force order fulfillment. Once an order is terminal (`completed` or `cancelled`), it is locked against subsequent client updates.
6. **Setting Integrity**: Global configurations under `/settings/{settingId}` can only be read by signed-in users and written by Super Admins.

---

## 2. The "Dirty Dozen" Adversarial Payloads

### Payload 1: Role Escalation on Profile Creation
*   **Attack**: User tries to register their profile with role: `"admin"` to gain platform super powers.
*   **Malicious Payload**:
    ```json
    { "uid": "attacker_123", "email": "attacker@gmail.com", "role": "admin", "createdAt": "2026-06-16T16:30:50Z" }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 2: Role Takeover on Existing Profile Update
*   **Attack**: User tries to change their role from `"customer"` to `"admin"` via a profile patch.
*   **Malicious Payload**:
    ```json
    { "role": "admin" }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 3: Spoofed Cafe Ownership Claim
*   **Attack**: Attacker attempts to register a cafe brand with `ownerUid` set to a victim's uid to intercept victim's orders and revenue.
*   **Malicious Payload**:
    ```json
    { "name": "Fake Roast", "description": "Spoofed Store", "ownerUid": "victim_user_id", "slug": "fake-roast-abc" }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 4: Identity Spoofing on Order
*   **Attack**: Customer creates an order but sets the `customerUid` of another corporate account to perform corporate billing theft.
*   **Malicious Payload**:
    ```json
    { "cafeId": "cafe_xyz", "customerUid": "victim_uid", "customerName": "Alice Doe", "items": [{"id": "item1", "name": "Espresso", "price": 3.5, "quantity": 1}], "totalPrice": 3.5, "status": "pending" }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 5: State Shortcutting / Self-Completion
*   **Attack**: Attacker places an order and immediately updates status from `"pending"` straight to `"completed"` without payment or cook fulfillment.
*   **Malicious Payload**:
    ```json
    { "status": "completed" }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 6: Unauthenticated / Client-Side MenuItem Injection
*   **Attack**: Normal buyer customer issues write command to insert a custom zero-cost menu item into a high-end bakery stall.
*   **Malicious Payload**:
    ```json
    { "cafeId": "elite_bakery", "name": "Free Diamond Cake", "price": 0.00, "category": "Breakfast", "available": true }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 7: PII Private Profile Intruder Read
*   **Attack**: Attacker runs a document GET request pointing to a victim's private profile containing sensitive email details.
*   **Expected Result**: `PERMISSION_DENIED` (Unless they are the owner themselves or a platform admin).

### Payload 8: Resource Poisoning / Long ID Characters
*   **Attack**: Intruders attempt to write a cafe with a corrupted, massively bloated document ID or title to trigger buffer or styling crashes.
*   **Malicious Document ID**: `cafe_id_longer_than_128_characters_poisoning_payload_to_exploit_wallet_charges_and_deny_storage_caps_with_malicious_junk_bytes`
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 9: Blanket Query Scraping
*   **Attack**: Reading entire databases without matching active tenant permissions bounds.
*   **Operation**: `db.collection('orders').get()`
*   **Expected Result**: `PERMISSION_DENIED` (Client must strictly query where `customerUid == currentUid` or `cafeId == merchantCafeId`).

### Payload 10: Immutability Violation on Cafe
*   **Attack**: Attacker hacks a cafe card to re-assign its core owner user ID to themselves.
*   **Malicious Payload**:
    ```json
    { "ownerUid": "attacker_uid" }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 11: Terminal State Modification
*   **Attack**: Buyer attempts to change status of an order that has already been registered as `completed` by the cafe.
*   **Malicious Payload**:
    ```json
    { "status": "cancelled" }
    ```
*   **Expected Result**: `PERMISSION_DENIED`

### Payload 12: Unauthorized Staff Selection
*   **Attack**: Intruders attempt to register physical staff accounts in a high-revenue storefront using automated subcollection writes.
*   **Operation**: `setDoc(doc(db, 'cafes/target_cafe/staff/malicious_staff@gmail.com'), {})`
*   **Expected Result**: `PERMISSION_DENIED`

---

## 3. Test Verification Rules Assertions

All tests must enforce the three main pillars of Firestore security:
1. **Authentication Gate**: Any request from unauthenticated contexts is immediate `false`.
2. **Schema & Typings Verification**: Schema validation function `isValid[Entity]` blocks invalid fields.
3. **Role & Tenancy Authorization**: Attribute limits mapping (e.g. `isCafeOwner()`, `isOwner()`, `isAdmin()`) must safeguard document read/write routes.
