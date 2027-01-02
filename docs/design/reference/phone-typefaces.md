---
type: Reference
title: "The typeface a phone shows a web page in, and the one a browser test gets"
description: How Chrome for Android and WebKit resolve system-ui, which typeface that is on stock Android, on Galaxy phones and on an iPhone, which one Chromium on GitHub's runner and WebKit in Playwright's image draw with, how wide each is beside Roboto, which may be installed for a test, and how one typeface is given to both browsers.
subject_version: "Chromium 161.0.8219.4 with its Skia at 037779d2; AOSP frameworks/base android12 to android17 release branches; Galaxy firmware of Android 13 to 16, and One UI 9.0 on a Galaxy S25; Playwright 1.66.1 and its image v1.66.1-noble; GitHub's Ubuntu 26.04 and macOS 26 runner images (2 January 2027)"
valid_for: "Android 12 to 17; One UI 5.1 to 9.0; iOS 26; Playwright 1.66.x; runner images ubuntu-26.04 and macos-26"
generated:
  by: process:researching-references
  at: 2027-01-02T12:00:00+01:00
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
    title: AOSP external/roboto-fonts, METADATA and NOTICE
    resource: https://android.googlesource.com/platform/external/roboto-fonts/+/refs/heads/main/METADATA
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
  - id: apple-fonts
    title: "Apple, Fonts for Apple platforms"
    resource: https://developer.apple.com/fonts/
    accessed: 2027-01-02
  - id: hig-tracking
    title: "Apple Human Interface Guidelines, Typography, tracking values of SF Pro"
    resource: https://developer.apple.com/design/human-interface-guidelines/typography
    accessed: 2027-01-02
  - id: capsize
    title: "@capsizecss/metrics 4.5.0, entireMetricsCollection and README (How xWidthAvg is calculated)"
    resource: https://www.npmjs.com/package/@capsizecss/metrics/v/4.5.0
    accessed: 2027-01-02
  - id: sf-licence
    title: Licence agreement for the Apple San Francisco font, as kept in ScanCode's licence database
    resource: https://scancode-licensedb.aboutcode.org/san-francisco-font.LICENSE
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
---

# The typeface a phone shows a web page in, and the one a browser test gets

The client ships no typeface and asks for the device's own, `system-ui` ([The look](../look.md)). This page says which one that is on a phone, which one a browser test gets in its place, and how a test can be given the phone's. That `system-ui` is the right thing to ask for is in [looking at home on iPhone, Android and tablets](cross-platform-look.md). How WebKit is run in Playwright's image is in [checking the quality floor](quality-floor-checks.md).

## Scope

- Covers: what `system-ui` resolves to in Chromium on Android and on Linux and in Playwright's WebKit, the makers' settings as far as their firmware could be read, the widths, the licences, and how fontconfig hands one typeface to both browsers.
- Does not cover: which fonts a phone falls back to for other scripts, symbols and emoji; desktop browsers; whether the client should ship a typeface (decision 0008 says that it does not).
- Depended on by: `client/src/lib/theme/theme.css` (`--m3-font`), `client/playwright.config.ts`, and the browser tests that measure layout (`client/e2e/`).

A firmware file here was unpacked and published by a third party: the content is the maker's, the hosting is not. "Width" is the sum over six of the client's texts at 14 and 16 px in weight 400 and at 14 px in weight 500, measured in Chromium 161 as a Pixel 7, with Roboto set to 100.

## Claims

### What system-ui is on Android

- Chromium answers `system-ui` with its system font family. [source: chromium-font-cache] On Android that is the font manager's default typeface, "'sans-serif' if exists, or the first entry in fonts.xml". [source: chromium-android-font]
- That font manager is Skia's, which reads `/system/etc/fonts.xml` itself. [source: chromium-font-utils] [source: skia-android-parser] It takes the family named `sans-serif` as its default. [source: skia-android-fonts] So a maker's typeface reaches a page only if `sans-serif` in that file leads to it. One that only the maker's own interface asks for, by another name, does not.
- A way past that file, Android's NDK font API, is in Chromium 161 behind a feature that is off by default. [source: chromium-font-utils] This page needs another look once it is on.
- On stock Android `sans-serif` is `Roboto-Regular.ttf` in every release from 12 to 17. [source: aosp-fonts]

