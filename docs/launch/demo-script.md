# BolSite demo script (60 seconds)

Record on the live site: https://bolsite.vercel.app

## Read this first

**Record in five takes and cut them together.** The free AI quota allows about two commands a minute, for all users
together. A single 60-second take would hit the limit. Leave at least 45 seconds between spoken commands, and do not run
`npm run eval:agent` on the same day.

**Set up before recording**
1. Use Chrome on a computer, with the window at 1920 x 1080. Allow the microphone.
2. Sign in at https://bolsite.vercel.app/login and open the email link **in the same browser**.
3. Have a second screen ready as the customer: your phone, or an incognito window.
4. Close other tabs, and hide bookmarks and notifications. Your email address must not be visible.
5. Rehearse each spoken line once. The AI writes a slightly different site each time.

## The script

| Time | On screen | You say or do |
| --- | --- | --- |
| **0:00-0:05** | Landing page, then **Try it free** | Voice-over: "This is BolSite. I speak, and a website appears." |
| **Take 1** | | |
| **0:05-0:17** | Empty editor (click **New site** first). Hold **Space**, speak, release. Sections appear one by one | Say: **"Make a website for a home bakery in Lahore called Sugar and Crumb, with a soft pink theme"** |
| **Take 2** | | |
| **0:17-0:27** | Mic settings → Language → **Urdu**, engine **Whisper (accurate)**. Hold Space and speak. The buttons and accents turn blue | Say: **"رنگ نیلا کر دو"** (rang neela kar do). Voice-over: "It understands Urdu too." |
| **0:27-0:30** | Press **Undo**. The pink comes back | Voice-over: "And everything can be undone." |
| **0:30-0:35** | Double-click the main heading, type a new one, press **Enter** | Voice-over: "Or click any text to change it." |
| **Take 3** | | |
| **0:35-0:42** | **Publish** → choose an address → wait for **Available** → **Publish** → **Open** | Voice-over: "One click, and it is live." |
| **Take 4** | | |
| **0:42-0:50** | On the phone: open the site, **Add** two items, **View order**, name, phone, pickup, **Place order** | Voice-over: "Now a customer orders from their phone." |
| **0:50-0:56** | Back in the editor: the Inbox badge appears. Open it and show the order and total | Voice-over: "The order is already in my Inbox." |
| **Take 5** | | |
| **0:56-1:00** | **Export** → **Download HTML**, then the landing page with the link | Voice-over: "Free to try at bolsite.vercel.app." |

## Between takes 2 and 3: turn on ordering (do not film)

1. Check that the site has a menu and that its prices contain numbers, such as "Rs 450". If there is no menu, type
   `add a menu with 4 cakes and prices in Rs`.
2. Type `let customers order from the menu`. **Add** buttons appear on the menu items.
3. Wait until the top bar says the project is saved.

To show it on film instead, say "menu se order lene ka option do" and lengthen the video by about 8 seconds.

## If something goes wrong

| Problem | Do this |
| --- | --- |
| "The AI is busy" | Wait a minute, then repeat the line |
| Urdu is heard wrongly | Check that the language is Urdu and the engine is Whisper; hold Space a moment longer |
| Only part of a command was done | It hit the quota. Undo, wait a minute, repeat |
| No **Add** buttons on the published site | Turn on ordering, then **Publish** → **Update live site** |
| The customer sees "Thank you" but no order arrives | It was sent within 3 seconds of opening the order, so it was treated as spam. Order again, more slowly |
| "Too many messages from your connection" | The limit is 5 per 10 minutes from one connection. Wait, or use mobile data |
| The Inbox badge is slow | It normally appears live; it also refreshes every 60 seconds and when you return to the tab |

## Honest editing

- Cutting out waiting time is fine; add a small "waiting time cut" caption.
- Use a made-up customer name and your own phone number, and do not describe the test order as a real customer.
- Afterwards, delete the test order from the Inbox, and unpublish the demo site if you do not need it.

**For the README:** export 0:05-0:35 as a GIF under 10 MB and save it as `docs/demo.gif`.
