# Nexus answer reader and optional device speech — 2026-12-03

Calder observed the new chat UI and requested a speech/text experience that accommodates
Nexus answers, then explicitly selected optional read-aloud. Short game captions were
limited to two lines. Nexus answers now have a separate persistent, scrollable panel
beside the avatar, full paragraph text, collapse/reopen and Read answer from history.
New model replies open without stealing keyboard focus; resume restores the latest
answer without automatically speaking. Ambient game reactions cannot overwrite it.

Read aloud uses browser/device voices marked localService=true, labelled device voice
rather than an Avatar Voice Card. Default is off. Voice selection and automatic new
reply reading are optional per match. One <=180-character utterance at a time, maximum
1,200-character answer, 120-second deadline; no retry, audio cache or model re-inference.
Stop, replacement, disposal and pagehide cancel with generation-fenced callbacks.
Speech-start/end events drive the existing speaking indicator and music ducking. No
new server, host restart, private email transmission or archive schema changes.

Verification: npm run check315/315, bot and peer smoke/build passed; demo build passed.
Three new focused tests cover refusing remote voices, complete sequential long-answer
playback, and stop/replacement/disposal against late callbacks. Live local browser
exposed Samantha and device voices, entered Reading aloud on an actual speech start,
and stopped through the control. Public deployment and long-answer integration result
are recorded in the task checkpoint/Overwatch handoff. Human voice-quality acceptance
remains separate from browser playback events.

Platform API reference: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis
and https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService.
