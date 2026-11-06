# Support web form

A public page where someone without an account sends you a request. Link to it from your website or a help page; its address is shown in Settings → Web form (`/settings/web-form`), and it is `/support-request` under the application's address.

## How it works

1. Someone fills in their name, email, optionally their company, a subject and what they need. They are told it was received and that the answer will come by email.
2. The request waits under **Form requests** (`/form-requests`). No ticket exists yet and no mail has been sent.
3. Someone at support reads it and either makes it a ticket, under a contact with that address or a new contact on a company they choose, or sets it aside. Nobody is told when a request is set aside; it is deleted after a month.
4. The ticket is answered by email from the form's mailbox, with the mailbox's acknowledgement if it has one turned on. The customer's reply finds the ticket by the number in the subject, like any reply to support mail.

## Why every request waits for a person

An address typed into a form proves nothing. If a matching address opened a ticket by itself, anyone could file tickets as your customer, and any automatic mail would go to whatever address they typed, which would let strangers use your mailbox to send mail to third parties. So when the address does match exactly one contact, the page says so as a hint, and a person decides.

For the same reason, the form answers the same way whether or not it knows the address, so it cannot be used to find out who your customers are.

## Setting it up

1. Set up a support mailbox if you have none. Email is the only way back to someone who filled in the form, so it cannot open without one. Turning that mailbox off closes the form.
2. In Settings → Web form, choose the mailbox, turn on **Open the form** and save.
3. Link to the address shown there.

Supervisors can manage the form. Supervisors and agents can work the list; grant `support.formRequests` to others in Permission management.

## Limits and abuse

- A hidden field catches simple bots: a request with it filled in is answered normally and dropped.
- Twenty requests an hour from one connection, two hundred an hour in all, and two thousand waiting at once. Past these the form tells people to try again later. **Behind a reverse proxy every visitor shares one connection address, so the twenty an hour applies to the whole form.**
- Five an hour from one email address. Beyond that they are dropped without saying so, and an identical request within the hour counts as one.
- There is no captcha. A determined sender can fill your list up to its limits, though not reach anyone's inbox. If that happens, close the form from its settings.

## What to expect

- **No attachments.** The form takes none, since uploads are only open to people with accounts. Attachments can come in later replies by email.
- **Not in the portal.** A ticket from the form is not shown in the customer portal, as with one from email.
- **Not embeddable yet.** It is a page of its own to link to, not a widget for your site.
