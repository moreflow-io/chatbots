# Changelog

All notable changes to `@moreflow/chatbots` are documented in this file.

## Unreleased

## 0.6.0

- **Breaking — requires the next minor release:** the minimum Node.js version is 22.12. Node.js 18 and 20 no longer receive security fixes. Browser support is unchanged (moreflow-d28s0o.2).
- The package also loads through `require()`, so CommonJS projects can use it without a dynamic import (moreflow-d28s0o.2).
- Fix: the repository, issue and README links on npm open this package's own repository instead of a missing page (moreflow-d28s0o.1).
- `@moreflow/chatbots/react` is marked as a client module, so it works in the Next.js App Router without a wrapper file (moreflow-d28s0o.5).

## 0.5.5

- Add the `language` client option (moreflow-sw3fu9). A chatbot can speak a further language besides its default, enabled in its settings, and `language` (a BCP 47 tag, for example `document.documentElement.lang`) asks for it. The config read and every message carry it. The chatbot uses its default language when the requested one is not enabled or none is passed, so existing integrations behave as before. `config.settings.language` is the language served and the new `config.settings.defaultLanguage` the chatbot's default. `transport.getPublic()` takes the language as its fourth argument and `sendMessage()`/`streamMessage()` as `language`.

## 0.5.4

- Consolidate the `mfChat` script-tag embed inside `@moreflow/chatbots`, bundle private shared helpers, and harden fallback handling for malformed client data (moreflow-jd3ixy.3, moreflow-jd3ixy.5).

## 0.5.3

- Add top-of-funnel widget lifecycle tracking (moreflow-0bt7b7.3): `client.trackWidgetEvent(eventType)` (`widget_loaded`, `widget_opened`, `first_message_sent`), `client.trackWidgetOpened()`, and `session.trackWidgetOpened()`. Automatic emission of `widget_loaded` on config load and `first_message_sent` on first message send is enabled by default in browsers; pass `lifecycleTracking: false` to disable it. Events are deduplicated once per session and only attach `visitorId` when `acquisitionTracking` consent is granted.
- Add session message ratings (moreflow-0bt7b7.4, moreflow-4olzzj.2): `embedSettings.messageRatingsEnabled` (enabled by default when absent), `session.rateMessage(messageId, rating)` with optimistic toggle/clear and rollback on error or `dispose()`, and `snapshot.ratings` / `snapshot.pendingRatings`. Persisted ratings are loaded on session start; when `embedSettings.messageRatingsEnabled` is `false` (or before config loads), rating reads and writes are skipped.

## 0.5.2

- Docs: the script-tag snippet loads the browser build from `https://api.moreflow.io/public/sdk/chatbots/browser.js` instead of jsDelivr, so site visitors contact no public CDN (moreflow-g273wy).
- Docs: README links point to the developer docs pages (for example `docs.moreflow.io/api/sdks`) instead of the retired one-page `docs.moreflow.io/#…` anchors (moreflow-rgpflh).
- Add inline meeting booking (moreflow-km5fb7.4). `config.booking` is the chatbot's bookable meeting type (or `null`), assistant messages, send results and the SSE `message.complete` result carry `action` (`booking_offer` or `booking_confirmed`, `null` without one), and the client adds `listBookingSlots`, `getBookingSlotSummary`, `reserveBookingSlot` and `confirmBooking`. Mutations send an `Idempotency-Key` and answer bot challenges. `session.confirmBooking` appends the persisted receipt message, so a reload shows the same receipt. New error codes: `CONFLICT`, `RESERVATION_UNAVAILABLE`, `RESERVATION_EXPIRED`, `BOOKING_PHONE_REQUIRED`.

## 0.5.1

- The client calls unversioned API paths (`/operations/...`, `/chatbots/{chatbotId}/...`, `/security/operation-challenge`) instead of `/v1/...` (moreflow-o5t0ga.33). The server has retired the `/v1` prefix and answers `410` for it, so this release is required: every older version gets `410` responses until it is updated.

- Fix: the script-tag bundle includes the `@moreflow/tracking` fix that keeps acquisition values stored by an earlier version (a record without a capture time, or one kept in `sessionStorage` before 0.3.0), so a conversation after the upgrade still carries the visitor's earlier campaign and ad click ids. The npm module receives the fix through its `@moreflow/tracking` range.

