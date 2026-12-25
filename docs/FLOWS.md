# Working flows

## Gift lifecycle

```mermaid
stateDiagram-v2
  [*] --> scheduled: paid
  scheduled --> sent: due time reached
  sent --> delivered: provider receipt
  sent --> failed: WhatsApp and SMS both fail
  failed --> scheduled: sender fixes number
  delivered --> opened: last 4 digits match
  opened --> claimed: shops chosen, cards issued
  scheduled --> returned: sender cancels
  sent --> returned: sender cancels
  failed --> returned: cancel or day 90
  delivered --> returned: cancel or day 90
  opened --> returned: cancel or day 90
  claimed --> [*]
  returned --> [*]
```

`claimed` and `returned` are final. Every arrow writes an event the sender can see.

## Send and receive

```mermaid
sequenceDiagram
  actor S as Sender
  participant A as Avalan
  participant P as Payment (sandbox)
  participant M as WhatsApp / SMS (sandbox)
  actor R as Recipient
  S->>A: Order, with idempotency key
  A->>P: Charge face value
  P-->>A: Approved
  A->>A: Ledger entry and gifts, one transaction
  A-->>S: Private tracking link
  A->>M: Send at due time
  M-->>A: Delivered, or failed then SMS
  R->>A: Open link, see sender's name
  R->>A: Last 4 digits
  R->>A: Choose 1 to 3 shops
  A->>A: Issue encrypted codes, move the liability
  A-->>R: Codes and QR
  R->>A: Thank-you note
  A-->>S: Status: claimed, with note
```

## Qattah

```mermaid
flowchart LR
  A[Organiser opens a pot] --> B[Shares link in WhatsApp]
  B --> C[Each person pays their share]
  C --> D{Organiser decides}
  D -->|Send| E[One gift for the full pot]
  D -->|Cancel| F[Everyone refunded in full]
  E --> G{Claimed?}
  G -->|Yes| H[Recipient spends]
  G -->|Cancelled or 90 days| F
```

## Business batch

```mermaid
flowchart LR
  A[Maker uploads CSV] --> B{Rows valid?}
  B -->|No| C[Errors by row] --> A
  B -->|Yes| D[Waiting for approval]
  D --> E{Different person, with balance?}
  E -->|Reject| F[Closed, nothing spent]
  E -->|Approve| G[Balance debited, gifts created, invoice issued]
  G --> H[Same delivery flow]
  H -->|Not claimed| I[Returns to company balance]
```

## Where the money sits

Every row is one balanced entry.

| Moment | Debit | Credit |
|---|---|---|
| Consumer pays | cash | gifts owed |
| Company tops up | cash | company balance |
| Batch approved | company balance | gifts owed, fee income, VAT |
| Qattah share paid | cash | qattah pots |
| Qattah sent | qattah pots | gifts owed |
| Gift claimed | gifts owed | cards owed |
| Card spent | cards owed | payable to shop, commission income, VAT |
| Gift returned | gifts owed | cash, or company balance |
| Shop settled | payable to shop | cash |

The operations page proves two things continuously: all entries sum to zero, and *gifts owed*, *cards owed* and *qattah pots* equal the live records they stand for.

## How this was built

GSD Core drives scope (`.planning/`): discuss, plan, execute, verify, per phase. Impeccable drives design: `PRODUCT.md`, a direction contract in `.impeccable/surfaces/`, `DESIGN.md`, detector and review.
