---
type: Reference
title: "The typeface a phone shows a web page in, and the one a browser test gets"
description: How Chrome for Android and WebKit resolve system-ui, which typeface that is on stock Android, on Galaxy phones and on an iPhone, which one Chromium on GitHub's runner and WebKit in Playwright's image draw with, how wide each is beside Roboto, which may be installed for a test, how one typeface is given to both browsers, and how other projects test for Apple's devices.
subject_version: "Chromium 161.0.8219.4 with its Skia at 037779d2; AOSP frameworks/base android12 to android17 release branches; Galaxy firmware of Android 13 to 16, and One UI 9.0 on a Galaxy S25; iOS 26.5 in a simulator; Playwright 1.66.1 and its image v1.66.1-noble; GitHub's Ubuntu 26.04 and macOS 26 runner images (2 January 2027)"
valid_for: "Android 12 to 17; One UI 5.1 to 9.0; iOS 26; Playwright 1.66.x; runner images ubuntu-26.04 and macos-26"
generated:
  by: process:researching-references
  at: 2027-01-02T13:30:00+01:00
verified:
  - by: process:researching-references
    at: 2027-01-02T13:32:57+01:00
stale_after: 2027-07-02T00:00:00+00:00
status: stable
sources:
  - id: chromium-android-font
    title: Chromium 161.0.8219.4, font_cache_android.cc, DefaultFontFamily()
    resource: https://chromium.googlesource.com/chromium/src/+/refs/tags/161.0.8219.4/third_party/blink/renderer/platform/fonts/android/font_cache_android.cc
    accessed: 2027-01-02
  - id: chromium-font-cache
    title: Chromium 161.0.8219.4, font_cache.cc, GetFontPlatformData() and SystemFontPlatformData()
    resource: https://chromium.googlesource.com/chromium/src/+/refs/tags/161.0.8219.4/third_party/blink/renderer/platform/fonts/font_cache.cc
    accessed: 2027-01-02
  - id: chromium-font-utils
    title: Chromium 161.0.8219.4, skia/ext/font_utils.cc, fontmgr_factory()
    resource: https://chromium.googlesource.com/chromium/src/+/refs/tags/161.0.8219.4/skia/ext/font_utils.cc
    accessed: 2027-01-02
  - id: skia-android-fonts
    title: Skia 037779d2, SkFontMgr_android.cpp
    resource: https://skia.googlesource.com/skia/+/037779d26b1493b065e188fd09b253aa5c5cfa93/src/ports/SkFontMgr_android.cpp
    accessed: 2027-01-02
  - id: skia-android-parser
    title: Skia 037779d2, SkFontMgr_android_parser.cpp
    resource: https://skia.googlesource.com/skia/+/037779d26b1493b065e188fd09b253aa5c5cfa93/src/ports/SkFontMgr_android_parser.cpp
    accessed: 2027-01-02
  - id: aosp-fonts
    title: AOSP frameworks/base, data/fonts/fonts.xml, read on the release branches of Android 12 to 17 and on main
    resource: https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/data/fonts/fonts.xml
    accessed: 2027-01-02
  - id: aosp-roboto
    title: AOSP external/roboto-fonts, NOTICE
    resource: https://android.googlesource.com/platform/external/roboto-fonts/+/refs/heads/main/NOTICE
    accessed: 2027-01-02
  - id: galaxy-a55
    title: "Galaxy A55, Android 16, One UI 8.0, build A556EXXSDCZB5, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/RandomPush/samsung_a55x_dump/blob/609a8ec6ec3b9c8bb1e4a13199272269725f4fe2/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: galaxy-a54
    title: "Galaxy A54, Android 15, One UI 7.0, build A546EXXSFDYH1, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/RandomPush/samsung_a54x_dump/blob/a205e1ffdd8f483b30fc8100bd9eb13944462e62/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: galaxy-a12s
    title: "Galaxy A12s, Android 13, One UI 5.1, build A127MUBSEDXJ2, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/Firmware-Dumper/samsung_a12s_dump/blob/28fc2dcc958e8ad83b2f34a78fe5129d867ae698/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: samsung-internet
    title: "Samsung Internet for Android, release notes, 14.0.1.62"
    resource: https://developer.samsung.com/browser/release-note/android-release-note.html
    accessed: 2027-01-02
  - id: pixel-9
    title: "Pixel 9 Pro, Android 16, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/gm-stuffs/google_caiman_dump/blob/b708779d6a8e250267332b77e220266eeb5291cf/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: oneplus-13
    title: "OnePlus 13, OxygenOS 16, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/Klozz/oneplus_op5d55l1_dump/blob/f0bec6946cb465205187651817a341df31822203/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: motorola-g56
    title: "Motorola moto g56, Android 16, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/el-vertedero/motorola_bogota_dump/blob/60ce3ee3a959665e3dfc4474f8ff46f8f1cf115c/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: sony-xperia
    title: "Sony XQ-FE54, Android 16, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/wkcw-dump/sony_xq-fe_dump/blob/002902aa4cef72ccbb643e193737234914a55e77/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: fairphone-6
    title: "Fairphone (Gen. 6), fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/gm-stuffs/fairphone_fp6_dump/blob/95dc365e0b3b50538e2f7793638e55234f21a5b7/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: xiaomi-fonts
    title: "Poco, HyperOS 2, build OS2.0.204.0.VOMEUXM, miui_fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/X-Ryl669/poco_miro_dump/blob/8d8089b7fd111a04cec9e3d7b5432318a41769b7/system_ext/etc/miui_fonts.xml
    accessed: 2027-01-02
  - id: xiaomi-init
    title: "the same Poco, init.miui.ext.rc, lines 243 to 256, as unpacked and published by a third party"
    resource: https://github.com/X-Ryl669/poco_miro_dump/blob/8d8089b7fd111a04cec9e3d7b5432318a41769b7/system_ext/etc/init/init.miui.ext.rc
    accessed: 2027-01-02
  - id: honor-8
    title: "Honor, MagicOS 8.0, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/RandomPush/honor_hnbrc-m1_dump/blob/1c5364c5ccd04f7b745acb0e0c58fbaf40b300a8/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: huawei-harmony
    title: "Huawei, a HarmonyOS build, fonts.xml, as unpacked and published by a third party"
    resource: https://github.com/RandomPush/huawei_ohosqssi_dump/blob/4c147d2b0783dc5026f5c2dbd4084c355934d7fa/system/system/etc/fonts.xml
    accessed: 2027-01-02
  - id: hig-tracking
    title: "Apple Human Interface Guidelines, Typography, tracking values of SF Pro"
    resource: https://developer.apple.com/design/human-interface-guidelines/typography
    accessed: 2027-01-02
  - id: sf-licence
    title: "Apple, License agreement for the Apple SF Pro font, EA1761 of 20 May 2021, the License.rtf inside the download SF-Pro.dmg"
    resource: https://devimages-cdn.apple.com/design/resources/download/SF-Pro.dmg
    accessed: 2027-01-02
  - id: expo-roboto
    title: "@expo-google-fonts/roboto 0.4.3, package contents and LICENSE_FONT"
    resource: https://www.npmjs.com/package/@expo-google-fonts/roboto/v/0.4.3
    accessed: 2027-01-02
  - id: pw-deps
    title: Playwright 1.66.1, nativeDeps.ts, the packages it installs per system
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright-core/src/server/registry/nativeDeps.ts
    accessed: 2027-01-02
  - id: runner-ubuntu
    title: GitHub's runner image Ubuntu 26.04, 20261220.41.1, list of installed software
    resource: https://github.com/actions/runner-images/blob/3d8475659fdb1dd8d916b36210cc758e3907ef73/images/ubuntu/Ubuntu2604-Readme.md
    accessed: 2027-01-02
  - id: runner-macos
    title: GitHub's runner image macOS 26 (arm64), 20261215.0569.1, list of installed software
    resource: https://github.com/actions/runner-images/blob/3d8475659fdb1dd8d916b36210cc758e3907ef73/images/macos/macos-26-arm64-Readme.md
    accessed: 2027-01-02
  - id: gh-runners
    title: GitHub Docs, GitHub-hosted runners
    resource: https://docs.github.com/en/actions/reference/runners/github-hosted-runners
    accessed: 2027-01-02
  - id: pw-browsers
    title: "Playwright 1.66.1, documentation, Browsers, WebKit"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/browsers.md
    accessed: 2027-01-02
  - id: gh-limits
    title: "GitHub Docs, Actions limits, job concurrency"
    resource: https://docs.github.com/en/actions/reference/limits
    accessed: 2027-01-02
  - id: ci-sveltekit
    title: "SvelteKit, ci.yml"
    resource: https://github.com/sveltejs/kit/blob/dd672cba7f8cba5b2ae944a06e827ec5ecc180e4/.github/workflows/ci.yml
    accessed: 2027-01-02
  - id: ci-lexical
    title: "Lexical, call-e2e-all-tests.yml"
    resource: https://github.com/facebook/lexical/blob/37b286584cf8f9df3be50c4559c30638e6d2e457/.github/workflows/call-e2e-all-tests.yml
    accessed: 2027-01-02
  - id: ci-leaflet
    title: "Leaflet, main.yml"
    resource: https://github.com/Leaflet/Leaflet/blob/efe983e5f6d40a0215e811da6cf3829199c519e9/.github/workflows/main.yml
    accessed: 2027-01-02
  - id: ci-ariakit
    title: "Ariakit, main.yml"
    resource: https://github.com/ariakit/ariakit/blob/8128fb9c0df5e320d94bd5abffbfd861c5cd1c97/.github/workflows/main.yml
    accessed: 2027-01-02
  - id: ci-phanpy
    title: "Phanpy, playwright.yml"
    resource: https://github.com/cheeaun/phanpy/blob/dd70dc08e7bbd984d3ab45ff7a7dd3e5d6be38f6/.github/workflows/playwright.yml
    accessed: 2027-01-02
  - id: ci-element
    title: "Element Web, build-and-test.yaml"
    resource: https://github.com/element-hq/element-web/blob/a54100448e47af8fac256523e7b0b3d76e5a68f5/.github/workflows/build-and-test.yaml
    accessed: 2027-01-02
  - id: ci-ionic
    title: "Ionic Framework, core/Dockerfile"
    resource: https://github.com/ionic-team/ionic-framework/blob/8307885cd9d6e8c8062f4fc482adc449f3fadae5/core/Dockerfile
    accessed: 2027-01-02
  - id: ci-ionic-config
    title: "Ionic Framework, core/playwright.config.ts"
    resource: https://github.com/ionic-team/ionic-framework/blob/8307885cd9d6e8c8062f4fc482adc449f3fadae5/core/playwright.config.ts
    accessed: 2027-01-02
  - id: ci-tldraw
    title: "tldraw, e2e-device.yml"
    resource: https://github.com/tldraw/tldraw/blob/4ef85f2787670b6eaaf5e4f94786dac1bac9bd93/.github/workflows/e2e-device.yml
    accessed: 2027-01-02
  - id: ci-jquery
    title: "jQuery, browserstack.yml"
    resource: https://github.com/jquery/jquery/blob/1bb74a971d615351d3b9af62ef8a0f0e4b1a6286/.github/workflows/browserstack.yml
    accessed: 2027-01-02
  - id: ci-ghost
    title: "Ghost, ci.yml, Install Koenig editor test fonts"
    resource: https://github.com/TryGhost/Ghost/blob/97de5d4c2ff5a0d3d849f39dc023d153007363c3/.github/workflows/ci.yml
    accessed: 2027-01-02
