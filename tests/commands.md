# BolSite test commands

Every command runs against the sample bakery site (`lib/sample-site.ts`). Section ids:
`sec_nav01` navbar (logoSize md) · `sec_hero01` hero (headingSize xl) · `sec_menu01` menu (6 items) ·
`sec_testi01` testimonials · `sec_contact01` contact · `sec_footer01` footer. Theme background `#FFF7FA`.

Format (parsed by `lib/eval/commands.ts`):

- **context**: `last=<sectionId>` is the last edited section (for "it" / "isko"); `site=urdu` sets the site language.
- **expected**: op patterns separated by `;` (all must appear, any order, extra ops allowed). `||` separates whole alternatives.
  `op(sectionId){key=value}*N` (`*N` = at least N matching operations). Values: `*` any, `~text` contains, `hue:blue`, `dark`/`light`, `darker`/`lighter` (than the starting theme), `urdu` (written in Urdu script), `null` (field removed), `key#=4` array length; anything else is an exact match.

Run live (calls Groq, 20 s apart; a full run uses most of the free tier's daily tokens):
`npm run dev` in one terminal, then `npm run eval:agent` (set `EVAL_URL` if the server is not on http://localhost:3000). Filter with `EVAL_IDS=E1,E2` or `EVAL_LANG=roman`.
Results are added to `results/eval.csv` and summarised in `results/eval-summary.md` (`npm run eval:report` rebuilds the summary without calling Groq).

## Week 4: English and Roman Urdu (15)

| id | lang | command | context | expected |
|----|------|---------|---------|----------|
| E1 | en | make the heading say Fresh Bakes | | `update_section_props(sec_hero01){heading=Fresh Bakes}` |
| E2 | en | make the logo bigger | | `update_section_props(sec_nav01){logoSize=lg}` |
| E3 | en | make it bigger | last=sec_nav01 | `update_section_props(sec_nav01){logoSize=lg}` |
| E4 | en | make the heading a bit smaller | | `update_section_props(sec_hero01){headingSize=lg}` |
| E5 | en | add a gallery section | | `add_section{type=gallery}` |
| E6 | en | change the theme to dark blue | | `set_theme{primary=hue:blue}` |
| E7 | en | remove the testimonials | | `remove_section(sec_testi01)` |
| E8 | en | add a menu with 4 cakes and make the whole site darker | | `add_section{type=menu, items#=4}; set_theme{background=darker}` |
| E9 | en | move the contact section up | | `move_section(sec_contact01){direction=up}` |
| E10 | en | undo | | `undo` |
| E11 | en | change the colour | | `ask_clarification` |
| R1 | roman | heading ko bara karo | | `update_section_props(sec_hero01){headingSize=2xl}` |
| R2 | roman | rang neela kar do | | `set_theme{primary=hue:blue}` |
| R3 | roman | contact wala hissa hata do | | `remove_section(sec_contact01)` |
| R4 | roman | isko chhota karo | last=sec_nav01 | `update_section_props(sec_nav01){logoSize=sm}` |

## Week 6: Roman Urdu and Urdu (20)

`roman` = Roman Urdu (Urdu in Latin letters, often mixed with English) · `ur` = Urdu script. `site=urdu` rows start from the same bakery
with the site language set to Urdu, so new website text must be written in Urdu script.

| id | lang | command | context | expected |
|----|------|---------|---------|----------|
| U1 | roman | ek salon ki website banao | | `create_site` |
| U2 | roman | background halka gulabi kar do | | `set_theme{background=light, background=hue:pink}` |
| U3 | roman | contact wala hissa hata do | | `remove_section(sec_contact01)` |
| U4 | roman | menu mein teen cheezein aur daalo | | `add_list_item(sec_menu01)*3 \|\| update_section_props(sec_menu01){items#=9}` |
| U5 | roman | logo thora bara karo | | `update_section_props(sec_nav01){logoSize=lg}` |
| U6 | roman | heading ko "Taaza Mithai" kar do | | `update_section_props(sec_hero01){heading=~Taaza Mithai}` |
| U7 | roman | menu ko ek qadam upar karo | | `move_section(sec_menu01){direction=up}` |
| U8 | roman | gallery ka hissa add karo | | `add_section{type=gallery}` |
| U9 | roman | font badal kar playfair kar do | | `set_theme{font=playfair}` |
| U10 | roman | wapas karo | | `undo` |
| U11 | roman | button ka text "Abhi order karein" kar do | | `update_section_props(sec_hero01){buttonText=~order karein}` |
| U12 | roman | testimonials wala hissa chhupa do | | `set_section_hidden(sec_testi01){hidden=true}` |
| U13 | roman | hero ki picture hata do please | | `update_section_props(sec_hero01){imageUrl=null}` |
| U14 | ur | ہیڈنگ کو بڑا کرو | | `update_section_props(sec_hero01){headingSize=2xl}` |
| U15 | ur | رنگ نیلا کر دو | | `set_theme{primary=hue:blue}` |
| U16 | ur | رابطہ والا حصہ ہٹا دو | | `remove_section(sec_contact01)` |
| U17 | ur | ایک ریسٹورنٹ کی ویب سائٹ بناؤ | | `create_site` |
| U18 | roman | ek about section add karo | site=urdu | `add_section{type=about, title=urdu, text=urdu}` |
| U19 | roman | hero ki heading ko behtar likho | site=urdu | `update_section_props(sec_hero01){heading=urdu}` |
| U20 | roman | website ko Urdu mein kar do | | `set_site_language{language=ur}` |
