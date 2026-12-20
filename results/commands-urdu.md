# Command eval (2026-12-20 07:05 UTC)

**18/20 passed** · avg latency 916 ms · roman: 14/16 · ur: 4/4

| id | lang | command | expected | actual | result | ms | tokens |
|----|------|---------|----------|--------|--------|----|--------|
| U1 | roman | ek salon ki website banao | `create_site` | create_site{"name":"Elegant Salon","theme":{"primary":"#D946EF","secondary":"#F5D0FE","background":"#… | PASS | 2666 | 5330 |
| U2 | roman | background halka gulabi kar do | `set_theme{background=light, background=hue:pink}` | set_theme{"background":"#FCE7F3"} | PASS | 897 | 4017 |
| U3 | roman | contact wala hissa hata do | `remove_section(sec_contact01)` | remove_section(sec_contact01) | PASS | 509 | 3897 |
| U4 | roman | menu mein teen cheezein aur daalo | `add_list_item(sec_menu01)*3 \|\| update_section_props(sec_menu01){items#=9}` | add_list_item(sec_menu01){"listKey":"items","value":{"description":"Moist muffin packed with fresh blueberries and …; add_list_item(sec_menu01){"listKey":"items","value":{"description":"Tangy lemon curd in a buttery crust, topped wit… | FAIL (no alternative matched) | 2590 | 8241 |
| U5 | roman | logo thora bara karo | `update_section_props(sec_nav01){logoSize=lg}` | update_section_props(sec_nav01){"props":{"logoSize":"lg"}} | PASS | 824 | 3952 |
| U6 | roman | heading ko "Taaza Mithai" kar do | `update_section_props(sec_hero01){heading=~Taaza Mithai}` | update_section_props(sec_hero01){"props":{"heading":"Taaza Mithai"}} | PASS | 711 | 4001 |
| U7 | roman | menu ko ek qadam upar karo | `move_section(sec_menu01){direction=up}` | move_section(sec_menu01){"direction":"up"} | PASS | 870 | 3919 |
| U8 | roman | gallery ka hissa add karo | `add_section{type=gallery}` | add_section{"type":"gallery","props":{"images":[{"alt":"Delicious cake","url":"https://picsum.photos/… | PASS | 1047 | 4170 |
| U9 | roman | font badal kar playfair kar do | `set_theme{font=playfair}` | set_theme{"font":"playfair"} | PASS | 449 | 3883 |
| U10 | roman | wapas karo | `undo` | ERROR 504: Could not reach the AI service. | FAIL (error) | 183 |  |
| U11 | roman | button ka text "Abhi order karein" kar do | `update_section_props(sec_hero01){buttonText=~order karein}` | update_section_props(sec_hero01){"props":{"buttonText":"Abhi order karein"}} | PASS | 343 | 3944 |
| U12 | roman | testimonials wala hissa chhupa do | `set_section_hidden(sec_testi01){hidden=true}` | set_section_hidden(sec_testi01){"hidden":true} | PASS | 268 | 3899 |
| U13 | roman | hero ki picture hata do please | `update_section_props(sec_hero01){imageUrl=null}` | update_section_props(sec_hero01){"props":{"imageUrl":null}} | PASS | 398 | 3958 |
| U14 | ur | ہیڈنگ کو بڑا کرو | `update_section_props(sec_hero01){headingSize=2xl}` | update_section_props(sec_hero01){"props":{"headingSize":"2xl"}} | PASS | 529 | 4045 |
| U15 | ur | رنگ نیلا کر دو | `set_theme{primary=hue:blue}` | set_theme{"primary":"#1E3A8A"} | PASS | 406 | 3968 |
| U16 | ur | رابطہ والا حصہ ہٹا دو | `remove_section(sec_contact01)` | remove_section(sec_contact01) | PASS | 646 | 3909 |
| U17 | ur | ایک ریسٹورنٹ کی ویب سائٹ بناؤ | `create_site` | create_site{"name":"Spice Route Restaurant","theme":{"primary":"#C2410C","secondary":"#FDE68A","backg… | PASS | 2784 | 5454 |
| U18 | roman | ek about section add karo | `add_section{type=about, title=urdu, text=urdu}` | add_section{"type":"about","props":{"imageUrl":"https://picsum.photos/seed/bakery/800/600","text":"Su… | PASS | 982 | 4081 |
| U19 | roman | hero ki heading ko behtar likho | `update_section_props(sec_hero01){heading=urdu}` | update_section_props(sec_hero01){"props":{"heading":"ہر صبح تازہ بیکڈ، محبت کے ساتھ"}} | PASS | 936 | 3998 |
| U20 | roman | website ko Urdu mein kar do | `set_site_language{language=ur}` | set_site_language{"language":"ur"} | PASS | 280 | 3881 |

## Re-check after fixes (same day)

- **U10** failed only because one request could not reach Groq (HTTP 504, a network blip); re-run, it passes.
- **U4** ("add three items") showed that gpt-oss on Groq emits one tool call per turn: it added two items (first turn + one follow-up).
  Multi-part commands now get up to 2 follow-up turns (`continueCommand` in lib/agent.ts, stops on `finish`). Re-run, it passes;
  the 58 s latency is mostly waiting out the free tier's 8,000 tokens-per-minute limit between the three calls.

| id | lang | command | expected | actual | result | ms | tokens |
|----|------|---------|----------|--------|--------|----|--------|
| U4 | roman | menu mein teen cheezein aur daalo | `add_list_item(sec_menu01)*3 \|\| update_section_props(sec_menu01){items#=9}` | add_list_item(sec_menu01){"listKey":"items","value":{"description":"Tangy lemon curd in a buttery crust, topped wit…; add_list_item(sec_menu01){"listKey":"items","value":{"description":"Moist muffin bursting with fresh blueberries an…; add_list_item(sec_menu01){"listKey":"items","value":{"description":"Choux pastry filled with rich chocolate cream, … | PASS | 58513 | 12568 |
| U10 | roman | wapas karo | `undo` | undo | PASS | 601 | 3895 |

**After fixes: 20/20** for this set (18/20 in the full run above; the 18 passing commands were not re-run, to save the 100 requests/day budget).