---

# The typeface a phone shows a web page in, and the one a browser test gets

The client ships no typeface and asks for the device's own, `system-ui` ([The look](../look.md)). This page says which one that is on a phone, which one a browser test gets in its place, and how a test can be given the phone's. That `system-ui` is the right thing to ask for is in [looking at home on iPhone, Android and tablets](cross-platform-look.md). How WebKit is run in Playwright's image is in [checking the quality floor](quality-floor-checks.md).

## Scope

- Covers: what `system-ui` resolves to in Chromium on Android and on Linux and in Playwright's WebKit, the makers' settings as far as their firmware could be read, the widths, the licences, how fontconfig hands one typeface to both browsers, and how a handful of open-source projects test for Apple's devices.
- Does not cover: which fonts a phone falls back to for other scripts, symbols and emoji; desktop browsers; whether the client should ship a typeface (decision 0008 says that it does not).
- Depended on by: `client/src/lib/theme/theme.css` (`--m3-font`), `client/playwright.config.ts` and `client/e2e/fonts.conf`, and the browser tests that measure layout (`client/e2e/`).

A firmware file here was unpacked and published by a third party: the content is the maker's, the hosting is not. "Width" is the sum over six of the client's texts at 14 and 16 px in weight 400 and at 14 px in weight 500, with Roboto set to 100. It was measured in Chromium 161 as a Pixel 7, unless a claim names another browser.

