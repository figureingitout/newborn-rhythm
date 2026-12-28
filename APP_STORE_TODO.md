# App Store to-do list (things only you can do)

Latest app build: see "version" in app.json. It is the only place the version is set (the app shows it and Apple gets it from there). 1.0.16 matches App Store Connect, 2026-12-27.

## 1. Join Apple
- [ ] Sign up for the Apple Developer Program: https://developer.apple.com/programs/enroll/ (paid yearly; approval can take a day or two)

## 2. Give Perplexity the support email
- [ ] Reply with the email address to show publicly for support. I will put it in the app (Settings, Community) and in the privacy page.

## 3. Host the privacy policy and terms on a public web page
Apple needs a public web address for the privacy policy. Drafts are in this repo as PRIVACY.md and TERMS.md. This repo may be private, so they need a public home.
- [ ] Easiest: tell Perplexity and I will create a small public repo with just those two pages. You then turn on GitHub Pages for it (Settings, Pages, deploy from main branch) and send me the web addresses.
- [ ] Read both drafts. Make sure every sentence is true for your app, especially the Ask AI and location sections.

## 4. Test v0.9.24 with SideStore
- [ ] Install v0.9.24 and open Today (checks the v0.9.23 crash fix).
- [ ] Community: you are asked to agree to the rules; post something; try a post with a bad word (it should be refused).
- [ ] Report a post with your wife's account or a second account: it should disappear for everyone and show in the Supabase reports table.
- [ ] Block a person and check their posts vanish.
- [ ] Do NOT test Delete my account on your real account. Make a second test account first.

## 5. Create the App Review test account
- [ ] In the app, sign up a new account (for example a throwaway email) and write down the email and password. Apple reviewers need it.

## 6. Supabase setting
- [ ] In the Supabase dashboard, Authentication settings, turn on leaked password protection. It may need a paid Supabase plan. Tell me if you do not see it.

## 7. Check reports every day after launch
- [ ] Apple expects reports to be handled within 24 hours. Reports appear in the Supabase table named reports. Reported posts are already hidden. Ask Perplexity to review them any time.

## 8. Signed build (after steps 1 to 6)
- [ ] On a computer, open a terminal in the project and run: npx eas-cli login, then npx eas-cli build --platform ios --profile production. EAS will ask you to sign in to Apple and creates the signing certificates for you.
- [ ] Then run: npx eas-cli submit --platform ios. This sends it to TestFlight.

## 9. Store listing
- [ ] Screenshots, description, age rating, and the privacy questions in App Store Connect. Perplexity can write the text.

## Not done yet in the app
- Limit on wrong invite-code guesses.
- A way to unblock someone.
- Two small TypeScript warnings in App.tsx (they do not stop the app from building).
