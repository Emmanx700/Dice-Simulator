# Digital Dice Simulator – Web + Android + iOS

One codebase (HTML/CSS/JS in `www/`) packaged into native apps with Capacitor.

## 1. Test the game
**Solo mode:** open `www/index.html` in a browser.

**Online 2-player mode (needs the server):**

    cd server
    npm install
    npm start

Open http://localhost:3000 in TWO different browsers (or one normal + one private window), because
each browser counts as one player. Both: tap Online 2-Player, pick the same bet, tap Quick Match.
Or: player 1 taps Create a Room, player 2 types the 4-letter code and taps Join.

### Dice Lab (Phase 1 of the advanced upgrade, see ROADMAP.md)
- Real 3D dice: D4, D6, D8, D10, D12, D20. Roll 1, 2, 3, 5, 10 or a custom number (up to 30).
- Modifiers (+/-), exploding dice, advantage / disadvantage (D20), critical hit / fail (natural 20 / 1).
- Weighted dice for experiments, clearly marked in red as NOT fair.
- Sound with mute + volume (generated in the browser, works offline). Light and dark theme.
- Automated tests: `npm test` (dice rules, fairness of every die, exploding, advantage, crits, weights).

### Solo modes
- **Free Roll:** roll 2 dice, see history and statistics.
- **Target Challenge:** pick a target score and a number of rolls. Each roll adds its total to your score.
  Reach the target in time and you win; run out of rolls and you fail. BUT if your last roll is a
  double six you get 2 bonus rolls. (Your wins and fails are saved on the device.)

### Online game rules
- Everyone starts with 1000 coins. Bets: Just for fun, 10, 50, 100, 250 or 500 coins.
- Both players pay the bet when the match starts. A match is 5 rounds, 2 dice each.
- Higher total wins the round. Most rounds wins the match and takes the whole pot (2x the bet).
- A draw gives both bets back. Quitting mid-match = you lose your bet to your opponent.
- Under 10 coins? A free "Get free coins" button refills you to 100.
- Quick Match pairs you with a random player waiting at the same bet size.
- Coins are kept by the SERVER (file: server/data/wallets.json), tied to a random ID saved on the
  player's device. Players can't edit their own coins. NOTE: on Render's free plan the disk is wiped
  whenever the server redeploys, so coins reset. For permanent coins, store them in a real database
  (e.g. MongoDB Atlas or Firebase) instead of wallets.json.

## 1b. Put the server on the internet (needed for the phone apps)
Phones can't reach `localhost`, so host the `server/` folder for free:
1. Put this project on GitHub.
2. On render.com: New -> Web Service -> pick your repo.
   Root Directory: (leave EMPTY)   Build Command: `cd server && npm install`   Start Command: `cd server && npm start`
   (Leaving the root empty lets the server also serve the website from `www/`, so the game is playable
   at your Render link in any phone browser, including iPhone.)
3. Render gives you a link like https://my-dice-server.onrender.com
4. Open `www/config.js` and set:  window.DICE_SERVER_URL = "https://my-dice-server.onrender.com";
5. Run `npx cap sync` again and rebuild the app.
Use an https:// address (Android and iOS block plain http). Render's free plan sleeps after
inactivity, so the first connection can take ~30 seconds to wake up.

## 2. One-time setup
Install Node.js (nodejs.org), then in this folder:

    npm install
    npx cap add android
    npx cap add ios        # Mac only
    npm run icons          # makes all app icons/splash screens from /assets
    npx cap sync

Before publishing, change `appId` in `capacitor.config.json` to your own unique ID
(e.g. com.yourname.dicesimulator). It can't be changed after you publish.

## 3. Android -> Google Play
1. Install Android Studio. Run `npm run android`.
2. Test on an emulator or a USB-connected phone (press Run).
3. Build > Generate Signed Bundle / APK > **Android App Bundle (.aab)**.
   Create a keystore and KEEP IT SAFE (you need it for every update).
4. Create a Google Play Console account (one-time US$25), create the app,
   upload the .aab, add screenshots, description, privacy policy, then submit.

## 4. iOS -> App Store
Requires a **Mac with Xcode** and an Apple Developer account (US$99/year).
1. `npm run ios` opens Xcode. Set your Team under Signing & Capabilities.
2. Product > Archive > Distribute App > App Store Connect.
3. Finish the listing in App Store Connect and submit for review.

## After any code change
Edit files in `www/`, then run `npx cap sync` and rebuild.

## Store checklist
- Unique appId, app name, version number
- Screenshots (phone), short + long description
- Privacy policy (app stores out of the box: this app collects no data, stores only on-device)
- Apple note: Apple can reject apps that are just a website in a wrapper. This one runs fully
  offline with its own logic, but adding native touches (haptics, shake-to-roll) helps.
