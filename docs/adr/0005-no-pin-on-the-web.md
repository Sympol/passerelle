# 0005. No PIN entry on any web page

**Context.** The first simulated checkout asked for a PIN on the web page. On mobile money the PIN is typed on the phone, in the operator's USSD prompt, app or page. A third party page that asks for it looks exactly like phishing, and teaching customers to type it anywhere else puts them at risk.

**Decision.** No Passerelle page or component asks for a PIN or a one-time code. `pas-checkout` tells the customer what to do on their phone, per operator, in French first, with a countdown and an optional "send again". In the simulator, approving or declining is shown as "playing the customer's phone", outside the customer copy.

**Consequences.** Customer pages need no secret: they read a public, masked view (`GET /v1/checkout/:id`).