### What the makers ship

- **Samsung: Roboto.** `sans-serif` is `Roboto-Regular.ttf` in One UI 5.1, 7.0 and 8.0. [source: galaxy-a12s] [source: galaxy-a54] [source: galaxy-a55] Samsung's own typeface is a family apart, `sec`. [source: galaxy-a54]
- On a Galaxy S25 with One UI 9.0 and every setting at its default, whose interface is in SamsungOne by its owner's account, Chrome 159 draws `system-ui` in Roboto: all eighteen widths are those of Roboto to within 0.01 px. [observed: a page that measures the six texts, opened on the phone, 2027-01-02]
- Samsung Internet has had "Apply device font settings to web pages (in Labs)" since 14.0.1.62. [source: samsung-internet] With it a page can be drawn in the font chosen on the phone. That it is off by default: [unverified]; a look at the browser's settings would settle it.
- **Google Pixel, OnePlus, Motorola, Sony and Fairphone: Roboto,** in the one firmware of each that was read. [source: pixel-9] [source: oneplus-13] [source: motorola-g56] [source: sony-xperia] [source: fairphone-6]
- **Xiaomi: Roboto, unless a theme brings a font.** `sans-serif` names `MiSansVF_Overlay.ttf` [source: xiaomi-fonts], a link to a file that the phone fills at start with `/system/fonts/Roboto-Regular.ttf`, and then with a theme's font if there is one. [source: xiaomi-init] It asks for 330 on the weight axis where a page asks for 400. [source: xiaomi-fonts] Whether Chrome follows that, which would make the letters lighter: [unverified]; a phone would show it.
- **Honor and Huawei can differ.** One build of MagicOS 8.0 has HONOR Sans as `sans-serif`, and one of HarmonyOS has HarmonyOS Sans. [source: honor-8] [source: huawei-harmony] Whether the phones they sell in Europe do: [unverified].
- Not settled: vivo, OPPO's and realme's own systems beyond what OnePlus shows, and Nothing, which has a second list of fonts.

### San Francisco, on an iPhone

- "SF Pro is the system font in iOS and iPadOS." [source: hig-tracking]
- Its letters stand closer together as text gets larger: tracking is 0 at 12 pt, -11 thousandths of an em at 14 pt and -20 at 16 pt. [source: hig-tracking]
- A published average of letter widths, weighted by how often each occurs in English, is 0.4165 em for it and 0.4448 em for Roboto, so 6 % less. [source: capsize] It was taken from the copy in macOS (`.SFNS-Regular`), and for which text size is not said.
- That it is narrower than Roboto on an iPhone, at the sizes of the client: [unverified]. Both claims above point that way. The same page, opened on an iPhone, would settle it.
- Apple offers the font for download "to design interfaces for your apps on Apple platforms". [source: apple-fonts] Its licence, in a copy kept by a third party, allows it "solely for creating mock-ups of user interfaces" for Apple's systems, and not to be embedded in software or copied. [source: sf-licence] A browser test is no mock-up, so it was not downloaded.
- GitHub's macOS 26 runner has Safari 27.2 and simulators of iOS 26.2 to 26.5. [source: runner-macos] Standard runners are "free and unlimited on public repositories". [source: gh-runners] That Playwright's WebKit there draws `system-ui` in San Francisco: [unverified]; one run would settle it.

### What a browser test draws in

