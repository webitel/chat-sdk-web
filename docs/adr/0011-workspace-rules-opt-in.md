# 11. Workspace chat rules live in the SDK, opt-in

Date: 2026-12-11

## Status

Accepted. Implemented in #92.

## Context

Webitel's operator workspace renders chats with `@webitel/ui-chats`. To
draw a message it needs answers that depend on Webitel's contact centre, not
on the IM protocol:

- which members speak for the contact centre (operators, bots) and which are
  clients, and whether a thread has no client at all (a chat between
  colleagues);
- when an operator's message counts as delivered and read: once every client
  got and read it, not once anyone did (a colleague or a bot reading it says
  nothing about the client);
- whose message it is when the operator's member id is from an earlier
  membership (removed and added again);
- the contact (avatar, name) of the member a membership notice is about,
  not only the ids its metadata has;
- the read positions of a thread shown without a timeline (a closed chat).

The SDK already answers the general form of these questions:
`getMessageAuthor`, `getMessageDelivery`, `toMemberChange`. The answers above
lived in ui-chats, next to its rendering, and took the SDK's results apart to
get them.

The SDK is also published for integrators outside Webitel (ADR 10): a site
widget, another company's app. For them a Webitel user is just a member,
"read" means read by anyone else, and `'webitel'` is not a contact type they
know.

Options:

1. **Keep the rules in ui-chats.** The SDK stays neutral, but every other
   Webitel app (the agent workspace's other screens, a mobile client)
   re-derives them, and each copy reads the SDK's types from outside.
2. **Change the SDK's defaults to the workspace's rules.** One place, but
   every integrator gets Webitel's notion of a client and a different
   `status` for the same read positions.
3. **Add the rules to the SDK as opt-in functions and options**, next to the
   general ones, with the general behaviour as the default.

## Decision

Option 3. The workspace rules are pure exported functions, or options of the
existing ones, that a caller has to ask for:

- `isContactCentreMember(member)`, `isInternalThread(members)` and
  `CONTACT_CENTRE_CONTACT_TYPE`;
- `getMessageDelivery(state, message, { rule: 'every-client', thread })`;
  without `rule`, it counts any other member;
- `toMessageOwner({ selfMemberId, members })`, `toReadStates(thread)` and
  each member's `contact` in `toMemberChange(message, { members })`, which
  are not Webitel-specific but fill gaps the workspace found.

The rendering side (date formats, day dividers, attachment kinds, a notice's
text and tone) stays in ui-chats: those are a UI's choices, not chat rules.

## Consequences

- ui-chats only renders: it calls these functions and holds no chat rules of
  its own. A rule changes in one place for every Webitel app.
- An integrator's results do not change: no default uses a workspace rule,
  and the names say which functions are Webitel's.
- `CONTACT_CENTRE_CONTACT_TYPE` (`'webitel'`) is carried over from the
  workspace's earlier chat and is not confirmed by the backend for the IM
  services (WS-218). It is one constant: if the backend marks Webitel users
  another way, only it changes.
- With `'every-client'`, every client counts, with or without a read
  position; a read state's `member` keeps a client who left counted. A
  member the given thread does not know counts as a client, so a message
  never shows read before a client who just joined has read it; the cost is
  that an operator who just joined holds the status back until the thread is
  fetched again.