## 0.5.0

- Add `chatbotAdsConsentMode(config)` (`'widget_prompt' | 'website_consent' | 'none'`), which tells a custom chat how to obtain the visitor's advertising consent for a loaded config, and `readChatbotAdsConsent`/`storeChatbotAdsConsent`/`chatbotAdsConsentStorageKey`, which keep the visitor's answer to the chat's own prompt per chatbot in `localStorage` (`moreflow_chat_ads_consent:{chatbotId}`), shared with the hosted chat and the script embed. The custom chat code from the embed builder uses them.
- The public config types add the optional `embedSettings.adsConsentSource` (`'widget_prompt' | 'website_consent'`): where the script embed takes the visitor's advertising consent from, its own prompt (the default, also when the server does not send it) or the site's consent banner through the snippet's `acquisitionTracking` hook. The script embed now always sends `metadata.adsConsent`.
- Add the `adsConsent` client option and `metadata.adsConsent`: the visitor's advertising consent, sent with every send. While a conversation's latest `adsConsent` is `false`, Moreflow reports its lead to neither Meta, TikTok nor ChatGPT Ads; without the option nothing changes. The public config types add the optional `settings.adsTracking`, `true` when the chatbot reports leads to one of them and so needs that consent.
- **Breaking — requires the next minor release:** `describeChatbotError` without `formality` returns German "du" texts instead of "Sie"; pass `formality: 'formal'` to keep "Sie". Sessions are unchanged in practice: without the `formality` option they pass the chatbot's `settings.addressForm` (`'formal'` when the server does not send it). The fallback welcome text of a session without loaded config now uses "du" as well.
- The public config types add the optional `settings.openAiPixelId`: the ChatGPT Ads pixel of the account's delivery-ready ChatGPT Ads connection. A client that fires browser conversions sends `lead_created` to it with the conversation metadata's `metaEventId`, the event id the server-side Conversions API row uses.
- Conversation metadata adds `oppref`, OpenAI Ads' (ChatGPT Ads) click reference, captured from the page URL with and without consent.
- The public config adds `settings.addressForm` (`'formal' | 'informal'`), the chatbot's German form of address (Sie or du); a server that does not send it is read as `'formal'`. A session created without the `formality` option now greets and describes errors in that form instead of always using Sie.
- Each send that creates the CRM lead records one anonymous `chatbot_lead_created` conversion (`chatbot_id`) through the analytics tracker's `track`, when the tracker is present. No contact id or text, with or without consent.
- With tracking consent, the capture follows `@moreflow/tracking`'s next minor defaults once this package depends on it: the first and last touch are kept in `localStorage` for 90 days instead of `sessionStorage` for the tab, and the last touch (the latest campaign) is sent, so a conversation in a later visit still carries the ad click id of an earlier visit. Restore the previous behaviour with `configureAcquisitionTracking({ persistence: 'session', model: 'first-touch', ttlDays: 0 })`.
- Conversation metadata adds `utmCampaignId` (from `utm_campaignid`) and `gadCampaignId` (from `gad_campaignid`), captured with and without consent.
- **Breaking — requires the next minor release:** without tracking consent, every send now carries the UTM parameters (including `utm_campaignid`), `gad_campaignid` and ad click ids (`gclid`, `gbraid`, `wbraid`, `fbclid`, `ttclid`) of the current page URL as `metadata` (plus `trafficSource`), instead of nothing; a URL without them still sends no metadata. This path reads no cookies, referrer, user agent or screen size and writes no browser storage. `acquisitionTracking` keeps its type and stays the consent switch: with `true` (or a function returning `true`) the full capture runs as before and now also reads TikTok's `_ttp` cookie.
- Browser sends and streams solve a fresh `chatbot_message` challenge in a Moreflow API-hosted iframe, including one recovery attempt after an expired/replayed or otherwise rejected token. Add `getChallengeToken` for headless integrations and `challengeBaseUrl` for proxied message transports. Disabled challenges continue without a token.

## 0.4.1

- The public config types add the optional `settings.widgetPosition` (`'bottom_right' | 'bottom_left'`), which the server already returns.