## Claims

### What system-ui is on Android

- Chromium answers `system-ui` with its system font family. [source: chromium-font-cache] On Android that is the font manager's default typeface, "'sans-serif' if exists, or the first entry in fonts.xml". [source: chromium-android-font]
- That font manager is Skia's, which reads `/system/etc/fonts.xml` itself. [source: chromium-font-utils] [source: skia-android-parser] It then adds the families of `/product/etc/fonts_customization.xml`. [source: skia-android-parser] It takes the first family named `sans-serif` as its default. [source: skia-android-fonts] That is the one of `fonts.xml`: five of the firmware builds below have the second file, and none names `sans-serif` in it. [observed: the file in the same dumps, 2027-01-02] So a maker's typeface reaches a page only if `sans-serif` in `fonts.xml` leads to it. One that only the maker's own interface asks for, by another name, does not.
- A way past that file, Android's NDK font API, is in Chromium 161 behind a feature that is off by default. [source: chromium-font-utils] This page needs another look once it is on.
- On stock Android `sans-serif` is `Roboto-Regular.ttf` in every release from 12 to 17. [source: aosp-fonts]

### What the makers ship

- **Samsung: Roboto.** `sans-serif` is `Roboto-Regular.ttf` in One UI 5.1, 7.0 and 8.0. [source: galaxy-a12s] [source: galaxy-a54] [source: galaxy-a55] Samsung's own typeface is a family apart, `sec`. [source: galaxy-a54]
- On a Galaxy S25 with One UI 9.0 and every setting at its default, whose interface is in SamsungOne by its owner's account, Chrome 159 draws `system-ui` in Roboto: all eighteen widths are those of Roboto to within 0.01 px. [observed: a page that measures the six texts, opened on the phone, 2027-01-02]
- Samsung Internet has had "Apply device font settings to web pages (in Labs)" since 14.0.1.62. [source: samsung-internet] With it a page can be drawn in the font chosen on the phone. That it is off by default: [unverified]; a look at the browser's settings would settle it.
- **Google Pixel, OnePlus, Motorola, Sony and Fairphone: Roboto,** in the one firmware of each that was read. [source: pixel-9] [source: oneplus-13] [source: motorola-g56] [source: sony-xperia] [source: fairphone-6]
- **Xiaomi: Roboto, unless a theme brings a font.** `sans-serif` names `MiSansVF_Overlay.ttf` [source: xiaomi-fonts], a link to a file that the phone fills at start [observed: the links in the same dump] with `/system/fonts/Roboto-Regular.ttf`, and then with a theme's font if there is one. [source: xiaomi-init] It asks for 330 on the weight axis where a page asks for 400. [source: xiaomi-fonts] Whether Chrome follows that, which would make the letters lighter: [unverified]; a phone would show it.
- **Honor and Huawei can differ.** One build of MagicOS 8.0 has HONOR Sans as `sans-serif`, and one of HarmonyOS has HarmonyOS Sans. [source: honor-8] [source: huawei-harmony] Whether the phones they sell in Europe do: [unverified].
- Not settled: vivo, OPPO's and realme's own systems beyond what OnePlus shows, and Nothing.

