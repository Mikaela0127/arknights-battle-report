# Competitors and how others are built (checked 2026-12-12)

Sources: GitHub repository and code search (`卫戍协议`, `卫戍 战绩`, `stronghold
protocol arknights`, code `garrison/guide/history-log`), the READMEs below, web search
(nothing beyond wiki pages for "战绩查询" or "人格测试"). Stars and dates as of today;
almost every project is days or weeks old.

## How 一圖流 splits browser and server

Hybrid, read from `Arknights-yituliu/frontend-v2-plus` and the `BackEndV3` file list:

- **Skland Cred method**: the browser signs requests itself (`crypto-js` HMAC-SHA256 +
  MD5 in `src/utils/survey/skland.js`) and calls `zonai.skland.com` directly. The Cred
  never reaches 一圖流's server; this step costs it no compute.
- **Server work**: its own user accounts; storing imported operator data ("我的干员",
  needs a 一圖流 login); aggregate statistics across users (干员大数据); proxying the
  official-token exchange and the QR login (`/survey/hg/cred-token`,
  `/survey/skland/qr/*`), so those credentials do pass through its server.

So a guest-only, browser-only tool needs a server only to serve static files. Accounts,
cross-device sync, leaderboards or aggregate stats are what bring in a backend.

## Tools that read Skland 衛戍協議 records

| Project | Form | What it adds beyond the reference | Licence, ★, push |
|---|---|---|---|
| [gxy12345/arknights-stronghold-protocol](https://github.com/gxy12345/arknights-stronghold-protocol) | Web, browser-only | (the reference) | Apache-2.0, 0, 11-16 |
| [RLayk/StrongholdTracker](https://github.com/RLayk/StrongholdTracker) | Web, English dashboard | New frontend on the reference's client; "prototype" | Apache-2.0, 0, 12-09 |
| [iownmmiku/astrbot_plugin_closure_garrison](https://github.com/iownmmiku/astrbot_plugin_closure_garrison) | QQ bot (AstrBot), image cards | Trophy trend, match calendar, 11 achievements, analysis by 7/30 days (win rate per strategy/alliance/operator, "best" and "worst"), best lineups grouped by main alliance, operator usage, shareable "博士名片" card, group leaderboard / compare / weekly report, new-match highlights, optional LLM one-line comment (daily limit), operator stats from ArknightsGameData | MIT, 2, 12-11 |
| [mumoaurora/astrbot_plugin_weizhu](https://github.com/mumoaurora/astrbot_plugin_weizhu) | QQ bot | Season stats, alliance trends, new-match broadcast | MIT, 1, 11-24 |
| [gxy12345/arknights-plugin](https://github.com/gxy12345/arknights-plugin) | Bot plugin | Origin of the signing and record mapping | —, —, — |
| Code hits for `history-log` | Bots and helpers | `3424280751-lang/astrbot_plugin_arknights`, `Canstie/QQbot`, `LBEILC/StrongholdAssistant`, `Moonfair/ASP_Assistant`, `X12101XX/StrongholdAssistant-Linux` | not checked |

**Closest to our idea**: `closure_garrison`. It already has most "fuller report"
features, but only inside QQ groups (a bot holds everyone's Cred on its server).

## Other 衛戍協議 tools (not record readers)

- Live in-game helpers that read the screen or network, not Skland:
  [Tenkinoko-Hen/prts-stronghold](https://github.com/Tenkinoko-Hen/prts-stronghold)
  (MIT, 13★; PC/Android/web; live "战报" with per-seat leaks, Boss damage, draw odds,
  local archive, long PNG export; Npcap packet capture; optional email accounts for its
  lineup plaza), [bingyunhe/hongxue-stronghold-companion](https://github.com/bingyunhe/hongxue-stronghold-companion)
  (Apache-2.0, 138★), `agtyin-code/arknights-weishu-assistant`, calculators and
  lineup builders (`skaidd/garrison-calculator`, `WakingSeasons/garrison-tool`,
  `xiaozhi309/arkwei`, `luzi6033666/prts-wei` wiki site).
- Fan remakes of the mode (`sganggs/Stronghold-Protocol`, 1975★, and forks): out of
  scope.

## Persona-style evaluation report

- Found **no** tool that turns 衛戍協議 records into a personality-test style result
  (type name, traits, share image). Nearest: `closure_garrison`'s 名片 card,
  achievements and LLM one-liners.
- Skland's own `career.titleTypeCnt` already gives six official style axes
  (資金管理, 補救能力, 領袖挑戰, 盟約理解, 人力調度, 裝備活用); a persona can build on it.