## 0.4.0

- The public config now carries only what a chat client renders. `settings` lists `welcomeMessage`, `language`, `metaPixelId`, `metaEventChatStarted`, `metaEventLeadCreated`, `tiktokPixelId` and `tiktokEventLeadCreated`; `embedSettings` lists `primaryColor` and `teaser`; `leadFields` entries carry `key`, `label`, `type` and `required`. The server no longer returns `accountId`, `description`, `avatarStorageId`, the embed allowlist, or any other stored setting, so `funnelSettings` and `supportSettings` are always empty objects. `ChatbotPublicSettings` and `ChatbotPublicEmbedSettings` no longer accept arbitrary keys.

- Add `typesVersions` so the `@moreflow/chatbots/react` types resolve under `moduleResolution: "node"` (node10) as well as `node16` and `bundler`; before, consumers on node10 got TS2307 and had to switch to `bundler`.
- Email tracking consent can now be required, like marketing email consent. A send without that grant is refused with `CHATBOT_CONSENT_REQUIRED`, and `chatbotLeadConsentFromError(error)` returns the email tracking request to show.

## 0.3.0

- **Breaking — requires the next minor release:** replace `apiBaseUrl` with `baseUrl`; replace `trackingOptions` or `metadataCapture` with `trackingCapture`. The latter accepts built-in capture options or a callback returning conversation metadata, and always obeys `acquisitionTracking`. No old option aliases remain.

- Export `isMoreflowError(error)` using the shared `Symbol.for('moreflow.error')` brand. Migrate catch handlers that need common fields across separately bundled public SDKs from package-specific `instanceof` checks to this guard. Package-specific error classes remain available; document the common error table, now also used by `@moreflow/api`.

- Add `createChatbotSession` with config/history lifecycle, optimistic message state, consent recovery, cancellation, pagination, stream fallback and idempotent retries.
- Add optional `@moreflow/chatbots/react` `useChatbot`; React stays out of core/browser bundles.
- Generate typed public display settings and message roles from server output schemas; add `loadConfig()` while retaining `getConfig()`.
- Add de/en, Sie/du `describeChatbotError` and HTTP/SSE retry-delay support, including pending/uncertain-send guidance. Matching history recovery pointers retain the thread after a failed first send.

