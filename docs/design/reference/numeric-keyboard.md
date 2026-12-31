---
type: Reference
title: "Which keyboard a phone shows for a field that takes a whole number"
description: What the inputmode attribute asks for, which keyboard iOS Safari, Chrome for Android and Firefox for Android ask the phone for with inputmode numeric and with type number, and what a type=number field gives a script for a text that is no number.
subject_version: "WHATWG HTML (living, 21 Dec 2026); MDN browser-compat-data main (31 Dec 2026); WebKit main at 304ea53a3397; Chromium main at fe8235737ad5; Firefox main at 249bbe33a9a0; UIKit and Android documentation as of 31 Dec 2026"
valid_for: "iOS Safari 12.2 and later, Chrome for Android 66 and later, Firefox for Android 79 and later"
generated:
  by: process:researching-references
  at: 2026-12-31T09:00:00+00:00
stale_after: 2027-06-30T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-31T09:15:00+00:00
status: stable
sources:
  - id: html-inputmode
    title: "WHATWG HTML, §6.8.9 Input modalities: the inputmode attribute"
    resource: https://html.spec.whatwg.org/multipage/interaction.html#input-modalities:-the-inputmode-attribute
    accessed: 2026-12-31
  - id: html-number
    title: "WHATWG HTML, §4.10.5.1.12 Number state (type=number)"
    resource: https://html.spec.whatwg.org/multipage/input.html#number-state-(type=number)
    accessed: 2026-12-31
  - id: bcd-inputmode
    title: "MDN browser-compat-data, html/global_attributes.json (inputmode)"
    resource: https://github.com/mdn/browser-compat-data/blob/main/html/global_attributes.json
    accessed: 2026-12-31
  - id: webkit-traits
    title: "WebKit WKContentViewInteraction.mm at 304ea53a3397, the switch on the focused element's inputMode"
    resource: https://github.com/WebKit/WebKit/blob/304ea53a339764f0c8d04873db3a20173b2d0176/Source/WebKit/UIProcess/ios/WKContentViewInteraction.mm
    accessed: 2026-12-31
  - id: chromium-ime
    title: "Chromium ImeUtils.java at fe8235737ad5, computeEditorInfo"
    resource: https://github.com/chromium/chromium/blob/fe8235737ad561f6b6a0d96b0881c950dc678b0d/content/public/android/java/src/org/chromium/content/browser/input/ImeUtils.java
    accessed: 2026-12-31
  - id: gecko-ime
    title: "Firefox GeckoEditable.java at 249bbe33a9a0, where the input connection is made"
    resource: https://github.com/mozilla-firefox/firefox/blob/249bbe33a9a0e71fc46798e26dc9cf8b253579cf/mobile/android/geckoview/src/main/java/org/mozilla/geckoview/GeckoEditable.java
    accessed: 2026-12-31
  - id: uikit
    title: "Apple, UIKeyboardType: numberPad, asciiCapableNumberPad and numbersAndPunctuation"
    resource: https://developer.apple.com/documentation/uikit/uikeyboardtype/numberpad
    accessed: 2026-12-31
  - id: android-inputtype
    title: "Android Developers, android.text.InputType"
    resource: https://developer.android.com/reference/android/text/InputType
    accessed: 2026-12-31
---

# Which keyboard a phone shows for a field that takes a whole number

What the field for the number of a campaign's first session depends on: a keyboard with digits, and a text that stays as it was typed. It leaves out how the keyboard covers a page ([the on-screen keyboard](on-screen-keyboard.md)).

## Scope

- Covers: `inputmode`; `type="number"` against a text field; what WebKit, Chromium and Firefox ask iOS and Android for.
- Does not cover: iPad and desktop; `pattern`, `enterkeyhint` and autofill; keyboards other than the phone's own.
- Depended on by: `client/src/lib/view/CampaignSheet.svelte` ([#734](https://github.com/pvliesdonk/whatshisname/issues/734)); [The look](../look.md), Correcting the campaign's name and first session. `client/src/lib/view/CampaignSheet.svelte.test.ts` checks that the field has `inputmode="numeric"`, is a text field and keeps what is typed; `client/src/lib/campaign-numbers.test.ts` and `client/src/lib/kept-campaign-corrections.test.ts` what is made of a text that is no number.

No phone was at hand: what each browser asks the phone for is read in its source, and what the phone then shows in the platform's documentation.

## Claims

### What the attribute asks for

- `inputmode` "specifies what kind of input mechanism would be most helpful for users entering content". `numeric`: "The user agent should display a virtual keyboard capable of numeric input. This keyword is useful for PIN entry." `decimal` adds "the format separator for the locale". [source: html-inputmode] It chooses a keyboard, and the section gives it no part in which values a field takes.
- Support: Chrome and Chrome for Android 66, Firefox for Android 79, iOS Safari 12.2. [source: bcd-inputmode]

### Which keyboard each browser asks for

- iOS Safari, with `inputmode="numeric"`: `UIKeyboardTypeNumberPad`, whatever the field's type. Without `inputmode`, `type="number"` gets `UIKeyboardTypeNumbersAndPunctuation`. [source: webkit-traits] The first is "a numeric keypad for PIN entry" that "prominently features the numbers 0 through 9". [source: uikit]
- That the number pad of an iPhone has no minus sign, no space and no Return key [unverified]: Apple's page names only the digits. A look at an iPhone would settle it.
- Apple has another type, `asciiCapableNumberPad`, "that outputs only ASCII digits". [source: uikit] WebKit does not ask for that one. [source: webkit-traits] So a phone set to a language with digits of its own may type those [unverified].
- Chrome for Android, with `inputmode="numeric"`: `TYPE_CLASS_NUMBER` with no flag, for a field that is no password. `type="number"` without `inputmode` adds `TYPE_NUMBER_FLAG_DECIMAL`. [source: chromium-ime]
- Firefox for Android asks for the same two, but there the field's type goes before `inputmode`: `type="number"` with `inputmode="numeric"` still allows a decimal point. [source: gecko-ime] A text field with `inputmode="numeric"` does not have that.
- `TYPE_CLASS_NUMBER` is the "class for numeric text"; `TYPE_NUMBER_FLAG_DECIMAL` allows a decimal point and `TYPE_NUMBER_FLAG_SIGNED` a sign at the start. [source: android-inputtype] What keys are shown is the keyboard app's to decide [unverified].

### Why not type="number"

- A `type="number"` field whose value "is not a valid floating-point number" has it set "to the empty string instead". [source: html-number] A script then cannot tell an empty field from one with "1.5.2" in it, nor keep what was typed.
- "1e3" and "-1" are valid floating-point numbers, so such a field takes them. [source: html-number]
- The standard points to `type=text`, "possibly with an inputmode or pattern attribute", where a spinbox with up and down is not appropriate. [source: html-number]

## Where this project departs from the subject

- The standard's test for `type=number` is whether up and down arrows make sense, and for a session's number they would. The client takes a text field all the same, since it keeps what is typed as it is typed and says what is wrong with it.
- Only the digits 0 to 9 count (`firstNumberIn` in `client/src/lib/campaign-correction.svelte.ts`). Digits of another script are refused in words, and stay in the field.

## Not covered

- What an iPhone, and Android's own keyboards, show: to be looked at on a phone.
