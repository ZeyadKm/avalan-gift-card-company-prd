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

## A payment that goes wrong

Every charge has a row before the provider is asked, so nothing taken can be forgotten.

```mermaid
stateDiagram-v2
  [*] --> started: row written, then provider asked
  started --> declined: provider refuses, or never took it
  started --> charged: provider approves
  charged --> used: order or share recorded, same transaction
  charged --> undone: recording failed, or nothing recorded after 2 minutes
  undone --> [*]: refund queued and retried until paid
  used --> [*]
  declined --> [*]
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
| Gift returned | gifts owed | refunds owed, or company balance |
| Qattah cancelled | qattah pots | refunds owed |
| Charge undone | cash | refunds owed |
| Refund paid by the provider | refunds owed | cash |
| Shop settled | payable to shop | cash |

The operations page proves this continuously: all entries sum to zero, and nine balances (gifts, cards, pots, refunds, cash, companies, shops, income, VAT) equal records kept separately from the ledger.

## How this was built

GSD Core drives scope (`.planning/`): discuss, plan, execute, verify, per phase. Impeccable drives design: `PRODUCT.md`, a direction contract in `.impeccable/surfaces/`, `DESIGN.md`, detector and review.