- Fix: `clearThread()`, `reset()` and `forgetVisitor()` abort sends still in flight (they throw `ABORTED`), and a reply that arrives anyway is ignored. Previously a reply to a message sent before the reset stored its thread id again, so the "new" conversation continued the old thread, or attached it to the new visitor after `forgetVisitor()`.
- The `origin` transport option is deprecated and no longer sent. The API always took the embedding origin from the request's `Origin`/`Referer` header and overwrote the body value, so the option never had an effect. A request without either header, such as one from a server-side proxy, is not checked against the allowed domains.
- Use `trackingCapture` for the built-in metadata capture; fields you leave out follow `configureAcquisitionTracking()` from `@moreflow/tracking`. Re-export `configureAcquisitionTracking`, `clearAcquisitionTracking` and the `AcquisitionTrackingConfig` type. Captured landing values stay stable across route changes, and server-side calls no longer share stored values between requests.
- Breaking: the client no longer attaches acquisition metadata on its own. Pass `acquisitionTracking: true`, or a function that returns `true` once the visitor consented, to capture UTM parameters, ad click ids, Meta's `_fbp`/`_fbc` cookies, referrer, page URL and device on every send. Reading those cookies and writing `sessionStorage` needs consent in the EU. A `trackingCapture` override runs only while `acquisitionTracking` is on; `send({ metadata })` is always sent. Export the `AcquisitionTrackingSetting` type. The same option exists on `@moreflow/forms` and `@moreflow/meetings`.
- The visitor id is written to `localStorage` on the first `send()`/`sendStream()` instead of when the client is created, so loading a page with the chatbot stores nothing. `client.visitorId` is available right away.
- Add `forgetVisitor()`: removes the stored visitor and thread ids and continues as a new visitor. `createChatbotIdentity()` gains `persistVisitor()` and `forgetVisitor()`.
- README: add Auth and CORS, Stored data, and Acquisition tracking and consent sections.
- `send()` and `sendStream()` (and the transport's `call()`, `sendMessage()` and `streamMessage()`) accept `{ signal }` to cancel a request. An aborted request throws a `MoreflowChatbotError` with code `ABORTED` instead of a retryable `NETWORK_ERROR`.
- `sendStream()` releases the response body when the loop stops early, the signal aborts, or a `message.complete`/`message.error` event arrives. Previously the reader stayed open.
- A stream that ends without `message.complete` or `message.error` now throws code `STREAM_INCOMPLETE` (not retryable) instead of ending silently. `chatbotStreamErrorCodes` lists the new codes.
- Requests no longer send the development-only `ngrok-skip-browser-warning` header.
- Breaking: requests go to `https://api.moreflow.io` by default. Previously the client called relative URLs on the page's own origin unless `apiBaseUrl` was set. Pass `baseUrl: ''` for a same-origin proxy.
- `baseUrl` is the only API origin option name across the moreflow SDKs.
- Add a script-tag build: `dist/browser.js` (also `@moreflow/chatbots/browser`, and the package's jsDelivr/unpkg entry) exposes the API as `window.MoreflowChatbots`.
- `MoreflowChatbotError` has the same shape as the `@moreflow/forms` and `@moreflow/meetings` errors: `code` (always set), `message`, `retryable`, typed `recovery: { operation, args }` (previously dropped), `details` (now always an object, including an operation's context), `status`, `requestId` and `responseBody`. `ChatbotErrorCode` lists the known codes.
- A missing `chatbotId` or `fetch` and an unreadable config response throw `MoreflowChatbotError` (`VALIDATION_ERROR`, `FETCH_UNAVAILABLE`, `INVALID_RESPONSE`) instead of a plain `Error`. Failures the server marks retryable are `retryable`.
- Blocked browser storage falls back to memory for the session through `@moreflow/tracking`, so the visitor and thread ids survive within the page.

## 0.2.0

- Lead consent: `getConfig()` returns `chatbot.leadConsent`, the consent purposes the chatbot asks for (`marketing_email`, `email_tracking`), each with the account-authored `text` to show verbatim, a `wordingVersion`, and `required`.
- `send()` and `sendStream()` accept `consent`, the visitor's answers (`{ purpose, granted, wordingVersion }`). Send it with the first message of a thread; a new thread needs consent again.
- When a chatbot requires consent, a message without the grant is refused with a `MoreflowChatbotError` whose code is `CHATBOT_CONSENT_REQUIRED`; stale wording is refused with `CHATBOT_CONSENT_WORDING_CHANGED`. `chatbotConsentErrorCodes` lists the codes.
- New helpers: `normalizeChatbotLeadConsent`, `chatbotLeadConsentAnswers`, `missingRequiredChatbotLeadConsent` and `chatbotLeadConsentFromError`, plus the `ChatbotLeadConsentRequest`, `ChatbotLeadConsentAnswer` and `ChatbotLeadConsentPurpose` types.
- The README documents the consent contract. Existing exports are unchanged.

## 0.1.2

- Documentation-only release: remove internal maintainer release instructions from the README shown on the npm package page; no code changes.

## 0.1.1

- Rename the package to `@moreflow/chatbots`, matching the public `moreflow-io/chatbots` repository. Earlier changelog entries were written under the working name `@moreflow/chatbot`; no version was ever published under that name.
- Depend on `@moreflow/tracking` instead of `@moreflow/forms` for acquisition tracking; the tracking re-exports (`captureAcquisitionTracking`, `createMemoryStorage`, `StorageLike`) are unchanged.
- Derive the conversation metadata tracking fields from the shared `AcquisitionTracking` shape without changing the wire format.

## 0.1.0

- Initial release: headless browser protocol helpers for moreflow public chatbots.
- `createChatbotClient` and `createChatbotOperationTransport` for the public chatbot operations (`chatbots.embed.getPublic`, `messages.list`, `messages.send`, `messageRatings.list`, `messageRatings.set`), including SSE message streaming and retry-aware error handling.
- Visitor and thread identity helpers (`createChatbotIdentity`, storage-key helpers) with resilient browser storage.
- Config and payload normalizers plus branded account and client id helpers at the package boundary.
