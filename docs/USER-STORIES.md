# User stories

Each story is a slice that can be shown working. Acceptance criteria are what the automated tests check; the test names carry the story ID.

## Sending

**US-01 Send a gift quickly.** As Noura, I want to pick an occasion, amount and person on one page, so that a late-night gift takes two minutes.
- The home page starts the gift: name and amount typed there carry into the next step.
- Amount must be SAR 25 to 5,000; phone must be a Saudi mobile in any common format (05…, 5…, +9665…, Arabic digits).
- What I pay equals what they receive.

**US-02 Let them choose.** As Noura, I want to send a gift without picking a shop, so that I cannot pick wrong.
- "Their choice" is the default. Choosing a shop is optional, and the recipient can still swap.

**US-03 Schedule it.** As Noura, I want it to arrive at 8am on Eid.
- Date and time are Riyadh time wherever I am. Past times, and dates more than a year ahead, are refused. Nothing is sent before the time.

**US-04 Send Eidiya to many.** As an uncle, I want to send up to 20 gifts in one payment, each with its own name and amount.
- One order, one payment, one tracking page, one private link per person. Any bad row blocks payment and is named.

**US-05 Pay without an account.** As Noura, I want to pay as a guest.
- Submitting twice never charges twice. If something fails after I pay, the money comes back by itself. A declined payment sends nothing and can be retried.

## After sending

**US-06 See it land.** As Noura, I want to see sent, delivered, opened and claimed.
- I never see the recipient's code.

**US-07 Fix a mistake myself.** As Noura, I want to correct a number, change the date or resend without contacting support.
- After a number change, the old link stops working. If both WhatsApp and SMS fail, I am told and shown the fix.

**US-08 Take it back.** As Noura, I want a full refund until the gift is claimed.
- The link then says the gift is no longer available. After claiming, cancelling is refused with the reason.

**US-09 Know the date.** As Noura, I want to see how long a gift lasts before I pay, and the recipient to see it too.
- One date, two years after sending, on the pay bar, the message, the tracking page and the card. Claiming late does not extend it. Reminders on day 3 and 14.

**US-10 Find my gifts.** As a returning sender, I want to sign in with my phone and see what I sent.
- 6-digit code, 5 minutes, 5 attempts.

## Receiving

**US-11 Trust the link.** As Abu Fahad, I want to see who sent it before doing anything.
- Sender's name shows first. The page asks only for the last 4 digits of my own number, and says it will never ask for bank details.
- 5 wrong attempts lock the link for 15 minutes. 20 in its lifetime lock it for good, and the sender is told to send a new one.

**US-12 Choose where to spend it.** As Abu Fahad, I want to choose one to three shops and split the amount.
- The parts must add up exactly. Each shop's minimum is respected.

**US-13 Get my code.** As Abu Fahad, I want the code, a QR and the balance at the same link, any time.

**US-14 Say thank you.** As Abu Fahad, I want to send one line back. The sender sees it on the tracking page.

## Qattah

**US-15 Start a qattah.** As Reem, I want a page to share with the group: who it is for, target, closing date.

**US-16 Chip in.** As a colleague, I want to add any amount from SAR 10 with my name and a wish.
- Other people see my name and wish, not my phone or amount. The group sees progress in tenths, so no share can be worked out from the total.

**US-17 Send or cancel.** As Reem, I want to send what was collected as one gift signed by everyone, or cancel and refund everyone in full.
- Only the organiser's private link can do either.

## Business

**US-18 Upload a list.** As Khalid, I want to paste or upload a CSV and see exactly which rows are wrong.

**US-19 Two people to spend.** As Maha, I want nothing sent until I approve it.
- The person who prepared a batch cannot approve it, even with the approver role. Insufficient balance blocks approval.

**US-20 Get a receipt.** As Maha, I want to pay the value of the gifts and nothing else, with a receipt that shows it.

**US-21 Report.** As Khalid, I want to see delivered, claimed, returned and expired. Gifts we take back go to our balance; expired ones do not.
- An approver can correct a number that failed, resend, or take a gift back. A working number cannot be changed.

## Shops and operations

**US-22 Redeem at the till.** As Sami, I want to check a code and take part or all of its balance.
- Another shop's code is refused. A double tap takes the money once. The balance never goes below zero.

**US-23 Know what I am owed.** As a shop owner, I want what was spent, what was paid to me, and what is still owed. Nothing is deducted.

**US-24 Balance the books.** As operations, I want proof that the ledger balances and that what we owe matches live gifts and cards.
- Cash is compared with what the payment provider took and refunded, and every company, shop and income balance with its own records.

**US-26 Earn only from what expires.** As operations, I want income recorded when a gift or card balance passes its date, and at no other time.
- Recorded once. Split into unclaimed gifts and leftover card balances.

**US-25 Unstick gifts.** As operations, I want a list of failed deliveries, with phones masked.
