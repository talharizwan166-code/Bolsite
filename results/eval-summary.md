# Command accuracy and latency

Generated from `eval.csv` by `npm run eval:report`. Do not edit by hand.

## First attempt at every command

Each command's first recorded live result, before any fix it led to. This is the fairest accuracy figure.

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| English | 10/11 | 90.9% | 950 ms | 875 ms | 1,410 ms |
| Roman Urdu | 17/20 | 85.0% | 891 ms | 824 ms | 2,590 ms |
| Urdu script | 4/4 | 100.0% | 1,091 ms | 529 ms | 2,784 ms |
| All | 31/35 | 88.6% | 933 ms | 831 ms | 2,666 ms |

## Latest result of every command

The most recent result per command, after fixes. The rules were tuned on these same commands, so this is a regression check, not an estimate for unseen commands.

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| English | 11/11 | 100.0% | 1,287 ms | 1,066 ms | 3,139 ms |
| Roman Urdu | 20/20 | 100.0% | 870 ms | 824 ms | 1,773 ms |
| Urdu script | 4/4 | 100.0% | 1,532 ms | 922 ms | 3,261 ms |
| All | 35/35 | 100.0% | 1,077 ms | 897 ms | 3,139 ms |

## Every run

### 2026-12-20 week 4 full run

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| English | 10/11 | 90.9% | 950 ms | 875 ms | 1,410 ms |
| Roman Urdu | 3/4 | 75.0% | 968 ms | 947 ms | 1,147 ms |
| All | 13/15 | 86.7% | 955 ms | 945 ms | 1,410 ms |

### 2026-12-20 week 4 re-check after fixes

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| English | 2/2 | 100.0% | 6,342 ms | 769 ms | 11,914 ms |
| Roman Urdu | 1/1 | 100.0% | 975 ms | 975 ms | 975 ms |
| All | 3/3 | 100.0% | 4,553 ms | 975 ms | 11,914 ms |

### 2026-12-20 week 6 full run

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| Roman Urdu | 14/16 | 87.5% | 872 ms | 711 ms | 2,666 ms |
| Urdu script | 4/4 | 100.0% | 1,091 ms | 529 ms | 2,784 ms |
| All | 18/20 | 90.0% | 916 ms | 646 ms | 2,666 ms |

### 2026-12-20 week 6 re-check after fixes

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| Roman Urdu | 2/2 | 100.0% | 29,557 ms | 601 ms | 58,513 ms |
| All | 2/2 | 100.0% | 29,557 ms | 601 ms | 58,513 ms |

### 2026-12-24 week 8 sample against production

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| English | 3/4 | 75.0% | 1,640 ms | 1,506 ms | 2,003 ms |
| Roman Urdu | 3/4 | 75.0% | 2,447 ms | 970 ms | 7,128 ms |
| Urdu script | 4/4 | 100.0% | 1,532 ms | 922 ms | 3,261 ms |
| All | 10/12 | 83.3% | 1,873 ms | 1,191 ms | 7,128 ms |

### 2026-12-24 week 8 re-check of E8 and U4 with a fresh token budget

| Language | Passed | Accuracy | Average | Median | p95 |
| --- | --- | --- | --- | --- | --- |
| English | 1/1 | 100.0% | 3,139 ms | 3,139 ms | 3,139 ms |
| Roman Urdu | 1/1 | 100.0% | 1,773 ms | 1,773 ms | 1,773 ms |
| All | 2/2 | 100.0% | 2,456 ms | 1,773 ms | 3,139 ms |

## Every failure

| Run | Id | Command | Got |
| --- | --- | --- | --- |
| 2026-12-20 week 4 full run | E8 | add a menu with 4 cakes and make the whole site darker | add_section{"type":"menu","props":{"items":[{"description":"Rich chocolate layers with silky ganache.… |
| 2026-12-20 week 4 full run | R2 | rang neela kar do | ask_clarification "Aap kaunse rang ko neela karna chahte hain?" |
| 2026-12-20 week 6 full run | U4 | menu mein teen cheezein aur daalo | add_list_item(sec_menu01){"listKey":"items","value":{"description":"Moist muffin packed with fresh blueberries and …; add_list_item(sec_menu01){"listKey":"items","value":{"description":"Tangy lemon curd in a buttery crust, topped wit… |
| 2026-12-20 week 6 full run | U10 | wapas karo | ERROR 504: Could not reach the AI service. |
| 2026-12-24 week 8 sample against production | E8 | add a menu with 4 cakes and make the whole site darker | add_section{"type":"menu","props":{"items":[{"description":"Rich chocolate layers with silky ganache.… |
| 2026-12-24 week 8 sample against production | U4 | menu mein teen cheezein aur daalo | add_list_item(sec_menu01){"listKey":"items","value":{"description":"Moist muffin with fresh blueberries and a crumb… |