### San Francisco, on an iPhone

- "SF Pro is the system font in iOS and iPadOS." [source: hig-tracking]
- **It is wider than Roboto:** 104.1, each of the eighteen widths between 100.7 and 106.4. At 14 px that is 104.4, at 16 px 102.4, and at 14 px in medium 105.7. [observed: the same page in Safari 26.5 on a simulated iPhone 17 Pro with iOS 26.5, [run 53291010582](https://github.com/pvliesdonk/whatshisname/actions/runs/53291010582), attempt 3, 2027-01-02] No real iPhone was measured. The widths in px, of (1) "1 member, no user linked: nobody can open it", (2) "With a checkbox · 2 of 3", (3) "It is in the journal. You changed your text since, and that is not saved.", (4) "Lore & rumours of the North", (5) "An earlier try did arrive" and (6) "Campaigns":

  | | 1 | 2 | 3 | 4 | 5 | 6 |
  |---|---|---|---|---|---|---|
  | 14 px, 400 | 292.16 | 156.17 | 446.19 | 181.36 | 147.03 | 72.34 |
  | 16 px, 400 | 327.70 | 175.11 | 499.66 | 203.47 | 164.52 | 81.41 |
  | 14 px, 500 | 298.08 | 158.89 | 456.03 | 185.03 | 150.86 | 74.03 |

- Playwright's WebKit on GitHub's `macos-26` gives the same eighteen widths, so there `system-ui` is San Francisco too. [observed: the same run]
- Both include Apple's tracking, which sets letters closer together as text grows to 17 pt: 0 at 12 pt, -11 thousandths of an em at 14 pt, -20 at 16 pt. [source: hig-tracking] In Apple's own font file, without it, the texts are 107.3; with it, 104.0. [observed: the texts shaped with HarfBuzz in SF Pro 22.3d1e4, 2027-01-02]
- **Its licence keeps it out of CI on Linux.** It may be used "solely for creating mock-ups of user interfaces to be used in software products running on" Apple's systems, and "only if you are a registered Apple Developer". It may not be made available "over a network where it could be run or used by multiple computers at the same time". [source: sf-licence] The figures without tracking come from one measurement of Apple's file, which is not in this repository. A Mac has the typeface already.

### What a browser test draws in

- On Linux both engines draw `system-ui` in fontconfig's default sans-serif, so a test gets what the machine has. A rule for the family `system-ui` has no effect; one for `sans-serif` and `sans` has. [observed: two rules that differ, in both engines, 2027-01-02] `fc-match system-ui` asks for a family `system`, because fontconfig reads what follows a hyphen as a size; the question is `fc-match 'system\-ui'`. [observed: `fc-pattern system-ui`]
- **Chromium on GitHub's runner: DejaVu Sans, by its failures.** The five failures of #580, #625 and #923 come back in DejaVu Sans, at the commits where they turned `main` red, and in neither Noto Sans nor Roboto. [observed: those tests at b801d3d, 44207f3 and 37207957 with fontconfig given one family at a time, 2027-01-02] The image's list of software names no text font, only `fonts-noto-color-emoji`. [source: runner-ubuntu]
- **WebKit in Playwright's image: WenQuanYi Zen Hei,** a Chinese typeface, also for Roboto, Noto Sans and `sans-serif`, none of which the image has. [observed: `fc-match 'system\-ui'` in `v1.66.1-noble`, and the widths of three texts in WebKit, equal to that family's and to no other installed one's] It comes with `fonts-wqy-zenhei`, one of the packages Playwright installs on Ubuntu. [source: pw-deps]
- Without a rule for `sans-serif` ([below](#giving-a-test-the-phones-typeface)), Playwright's WebKit draws `system-ui` in the regular face at every weight. With the rule, or asked for Roboto by name or through the client's list, it takes the medium one, as Chromium does. [observed: one text at 14 px in both weights, 2027-01-02]

### How wide each is

| Typeface | Width | Any one text | Where |
|---|---|---|---|
| WenQuanYi Zen Hei (in WebKit) | 99.4 | 96.0 to 100.6 | Playwright's image |
| Roboto | 100 | | Android, and the Galaxy S25 |
| Liberation Sans | 100.3 | 98.9 to 101.2 | installed in Playwright's image |
| Google Sans Flex | 101.6 | 100.1 to 104.5 | not what `sans-serif` is on the Pixel that was read |
| San Francisco | 104.1 | 100.7 to 106.4 | an iPhone (Safari in a simulator) |
| Noto Sans | 107.0 | 104.3 to 109.2 | the developer's machine |
| Inter | 107.3 | 105.4 to 109.0 | a cloud agent session (#792) |
| DejaVu Sans | 114.4 | 110.7 to 117.1 | GitHub's runner |

[observed: the six texts, each family but San Francisco given alone through fontconfig, 2027-01-02]

- **So what fits in Roboto can still be too tight on an iPhone.** Noto Sans is on average 2.8 % wider than San Francisco, and at worst 1 % narrower, in "With a checkbox · 2 of 3" at 14 px. Inter is at least 0.9 % wider in each text. [observed: the same widths]
- In weight 400 and in the same Roboto, Chromium and WebKit give the same widths to the hundredth of a pixel. [observed: the same texts]
- Two browser tests imitate a wide font. Over Roboto, `letter-spacing: 0.09em` (`mention-field.spec.ts`) makes text 21 % wider and `word-spacing: 0.4em` (`page.spec.ts`) 18 %: both on average more than DejaVu Sans, the widest typeface here. `word-spacing` does nothing to a text of one word. [observed: four texts at 14 px in Chromium]

### Giving a test the phone's typeface

- Roboto is under the SIL Open Font License 1.1 as Google Fonts has it. [source: expo-roboto] Android's own copy comes with the Apache License 2.0. [source: aosp-roboto] Noto Sans and Inter are under the Open Font License too. [observed: `LICENSE_FONT` in `@expo-google-fonts/noto-sans` 0.4.2 and `inter` 0.4.3] Each may be installed on a runner and kept in a repository.
- `@expo-google-fonts/roboto` 0.4.3 has it as one TTF file per weight. [source: expo-roboto] In Chromium its widths are those of Android's own file. [observed: the six texts]
- **One file of settings gives it to both browsers.** With `FONTCONFIG_FILE` naming a `fonts.conf` that lists one folder, by a path relative to itself (`<dir prefix="relative">`), and makes its family the preferred `sans-serif`, `system-ui` is Roboto in Chromium on the machine and in WebKit in Playwright's image, where the variable is passed to the container and the file mounted beside `node_modules`. [observed: the widths in both, 2027-01-02] The page under test does not change.
- **Without that rule for `sans-serif` a text has no height of its own in WebKit.** It sets `system-ui` at the right widths and the line keeps its height, but the box of the text itself, what `getBoundingClientRect()` gives for an inline element, is 0 px high. The page looks normal; the tests that measure a text fail, over 200 of them in a first run in Inter, for no fault of the client. The client's list escapes it only where Roboto or Noto Sans, which it names, is installed. Chromium does not need the rule. [observed: the height of one text and of its line in Roboto, Noto Sans and Inter, with and without the rule, 2027-01-02]
- An `@font-face` named `system-ui`, put into the page by the test, does nothing for the unquoted keyword that the client uses; only the quoted name takes it. [observed: Chromium 161]
- All of the browser tests of `main` at 231a2ad0, in one typeface at a time: [observed: three parts side by side for each engine, Noto Sans and Inter with the rule for `sans-serif`, Roboto without it, 2027-01-02]

| Typeface | Chromium | WebKit |
|---|---|---|
| Roboto | 1624 passed | 1600 passed, 6 failed |
| Noto Sans | 1624 passed | 1604 passed, 2 failed |
| Inter | 1623 passed, 1 failed | 1598 passed, 8 failed |

- The six in Roboto are one test in `mention-field.spec.ts` (line 464), of the dashed line under an entity still to be made. In Roboto WebKit draws that line just under the strip that the test compares; with a strip 4 px taller the test sees it on every line. [observed: the strips measured in Roboto, Noto Sans and the image's font] With the rule for `sans-serif` they fail the same way. [observed: that test again]
- The two in Noto Sans fail in Inter too, and pass in Roboto. `top-bar.spec.ts:80` wants a menu's item wholly in sight, and 99.8 % of it is. `roster.spec.ts:872` is to tap twice on one spot, and stops before the second tap, because another user's row lies there than the test expects. [observed: the messages of the failed tests] Neither was looked into further.
- In San Francisco, in the trial on a Mac described below, the six of `mention-field.spec.ts` and `roster.spec.ts:872` fail with the same messages. [observed: [run 53291010582](https://github.com/pvliesdonk/whatshisname/actions/runs/53291010582), attempt 1] So neither comes only from a stand-in.
- The other seven in Inter are those of #792.

### How other projects test for Apple's devices

A handful of open-source projects, chosen by hand on 2 January 2027; what each does is read from its workflow file, why is mostly not written there.

- **WebKit on a Mac runner** is what Playwright advises: Linux "is usually the most affordable option, for the closest-to-Safari experience you should run WebKit on mac, for example if you do video playback". [source: pw-browsers] SvelteKit, Lexical, Leaflet, Ariakit and Phanpy run Playwright's WebKit on `macos-latest` and Chromium on Ubuntu; Phanpy tests in WebKit alone. [source: ci-sveltekit] [source: ci-lexical] [source: ci-leaflet] [source: ci-ariakit] [source: ci-phanpy] In one run each, the Mac job of Leaflet, Ariakit and Phanpy waited 3 to 6 seconds for a runner. [observed: runs 53258808689, 53295347737 and 53122156554 in GitHub's API]
- **WebKit on Linux,** as here: Element Web on Ubuntu, on a schedule or when a pull request has a label [source: ci-element], and Ionic in Playwright's image [source: ci-ionic], as "Mobile Safari". [source: ci-ionic-config]
- **Safari in an iPhone simulator:** tldraw, with Appium on `macos-26`, for what a finger does. It runs on request: "slower and a bit flaky by nature, so it is NOT part of the per-PR checks". [source: ci-tldraw]
- **iPhones on BrowserStack:** jQuery, with iOS 18, 26 and 27, after a push, with an account's key as a secret. [source: ci-jquery]
- **A font given to the tests:** Ghost installs Microsoft's core fonts on the runner for its editor's tests. [source: ci-ghost]
- **This client's tests do not pass on a Mac as they stand.** Of 1,218 tests for the iPhone at 231a2ad0, three quarters of the suite, 760 failed on GitHub's `macos-26`. 668 of them are the check of the keyboard focus: there Tab passes over buttons, links and radio buttons. No check of touch targets, field sizes or contrast failed. [observed: a trial run with Playwright's WebKit, [run 53291010582](https://github.com/pvliesdonk/whatshisname/actions/runs/53291010582), attempt 1, 2027-01-02]
- GitHub's macOS 26 runner has Safari 27.2 and simulators of iOS 26.2 to 26.5. [source: runner-macos] Standard runners are "free and unlimited on public repositories" [source: gh-runners], with five macOS jobs at a time on the Free, Pro and Team plans. [source: gh-limits]
- In that run a quarter of the suite took 29 to 40 minutes, with one worker, which is what Playwright chose, and with most tests failing. Its jobs waited 5 to 10 minutes for a runner, and two of the five were dropped after 15: "The job was not acquired by Runner of type hosted even after multiple attempts". GitHub adds: "Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times." In a second attempt, 46 minutes later, two jobs started within 4 seconds. [observed: the same run, attempts 1 and 2]
- None of the files read installs San Francisco. [observed: the files above]

## Where this project departs from the subject

- The browser tests run in Noto Sans, which no phone here was found to use, in both browsers and on every Linux machine: `client/e2e/fonts.conf` ([testing](../testing.md), issue #928). Before that they ran in what the machine had, which is what "in the tests", "the developer's machine" and "GitHub's runner" stand for on this page.

## Not covered

- A real iPhone: San Francisco was measured in a simulator.
- A font or a bolder text that the user chose on the phone, and whether it reaches Chrome.
- SamsungOne, One UI Sans and MiSans were not measured.
- How high each typeface's lines are: only widths were compared.
