# 5. Images are sent through the document endpoint

Date: 2026-12-01

## Status

Accepted, pending backend confirmation. Shipped in 0.0.24 (#43).

## Context

`@webitel/api-services` 26.x no longer generates `SendImageRequest` /
`SendImageResponse`: the gateway removed `POST /v1/messages/image` in
webitel/protos 689f1fc5, and im-thread-service logs image messages as
unsupported. Image sending in the SDK was likely already broken against the
current gateway.

The SDK's public API sends images explicitly: `MessageAttachmentType.Images`
and `messagesService.sendImageMessage`.

## Decision

Keep the public API; send images through `POST /v1/messages/document`, each
file keeping its image mime type. `sendImageMessage` delegates to
`sendDocumentMessage`, and `MessageSendImageParams` is
`MessageSendDocumentParams`. The internal `Messages.api.sendImageMessage` and
`MessageSendImageRequest` are removed.

## Consequences

- Apps keep calling the same API; nothing changes in their code.
- The message is stored as a `document` message, so history returns it with
  `type` 2 and the socket with `type: 'document'`, not as an image. Apps render
  image-mime documents as images if they want previews.
- If the backend brings an image endpoint back, `sendImageMessage` switches to
  it without an API change.