- On Linux both engines leave `system-ui` to fontconfig, so a test gets what the machine has.
- **Chromium on GitHub's runner: DejaVu Sans.** The five failures of #580, #625 and #923 come back in DejaVu Sans, at the commits where they turned `main` red, and in neither Noto Sans nor Roboto. [observed: those tests at b801d3d, 44207f3 and 37207957 with fontconfig given one family at a time, 2027-01-02] The image's list of software names no text font, only `fonts-noto-color-emoji`. [source: runner-ubuntu]
- **WebKit in Playwright's image: WenQuanYi Zen Hei,** a Chinese typeface, also for Roboto, Noto Sans and `sans-serif`, none of which the image has. [observed: `fc-match` in `v1.66.1-noble`, and the widths of three texts in WebKit, equal to that family's and to no other installed one's] It comes with `fonts-wqy-zenhei`, one of the packages Playwright installs on Ubuntu. [source: pw-deps]
- Playwright's WebKit draws weight 500 in the regular face, in Roboto too; Chromium takes the medium one. [observed: the six texts at 14 px in both weights] So button and title texts come out about 1 % narrower in it.

### How wide each is

| Typeface | Width | Any one text | Where |
|---|---|---|---|
| WenQuanYi Zen Hei (in WebKit) | 99.4 | 96.0 to 100.6 | WebKit in the tests |
| Roboto | 100 | | Android, and the Galaxy S25 |
| Liberation Sans | 100.3 | 98.9 to 101.2 | installed in Playwright's image |
| Google Sans Flex | 101.6 | 100.1 to 104.5 | not what `sans-serif` is on the Pixel that was read |
| Noto Sans | 107.0 | 104.3 to 109.2 | the developer's machine |
| Inter | 107.3 | 105.4 to 109.0 | a cloud agent session (#792) |
| DejaVu Sans | 114.4 | 110.7 to 117.1 | GitHub's runner |

[observed: the six texts, each family given alone through fontconfig, 2027-01-02]

- In weight 400 and in the same Roboto, Chromium and WebKit give the same widths to the hundredth of a pixel. [observed: the same texts]
- Two browser tests imitate a wide font. Over Roboto, `letter-spacing: 0.09em` (`mention-field.spec.ts`) makes text 21 % wider and `word-spacing: 0.4em` (`page.spec.ts`) 18 %: both more than DejaVu Sans, and wider than any typeface measured here. [observed: four texts at 14 px in Chromium]

### Giving a test the phone's typeface

- Roboto is under the SIL Open Font License 1.1 as Google Fonts has it. [source: expo-roboto] Android's own copy comes with the Apache License 2.0. [source: aosp-roboto] Either may be installed on a runner and kept in a repository.
- `@expo-google-fonts/roboto` 0.4.3 has it as one TTF file per weight. [source: expo-roboto] In Chromium its widths are those of Android's own file. [observed: the six texts]
- **One file of settings gives it to both browsers.** With `FONTCONFIG_FILE` naming a `fonts.conf` that lists one folder, by a path relative to itself (`<dir prefix="relative">`), `system-ui` is Roboto in Chromium on the machine and in WebKit in Playwright's image, where the variable is passed to the container and the file mounted beside `node_modules`. [observed: `fc-match` and the widths in both, 2027-01-02] The page under test does not change.
- An `@font-face` named `system-ui`, put into the page by the test, does nothing for the unquoted keyword that the client uses; only the quoted name takes it. [observed: Chromium 161]
- All of the browser tests of `main` at 231a2ad0, in Roboto: Chromium 1624 passed; WebKit 1600 passed, 6 failed. [observed: three parts side by side for each engine, 2027-01-02] The six are one test in `mention-field.spec.ts`, of the dashed line under an entity still to be made. In Roboto WebKit draws that line just under the strip that the test compares; with a strip 4 px taller the test sees it on every line. [observed: the strips measured in Roboto, Noto Sans and the image's font] The seven tests that fail in Inter (#792) pass.

## Where this project departs from the subject

- The tests run in none of the typefaces that a phone was found to use (issue #925).

## Not covered

- An iPhone: nothing here was measured on one.
- A font or a bolder text that the user chose on the phone, and whether it reaches Chrome.
- SamsungOne, One UI Sans and MiSans were not measured.
