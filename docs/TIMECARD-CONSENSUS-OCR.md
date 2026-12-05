# Timecard OCR verification

## Active provider flow

Timecard to ClaimSheet uses direct provider keys already enabled in Settings:

1. **Gemini reads the complete original card.** Official Google `gemini-4-carbon` uses high media resolution, structured JSON and the existing full-card prompt. It preserves every worked date, including Sundays, and does not invent missing values or calculate hours.
2. **Software checks Gemini's rows.** Date/time normalization, missing critical cells, confidence below 0.8, invalid shifts, written normal/OT hours and the company duty rule determine the exact flagged cells. Unprinted lunch remains null and does not itself create a false warning.
3. **OpenAI reviews only flagged cells.** Official `gpt-6.2-sol` receives the original source plus a card/date/field locator and a strict schema containing only those fields. It never receives another reader's answer and cannot edit unflagged cells. Deterministic checks run again after its response.
4. **A person gives final approval.** Any unresolved or failed targeted review stays visibly flagged. Flagged dates require explicit confirmation against the original before claim generation; editing hours resets that confirmation.

**All OCR is limited to direct Google Gemini and OpenAI only.** The OCR section has no Add API control, the server rejects new OCR integrations and non-official OCR URLs, and provider resolution ignores every other OCR row. Separate AI Brain chat/advisory and chatbot integrations remain independent. A disabled OpenAI reader is never called; Gemini's uncertain cells remain for human review instead.

## Bounded provider recovery

Gemini retains its primary high/low attempts. Owner-authorized fallback can make one bounded `gemini-3.8-flash` attempt after eligible model/transport/server failures. OpenAI can retry a failed targeted request once with `gpt-6.1-sol`, preserving the same flagged-only schema. Authentication, billing and quota failures do not trigger alternate-model spending. OpenAI denials pause later targeted groups; unresolved cells remain flagged. Diagnostics record only provider, attempted model, status and generated reason—never keys, source images or worker identities.

## Existing safety and recovery

- Time-card jobs remain private, owner-scoped R2 jobs with conditional creation/execution to prevent duplicate paid reads. Review recovery reads existing results rather than rerunning OCR.
- Unknown dates and duplicate card/date rows fail clearly; no date is invented and no recorded row is silently discarded by the output adapter.
- Existing claim calculations, Excel templates, payroll rules, saved claims, R2 organization and database permissions are unchanged.
- Fully unattended browser-independent execution still needs an approved durable runner; none was added.

## Verification limits

Focused tests cover direct-provider dispatch, the absence of 9Router calls, flagged-only OpenAI requests, corrections, unresolved review states, concurrency, provider failures and bounded fallback. Controlled tests do not prove perfect handwriting recognition. A real signed-in upload → review → saved claim → Excel run remains required for end-to-end production verification.
