# Hadith of the Day

The 40 selections in lib/hadithData.mjs are a fixed reading list. No API, model, free-form search result or local browser data contributes text, source metadata or grading to the daily reading.

## Editorial record

- Collection and grading basis: [Sahih al-Bukhari](https://sunnah.com/bukhari/about). All 40 selections are from its numbered reports. The collection-level label “Sahih” is fixed in lib/hadith.mjs. It is not an independent authentication or a ruling.
- Use the **global reference number** at https://sunnah.com/bukhari:13 (replace 13 with the record ID). The separate book field identifies the numbered internal book. Each reading links to its full context. The source check used individual references and the [Book 78 listing](https://sunnah.com/bukhari/78) for 5986, 6021 and 6064.
- Arabic excerpts were selected from [Hadith API Arabic Bukhari](https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions/ara-bukhari.min.json). The paired [English index](https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions/eng-bukhari.min.json) supplies narrator labels. The [Hadith JSON collection](https://raw.githubusercontent.com/AhmedBaset/hadith-json/main/db/by_book/the_9_books/bukhari.json) was cross-checked by Arabic text and internal book, not by sequential row ID. These digital transcriptions may share sources.
- Only contiguous words from the quoted report are used. Direction marks and enclosing punctuation are omitted. Entries 1, 71, 1283, 2442, 6018, 6064, 6094 and 6465 use selected portions of longer reports or dialogues. Short narrator forms are kept where the source gives only a short name. No reconstructed chains or biographies.
- English renderings of meaning, notes, practical exercises and quiz choices are editorial content. Do not treat them as part of the transmitted wording. Review changes to the Arabic, numbering, narrator and meaning before extending the list. Exclude disputed or unidentified records.
- The rotation starts with Bukhari 13 on local calendar date 2026-12-31 and repeats every 40 days. The archive is calculated retrospectively, not a record of user visits. The previous 39 days plus today cover the complete set. Share fragments identify the reading across dates and time zones.
- The answers key zk:hadith:answers:v1 maps local calendar day numbers to choice indices. Keep the ordering and answer mapping stable or migrate the version. Points and consecutive correct days are derived from answers. No cloud sync.

## Checks

Run node --test tests/*.test.mjs. For browser checks, supply Playwright with Chromium and set ZK_BASE to a running site origin, then run node tests/hadith.browser.mjs. The suite uses isolated browser contexts, never signed-in accounts.

Recheck source excerpts separately with node tests/hadith.sources.mjs followed by the paths of the Arabic, English and cross-check JSON files listed above, in that order. This is an editorial audit, never a build or runtime download.
