# Support web form

A public page where someone without an account sends you a request. Link to it from your website or a help page; its address is shown in Settings → Web form (`/settings/web-form`), and it is `/support-request` under the application's address.

## How it works

1. Someone fills in their name, email, company, a subject and what they need. They are told it was received and that the answer will come by email.
2. When the address is that of exactly one contact still employed at an active company, the request becomes that contact's ticket at once, as a person making it one would make it, and is listed under **Web form** (`/form-requests`) as made by itself. The form's acknowledgement, on by default, goes to that address.
3. Any other request waits there: no ticket exists yet and no mail has been sent. Someone at support reads it and either makes it a ticket, under a contact with that address or a new contact on a company they choose, or sets it aside. Nobody is told when a request is set aside; it is deleted after a month, and until then **Process again** in its drawer takes it back, handling it as if it had just come in. A request from a known address that could not become a ticket by itself, its mailbox turned off say, waits the same way.
4. The ticket is answered by email from the form's mailbox. The customer's reply finds the ticket by the number in the subject, like any reply to support mail.

## Who gets a ticket by themselves

An address typed into a form proves nothing, so only an address you already hold for a contact opens a ticket by itself. Every mail about it, the acknowledgement and each reply, goes to that contact's own address, so someone typing a customer's address gets nothing back and the customer sees what was sent in their name. The worst they can do is file tickets as that customer, within the limits below. Two contacts sharing an address say nothing about which one wrote, so such a request waits for a person, as an unknown address does: no mail goes to an address you do not already know.

The form answers the same way, and only after answering turns a request into a ticket, whether or not it knows the address, so it cannot be used to find out who your customers are.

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
